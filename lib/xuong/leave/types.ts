/** Kế hoạch làm việc / nghỉ phép tháng (docs/cong-quan-ly-xuong/docs/03). */

export type LeaveSumKey =
  | "HC"
  | "VP"
  | "CN"
  | "CĐ"
  | "HTCT"
  | "TĐT"
  | "P"
  | "ĐB"
  | "NBN"
  | "NBNB"
  | "H"
  | "RO"
  | "BDTT";

export type LeaveSumColumn = LeaveSumKey | "TOT";

export type LeaveQuota = "none" | "day" | "hour";

/** Một dòng lv_codes. */
export interface LeaveCode {
  readonly code: string;
  readonly typingKey: string;
  readonly name: string;
  readonly sumCol: LeaveSumKey | null;
  readonly quota: LeaveQuota;
  readonly quotaAmount: number;
  readonly away: boolean;
  readonly legendStyle: string | null;
  readonly sort: number;
  readonly active: boolean;
}

export interface ShiftPattern {
  readonly cycle: readonly string[];
  /** yyyy-mm-dd */
  readonly anchor: string;
  readonly crewOffset: number;
}

export type LeavePlanStatus = "draft" | "pending" | "approved" | "returned";

/** Người trên bảng tháng (đơn vị tại tháng đó). */
export interface LeavePerson {
  readonly id: string;
  readonly fullName: string;
  readonly title: string;
  readonly workMode: "office" | "shift";
  /** Kíp 1..4 (chỉ trực ca). */
  readonly crew: number | null;
}

/** Số dư mở đầu lv_balances (người × năm). */
export interface LeaveBalanceInput {
  readonly year: number;
  readonly phepDuocNghi: number;
  /** yyyy-mm-01 */
  readonly startMonth: string;
  readonly tonPhepDau: number;
  readonly tonGioNbDau: number;
}

export interface LeaveAdjustment {
  /** yyyy-mm-01 */
  readonly month: string;
  readonly kind: "leave_days" | "comp_hours";
  readonly delta: number;
}

/** Dòng của bảng đã duyệt tháng trước (để tính quỹ). */
export interface LeaveHistoryRow {
  /** yyyy-mm-01 */
  readonly month: string;
  readonly status: LeavePlanStatus;
  readonly cells: readonly string[];
}

/** Bảng thông tin phép/giờ nghỉ bù (docs/04 mục 4); null khi chưa có quỹ phép năm. */
export interface LeaveBalance {
  readonly phepDuocNghi: number;
  readonly phepConTruoc: number;
  readonly gioNbConTruoc: number;
  readonly phepDk: number;
  readonly gioNbDk: number;
  readonly phepDaNghi: number;
  readonly phepCon: number;
  readonly gioNbCon: number;
}

export type LeaveIssueLevel = "error" | "warn";

export interface LeaveIssue {
  readonly level: LeaveIssueLevel;
  readonly employeeId: string;
  /** Chỉ số ngày (0-based) để nhảy tới; -1 = không có ô; "note" = ô lý do. */
  readonly day: number | "note";
  readonly message: string;
}
