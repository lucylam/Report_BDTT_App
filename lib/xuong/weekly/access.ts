/** Quyền báo cáo tuần theo ma trận docs/02 mục 4 (dùng canXuong, không tự đặt quyền mới). */
import { canXuong, getViewableUnitIds, getXuongToday, hasXuongRole, isXuongViewer } from "@/lib/xuong/permissions";
import type { XuongActor } from "@/lib/xuong/types";
import { WEEKLY_TEAM_IDS, type WeeklyTeamId } from "@/lib/xuong/weekly/template";
import type { WeeklyStatus } from "@/lib/xuong/weekly/types";
import type { WeeklyPermissions } from "@/lib/xuong/weekly/view";

/** Đội được xem báo cáo: CBCNV đội mình; trưởng đơn vị đội mình; Tổng hợp, QĐ/PQĐ cả 3 đội. Admin không. */
export const weeklyVisibleTeams = (actor: XuongActor | null, today = getXuongToday()): WeeklyTeamId[] => {
  const ids = getViewableUnitIds(actor, WEEKLY_TEAM_IDS, today);
  return WEEKLY_TEAM_IDS.filter((id) => ids.includes(id));
};

/** Đồng bộ (đọc sheet, chưa gửi): Đội trưởng đội đó; Tổng hợp, QĐ khi cần lấy số mới. */
export const canSyncWeekly = (actor: XuongActor | null, unitId: string, today = getXuongToday()): boolean =>
  canXuong(actor, "weekly.send", { unitId, today }) || canXuong(actor, "xuongReport.compose", { unitId, today });

export const canSendWeekly = (actor: XuongActor | null, unitId: string, today = getXuongToday()): boolean =>
  canXuong(actor, "weekly.send", { unitId, today });

export const canReceiveWeekly = (actor: XuongActor | null, today = getXuongToday()): boolean =>
  canXuong(actor, "weekly.receive", { today });

export const canViewXuongWeekly = (actor: XuongActor | null, today = getXuongToday()): boolean =>
  isXuongViewer(actor, today) || WEEKLY_TEAM_IDS.some((id) => hasXuongRole(actor, "unit_head", id, today));

export const canEditWeeklySources = (actor: XuongActor | null, today = getXuongToday()): boolean =>
  canXuong(actor, "config.edit", { today });

export const weeklyPermissions = (actor: XuongActor | null, unitId: string, today = getXuongToday()): WeeklyPermissions => ({
  sync: canSyncWeekly(actor, unitId, today),
  send: canSendWeekly(actor, unitId, today),
  receive: canReceiveWeekly(actor, today),
  viewXuong: canViewXuongWeekly(actor, today),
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
      if (options.blocking > 0) return `Còn ${options.blocking} lỗi chặn gửi. Sửa trên Google Sheet rồi bấm Đồng bộ.`;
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
