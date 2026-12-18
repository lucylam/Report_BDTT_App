/** Quyền báo cáo tuần theo ma trận docs/02 mục 4 (dùng canXuong, không tự đặt quyền mới). */
import { canXuong, getViewableUnitIds, getXuongToday, hasXuongRole, isXuongViewer } from "@/lib/xuong/permissions";
import type { XuongActor } from "@/lib/xuong/types";
import { WEEKLY_TEAM_IDS, type WeeklyTeamId } from "@/lib/xuong/weekly/template";
import type { PrReportStatus, WeeklyStatus } from "@/lib/xuong/weekly/types";
import type { WeeklyPermissions } from "@/lib/xuong/weekly/view";

const isWeeklyDashboardApprover = (actor: XuongActor | null, approverId?: string): boolean =>
  Boolean(approverId && actor?.employeeId === approverId);

/** Đội được xem báo cáo: CBCNV đội mình; trưởng đơn vị đội mình; Tổng hợp, QĐ/PQĐ cả 3 đội. Admin không. */
export const weeklyVisibleTeams = (actor: XuongActor | null, today = getXuongToday()): WeeklyTeamId[] => {
  const ids = getViewableUnitIds(actor, WEEKLY_TEAM_IDS, today);
  return WEEKLY_TEAM_IDS.filter((id) => ids.includes(id));
};

/** Đồng bộ (đọc sheet, chưa gửi): Đội trưởng đội đó; Tổng hợp, QĐ khi cần lấy số mới. */
export const canSyncWeekly = (actor: XuongActor | null, unitId: string, today = getXuongToday()): boolean =>
  canXuong(actor, "weekly.send", { unitId, today }) || canXuong(actor, "xuongReport.compose", { unitId, today });

/** Sửa sổ công việc sống & số liệu tuần: Đội trưởng đội đó, Tổ trưởng cùng đội, hoặc Quản đốc/PQĐ. */
export const canEditWeeklyBook = (actor: XuongActor | null, unitId: string, today = getXuongToday()): boolean => {
  if (!actor) return false;
  if (canXuong(actor, "weekly.send", { unitId, today })) return true;
  if (canXuong(actor, "xuongReport.approve", { today })) return true;
  return actor.unitId === unitId && actor.title.trim().toLowerCase() === "tổ trưởng";
};

/** Chỉ Đội trưởng mới được bấm Gửi Quản đốc (chốt tuần). */
export const canSendWeekly = (actor: XuongActor | null, unitId: string, today = getXuongToday()): boolean =>
  canXuong(actor, "weekly.send", { unitId, today });

export const canReceiveWeekly = (actor: XuongActor | null, today = getXuongToday()): boolean =>
  canXuong(actor, "weekly.receive", { today });

export const canViewXuongWeekly = (actor: XuongActor | null, today = getXuongToday(), approverId?: string): boolean =>
  isWeeklyDashboardApprover(actor, approverId) || isXuongViewer(actor, today) || WEEKLY_TEAM_IDS.some((id) => hasXuongRole(actor, "unit_head", id, today));

export const canComposeXuongWeekly = (actor: XuongActor | null, today = getXuongToday(), approverId?: string): boolean =>
  isWeeklyDashboardApprover(actor, approverId) || canXuong(actor, "xuongReport.compose", { today }) || canXuong(actor, "xuongReport.approve", { today });

export const canApproveXuongWeekly = (actor: XuongActor | null, today = getXuongToday(), approverId?: string): boolean =>
  isWeeklyDashboardApprover(actor, approverId) || canXuong(actor, "xuongReport.approve", { today });

export const canEditWeeklySources = (actor: XuongActor | null, today = getXuongToday()): boolean =>
  canXuong(actor, "config.edit", { today });

export const weeklyPermissions = (actor: XuongActor | null, unitId: string, today = getXuongToday(), approverId?: string): WeeklyPermissions => ({
  sync: canSyncWeekly(actor, unitId, today),
  editBook: canEditWeeklyBook(actor, unitId, today),
  send: canSendWeekly(actor, unitId, today),
  receive: canReceiveWeekly(actor, today),
  viewXuong: canViewXuongWeekly(actor, today, approverId),
  composeXuong: canComposeXuongWeekly(actor, today, approverId),
  approveXuong: canApproveXuongWeekly(actor, today, approverId),
  editSources: canEditWeeklySources(actor, today)
});

export type WeeklyAction = "submit" | "approve" | "return";

/** Chuyển trạng thái hợp lệ (docs/06 mục 4). Trả lỗi tiếng Việt hoặc null. */
export const weeklyTransitionError = (
  action: WeeklyAction,
  status: WeeklyStatus,
  options: { readonly blocking: number; readonly reason?: string }
): string | null => {
  switch (action) {
    case "submit":
      if (status === "pending" || status === "approved") return "Báo cáo đã gửi. Muốn sửa: Quản đốc trả lại.";
      if (options.blocking > 0) return `Còn ${options.blocking} lỗi chặn gửi. Hoàn thiện số liệu trước khi gửi.`;
      return null;
    case "approve":
      return status === "pending" ? null : "Chỉ nhận được báo cáo đội đã gửi.";
    case "return":
      if (status !== "pending" && status !== "approved") return "Chỉ trả lại được báo cáo đã gửi.";
      if (!options.reason?.trim()) return "Trả lại phải ghi lý do.";
      return null;
    default:
      return "Thao tác không hợp lệ.";
  }
};

export type XuongWeeklyAction = "chuyen_qd" | "duyet" | "tra_lai";

/** Chuyển trạng thái báo cáo tuần cấp Xưởng (pr_reports). */
export const xuongTransitionError = (action: XuongWeeklyAction, status: PrReportStatus): string | null => {
  switch (action) {
    case "chuyen_qd":
      return status === "nhap" ? null : "Chỉ chuyển duyệt cuối khi báo cáo Xưởng đang ở trạng thái Đang tổng hợp.";
    case "duyet":
      return status === "da_gui" ? "Báo cáo Xưởng tuần này đã duyệt và chốt." : null;
    case "tra_lai":
      return status === "nhap" ? "Báo cáo Xưởng đang ở trạng thái Đang tổng hợp." : null;
    default:
      return "Thao tác không hợp lệ.";
  }
};
