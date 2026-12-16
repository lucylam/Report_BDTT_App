/**
 * Báo kết quả duyệt Kế hoạch làm việc cho Đội trưởng / Tổ trưởng TC (anh Vinh chốt 16/12/2026):
 * Quản đốc duyệt hoặc trả lại, kèm nhận xét → người gửi duyệt (cấp 1) và người đứng đầu đơn vị nhận thông báo chuông.
 * Ghi vào app_notifications (module "xuong"); lỗi gửi không làm hỏng thao tác duyệt.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { monthLabel, type MonthKey } from "@/lib/xuong/leave/calendar";
import { getXuongToday, unitHeadTitle } from "@/lib/xuong/permissions";

export type LeaveDecision = "approveL2" | "return";

export interface LeaveDecisionNotice {
  readonly title: string;
  readonly message: string;
  readonly href: string;
  readonly eventType: string;
}

/** Nội dung thông báo (hàm thuần, có test). */
export const leaveDecisionNotice = (input: {
  readonly decision: LeaveDecision;
  readonly unitId: string;
  readonly unitName: string;
  readonly month: MonthKey;
  readonly actorName: string;
  readonly note: string | null;
}): LeaveDecisionNotice => {
  const approved = input.decision === "approveL2";
  const note = input.note?.trim();
  const head = `Kế hoạch làm việc tháng ${monthLabel(input.month)} · ${input.unitName}`;
  return {
    title: approved ? `${head} đã được duyệt` : `${head} bị trả lại`,
    message: [
      `${input.actorName} ${approved ? "đã duyệt" : "trả lại"} kế hoạch.`,
      note ? `${approved ? "Nhận xét" : "Lý do"}: ${note}` : null,
      approved ? null : `${unitHeadTitle(input.unitId)} sửa rồi gửi duyệt lại.`
    ]
      .filter(Boolean)
      .join(" "),
    href: `/xuong/nghi-phep?thang=${input.month}&donVi=${encodeURIComponent(input.unitId)}`,
    eventType: approved ? "leave_plan_approved" : "leave_plan_returned"
  };
};

/** Gửi thông báo; trả về lỗi (nếu có) để ghi log, không chặn thao tác. */
export const notifyLeaveDecision = async (
  supabase: SupabaseClient,
  input: {
    readonly decision: LeaveDecision;
    readonly planId: string;
    readonly unitId: string;
    readonly month: MonthKey;
    readonly actorId: string;
    readonly note: string | null;
    /** Người đã duyệt cấp 1 (gửi Quản đốc), nếu có. */
    readonly submitterId: string | null;
  }
): Promise<string | null> => {
  try {
    const today = getXuongToday();
    const [heads, unit, actor] = await Promise.all([
      supabase
        .from("core_role_assignments")
        .select("employee_id, valid_from, valid_to")
        .eq("role", "unit_head")
        .eq("scope_unit_id", input.unitId),
      supabase.from("core_org_units").select("name").eq("id", input.unitId).maybeSingle(),
      supabase.from("core_employees").select("full_name").eq("id", input.actorId).maybeSingle()
    ]);
    if (heads.error) return heads.error.message;
    const headIds = ((heads.data ?? []) as { employee_id: string; valid_from: string; valid_to: string | null }[])
      .filter((row) => row.valid_from <= today && (!row.valid_to || row.valid_to >= today))
      .map((row) => row.employee_id);
    const employeeIds = [...new Set([...(input.submitterId ? [input.submitterId] : []), ...headIds])].filter(
      (id) => id !== input.actorId
    );
    if (!employeeIds.length) return null;
    const profiles = await supabase.from("core_employees").select("auth_user_id").in("id", employeeIds);
    if (profiles.error) return profiles.error.message;
    const recipients = ((profiles.data ?? []) as { auth_user_id: string | null }[])
      .map((row) => row.auth_user_id)
      .filter((id): id is string => Boolean(id));
    if (!recipients.length) return null;
    const notice = leaveDecisionNotice({
      decision: input.decision,
      unitId: input.unitId,
      unitName: (unit.data as { name?: string } | null)?.name ?? input.unitId,
      month: input.month,
      actorName: (actor.data as { full_name?: string } | null)?.full_name ?? "Quản đốc",
      note: input.note
    });
    const { error } = await supabase.from("app_notifications").insert(
      recipients.map((recipientId) => ({
        recipient_id: recipientId,
        module: "xuong",
        event_type: notice.eventType,
        entity_id: input.planId,
        href: notice.href,
        title: notice.title,
        message: notice.message
      }))
    );
    return error?.message ?? null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
};

/** Đội/Tổ trưởng duyệt cấp 1 → Quản đốc, PQĐ nhận chuông "chờ duyệt" (hàm thuần, có test). */
export const leavePendingNotice = (input: {
  readonly unitId: string;
  readonly unitName: string;
  readonly month: MonthKey;
  readonly actorName: string;
}): LeaveDecisionNotice => ({
  title: `Kế hoạch làm việc tháng ${monthLabel(input.month)} · ${input.unitName} chờ Quản đốc duyệt`,
  message: `${input.actorName} (${unitHeadTitle(input.unitId)}) đã duyệt và gửi Quản đốc.`,
  href: `/xuong/nghi-phep?thang=${input.month}&donVi=${encodeURIComponent(input.unitId)}`,
  eventType: "leave_plan_pending_qd"
});
