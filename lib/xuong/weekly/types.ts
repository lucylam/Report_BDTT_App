/** Báo cáo tuần đội · giai đoạn chuyển tiếp (docs/06). */
import type { WeeklySectionKey, WeeklyTeamId } from "@/lib/xuong/weekly/template";
import type { IsoWeek } from "@/lib/xuong/weekly/week";

export type WeeklyStatus = "nhap" | "da_gui" | "da_nhan" | "tra_lai";
export type WeeklySource = "gsheet" | "xlsx" | "web";

export interface WeeklyInfo {
  readonly doi: string;
  readonly tuan: IsoWeek | null;
  readonly ngayChot: string | null;
  readonly bddkKeHoach: number | null;
  readonly bddkThucHien: number | null;
  readonly scdxTong: number | null;
  readonly scdxDat: number | null;
  readonly scdxChuaDat: number | null;
  readonly scdxTheoDoi: number | null;
  readonly nhanXet: string;
  readonly deXuat: string;
  readonly deXuatLenXuong: boolean;
}

export interface WeeklyMonthRow {
  /** yyyy-mm */
  readonly thang: string;
  readonly keHoach: number | null;
  readonly thucHien: number | null;
}

/** Một dòng của tab 3–9. Giá trị đã chuẩn hóa: ngày yyyy-mm-dd, tháng yyyy-mm, mã NV 6 số, cờ "x" hoặc "". */
export interface WeeklyRow {
  readonly id: string;
  /** Số hàng trong sheet (1 = hàng tiêu đề) để báo lỗi. */
  readonly row: number;
  readonly v: Readonly<Record<string, string>>;
  /** tien_do (0–100) hoặc % KHMT tự tính; null = trống / thường xuyên. */
  readonly pct: number | null;
}

export type WeeklySections = Readonly<Record<WeeklySectionKey, readonly WeeklyRow[]>>;

export interface WeeklyData {
  readonly info: WeeklyInfo;
  readonly year: readonly WeeklyMonthRow[];
  readonly sections: WeeklySections;
}

export type WeeklyIssueLevel = "loi" | "canh_bao";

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
  nhap: "Đang soạn",
  da_gui: "Đã gửi · chờ QĐ",
  da_nhan: "QĐ đã nhận",
  tra_lai: "Bị trả lại"
};

export const isWeeklyLocked = (status: WeeklyStatus): boolean => status === "da_gui" || status === "da_nhan";
export const isWeeklySent = isWeeklyLocked;
