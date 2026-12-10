import { codeMap, LEAVE_SUM_COLUMNS, LEAVE_TOTAL_KEYS, leaveBaseCode } from "@/lib/xuong/leave/codes";
import type {
  LeaveAdjustment,
  LeaveBalance,
  LeaveBalanceInput,
  LeaveCode,
  LeaveHistoryRow,
  LeaveQuota,
  LeaveSumColumn
} from "@/lib/xuong/leave/types";

export type LeaveSums = Readonly<Record<LeaveSumColumn, number>>;

/** Cột tổng một dòng (giống lv_sums): đếm ô theo mã gốc; TOT không cộng RO, BDTT. */
export const leaveRowSums = (cells: readonly string[], codes: readonly LeaveCode[]): LeaveSums => {
  const map = codeMap(codes);
  const sums = Object.fromEntries(LEAVE_SUM_COLUMNS.map((key) => [key, 0])) as Record<LeaveSumColumn, number>;
  for (const cell of cells) {
    const code = map.get(leaveBaseCode(cell) ?? "");
    if (code?.sumCol) sums[code.sumCol] += 1;
  }
  sums.TOT = LEAVE_TOTAL_KEYS.reduce((total, key) => total + sums[key], 0);
  return sums;
};

/** Ngày phép (day) / giờ nghỉ bù (hour) đăng ký trong một dòng (giống lv_quota_used). */
export const leaveQuotaUsed = (
  cells: readonly string[],
  codes: readonly LeaveCode[],
  quota: Exclude<LeaveQuota, "none">
): number => {
  const map = codeMap(codes);
  let used = 0;
  for (const cell of cells) {
    const code = map.get(leaveBaseCode(cell) ?? "");
    if (code && code.quota === quota) used += code.quotaAmount;
  }
  return round1(used);
};

export const round1 = (value: number): number => Math.round(value * 10) / 10;

/**
 * Bảng thông tin phép cho tháng m (giống lv_balance_at, docs/03 mục 2):
 * - còn lại đến hết m-1 = tồn đầu − Σ quỹ dùng ở các bảng ĐÃ DUYỆT [start_month, m) + Σ điều chỉnh [start_month, m)
 * - đăng ký tháng m = quỹ dùng của dòng tháng m (mọi trạng thái)
 * Chưa có quỹ phép năm của tháng m → null.
 */
export const computeLeaveBalance = (input: {
  readonly month: string;
  readonly balance: LeaveBalanceInput | null;
  readonly history: readonly LeaveHistoryRow[];
  readonly adjustments: readonly LeaveAdjustment[];
  readonly currentCells: readonly string[];
  readonly codes: readonly LeaveCode[];
}): LeaveBalance | null => {
  const { balance, codes } = input;
  const monthDate = input.month.length === 7 ? `${input.month}-01` : input.month;
  if (!balance || balance.year !== Number(monthDate.slice(0, 4))) return null;
  const inRange = (month: string): boolean => month >= balance.startMonth && month < monthDate;

  let usedDays = 0;
  let usedHours = 0;
  for (const row of input.history) {
    if (row.status !== "approved" || !inRange(row.month)) continue;
    usedDays += leaveQuotaUsed(row.cells, codes, "day");
    usedHours += leaveQuotaUsed(row.cells, codes, "hour");
  }
  let adjDays = 0;
  let adjHours = 0;
  for (const adjustment of input.adjustments) {
    if (!inRange(adjustment.month)) continue;
    if (adjustment.kind === "leave_days") adjDays += adjustment.delta;
    else adjHours += adjustment.delta;
  }

  return leaveBalanceFromBase(
    {
      phepDuocNghi: round1(balance.phepDuocNghi),
      phepConTruoc: round1(balance.tonPhepDau - usedDays + adjDays),
      gioNbConTruoc: round1(balance.tonGioNbDau - usedHours + adjHours)
    },
    input.currentCells,
    codes
  );
};

/** Phần quỹ phép không đổi khi sửa ô tháng m (server tính, client dùng để tính lại tức thì). */
export interface LeaveBalanceBase {
  readonly phepDuocNghi: number;
  readonly phepConTruoc: number;
  readonly gioNbConTruoc: number;
}

export const leaveBalanceFromBase = (
  base: LeaveBalanceBase,
  currentCells: readonly string[],
  codes: readonly LeaveCode[]
): LeaveBalance => {
  const phepDk = leaveQuotaUsed(currentCells, codes, "day");
  const gioNbDk = leaveQuotaUsed(currentCells, codes, "hour");
  const phepCon = round1(base.phepConTruoc - phepDk);
  return {
    phepDuocNghi: base.phepDuocNghi,
    phepConTruoc: base.phepConTruoc,
    gioNbConTruoc: base.gioNbConTruoc,
    phepDk,
    gioNbDk,
    phepDaNghi: round1(base.phepDuocNghi - phepCon),
    phepCon,
    gioNbCon: round1(base.gioNbConTruoc - gioNbDk)
  };
};
