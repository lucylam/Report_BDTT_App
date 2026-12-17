/** Quyền báo cáo tuần theo ma trận docs/02 mục 4 (dùng canXuong, không tự đặt quyền mới). */
import { canXuong, getViewableUnitIds, getXuongToday, hasXuongRole, isXuongViewer } from "@/lib/xuong/permissions";
import type { XuongActor } from "@/lib/xuong/types";
import { WEEKLY_TEAM_IDS, type WeeklyTeamId } from "@/lib/xuong/weekly/template";
import type { PrReportStatus, WeeklyStatus } from "@/lib/xuong/weekly/types";
import type { WeeklyPermissions } from "@/lib/xuong/weekly/view";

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

export const canViewXuongWeekly = (actor: XuongActor | null, today = getXuongToday()): boolean =>
  isXuongViewer(actor, today) || WEEKLY_TEAM_IDS.some((id) => hasXuongRole(actor, "unit_head", id, today));

/**
 * Anh Vinh chốt 17/12/2026: mọi CBCNV được xem báo cáo Xưởng của tuần SAU KHI Quản đốc duyệt & chốt (chỉ đọc).
 * Tài khoản chỉ có vai trò admin không xem (admin không đọc nội dung nghiệp vụ).
 */
export const canReadApprovedXuongWeekly = (actor: XuongActor | null, today = getXuongToday()): boolean =>
  canViewXuongWeekly(actor, today) ||
  Boolean(actor?.unitId && !(hasXuongRole(actor, "admin", null, today) && actor.roles.every((r) => r.role === "admin")));

/**
 * Anh Vinh chốt 17/12/2026: CBCNV xem báo cáo tuần đội mình sau khi Đội trưởng đã gửi.
 * true = người này chỉ thấy tuần đã gửi (pending/approved); Đội trưởng, Tổ trưởng, Tổng hợp, QĐ/PQĐ thấy cả bản đang soạn.
 */
export const weeklySentOnly = (actor: XuongActor | null, unitId: string, today = getXuongToday()): boolean =>
  !isXuongViewer(actor, today) && !hasXuongRole(actor, "unit_head", unitId, today) && !canEditWeeklyBook(actor, unitId, today);

export const canComposeXuongWeekly = (actor: XuongActor | null, today = getXuongToday()): boolean =>
  canXuong(actor, "xuongReport.compose", { today }) || canXuong(actor, "xuongReport.approve", { today });

export const canApproveXuongWeekly = (actor: XuongActor | null, today = getXuongToday()): boolean =>
  canXuong(actor, "xuongReport.approve", { today });

export const canEditWeeklySources = (actor: XuongActor | null, today = getXuongToday()): boolean =>
  canXuong(actor, "config.edit", { today });

export const weeklyPermissions = (actor: XuongActor | null, unitId: string, today = getXuongToday()): WeeklyPermissions => ({
  sync: canSyncWeekly(actor, unitId, today),
  editBook: canEditWeeklyBook(actor, unitId, today),
  send: canSendWeekly(actor, unitId, today),
  receive: canReceiveWeekly(actor, today),
  viewXuong: canViewXuongWeekly(actor, today),
  composeXuong: canComposeXuongWeekly(actor, today),
  approveXuong: canApproveXuongWeekly(actor, today),
  editSources: canEditWeeklySources(actor, today)
});

/**
 * Thao tác trên báo cáo tuần đội (anh Vinh chốt 16/12/2026: bỏ bước Quản đốc duyệt / trả lại).
 * - submit: Đội trưởng gửi (hoặc gửi lại sau khi Cập nhật).
 * - reopen: Đội trưởng bấm "Cập nhật" trên báo cáo đã gửi → về bước Cập nhật sổ việc; bản đã gửi giữ trong nhật ký.
 * - seen: Quản đốc / PQĐ mở xem lần đầu → ghi "đã xem", báo Đội trưởng. Không đổi trạng thái.
 */
export type WeeklyAction = "submit" | "reopen" | "seen";

const isSent = (status: WeeklyStatus): boolean => status === "pending" || status === "approved";

/** Chuyển trạng thái hợp lệ (docs/06 mục 4). Trả lỗi tiếng Việt hoặc null. */
export const weeklyTransitionError = (
  action: WeeklyAction,
  status: WeeklyStatus,
  options: { readonly blocking: number }
): string | null => {
  switch (action) {
    case "submit":
      if (isSent(status)) return "Báo cáo đã gửi. Muốn sửa: bấm Cập nhật rồi gửi lại.";
      if (options.blocking > 0) return `Còn ${options.blocking} lỗi chặn gửi. Hoàn thiện số liệu trước khi gửi.`;
      return null;
    case "reopen":
      return isSent(status) ? null : "Chỉ cập nhật được báo cáo đã gửi.";
    case "seen":
      return isSent(status) ? null : "Báo cáo chưa gửi.";
    default:
      return "Thao tác không hợp lệ.";
  }
};

export type XuongWeeklyAction = "chuyen_qd" | "duyet" | "tra_lai";

/** Chuyển trạng thái báo cáo tuần cấp Xưởng (pr_reports). */
export const xuongTransitionError = (action: XuongWeeklyAction, status: PrReportStatus): string | null => {
  switch (action) {
    case "chuyen_qd":
      return status === "nhap" ? null : "Chỉ chuyển Quản đốc khi báo cáo Xưởng đang ở trạng thái Đang tổng hợp.";
    case "duyet":
      return status === "da_gui" ? "Báo cáo Xưởng tuần này đã duyệt và chốt." : null;
    case "tra_lai":
      return status === "nhap" ? "Báo cáo Xưởng đang ở trạng thái Đang tổng hợp." : null;
    default:
      return "Thao tác không hợp lệ.";
  }
};
