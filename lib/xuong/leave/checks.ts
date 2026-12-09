import { codeMap, leaveBaseCode } from "@/lib/xuong/leave/codes";
import { dayKey, daysInMonth, isWeekend, type MonthKey } from "@/lib/xuong/leave/calendar";
import { leaveBalanceFromBase, type LeaveBalanceBase } from "@/lib/xuong/leave/sums";
import type { LeaveCode, LeaveIssue, LeavePerson } from "@/lib/xuong/leave/types";

/** Mã gốc cần ghi "Lý do, nơi nghỉ" (docs/03 mục 3). */
export const LEAVE_NOTE_REQUIRED_CODES: readonly string[] = ["P", "ĐB"];

const formatNumber = (value: number): string => String(value).replace(".", ",");

/**
 * Kiểm tra tự động một dòng (docs/03 mục 3):
 * - Lỗi (chặn duyệt): phép đăng ký > phép còn lại; giờ nghỉ bù > giờ còn lại.
 * - Nhắc: có P/ĐB mà ghi chú trống; người HC để trống ngày làm việc; chưa có quỹ phép mà có đăng ký trừ quỹ.
 */
export const leaveRowIssues = (input: {
  readonly person: LeavePerson;
  readonly month: MonthKey;
  readonly cells: readonly string[];
  readonly note: string;
  readonly balanceBase: LeaveBalanceBase | null;
  readonly holidays: ReadonlySet<string>;
  readonly codes: readonly LeaveCode[];
}): LeaveIssue[] => {
  const { person, month, cells, codes } = input;
  const map = codeMap(codes);
  const issues: LeaveIssue[] = [];
  const firstWithQuota = (quota: "day" | "hour"): number =>
    cells.findIndex((cell) => map.get(leaveBaseCode(cell) ?? "")?.quota === quota);
  const dayIndex = firstWithQuota("day");
  const hourIndex = firstWithQuota("hour");

  if (input.balanceBase) {
    const balance = leaveBalanceFromBase(input.balanceBase, cells, codes);
    if (balance.phepDk > balance.phepConTruoc) {
      issues.push({
        level: "error",
        employeeId: person.id,
        day: dayIndex,
        message: `${person.fullName}: đăng ký ${formatNumber(balance.phepDk)} ngày phép, chỉ còn ${formatNumber(balance.phepConTruoc)}`
      });
    }
    if (balance.gioNbDk > balance.gioNbConTruoc) {
      issues.push({
        level: "error",
        employeeId: person.id,
        day: hourIndex,
        message: `${person.fullName}: nghỉ bù ${formatNumber(balance.gioNbDk)} giờ, chỉ còn ${formatNumber(balance.gioNbConTruoc)} giờ`
      });
    }
  } else if (dayIndex >= 0 || hourIndex >= 0) {
    issues.push({
      level: "warn",
      employeeId: person.id,
      day: dayIndex >= 0 ? dayIndex : hourIndex,
      message: `${person.fullName}: chưa có quỹ phép năm ${month.slice(0, 4)}, chưa kiểm được số phép`
    });
  }

  const needsNote = cells.some((cell) => LEAVE_NOTE_REQUIRED_CODES.includes(leaveBaseCode(cell) ?? ""));
  if (needsNote && !input.note.trim()) {
    issues.push({ level: "warn", employeeId: person.id, day: "note", message: `${person.fullName}: thiếu lý do, nơi nghỉ` });
  }

  if (person.workMode === "office") {
    const total = daysInMonth(month);
    for (let day = 0; day < total && day < cells.length; day += 1) {
      if (!cells[day] && !isWeekend(month, day) && !input.holidays.has(dayKey(month, day))) {
        issues.push({ level: "warn", employeeId: person.id, day, message: `${person.fullName}: ngày ${day + 1} còn trống` });
        break;
      }
    }
  }
  return issues;
};

export const countIssues = (issues: readonly LeaveIssue[]): { readonly errors: number; readonly warnings: number } => ({
  errors: issues.filter((issue) => issue.level === "error").length,
  warnings: issues.filter((issue) => issue.level === "warn").length
});
