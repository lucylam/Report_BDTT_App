/**
 * Thông báo của Báo cáo tuần đội (anh Vinh chốt 16/12/2026): không còn bước Quản đốc duyệt / trả lại.
 * - Đội trưởng gửi (hoặc gửi lại bản cập nhật) → Quản đốc, PQĐ nhận chuông.
 * - Quản đốc / PQĐ mở xem lần đầu → Đội trưởng nhận chuông "đã xem" (không phải một bước trong luồng).
 */
import type { XuongNotice } from "@/lib/xuong/notify";
import { weekLabel } from "@/lib/xuong/weekly/week";

export type WeeklyNoticeKind = "submitted" | "resubmitted" | "seen";

export const weeklyNotice = (input: {
  readonly kind: WeeklyNoticeKind;
  readonly unitId: string;
  readonly teamName: string;
  readonly week: string;
  readonly actorName: string;
  readonly note?: string | null;
}): XuongNotice => {
  const head = `Báo cáo tuần ${weekLabel(input.week)} · ${input.teamName}`;
  const href = `/xuong/bao-cao-tuan?donVi=${encodeURIComponent(input.unitId)}&tuan=${encodeURIComponent(input.week)}`;
  const note = input.note?.trim();
  if (input.kind === "seen") {
    return {
      title: `${head}: Quản đốc đã xem`,
      message: `${input.actorName} đã mở xem báo cáo tuần của đội.`,
      href,
      eventType: "weekly_report_seen"
    };
  }
  const again = input.kind === "resubmitted";
  return {
    title: again ? `${head} đã cập nhật` : `${head} đã gửi`,
    message: [`${input.actorName} ${again ? "gửi lại bản cập nhật" : "đã gửi báo cáo"}. Mở để xem.`, note ? `Nội dung cập nhật: ${note}` : null]
      .filter(Boolean)
      .join(" "),
    href,
    eventType: again ? "weekly_report_updated" : "weekly_report_submitted"
  };
};
