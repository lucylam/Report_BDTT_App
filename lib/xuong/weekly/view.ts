/** Kiểu dữ liệu API báo cáo tuần trả cho giao diện. */
import type { TeamWeekView, XuongWeekView } from "@/lib/xuong/weekly/compute";
import type {
  PrReportRecord,
  WeeklyBddkGroupRow,
  WeeklyData,
  WeeklyIssue,
  WeeklyLeaveSummaryItem,
  WeeklySource,
  WeeklyStatus,
  WeeklyTaskRecord
} from "@/lib/xuong/weekly/types";
import type { IsoWeek } from "@/lib/xuong/weekly/week";

export interface WeeklyTeamRef {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
}

export interface WeeklyReportMeta {
  readonly id: string;
  readonly status: WeeklyStatus;
  readonly source: WeeklySource;
  readonly syncedAt: string | null;
  readonly syncedByName: string | null;
  readonly sentAt: string | null;
  readonly sentByName: string | null;
  readonly lateMinutes: number | null;
  readonly receivedAt: string | null;
  readonly receivedByName: string | null;
  readonly returnedAt: string | null;
  readonly returnReason: string | null;
  /** true = đang xem bản đã chốt khi gửi (snapshot). */
  readonly frozen: boolean;
}

export interface WeeklyHistoryItem {
  readonly week: IsoWeek;
  readonly status: WeeklyStatus;
  readonly bddkPct: number | null;
  readonly scdxPct: number | null;
  readonly sentAt: string | null;
  readonly lateMinutes: number | null;
}

export interface WeeklyAuditItem {
  readonly at: string;
  readonly actorName: string;
  readonly text: string;
}

export interface WeeklySourceInfo {
  readonly configured: boolean;
  readonly enabled: boolean;
  readonly lastSyncAt: string | null;
  readonly lastStatus: "ok" | "error" | null;
}

export interface WeeklyMemberRef {
  readonly id: string;
  readonly fullName: string;
  readonly title: string;
}

export interface WeeklyPermissions {
  readonly sync: boolean;
  readonly editBook: boolean;
  readonly send: boolean;
  readonly receive: boolean;
  readonly viewXuong: boolean;
  readonly composeXuong: boolean;
  readonly approveXuong: boolean;
  readonly editSources: boolean;
}

export interface WeeklyTeamResponse {
  readonly ok: true;
  readonly teams: readonly WeeklyTeamRef[];
  readonly unitId: string;
  readonly week: IsoWeek;
  readonly currentWeek: IsoWeek;
  readonly weeks: readonly IsoWeek[];
  readonly deadline: string;
  readonly permissions: WeeklyPermissions;
  readonly specialtyTitle: string;
  readonly report: WeeklyReportMeta | null;
  readonly data: WeeklyData | null;
  readonly issues: readonly WeeklyIssue[];
  readonly view: TeamWeekView | null;
  readonly history: readonly WeeklyHistoryItem[];
  readonly audit: readonly WeeklyAuditItem[];
  readonly source: WeeklySourceInfo;
  /** Mã NV → họ tên (để hiện người phụ trách). */
  readonly names: Readonly<Record<string, string>>;
  /** Sổ công việc sống (Hướng 1). */
  readonly bddkGroups?: readonly WeeklyBddkGroupRow[];
  readonly tasks?: readonly WeeklyTaskRecord[];
  readonly nextWeekLeaves?: readonly WeeklyLeaveSummaryItem[];
  readonly members?: readonly WeeklyMemberRef[];
}

export interface XuongTeamCard {
  readonly unitId: string;
  readonly name: string;
  readonly status: WeeklyStatus | null;
  readonly sentAt: string | null;
  readonly lateMinutes: number | null;
  readonly bddkPct: number | null;
  readonly paceLabel: string | null;
  readonly paceTone: string | null;
  readonly scdxPct: number | null;
  readonly notOk: number;
  readonly backlog: number;
  readonly cutoff: string | null;
}

export interface WeeklyXuongResponse {
  readonly ok: true;
  readonly week: IsoWeek;
  readonly currentWeek: IsoWeek;
  readonly weeks: readonly IsoWeek[];
  readonly permissions: WeeklyPermissions;
  readonly teams: readonly XuongTeamCard[];
  readonly view: XuongWeekView;
  readonly prReport?: PrReportRecord | null;
  readonly names: Readonly<Record<string, string>>;
}

export interface WeeklySourceRow {
  readonly unitId: string;
  readonly unitName: string;
  readonly sheetId: string | null;
  readonly enabled: boolean;
  readonly lastSyncAt: string | null;
  readonly lastStatus: "ok" | "error" | null;
  readonly lastErrorCount: number;
}

export interface WeeklySourcesResponse {
  readonly ok: true;
  readonly canEdit: boolean;
  readonly serviceAccountEmail: string | null;
  readonly sources: readonly WeeklySourceRow[];
}

export interface WeeklySyncResponse {
  readonly ok: true;
  readonly week: IsoWeek;
  readonly blocking: number;
  readonly warnings: number;
  readonly rows: number;
  readonly message: string;
}

export interface WeeklyLedgerResponse {
  readonly ok: true;
  readonly unitId: string;
  readonly year: number;
  readonly items: readonly WeeklyTaskRecord[];
}
