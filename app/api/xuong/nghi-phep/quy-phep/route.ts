import { NextResponse } from "next/server";
import { writeXuongAudit, type XuongAuditEntry } from "@/lib/xuong/audit";
import { isMonthKey } from "@/lib/xuong/leave/calendar";
import { asText, jsonError, readJson, withXuong } from "@/lib/xuong/leave/http";
import { loadBalanceRows } from "@/lib/xuong/leave/server";
import { canXuong, getXuongToday } from "@/lib/xuong/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface BalanceInput {
  readonly employeeId?: unknown;
  readonly year?: unknown;
  readonly phepDuocNghi?: unknown;
  readonly startMonth?: unknown;
  readonly tonPhepDau?: unknown;
  readonly tonGioNbDau?: unknown;
  readonly note?: unknown;
}

const num = (value: unknown, min: number, max: number): number | null => {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value.replace(",", ".")) : NaN;
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return null;
  return Math.round(parsed * 10) / 10;
};

/**
 * Tổng hợp nhập/sửa số dư mở đầu quỹ phép (lv_balances): một hoặc nhiều người (dán từ Excel).
 * Không lưu số "còn lại"; số còn lại luôn tính từ số dư mở đầu + bảng đã duyệt + điều chỉnh.
 */
export const PUT = (request: Request): Promise<NextResponse> =>
  withXuong(request, async ({ supabase, actor }) => {
    if (!canXuong(actor, "balance.edit", { today: getXuongToday() })) {
      return jsonError(403, "Chỉ người Tổng hợp nhập quỹ phép.");
    }
    const body = await readJson<{ rows?: unknown }>(request);
    const input = Array.isArray(body?.rows) ? (body?.rows as BalanceInput[]) : [];
    if (!input.length || input.length > 100) return jsonError(400, "Gửi từ 1 đến 100 dòng quỹ phép.");

    const rows: {
      employee_id: string; year: number; entitled_days: number; start_month: string;
      opening_days: number; opening_comp_hours: number; note: string | null; updated_by: string;
    }[] = [];
    for (const item of input) {
      const year = num(item.year, 2020, 2100);
      const phep = num(item.phepDuocNghi, 0, 200);
      const tonPhep = num(item.tonPhepDau, -200, 200);
      const tonGio = num(item.tonGioNbDau, -2000, 5000);
      if (typeof item.employeeId !== "string" || !/^\d{6}$/.test(item.employeeId)) return jsonError(400, "Mã NV không hợp lệ.");
      if (year === null || phep === null || tonPhep === null || tonGio === null) {
        return jsonError(400, `Số liệu quỹ phép của ${item.employeeId} không hợp lệ.`);
      }
      if (!isMonthKey(item.startMonth) || Number(String(item.startMonth).slice(0, 4)) !== year) {
        return jsonError(400, `Tháng bắt đầu của ${item.employeeId} phải thuộc năm ${year} (yyyy-mm).`);
      }
      rows.push({
        employee_id: item.employeeId,
        year,
        entitled_days: phep,
        start_month: `${item.startMonth}-01`,
        opening_days: tonPhep,
        opening_comp_hours: tonGio,
        note: asText(item.note, 500).trim() || null,
        updated_by: actor.employeeId
      });
    }
    const years = [...new Set(rows.map((row) => row.year))];
    const before = (
      await Promise.all(years.map((year) => loadBalanceRows(supabase, rows.filter((row) => row.year === year).map((row) => row.employee_id), year)))
    ).flat();
    const result = await supabase.from("lv_balances").upsert(rows, { onConflict: "employee_id,year" });
    if (result.error) return jsonError(400, result.error.message);
    const audits: XuongAuditEntry[] = rows.map((row) => {
      const old = before.find((item) => item.employee_id === row.employee_id && item.year === row.year);
      return {
        actorId: actor.employeeId,
        entity: "lv_balances",
        entityId: `${row.employee_id}:${row.year}`,
        action: old ? "update" : "insert",
        oldValue: old ?? null,
        newValue: row
      };
    });
    await writeXuongAudit(supabase, audits);
    return NextResponse.json({ ok: true, saved: rows.length });
  });
