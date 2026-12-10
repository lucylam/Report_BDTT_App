import { NextResponse } from "next/server";
import { recordApproval } from "@/lib/xuong/approvals";
import { writeXuongAudit } from "@/lib/xuong/audit";
import { isValidLeaveCell, parseLeaveInput } from "@/lib/xuong/leave/codes";
import { asText, jsonError, readJson, withXuong } from "@/lib/xuong/leave/http";
import { findPlanById, loadLeaveCodes, loadPlanRows } from "@/lib/xuong/leave/server";
import { canRequestLeaveChange } from "@/lib/xuong/leave/workflow";
import { getXuongToday } from "@/lib/xuong/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RequestBody {
  readonly planId?: unknown;
  readonly days?: unknown;
  readonly newCode?: unknown;
  readonly reason?: unknown;
}

/** CBCNV gửi đề nghị đổi kế hoạch trên dòng mình ở bảng đã duyệt (docs/03 mục 5, docs/11 #3). */
export const POST = (request: Request): Promise<NextResponse> =>
  withXuong(request, async ({ supabase, actor }) => {
    const body = await readJson<RequestBody>(request);
    if (!body || typeof body.planId !== "string") return jsonError(400, "Thiếu bảng kế hoạch.");
    const reason = asText(body.reason, 1000).trim();
    if (!reason) return jsonError(400, "Nhập lý do đề nghị đổi.");
    const plan = await findPlanById(supabase, body.planId);
    if (!plan) return jsonError(404, "Không tìm thấy bảng kế hoạch.");
    if (!canRequestLeaveChange(actor, { unitId: plan.org_unit_id, status: plan.status }, actor.employeeId, getXuongToday())) {
      return jsonError(403, "Chỉ gửi đề nghị đổi cho dòng của mình ở bảng đã duyệt.");
    }
    const codes = await loadLeaveCodes(supabase);
    const newCode = parseLeaveInput(asText(body.newCode, 40), codes);
    if (newCode === null || !isValidLeaveCell(newCode, codes)) return jsonError(400, "Mã mới không có trong danh mục.");
    const [row] = (await loadPlanRows(supabase, [plan.id])).filter((item) => item.employee_id === actor.employeeId);
    if (!row) return jsonError(404, "Bạn không có dòng trong bảng này.");
    const days = Array.isArray(body.days)
      ? [...new Set(body.days.filter((day): day is number => Number.isInteger(day)))].sort((a, b) => a - b)
      : [];
    if (!days.length || days.some((day) => day < 1 || day > row.cells.length)) return jsonError(400, "Chọn ngày trong tháng.");
    const oldCodes = days.map((day) => row.cells[day - 1] ?? "");
    if (oldCodes.every((code) => code === newCode)) return jsonError(400, "Mã mới trùng kế hoạch hiện tại.");

    const inserted = await supabase
      .from("lv_change_requests")
      .insert({
        plan_id: plan.id,
        employee_id: actor.employeeId,
        days,
        old_codes: oldCodes,
        new_code: newCode,
        reason,
        created_by: actor.employeeId,
        updated_by: actor.employeeId
      })
      .select("id")
      .single();
    if (inserted.error) return jsonError(500, inserted.error.message);
    const submitted = await recordApproval(supabase, {
      entity: "lv_change_requests",
      entityId: (inserted.data as { id: string }).id,
      action: "submit",
      actorId: actor.employeeId
    });
    if (submitted.error) return jsonError(500, submitted.error);
    await writeXuongAudit(supabase, {
      actorId: actor.employeeId,
      entity: "lv_change_requests",
      entityId: (inserted.data as { id: string }).id,
      action: "insert",
      newValue: { plan_id: plan.id, days, old_codes: oldCodes, new_code: newCode },
      reason
    });
    return NextResponse.json({ ok: true, id: (inserted.data as { id: string }).id });
  });
