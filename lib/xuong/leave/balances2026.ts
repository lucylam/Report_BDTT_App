/**
 * Quỹ phép năm 2026 THẬT của 55 CBCNV (bảng anh Vinh gửi 17/12/2026), mốc bắt đầu dùng web 12/2026.
 * opening = còn lại đến hết tháng 11/2026; số "còn lại" sau đó do code tính (không lưu).
 * Nguồn SQL tương ứng: docs/cong-quan-ly-xuong/supabase/seed/03_quy_phep_2026.sql (test kiểm hai nơi khớp nhau).
 */
export interface LeaveBalanceSeed {
  readonly unitId: string;
  readonly employeeId: string;
  readonly entitledDays: number;
  readonly openingDays: number;
  readonly openingCompHours: number;
  readonly note: string | null;
}

export const BALANCE_SEED_YEAR = 2026;
export const BALANCE_SEED_START_MONTH = "2026-12-01";

export const LEAVE_BALANCES_2026: readonly LeaveBalanceSeed[] = [
  { unitId: "tbch", employeeId: "000126", entitledDays: 33.5, openingDays: 22, openingCompHours: 12, note: null },
  { unitId: "tbch", employeeId: "000333", entitledDays: 31.5, openingDays: 21.5, openingCompHours: 8, note: null },
  { unitId: "tbch", employeeId: "000246", entitledDays: 27, openingDays: 12, openingCompHours: 3, note: null },
  { unitId: "tbch", employeeId: "000172", entitledDays: 35.5, openingDays: 13.5, openingCompHours: 8, note: null },
  { unitId: "tbch", employeeId: "000247", entitledDays: 39, openingDays: 14, openingCompHours: 0.5, note: null },
  { unitId: "tbch", employeeId: "001038", entitledDays: 36.5, openingDays: 28.5, openingCompHours: 265, note: null },
  { unitId: "tbch", employeeId: "000331", entitledDays: 30.5, openingDays: 8.5, openingCompHours: 7.5, note: null },
  { unitId: "tbch", employeeId: "000469", entitledDays: 30.5, openingDays: 9.5, openingCompHours: 15, note: null },
  { unitId: "tbch", employeeId: "000466", entitledDays: 30, openingDays: 13.5, openingCompHours: 2.5, note: null },
  { unitId: "tbch", employeeId: "001270", entitledDays: 24.5, openingDays: 11.5, openingCompHours: 32, note: null },
  { unitId: "tbch", employeeId: "001088", entitledDays: 25, openingDays: 10, openingCompHours: 2.5, note: null },
  { unitId: "tbch", employeeId: "000465", entitledDays: 38.5, openingDays: 7, openingCompHours: 10.5, note: null },
  { unitId: "tbch", employeeId: "001416", entitledDays: 24, openingDays: 9, openingCompHours: 1, note: null },
  { unitId: "tbch", employeeId: "001422", entitledDays: 21.5, openingDays: 0.5, openingCompHours: 0, note: null },
  { unitId: "tbhtdk", employeeId: "000125", entitledDays: 35.5, openingDays: 22, openingCompHours: 0, note: null },
  { unitId: "tbhtdk", employeeId: "000128", entitledDays: 41, openingDays: 26.5, openingCompHours: 0, note: null },
  { unitId: "tbhtdk", employeeId: "001124", entitledDays: 54, openingDays: 36, openingCompHours: 0, note: null },
  { unitId: "tbhtdk", employeeId: "001262", entitledDays: 40.5, openingDays: 32, openingCompHours: 0, note: null },
  { unitId: "tbhtdk", employeeId: "001207", entitledDays: 20.5, openingDays: 3.5, openingCompHours: 0, note: null },
  { unitId: "tbhtdk", employeeId: "000470", entitledDays: 24, openingDays: 0.5, openingCompHours: 0, note: null },
  { unitId: "tbhtdk", employeeId: "001298", entitledDays: 27.5, openingDays: 11.5, openingCompHours: 0, note: null },
  { unitId: "tbhtdk", employeeId: "000330", entitledDays: 30.5, openingDays: 9, openingCompHours: 0, note: null },
  { unitId: "tbhtdk", employeeId: "001373", entitledDays: 29.5, openingDays: 8.5, openingCompHours: 0, note: null },
  { unitId: "tbhtdk", employeeId: "001304", entitledDays: 29.5, openingDays: 10.5, openingCompHours: 0, note: null },
  { unitId: "nvx", employeeId: "000101", entitledDays: 34.5, openingDays: 19.5, openingCompHours: 0, note: null },
  { unitId: "nvx", employeeId: "000326", entitledDays: 28, openingDays: 11, openingCompHours: 0, note: null },
  { unitId: "nvx", employeeId: "000685", entitledDays: 22, openingDays: 4, openingCompHours: 1, note: null },
  { unitId: "nvx", employeeId: "001496", entitledDays: 14, openingDays: 6, openingCompHours: 0, note: null },
  { unitId: "nvx", employeeId: "001506", entitledDays: 14, openingDays: 8, openingCompHours: 0, note: null },
  { unitId: "tbdl", employeeId: "000332", entitledDays: 33.5, openingDays: 20, openingCompHours: 1.5, note: "Bảng TBĐL: còn lại 16 + nghỉ T12 4 (tạm hiểu còn lại đã trừ T12)" },
  { unitId: "tbdl", employeeId: "000334", entitledDays: 38, openingDays: 21, openingCompHours: 11.5, note: "Bảng TBĐL: còn lại 17 + nghỉ T12 4 (tạm hiểu còn lại đã trừ T12)" },
  { unitId: "tbdl", employeeId: "000248", entitledDays: 35.5, openingDays: 23.5, openingCompHours: 4, note: "Bảng TBĐL: còn lại 19.5 + nghỉ T12 4 (tạm hiểu còn lại đã trừ T12)" },
  { unitId: "tbdl", employeeId: "000350", entitledDays: 27.5, openingDays: 6.5, openingCompHours: 6.5, note: "Bảng TBĐL: còn lại 5.5 + nghỉ T12 1 (tạm hiểu còn lại đã trừ T12)" },
  { unitId: "tbdl", employeeId: "000329", entitledDays: 29, openingDays: 11, openingCompHours: 0, note: "Bảng TBĐL: còn lại 9 + nghỉ T12 2 (tạm hiểu còn lại đã trừ T12)" },
  { unitId: "tbdl", employeeId: "001261", entitledDays: 22.5, openingDays: 5.5, openingCompHours: 7, note: "Bảng TBĐL: còn lại 5.5 + nghỉ T12 0 (tạm hiểu còn lại đã trừ T12)" },
  { unitId: "tbdl", employeeId: "001160", entitledDays: 22, openingDays: 8.5, openingCompHours: 2.5, note: "Bảng TBĐL: còn lại 5.5 + nghỉ T12 3 (tạm hiểu còn lại đã trừ T12)" },
  { unitId: "tbdl", employeeId: "000682", entitledDays: 28, openingDays: 12.5, openingCompHours: 2, note: "Bảng TBĐL: còn lại 11.5 + nghỉ T12 1 (tạm hiểu còn lại đã trừ T12)" },
  { unitId: "tbdl", employeeId: "001068", entitledDays: 23.5, openingDays: 5, openingCompHours: 1.5, note: "Bảng TBĐL: còn lại 4 + nghỉ T12 1 (tạm hiểu còn lại đã trừ T12)" },
  { unitId: "tbdl", employeeId: "001382", entitledDays: 26.5, openingDays: 13, openingCompHours: 0, note: "Bảng TBĐL: còn lại 12 + nghỉ T12 1 (tạm hiểu còn lại đã trừ T12)" },
  { unitId: "tbdl", employeeId: "000881", entitledDays: 32, openingDays: 17, openingCompHours: 14.5, note: "Bảng TBĐL: còn lại 13 + nghỉ T12 4 (tạm hiểu còn lại đã trừ T12)" },
  { unitId: "tbdl", employeeId: "001260", entitledDays: 29.5, openingDays: 10.5, openingCompHours: 25, note: "Bảng TBĐL: còn lại 10.5 + nghỉ T12 0 (tạm hiểu còn lại đã trừ T12)" },
  { unitId: "tructa", employeeId: "000099", entitledDays: 27.5, openingDays: 14, openingCompHours: 84, note: "Giờ nghỉ bù = NBNB 0 + off ca 84" },
  { unitId: "tructa", employeeId: "000467", entitledDays: 30.5, openingDays: 15.5, openingCompHours: 184.5, note: "Giờ nghỉ bù = NBNB 16.5 + off ca 168" },
  { unitId: "tructa", employeeId: "000327", entitledDays: 34, openingDays: 10, openingCompHours: 69, note: "Giờ nghỉ bù = NBNB 21 + off ca 48" },
  { unitId: "tructa", employeeId: "000935", entitledDays: 23.5, openingDays: 2.5, openingCompHours: 36.5, note: "Giờ nghỉ bù = NBNB 12.5 + off ca 24" },
  { unitId: "tructa", employeeId: "000100", entitledDays: 39, openingDays: 26.5, openingCompHours: 72, note: "Giờ nghỉ bù = NBNB 0 + off ca 72" },
  { unitId: "tructa", employeeId: "000328", entitledDays: 34.5, openingDays: 25, openingCompHours: 66.5, note: "Giờ nghỉ bù = NBNB 18.5 + off ca 48" },
  { unitId: "tructa", employeeId: "001083", entitledDays: 29.5, openingDays: 2.5, openingCompHours: 96.5, note: "Giờ nghỉ bù = NBNB 8.5 + off ca 88" },
  { unitId: "tructa", employeeId: "000097", entitledDays: 34.5, openingDays: 9, openingCompHours: 0, note: "Giờ nghỉ bù = NBNB 0 + off ca 0" },
  { unitId: "tructa", employeeId: "000472", entitledDays: 38.5, openingDays: 23.5, openingCompHours: 36, note: "Giờ nghỉ bù = NBNB 0 + off ca 36" },
  { unitId: "tructa", employeeId: "000952", entitledDays: 23, openingDays: 6.5, openingCompHours: 108, note: "Giờ nghỉ bù = NBNB 0 + off ca 108" },
  { unitId: "tructa", employeeId: "000103", entitledDays: 40.5, openingDays: 30, openingCompHours: 118, note: "Giờ nghỉ bù = NBNB 30 + off ca 88" },
  { unitId: "tructa", employeeId: "000471", entitledDays: 28.5, openingDays: 12, openingCompHours: 12, note: "Giờ nghỉ bù = NBNB 0 + off ca 12" },
  { unitId: "tructa", employeeId: "001303", entitledDays: 24.5, openingDays: 6.5, openingCompHours: 36, note: "Giờ nghỉ bù = NBNB 0 + off ca 36" },
  { unitId: "tructa", employeeId: "000473", entitledDays: 31.5, openingDays: 13.5, openingCompHours: 26, note: "Giờ nghỉ bù = NBNB 14 + off ca 12" }
];
