import { NextResponse } from "next/server";
import { writeXuongAudit } from "@/lib/xuong/audit";
import { isMonthKey } from "@/lib/xuong/leave/calendar";
import { asText, jsonError, readJson, withXuong } from "@/lib/xuong/leave/http";
import { canXuong, getXuongToday } from "@/lib/xuong/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Điều chỉnh quỹ: giờ nghỉ bù phát sinh trong tháng, điều chỉnh phép (bắt buộc lý do, docs/03 mục 2). */
export const POST = (request: Request): Promise<NextResponse> =>
  withXuong(request, async ({ supabase, actor }) => {
    if (!canXuong(actor, "balance.edit", { today: getXuongToday() })) return jsonError(403, "Chỉ người Tổng hợp điều chỉnh quỹ.");
    const body = await readJson<{ employeeId?: unknown; month?: unknown; kind?: unknown; delta?: unknown; reason?: unknown }>(request);
    if (!body || typeof body.employeeId !== "string" || !/^\d{6}$/.test(body.employeeId)) return jsonError(400, "Mã NV không hợp lệ.");
    if (!isMonthKey(body.month)) return jsonError(400, "Tháng không hợp lệ (yyyy-mm).");
    if (body.kind !== "leave_days" && body.kind !== "comp_hours") return jsonError(400, "Chọn loại: ngày phép hoặc giờ nghỉ bù.");
    const delta = typeof body.delta === "number" ? body.delta : Number(String(body.delta ?? "").replace(",", "."));
    if (!Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 1000) return jsonError(400, "Số điều chỉnh không hợp lệ.");
    const reason = asText(body.reason, 500).trim();
    if (!reason) return jsonError(400, "Nhập lý do điều chỉnh.");
    const row = {
      employee_id: body.employeeId,
      month: `${body.month}-01`,
      kind: body.kind,
      delta: Math.round(delta * 10) / 10,
      reason,
      created_by: actor.employeeId
    };
    const inserted = await supabase.from("lv_balance_adjustments").insert(row).select("id").single();
    if (inserted.error) return jsonError(400, inserted.error.message);
    await writeXuongAudit(supabase, {
      actorId: actor.employeeId,
      entity: "lv_balance_adjustments",
      entityId: (inserted.data as { id: string }).id,
      action: "insert",
      newValue: row,
      reason
    });
    return NextResponse.json({ ok: true });
  });
