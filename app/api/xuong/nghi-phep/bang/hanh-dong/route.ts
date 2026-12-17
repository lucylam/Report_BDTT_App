import { NextResponse } from "next/server";
import { recordApproval, type ApprovalInput } from "@/lib/xuong/approvals";
import { writeXuongAudit } from "@/lib/xuong/audit";
import { onBehalfOf } from "@/lib/xuong/delegation";
import { asText, jsonError, readJson, withXuong } from "@/lib/xuong/leave/http";
import {
  findPlanById,
  loadPlanApprovalStates,
  loadBalanceBases,
  loadMonthConfig,
  loadPeopleByUnit,
  loadPlanRows,
  planIssues
} from "@/lib/xuong/leave/server";
import { leaveRowIssues } from "@/lib/xuong/leave/checks";
import { leavePendingNotice, notifyLeaveDecision } from "@/lib/xuong/leave/notify";
import { notifyEmployees } from "@/lib/xuong/notify";
import { checkPlanAction, type LeavePlanAction } from "@/lib/xuong/leave/workflow";
import { getXuongToday } from "@/lib/xuong/permissions";
import type { MonthKey } from "@/lib/xuong/leave/calendar";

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
        .update({ confirmed_at: action === "confirm" ? now : null, updated_by: actor.employeeId })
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

    // Bảng chỉ giữ status; ai duyệt/trả lại/mở lại lúc nào ghi core_approvals (docs/13 mục 3).
    const update: Record<string, unknown> = { updated_by: actor.employeeId };
    let auditAction: string = action;
    let approval: Omit<ApprovalInput, "entity" | "entityId" | "actorId" | "at"> | null = null;
    if (action === "approveL1") {
      update.status = check.nextStatus;
      approval = { action: "approve", level: 1 };
      auditAction = "approve_l1";
    } else if (action === "approveL2") {
      update.status = check.nextStatus;
      approval = { action: "approve", level: 2, reason: reason || null };
      auditAction = "approve_l2";
    } else if (action === "return") {
      update.status = check.nextStatus;
      approval = { action: "return", level: 2, reason };
    } else if (action === "reopen") {
      update.status = check.nextStatus;
      approval = { action: "reopen", level: 2, reason };
    } else if (action === "setToTrinh") {
      update.memo_no = asText(body.toTrinhNo, 60).trim() || null;
      auditAction = "set_memo_no";
    }

    // Người gửi duyệt (cấp 1) đọc trước khi đổi trạng thái: trả lại sẽ làm lần duyệt cấp 1 hết hiệu lực.
    const submitterId =
      action === "approveL2" || action === "return"
        ? (await loadPlanApprovalStates(supabase, [plan.id])).get(plan.id)?.l1?.createdBy ?? null
        : null;

    const result = await supabase.from("lv_plans").update(update).eq("id", plan.id).eq("status", plan.status).select("id");
    if (result.error) return jsonError(500, result.error.message);
    if (!result.data?.length) return jsonError(409, "Bảng vừa được người khác cập nhật. Tải lại rồi thử lại.");
    if (approval) {
      const recorded = await recordApproval(supabase, { ...approval, entity: "lv_plans", entityId: plan.id, actorId: actor.employeeId, at: now });
      if (recorded.error) return jsonError(500, `Đã đổi trạng thái nhưng chưa ghi được bước duyệt: ${recorded.error}`);
    }
    await writeXuongAudit(supabase, {
      actorId: actor.employeeId,
      entity: "lv_plans",
      entityId: plan.id,
      action: auditAction,
      onBehalf: onBehalfOf(actor, plan.org_unit_id, today),
      oldValue: { status: plan.status, memo_no: plan.memo_no },
      newValue: { status: check.nextStatus, ...(action === "setToTrinh" ? { memo_no: update.memo_no } : {}) },
      reason: reason || null
    });
    if (action === "approveL2" || action === "return") {
      const notifyError = await notifyLeaveDecision(supabase, {
        decision: action,
        planId: plan.id,
        unitId: plan.org_unit_id,
        month: month as MonthKey,
        actorId: actor.employeeId,
        note: reason || null,
        submitterId
      });
      if (notifyError) console.warn("[nghi-phep/hanh-dong] Chưa gửi được thông báo:", notifyError);
    }
    if (action === "approveL1") {
      const unit = await supabase.from("core_org_units").select("name").eq("id", plan.org_unit_id).maybeSingle();
      const notifyError = await notifyEmployees(supabase, {
        roles: [{ role: "manager" }, { role: "deputy_manager" }],
        excludeId: actor.employeeId,
        entityId: plan.id,
        notice: leavePendingNotice({
          unitId: plan.org_unit_id,
          unitName: (unit.data as { name?: string } | null)?.name ?? plan.org_unit_id,
          month: month as MonthKey,
          actorName: actor.fullName
        })
      });
      if (notifyError) console.warn("[nghi-phep/hanh-dong] Chưa gửi được thông báo:", notifyError);
    }
    return NextResponse.json({ ok: true, status: check.nextStatus });
  });
