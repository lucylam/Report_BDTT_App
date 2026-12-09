import { NextResponse } from "next/server";
import { writeXuongAudit } from "@/lib/xuong/audit";
import { asText, jsonError, readJson, withXuong } from "@/lib/xuong/leave/http";
import {
  findPlanById,
  loadBalanceBases,
  loadMonthConfig,
  loadPeopleByUnit,
  loadPlanRows,
  planIssues
} from "@/lib/xuong/leave/server";
import { leaveRowIssues } from "@/lib/xuong/leave/checks";
import { checkPlanAction, type LeavePlanAction } from "@/lib/xuong/leave/workflow";
import { getXuongToday } from "@/lib/xuong/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACTIONS: readonly LeavePlanAction[] = ["confirm", "unconfirm", "approveL1", "approveL2", "return", "reopen", "setToTrinh"];

interface ActionBody {
  readonly planId?: unknown;
  readonly action?: unknown;
  readonly reason?: unknown;
  readonly toTrinhNo?: unknown;
}

/**
 * Thao tác trên bảng tháng (docs/03 mục 5): xác nhận đã điền, duyệt cấp 1/2, trả lại, mở lại, số tờ trình.
 * Duyệt bị chặn khi còn lỗi kiểm tra tự động. Mọi thao tác ghi core_audit_log.
 */
export const POST = (request: Request): Promise<NextResponse> =>
  withXuong(request, async ({ supabase, actor }) => {
    const body = await readJson<ActionBody>(request);
    if (!body || typeof body.planId !== "string" || !ACTIONS.includes(body.action as LeavePlanAction)) {
      return jsonError(400, "Thiếu bảng hoặc thao tác không hợp lệ.");
    }
    const action = body.action as LeavePlanAction;
    const reason = asText(body.reason, 1000).trim();
    const plan = await findPlanById(supabase, body.planId);
    if (!plan) return jsonError(404, "Không tìm thấy bảng kế hoạch.");
    const today = getXuongToday();
    const month = plan.month.slice(0, 7);
    const rows = await loadPlanRows(supabase, [plan.id]);

    let errorCount = 0;
    let ownIssues: ReturnType<typeof leaveRowIssues> = [];
    if (action === "approveL1" || action === "approveL2" || action === "confirm") {
      const [config, peopleByUnit] = await Promise.all([loadMonthConfig(supabase, month), loadPeopleByUnit(supabase, month, plan.org_unit_id)]);
      const people = peopleByUnit.get(plan.org_unit_id) ?? [];
      const ids = action === "confirm" ? [actor.employeeId] : people.map((person) => person.id);
      const bases = await loadBalanceBases(supabase, ids, month, config.codes);
      const scoped = action === "confirm" ? people.filter((person) => person.id === actor.employeeId) : people;
      const issues = planIssues({ month, people: scoped, rows, bases, config });
      errorCount = issues.filter((issue) => issue.level === "error").length;
      ownIssues = issues;
    }

    const check = checkPlanAction(action, {
      actor,
      plan: { unitId: plan.org_unit_id, status: plan.status },
      rowOwnerIds: rows.map((row) => row.employee_id),
      errorCount,
      reason,
      today
    });
    if (!check.ok) return jsonError(check.status, check.error);
    const now = new Date().toISOString();

    if (action === "confirm" || action === "unconfirm") {
      if (action === "confirm") {
        const error = ownIssues.find((issue) => issue.level === "error");
        if (error) return jsonError(400, error.message);
        if (ownIssues.some((issue) => issue.day === "note")) return jsonError(400, "Nhập lý do, nơi nghỉ trước khi xác nhận.");
      }
      const result = await supabase
        .from("lv_plan_rows")
        .update({ confirmed_at: action === "confirm" ? now : null })
        .eq("plan_id", plan.id)
        .eq("employee_id", actor.employeeId);
      if (result.error) return jsonError(500, result.error.message);
      await writeXuongAudit(supabase, {
        actorId: actor.employeeId,
        entity: "lv_plan_rows",
        entityId: `${plan.id}:${actor.employeeId}`,
        action
      });
      return NextResponse.json({ ok: true, status: plan.status });
    }

    const update: Record<string, unknown> = {};
    let auditAction: string = action;
    if (action === "approveL1") {
      Object.assign(update, { status: check.nextStatus, l1_by: actor.employeeId, l1_at: now, return_reason: null });
      auditAction = "approve_l1";
    } else if (action === "approveL2") {
      Object.assign(update, { status: check.nextStatus, qd_by: actor.employeeId, qd_at: now, return_reason: null });
      auditAction = "approve_l2";
    } else if (action === "return") {
      Object.assign(update, {
        status: check.nextStatus,
        returned_by: actor.employeeId,
        returned_at: now,
        return_reason: reason,
        l1_by: null,
        l1_at: null
      });
    } else if (action === "reopen") {
      Object.assign(update, {
        status: check.nextStatus,
        reopened_by: actor.employeeId,
        reopened_at: now,
        reopen_reason: reason,
        qd_by: null,
        qd_at: null,
        l1_by: null,
        l1_at: null
      });
    } else if (action === "setToTrinh") {
      update.to_trinh_no = asText(body.toTrinhNo, 60).trim() || null;
      auditAction = "set_to_trinh";
    }

    const result = await supabase.from("lv_plans").update(update).eq("id", plan.id).eq("status", plan.status).select("id");
    if (result.error) return jsonError(500, result.error.message);
    if (!result.data?.length) return jsonError(409, "Bảng vừa được người khác cập nhật. Tải lại rồi thử lại.");
    await writeXuongAudit(supabase, {
      actorId: actor.employeeId,
      entity: "lv_plans",
      entityId: plan.id,
      action: auditAction,
      oldValue: { status: plan.status, to_trinh_no: plan.to_trinh_no },
      newValue: { status: check.nextStatus, ...(action === "setToTrinh" ? { to_trinh_no: update.to_trinh_no } : {}) },
      reason: reason || null
    });
    return NextResponse.json({ ok: true, status: check.nextStatus });
  });
