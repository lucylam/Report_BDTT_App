/** Kiểu dữ liệu API /api/xuong/nghi-phep/* trả về (dùng chung server ↔ giao diện). */
import type { LeaveBalanceBase } from "@/lib/xuong/leave/sums";
import type { LeaveCode, LeavePerson, LeavePlanStatus, ShiftPattern } from "@/lib/xuong/leave/types";

export interface LeaveUnitRef {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
}

export interface LeaveHolidayView {
  readonly day: string;
  readonly name: string;
}

export interface LeavePlanHeader {
  readonly id: string;
  readonly unitId: string;
  readonly month: string;
  readonly status: LeavePlanStatus;
  readonly l1By: string | null;
  readonly l1ByName: string | null;
  readonly l1At: string | null;
  readonly qdBy: string | null;
  readonly qdByName: string | null;
  readonly qdAt: string | null;
  readonly returnedByName: string | null;
  readonly returnedAt: string | null;
  readonly returnReason: string | null;
  /** Nhận xét của Quản đốc khi duyệt (không bắt buộc), lưu ở core_approvals.reason. */
  readonly qdNote?: string | null;
  readonly reopenedByName: string | null;
  readonly reopenedAt: string | null;
  readonly reopenReason: string | null;
  readonly toTrinhNo: string | null;
}

export interface LeaveRowView {
  readonly person: LeavePerson;
  readonly cells: readonly string[];
  /** Giá trị điền sẵn (Delete trả về). */
  readonly defaults: readonly string[];
  readonly note: string;
  readonly confirmedAt: string | null;
  /** Ngày (0-based) đã đổi qua đề nghị đổi. */
  readonly adjustedDays: readonly number[];
  /** null = chưa có quỹ phép năm. */
  readonly balanceBase: LeaveBalanceBase | null;
  readonly canEdit: boolean;
  readonly canRequestChange: boolean;
  readonly updatedAt: string | null;
}

export interface LeaveChangeRequestView {
  readonly id: string;
  readonly planId: string;
  readonly unitId: string;
  readonly unitName: string;
  readonly month: string;
  readonly employeeId: string;
  readonly employeeName: string;
  /** 1-based */
  readonly days: readonly number[];
  readonly oldCodes: readonly string[];
  readonly newCode: string;
  readonly reason: string;
  readonly status: "pending" | "approved" | "rejected";
  readonly createdAt: string;
  readonly decidedByName: string | null;
  readonly decidedAt: string | null;
  readonly decideNote: string | null;
  readonly canDecide: boolean;
}

export interface LeaveAuditView {
  readonly at: string;
  readonly actorName: string;
  readonly text: string;
}

export interface LeavePlanPermissions {
  readonly editUnit: boolean;
  readonly approveL1: boolean;
  readonly approveL2: boolean;
  readonly returnPlan: boolean;
  readonly reopen: boolean;
  readonly exportAnnex: boolean;
  readonly viewAudit: boolean;
  readonly decideChange: boolean;
}

export interface LeavePlanResponse {
  readonly ok: true;
  readonly month: string;
  readonly unit: LeaveUnitRef;
  readonly units: readonly LeaveUnitRef[];
  readonly plan: LeavePlanHeader | null;
  /** Có thể tạo bảng tháng này (trong cửa sổ tháng trước … 2 tháng sau). */
  readonly canCreate: boolean;
  readonly rows: readonly LeaveRowView[];
  readonly codes: readonly LeaveCode[];
  readonly holidays: readonly LeaveHolidayView[];
  readonly shiftPattern: ShiftPattern | null;
  readonly me: { readonly employeeId: string; readonly fullName: string };
  readonly permissions: LeavePlanPermissions;
  readonly changeRequests: readonly LeaveChangeRequestView[];
  readonly audit: readonly LeaveAuditView[];
}

export interface LeaveRowSaved {
  readonly employeeId: string;
  readonly cells: readonly string[];
  readonly note: string;
  readonly confirmedAt: string | null;
  readonly updatedAt: string | null;
}

export interface LeaveApprovalUnitView {
  readonly unit: LeaveUnitRef;
  readonly planId: string | null;
  readonly status: LeavePlanStatus | null;
  readonly confirmed: number;
  readonly total: number;
  readonly errors: number;
  readonly warnings: number;
  readonly l1ByName: string | null;
  readonly l1At: string | null;
  readonly qdByName: string | null;
  readonly qdAt: string | null;
  readonly returnReason: string | null;
  readonly qdNote?: string | null;
}

export interface LeaveApprovalResponse {
  readonly ok: true;
  readonly month: string;
  readonly units: readonly LeaveApprovalUnitView[];
  readonly changeRequests: readonly LeaveChangeRequestView[];
  readonly isManager: boolean;
}

export interface LeaveLookupPerson {
  readonly id: string;
  readonly fullName: string;
  readonly title: string;
  readonly unitId: string;
  readonly unitName: string;
}

export interface LeaveLookupDay {
  readonly day: string;
  readonly code: string;
  readonly codeName: string | null;
  readonly away: boolean;
  readonly adjusted: boolean;
  readonly planStatus: LeavePlanStatus | null;
}

export interface LeaveAdhocView {
  readonly id: string;
  readonly employeeId: string;
  readonly employeeName: string;
  readonly unitName: string;
  readonly day: string;
  readonly note: string | null;
  readonly loggedByName: string | null;
  /** Lần thứ mấy trong tháng của người này. */
  readonly nth: number;
}

export interface LeaveLookupResult {
  readonly ok: true;
  readonly person: LeaveLookupPerson;
  readonly from: string;
  readonly to: string;
  readonly days: readonly LeaveLookupDay[];
  /** 7 ngày quanh ngày đầu (để nhìn nhanh). */
  readonly strip: readonly LeaveLookupDay[];
  readonly note: string;
  readonly phepCon: number | null;
  readonly gioNbCon: number | null;
  readonly canLogAdhoc: boolean;
  readonly adhoc: readonly LeaveAdhocView[];
}

export interface LeaveBalanceRowView {
  readonly employeeId: string;
  readonly fullName: string;
  readonly unitId: string;
  readonly unitName: string;
  readonly year: number;
  readonly phepDuocNghi: number | null;
  readonly startMonth: string | null;
  readonly tonPhepDau: number | null;
  readonly tonGioNbDau: number | null;
  readonly note: string | null;
  /** Còn lại đến hết tháng trước tháng đang xem (tính, không lưu). */
  readonly phepConTruoc: number | null;
  readonly gioNbConTruoc: number | null;
}

export interface LeaveAdjustmentView {
  readonly id: string;
  readonly employeeId: string;
  readonly employeeName: string;
  readonly month: string;
  readonly kind: "leave_days" | "comp_hours";
  readonly delta: number;
  readonly reason: string;
  readonly createdByName: string | null;
  readonly createdAt: string;
}

export interface LeaveConfigResponse {
  readonly ok: true;
  readonly year: number;
  readonly month: string;
  readonly codes: readonly LeaveCode[];
  readonly holidays: readonly LeaveHolidayView[];
  readonly shiftPattern: ShiftPattern | null;
  readonly deadlines: Readonly<Record<string, number>> | null;
  readonly balances: readonly LeaveBalanceRowView[];
  readonly adjustments: readonly LeaveAdjustmentView[];
  readonly canEditBalances: boolean;
  readonly canEditHolidays: boolean;
}
