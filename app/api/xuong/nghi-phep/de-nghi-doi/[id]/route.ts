import { NextResponse } from "next/server";
import { recordApproval } from "@/lib/xuong/approvals";
import { writeXuongAudit } from "@/lib/xuong/audit";
import { onBehalfOf } from "@/lib/xuong/delegation";
import { leaveRowIssues } from "@/lib/xuong/leave/checks";
import { asText, jsonError, readJson, withXuong } from "@/lib/xuong/leave/http";
import { findPlanById, loadBalanceBases, loadMonthConfig, loadPeopleByUnit, loadPlanRows } from "@/lib/xuong/leave/server";
import { canDecideLeaveChange } from "@/lib/xuong/leave/workflow";
import { getXuongToday, isXuongManager } from "@/lib/xuong/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface DecideBody {
  readonly decision?: unknown;
  readonly note?: unknown;
}

/**
 * Trưởng đơn vị/QĐ duyệt hoặc từ chối đề nghị đổi. Duyệt: ô đổi sang mã mới, đánh dấu "đã điều chỉnh",
 * quỹ phép tính lại (chặn nếu vượt), nhật ký ghi cũ → mới.
 */
export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }): Promise<NextResponse> =>
  withXuong(request, async ({ supabase, actor }) => {
    const { id } = await params;
    const body = await readJson<DecideBody>(request);
    const decision = body?.decision;
    if (decision !== "approved" && decision !== "rejected") return jsonError(400, "Chọn duyệt hoặc từ chối.");
    const note = asText(body?.note, 1000).trim();
    if (decision === "rejected" && !note) return jsonError(400, "Nhập lý do từ chối.");

    const found = await supabase
      .from("lv_change_requests")
      .select("id, plan_id, employee_id, days, old_codes, new_code, reason, status")
      .eq("id", id)
      .maybeSingle();
    if (found.error) return jsonError(500, found.error.message);
    const req = found.data as {
      id: string; plan_id: string; employee_id: string; days: number[]; old_codes: string[]; new_code: string; reason: string; status: string;
    } | null;
    if (!req) return jsonError(404, "Không tìm thấy đề nghị.");
    if (req.status !== "pending") return jsonError(409, "Đề nghị đã được xử lý.");
    const plan = await findPlanById(supabase, req.plan_id);
    if (!plan) return jsonError(404, "Không tìm thấy bảng kế hoạch.");
    const today = getXuongToday();
    if (!canDecideLeaveChange(actor, plan.org_unit_id, req.employee_id, today)) {
      return jsonError(403, "Bạn không duyệt được đề nghị này.");
    }
    const now = new Date().toISOString();

    if (decision === "approved") {
      const month = plan.month.slice(0, 7);
      const [row] = (await loadPlanRows(supabase, [plan.id])).filter((item) => item.employee_id === req.employee_id);
      if (!row) return jsonError(404, "Không tìm thấy dòng của người đề nghị.");
      const cells = [...row.cells];
      const oldCells: Record<number, string> = {};
      const newCells: Record<number, string> = {};
      for (const day of req.days) {
        oldCells[day - 1] = cells[day - 1] ?? "";
        newCells[day - 1] = req.new_code;
        cells[day - 1] = req.new_code;
      }
      const [config, peopleByUnit] = await Promise.all([loadMonthConfig(supabase, month), loadPeopleByUnit(supabase, month, plan.org_unit_id)]);
      const person = (peopleByUnit.get(plan.org_unit_id) ?? []).find((item) => item.id === req.employee_id);
      if (person) {
        const bases = await loadBalanceBases(supabase, [person.id], month, config.codes);
        const error = leaveRowIssues({
          person, month, cells, note: row.note, balanceBase: bases.get(person.id) ?? null, holidays: config.holidaySet, codes: config.codes
        }).find((issue) => issue.level === "error");
        if (error) return jsonError(400, `Không duyệt được: ${error.message}`);
      }
      const adjusted = [...new Set([...(row.adjusted_days ?? []), ...req.days.map((day) => day - 1)])].sort((a, b) => a - b);
      const updated = await supabase
        .from("lv_plan_rows")
        .update({ cells, adjusted_days: adjusted, updated_by: actor.employeeId })
        .eq("plan_id", plan.id)
        .eq("employee_id", req.employee_id);
      if (updated.error) return jsonError(400, updated.error.message);
      await writeXuongAudit(supabase, {
        actorId: actor.employeeId,
        entity: "lv_plan_rows",
        entityId: `${plan.id}:${req.employee_id}`,
        action: "change_request",
        onBehalf: onBehalfOf(actor, plan.org_unit_id, today),
        oldValue: { cells: oldCells },
        newValue: { cells: newCells, request: req.id, status: plan.status },
        reason: req.reason
      });
    }

    const decided = await supabase
      .from("lv_change_requests")
      .update({ status: decision, updated_by: actor.employeeId })
      .eq("id", req.id)
      .eq("status", "pending");
    if (decided.error) return jsonError(500, decided.error.message);
    const recorded = await recordApproval(supabase, {
      entity: "lv_change_requests",
      entityId: req.id,
      action: decision === "approved" ? "approve" : "reject",
      level: isXuongManager(actor, today) ? 2 : 1,
      reason: note || null,
      actorId: actor.employeeId,
      at: now
    });
    if (recorded.error) return jsonError(500, `Đã cập nhật nhưng chưa ghi được bước duyệt: ${recorded.error}`);
    await writeXuongAudit(supabase, {
      actorId: actor.employeeId,
      entity: "lv_change_requests",
      entityId: req.id,
      action: decision === "approved" ? "approve" : "reject",
      onBehalf: onBehalfOf(actor, plan.org_unit_id, today),
      oldValue: { status: "pending" },
      newValue: { status: decision },
      reason: note || null
    });
    return NextResponse.json({ ok: true, status: decision });
  });
