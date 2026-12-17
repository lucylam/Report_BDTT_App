/** Báo cáo tuần đội · giai đoạn chuyển tiếp (docs/06). */
import type { WeeklySectionKey, WeeklyTeamId } from "@/lib/xuong/weekly/template";
import type { IsoWeek } from "@/lib/xuong/weekly/week";

export type WeeklyStatus = "draft" | "pending" | "approved" | "returned";
export type WeeklySource = "gsheet" | "xlsx" | "web";

/** Tab 0_ThongTin, lưu trong wr_reports.data.info (khóa tiếng Anh, docs/13). */
export interface WeeklyInfo {
  /** Ô `doi` của sheet (mã đội). */
  readonly team: string;
  readonly week: IsoWeek | null;
  /** Ngày chốt số BDĐK (yyyy-mm-dd). */
  readonly cutoffDate: string | null;
  /** BDĐK (bảo dưỡng định kỳ): kế hoạch tháng / thực hiện lũy kế tháng. */
  readonly pmPlanned: number | null;
  readonly pmDone: number | null;
  /** SCĐX (sửa chữa đột xuất) tuần: tổng, đạt, chưa đạt, theo dõi. */
  readonly cmTotal: number | null;
  readonly cmPassed: number | null;
  readonly cmFailed: number | null;
  readonly cmMonitoring: number | null;
  /** Hạng mục chuyển tiếp còn theo dõi, nằm ngoài tổng phát sinh của tuần. */
  readonly cmCarry?: number;
  readonly comment: string;
  readonly proposal: string;
  readonly proposalToWorkshop: boolean;
}

/** Tab 2_LuyKeNam: KH/TH BDĐK theo tháng. */
export interface WeeklyMonthRow {
  /** yyyy-mm */
  readonly month: string;
  readonly planned: number | null;
  readonly done: number | null;
}

/** Một dòng của tab 3–9. Giá trị đã chuẩn hóa: ngày yyyy-mm-dd, tháng yyyy-mm, mã NV 6 số, cờ "x" hoặc "". */
export interface WeeklyRow {
  readonly id: string;
  /** Số hàng trong sheet (1 = hàng tiêu đề) để báo lỗi. */
  readonly row: number;
  readonly v: Readonly<Record<string, string>>;
  /** progress (cột sheet tien_do, 0–100) hoặc % KHMT tự tính; null = trống / thường xuyên. */
  readonly pct: number | null;
  /** Tuần gần nhất Đội/Tổ trưởng bấm xác nhận "Không đổi" trên sổ sống. */
  readonly confirmedWeek?: IsoWeek | null;
}

export type WeeklySections = Readonly<Record<WeeklySectionKey, readonly WeeklyRow[]>>;

/** Cấu hình Tổ chuyên môn BDĐK của từng đội (core_settings key weekly.bddk_groups). */
export interface WeeklyBddkGroupDef {
  readonly code: string;
  readonly name: string;
}

/** Số liệu BDĐK theo từng Tổ chuyên môn trong tuần (tự cộng ra tổng đội). */
export interface WeeklyBddkGroupRow {
  readonly code: string;
  readonly name: string;
  readonly kh: number;
  readonly thTuan: number;
  readonly thThang: number;
  readonly lyDo: string;
  readonly ghiChu: string;
}

/** Tóm tắt nhân sự nghỉ phép tuần tới (tự kéo từ lv_plans / lv_plan_rows). */
export interface WeeklyLeaveSummaryItem {
  readonly employeeId: string;
  readonly fullName: string;
  readonly days: readonly string[];
  readonly summary: string;
}

export interface WeeklyData {
  readonly info: WeeklyInfo;
  readonly year: readonly WeeklyMonthRow[];
  readonly sections: WeeklySections;
  readonly bddkGroups?: readonly WeeklyBddkGroupRow[];
  readonly nextWeekLeaves?: readonly WeeklyLeaveSummaryItem[];
}

export type WeeklyTaskKind =
  | "bddk_ton"
  | "scdx"
  | "phat_sinh"
  | "khac"
  | "khmt"
  | "du_an"
  | "chuyen_nganh"
  | "tuan_toi";

export type WeeklyTaskState = "mo" | "xong" | "huy";

export interface WeeklyTaskRecord {
  readonly id: string;
  readonly orgUnitId: string;
  readonly kind: WeeklyTaskKind;
  readonly title: string;
  readonly detail: Readonly<Record<string, string>>;
  readonly assigneeId: string | null;
  readonly assigneeText: string;
  readonly progress: number;
  readonly statusText: string;
  readonly state: WeeklyTaskState;
  readonly closed: boolean;
  readonly doneAt: string | null;
  readonly reportToXuong: boolean;
  readonly repeatWeekly: boolean;
  readonly lastConfirmedWeek: IsoWeek | null;
  readonly sortOrder: number;
  readonly updatedAt: string;
}

export type PrReportStatus = "nhap" | "cho_qd" | "da_gui";

export interface PrReportRecord {
  readonly id: string;
  readonly week: IsoWeek;
  readonly status: PrReportStatus;
  readonly backlogText: string;
  readonly highlights: string;
  readonly qdComment: string;
  readonly submittedByName: string | null;
  readonly submittedAt: string | null;
  readonly approvedByName: string | null;
  readonly approvedAt: string | null;
  readonly frozen: boolean;
}

export const PR_STATUS_LABELS: Readonly<Record<PrReportStatus, string>> = {
  nhap: "Đang tổng hợp",
  cho_qd: "Chờ Quản đốc duyệt",
  da_gui: "Đã duyệt & chốt"
};

export type WeeklyIssueLevel = "error" | "warn";

export interface WeeklyIssue {
  readonly level: WeeklyIssueLevel;
  readonly tab: string;
  /** Hàng trong sheet (1-based), null = cả tab. */
  readonly row: number | null;
  readonly col: string | null;
  readonly msg: string;
}

export interface WeeklyParseResult {
  readonly data: WeeklyData;
  readonly issues: readonly WeeklyIssue[];
  /** Lỗi khiến không nhận được dữ liệu (sai đội, sai tuần, thiếu tab 0_ThongTin). */
  readonly fatal: string | null;
}

/** Dữ liệu một ô bảng thô: chuỗi, số (ngày dạng số seri của Sheets/Excel), boolean hoặc trống. */
export type RawCell = string | number | boolean | null | undefined;
export type RawTabs = Readonly<Record<string, readonly (readonly RawCell[])[]>>;

/** Bản lưu trong wr_reports.data / snapshot. */
export interface WeeklyStored {
  readonly data: WeeklyData;
  readonly issues: readonly WeeklyIssue[];
}

export interface WeeklyReportRecord {
  readonly id: string;
  readonly unitId: WeeklyTeamId;
  readonly week: IsoWeek;
  readonly status: WeeklyStatus;
  readonly source: WeeklySource;
  readonly stored: WeeklyStored | null;
  readonly sentAt: string | null;
  readonly sentBy: string | null;
  readonly lateMinutes: number | null;
  readonly receivedAt: string | null;
  readonly receivedBy: string | null;
  readonly returnedAt: string | null;
  readonly returnedBy: string | null;
  readonly returnReason: string | null;
  readonly syncedAt: string | null;
  readonly syncedBy: string | null;
}

export const WEEKLY_STATUS_LABELS: Readonly<Record<WeeklyStatus, string>> = {
  draft: "Đang soạn",
  pending: "Đã gửi",
  approved: "Đã gửi · QĐ đã nhận",
  returned: "Bị trả lại"
};

export const isWeeklyLocked = (status: WeeklyStatus): boolean => status === "pending" || status === "approved";
export const isWeeklySent = isWeeklyLocked;
