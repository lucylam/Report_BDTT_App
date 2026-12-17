/**
 * Đọc/ghi báo cáo tuần (wr_*) bằng service role. Chỉ gọi từ API server SAU khi đã có XuongActor
 * và đã kiểm quyền (lib/xuong/weekly/access.ts). Mọi ghi kèm core_audit_log.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { lastApproval, loadApprovals, recordApproval, type ApprovalRecord } from "@/lib/xuong/approvals";
import { writeXuongAudit } from "@/lib/xuong/audit";
import { auditActorLabel, onBehalfOf } from "@/lib/xuong/delegation";
import type { WeeklyAction } from "@/lib/xuong/weekly/access";
import type { XuongActor } from "@/lib/xuong/types";
import { computeTeamWeek, pctOf, type SentWeekNumbers, type TeamWeekView } from "@/lib/xuong/weekly/compute";
import { countBlocking, parseWeeklyTabs } from "@/lib/xuong/weekly/parse";
import { WEEKLY_TEAM_IDS, type WeeklyTeamId } from "@/lib/xuong/weekly/template";
import type {
  RawTabs,
  WeeklyBddkGroupRow,
  WeeklyData,
  WeeklyIssue,
  WeeklyLeaveSummaryItem,
  WeeklySource,
  WeeklyStatus,
  WeeklyStored
} from "@/lib/xuong/weekly/types";
import { isWeeklyLocked } from "@/lib/xuong/weekly/types";
import type { WeeklyAuditItem, WeeklyHistoryItem, WeeklyReportMeta, WeeklySourceInfo, WeeklyTeamRef } from "@/lib/xuong/weekly/view";
import { isoWeekOf, lateMinutes, shiftWeek, WEEKLY_DEADLINE_DEFAULT, weekDeadline, weekMonday, weekMonth, type IsoWeek } from "@/lib/xuong/weekly/week";

export class WeeklyDbError extends Error {}
export class WeeklyUserError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

type Result<T> = { readonly data: T | null; readonly error: { readonly message: string } | null };
const must = <T>(result: Result<T>, fallback: T): T => {
  if (result.error) throw new WeeklyDbError(result.error.message);
  return result.data ?? fallback;
};

export const weeklyErrorResponse = (error: unknown): { readonly status: number; readonly error: string } => {
  if (error instanceof WeeklyUserError) return { status: error.status, error: error.message };
  const message = error instanceof Error ? error.message : String(error);
  if (/wr_(reports|month_numbers|gsheet_sources)/i.test(message) && /does not exist|schema cache|not find/i.test(message)) {
    return { status: 503, error: "Chưa áp dụng migration báo cáo tuần (wr_*) trên Supabase." };
  }
  return { status: 500, error: message };
};

// ---------- Dòng DB ----------
/** Cột của wr_reports. Ai gửi/nhận/trả lại nằm ở core_approvals (docs/13), ghép vào DbReport khi đọc. */
interface DbReportRow {
  readonly id: string;
  readonly org_unit_id: string;
  readonly iso_week: string;
  readonly status: WeeklyStatus;
  readonly source: WeeklySource;
  readonly cutoff_date?: string | null;
  readonly data: WeeklyStored | null;
  readonly snapshot: (WeeklyStored & { readonly frozenAt?: string }) | null;
  readonly bddk_groups?: readonly WeeklyBddkGroupRow[] | null;
  readonly next_week_leaves?: readonly WeeklyLeaveSummaryItem[] | null;
  readonly error_count: number;
  readonly synced_at: string | null;
  readonly synced_by: string | null;
  readonly late_minutes: number | null;
}

export interface DbReport extends DbReportRow {
  readonly sent_at: string | null;
  readonly sent_by: string | null;
  readonly received_at: string | null;
  readonly received_by: string | null;
  readonly returned_at: string | null;
  readonly returned_by: string | null;
  readonly return_reason: string | null;
  /** Nội dung "Cập nhật" gần nhất sau lần gửi cuối (để báo QĐ khi gửi lại). */
  readonly reopen_reason: string | null;
}

const REPORT_COLUMNS =
  "id, org_unit_id, iso_week, status, source, cutoff_date, data, snapshot, bddk_groups, next_week_leaves, error_count, synced_at, synced_by, late_minutes";

/** Ghép bước gửi/nhận/trả lại từ core_approvals (hàm thuần, có test). */
export const withApprovalFields = (row: DbReportRow, records: readonly ApprovalRecord[]): DbReport => {
  const sent = lastApproval(records, "submit");
  const received = lastApproval(records, "approve", { after: sent });
  const returned = lastApproval(records, "return");
  return {
    ...row,
    sent_at: sent?.createdAt ?? null,
    sent_by: sent?.createdBy ?? null,
    received_at: received?.createdAt ?? null,
    received_by: received?.createdBy ?? null,
    returned_at: returned?.createdAt ?? null,
    returned_by: returned?.createdBy ?? null,
    return_reason: row.status === "returned" ? returned?.reason ?? null : null,
    reopen_reason: lastApproval(records, "reopen", { after: sent })?.reason ?? null
  };
};

const attachApprovals = async (supabase: SupabaseClient, rows: readonly DbReportRow[]): Promise<DbReport[]> => {
  if (!rows.length) return [];
  const records = await loadApprovals(supabase, "wr_reports", rows.map((row) => row.id));
  return rows.map((row) => withApprovalFields(row, records.get(row.id) ?? []));
};

/** Bản để hiển thị/tính: đã gửi → snapshot (không đổi khi sheet đổi); chưa gửi → dữ liệu đồng bộ gần nhất. */
export const storedOf = (report: DbReport | null): WeeklyStored | null => {
  if (!report) return null;
  if (isWeeklyLocked(report.status) && report.snapshot) return report.snapshot;
  return report.data ?? report.snapshot ?? null;
};

// ---------- Danh mục chung ----------
export const loadWeeklyTeams = async (supabase: SupabaseClient): Promise<WeeklyTeamRef[]> => {
  const rows = must<{ id: string; name: string; short_name: string }[]>(
    await supabase.from("core_org_units").select("id, name, short_name").in("id", [...WEEKLY_TEAM_IDS]),
    []
  );
  return WEEKLY_TEAM_IDS.map((id) => {
    const row = rows.find((r) => r.id === id);
    return { id, name: row?.name ?? id, shortName: row?.short_name ?? id };
  });
};

export const loadEmployeeNameMap = async (supabase: SupabaseClient): Promise<Record<string, string>> => {
  const rows = must<{ id: string; full_name: string }[]>(await supabase.from("core_employees").select("id, full_name"), []);
  return Object.fromEntries(rows.map((r) => [r.id, r.full_name]));
};

export const loadHolidaySet = async (supabase: SupabaseClient): Promise<Set<string>> => {
  const result = await supabase.from("lv_holidays").select("day");
  // Chưa có bảng lv_holidays (chưa chạy GĐ1) → tính như không có ngày lễ.
  if (result.error) return new Set();
  return new Set(((result.data ?? []) as { day: string }[]).map((r) => r.day));
};

export interface WeeklyDeadlineConfig {
  readonly weekday: number;
  readonly time: string;
}

export const loadDeadlineConfig = async (supabase: SupabaseClient): Promise<WeeklyDeadlineConfig> => {
  const result = await supabase.from("core_settings").select("value").eq("key", "weekly.deadline").maybeSingle();
  const value = (result.data as { value?: { weekday?: number; time?: string } } | null)?.value;
  const weekday = Number(value?.weekday);
  return {
    weekday: Number.isInteger(weekday) && weekday >= 1 && weekday <= 7 ? weekday : WEEKLY_DEADLINE_DEFAULT.weekday,
    time: typeof value?.time === "string" && /^\d{2}:\d{2}$/.test(value.time) ? value.time : WEEKLY_DEADLINE_DEFAULT.time
  };
};

// ---------- Báo cáo ----------
export const loadReport = async (supabase: SupabaseClient, unitId: string, week: IsoWeek): Promise<DbReport | null> => {
  const row = must<DbReportRow | null>(
    await supabase.from("wr_reports").select(REPORT_COLUMNS).eq("org_unit_id", unitId).eq("iso_week", week).maybeSingle(),
    null
  );
  return row ? (await attachApprovals(supabase, [row]))[0] : null;
};

export const loadReportsForWeek = async (supabase: SupabaseClient, week: IsoWeek): Promise<DbReport[]> =>
  attachApprovals(supabase, must<DbReportRow[]>(
    await supabase.from("wr_reports").select(REPORT_COLUMNS)
      .eq("iso_week", week).in("org_unit_id", [...WEEKLY_TEAM_IDS]).in("status", ["pending", "approved"]),
    []
  ));

/** Từ đầu năm báo cáo (tháng của thứ Sáu), cộng thêm các tuần cuối năm trước cho đồ thị 6 tuần. */
export const loadSentWeekNumbers = async (supabase: SupabaseClient, week: IsoWeek): Promise<SentWeekNumbers[]> => {
  const first = isoWeekOf(weekMonth(week).slice(0, 4) + "-01-01");
  const trendStart = shiftWeek(week, -5);
  const result = await supabase.from("wr_reports")
    .select("org_unit_id, iso_week, sent:snapshot->data->info, synced:data->data->info, sent_groups:snapshot->data->bddkGroups, bddk_groups")
    .in("org_unit_id", [...WEEKLY_TEAM_IDS])
    .in("status", ["pending", "approved"])
    .gte("iso_week", first < trendStart ? first : trendStart)
    .lt("iso_week", week);
  interface Row {
    org_unit_id: string;
    iso_week: string;
    sent: SentWeekNumbers["info"] | null;
    synced: SentWeekNumbers["info"] | null;
    sent_groups: WeeklyBddkGroupRow[] | null;
    bddk_groups: WeeklyBddkGroupRow[] | null;
  }
  const rows = must<Row[]>(result as Result<Row[]>, []);
  return rows.flatMap((row) => {
    const info = row.sent ?? row.synced;
    const groups = row.sent_groups ?? row.bddk_groups ?? undefined;
    return info ? [{ unitId: row.org_unit_id, week: row.iso_week, info, groups }] : [];
  });
};

/** Báo cáo các tuần trước (tối đa `count` tuần), mới nhất trước. */
export const loadHistoryReports = async (
  supabase: SupabaseClient,
  unitIds: readonly string[],
  week: IsoWeek,
  count = 6
): Promise<DbReport[]> => {
  const from = shiftWeek(week, -count);
  const rows = must<DbReportRow[]>(
    await supabase
      .from("wr_reports")
      .select(REPORT_COLUMNS)
      .in("org_unit_id", [...unitIds])
      .gte("iso_week", from)
      .lt("iso_week", week)
      .order("iso_week", { ascending: false }),
    []
  );
  return attachApprovals(supabase, rows);
};

export const loadWeekList = async (supabase: SupabaseClient, unitIds: readonly string[]): Promise<IsoWeek[]> => {
  const rows = must<{ iso_week: string }[]>(
    await supabase.from("wr_reports").select("iso_week").in("org_unit_id", [...unitIds]).order("iso_week", { ascending: false }).limit(200),
    []
  );
  return [...new Set(rows.map((r) => r.iso_week))];
};

/** Tuần mà đội đã gửi (pending/approved), mới nhất trước — cho CBCNV chỉ xem bản đã gửi. */
export const loadSentWeekList = async (supabase: SupabaseClient, unitId: string): Promise<IsoWeek[]> => {
  const rows = must<{ iso_week: string }[]>(
    await supabase
      .from("wr_reports")
      .select("iso_week")
      .eq("org_unit_id", unitId)
      .in("status", ["pending", "approved"])
      .order("iso_week", { ascending: false })
      .limit(200),
    []
  );
  return [...new Set(rows.map((r) => r.iso_week as IsoWeek))];
};

/** Bảng KH/TH theo tháng: dữ liệu tính lũy kế năm khi sheet thiếu tháng. */
export const historyInputs = (reports: readonly DbReport[]): { week: IsoWeek; data: WeeklyData }[] =>
  reports.flatMap((r) => {
    const stored = storedOf(r);
    return stored ? [{ week: r.iso_week, data: stored.data }] : [];
  });

export const buildTeamView = (
  week: IsoWeek,
  report: DbReport | null,
  history: readonly DbReport[],
  holidays: ReadonlySet<string>
): TeamWeekView | null => {
  const stored = storedOf(report);
  if (!report || !stored) return null;
  return computeTeamWeek({
    week,
    data: stored.data,
    issues: stored.issues,
    status: report.status,
    history: historyInputs(history.filter((h) => h.org_unit_id === report.org_unit_id)),
    holidays
  });
};

export const toReportMeta = (report: DbReport, names: Readonly<Record<string, string>>): WeeklyReportMeta => {
  const name = (id: string | null): string | null => (id ? names[id] ?? id : null);
  return {
    id: report.id,
    status: report.status,
    source: report.source,
    syncedAt: report.synced_at,
    syncedByName: name(report.synced_by),
    sentAt: report.sent_at,
    sentByName: name(report.sent_by),
    lateMinutes: report.late_minutes,
    receivedAt: report.received_at,
    receivedByName: name(report.received_by),
    returnedAt: report.returned_at,
    returnReason: report.return_reason,
    frozen: isWeeklyLocked(report.status) && Boolean(report.snapshot)
  };
};

export const toHistoryItem = (report: DbReport): WeeklyHistoryItem => {
  const info = storedOf(report)?.data.info;
  return {
    week: report.iso_week,
    status: report.status,
    bddkPct: info?.pmPlanned ? pctOf(info.pmDone ?? 0, info.pmPlanned) : null,
    scdxPct: info?.cmTotal ? pctOf(info.cmPassed ?? 0, info.cmTotal) : null,
    sentAt: report.sent_at,
    lateMinutes: report.late_minutes
  };
};

// ---------- Nhật ký ----------
const ACTION_TEXT: Readonly<Record<string, string>> = {
  sync: "Đồng bộ từ Google Sheet",
  upload: "Tải file .xlsx",
  save_numbers: "Lưu số liệu tuần",
  submit: "Đội trưởng gửi Quản đốc",
  resubmit: "Đội trưởng gửi lại bản cập nhật",
  reopen: "Đội trưởng mở lại để cập nhật",
  seen: "Quản đốc đã xem",
  approve: "Quản đốc đã nhận",
  return: "Quản đốc trả lại"
};

export const loadReportAudit = async (
  supabase: SupabaseClient,
  reportId: string,
  names: Readonly<Record<string, string>>
): Promise<WeeklyAuditItem[]> => {
  const rows = must<{ created_at: string; created_by: string | null; action: string; new_value: unknown; reason: string | null }[]>(
    await supabase
      .from("core_audit_log")
      .select("created_at, created_by, action, new_value, reason")
      .eq("entity", "wr_reports")
      .eq("entity_id", reportId)
      .order("created_at", { ascending: false })
      .limit(50),
    []
  );
  return rows.map((row) => {
    const value = (row.new_value ?? {}) as { errors?: number; rows?: number; lateMinutes?: number };
    let text = ACTION_TEXT[row.action] ?? row.action;
    if (row.action === "sync" || row.action === "upload") text += ` · ${value.rows ?? 0} dòng, ${value.errors ?? 0} lỗi chặn`;
    if (row.action === "submit" && value.lateMinutes) text += ` · trễ ${value.lateMinutes} phút`;
    if (row.reason) text += `: ${row.reason}`;
    const actorName = row.created_by
      ? auditActorLabel(names[row.created_by] ?? row.created_by, row.new_value, (id) => names[id])
      : "Hệ thống";
    return { at: row.created_at, actorName, text };
  });
};

// ---------- Nguồn Google Sheet ----------
export interface DbSource {
  readonly org_unit_id: string;
  readonly sheet_id: string;
  readonly active: boolean;
  readonly last_sync_at: string | null;
  readonly last_status: "ok" | "error" | null;
  readonly last_errors: readonly WeeklyIssue[] | null;
}

export const loadSources = async (supabase: SupabaseClient): Promise<DbSource[]> =>
  must<DbSource[]>(
    await supabase.from("wr_gsheet_sources").select("org_unit_id, sheet_id, active, last_sync_at, last_status, last_errors"),
    []
  );

export const toSourceInfo = (source: DbSource | undefined): WeeklySourceInfo => ({
  configured: Boolean(source?.sheet_id),
  enabled: source?.active ?? false,
  lastSyncAt: source?.last_sync_at ?? null,
  lastStatus: source?.last_status ?? null
});

export const saveSource = async (
  supabase: SupabaseClient,
  actor: XuongActor,
  unitId: WeeklyTeamId,
  sheetId: string | null,
  enabled: boolean
): Promise<void> => {
  const old = must<DbSource | null>(
    await supabase.from("wr_gsheet_sources").select("org_unit_id, sheet_id, active, last_sync_at, last_status, last_errors").eq("org_unit_id", unitId).maybeSingle(),
    null
  );
  if (!sheetId) {
    if (old) must(await supabase.from("wr_gsheet_sources").delete().eq("org_unit_id", unitId), null);
  } else {
    must(
      await supabase.from("wr_gsheet_sources").upsert(
        { org_unit_id: unitId, sheet_id: sheetId, active: enabled, updated_by: actor.employeeId },
        { onConflict: "org_unit_id" }
      ),
      null
    );
  }
  const { error } = await writeXuongAudit(supabase, {
    actorId: actor.employeeId,
    entity: "wr_gsheet_sources",
    entityId: unitId,
    action: sheetId ? "update" : "delete",
    onBehalf: onBehalfOf(actor, unitId),
    oldValue: old ? { sheet_id: old.sheet_id, active: old.active } : null,
    newValue: sheetId ? { sheet_id: sheetId, active: enabled } : null
  });
  if (error) throw new WeeklyDbError(error);
};

// ---------- Đồng bộ ----------
export interface WeeklySyncOutcome {
  readonly week: IsoWeek;
  readonly blocking: number;
  readonly warnings: number;
  readonly rows: number;
}

/**
 * Nhận dữ liệu đã đọc (Google Sheet hoặc .xlsx) cho một đội: kiểm lỗi, ghi wr_reports.data (chưa gửi),
 * cập nhật wr_pm_monthly, ghi nhật ký. Báo cáo tuần đó đã gửi → từ chối (muốn sửa: Đội trưởng bấm Cập nhật).
 */
export const ingestWeeklyTabs = async (
  supabase: SupabaseClient,
  actor: XuongActor,
  unitId: WeeklyTeamId,
  tabs: RawTabs,
  source: Exclude<WeeklySource, "web">
): Promise<WeeklySyncOutcome> => {
  const employees = must<{ id: string }[]>(await supabase.from("core_employees").select("id"), []);
  const parsed = parseWeeklyTabs(tabs, { unitId, employeeIds: new Set(employees.map((e) => e.id)) });
  const now = new Date().toISOString();
  const markSource = async (status: "ok" | "error", errors: readonly WeeklyIssue[]): Promise<void> => {
    if (source !== "gsheet") return;
    must(
      await supabase
        .from("wr_gsheet_sources")
        .update({ last_sync_at: now, last_status: status, last_errors: errors.slice(0, 200) })
        .eq("org_unit_id", unitId),
      null
    );
  };
  if (parsed.fatal || !parsed.data.info.week) {
    const message = parsed.fatal ?? "Sheet thiếu tuần báo cáo.";
    await markSource("error", [{ level: "error", tab: "0_ThongTin", row: null, col: null, msg: message }]);
    throw new WeeklyUserError(message, 422);
  }
  const week = parsed.data.info.week;
  const existing = await loadReport(supabase, unitId, week);
  if (existing && isWeeklyLocked(existing.status)) {
    throw new WeeklyUserError(`Báo cáo ${week} đã gửi nên đã khóa. Bấm Cập nhật để sửa rồi gửi lại.`, 409);
  }
  const info = parsed.data.info;
  const blocking = countBlocking(parsed.issues);
  const rowCount = Object.values(parsed.data.sections).reduce((a, rows) => a + rows.length, 0);
  const stored: WeeklyStored = { data: parsed.data, issues: parsed.issues };
  const values = {
    org_unit_id: unitId,
    iso_week: week,
    week_start: weekMonday(week),
    cutoff_date: info.cutoffDate,
    source,
    data: stored,
    error_count: blocking,
    synced_at: now,
    synced_by: actor.employeeId,
    updated_by: actor.employeeId,
    ...(existing ? {} : { created_by: actor.employeeId, status: "draft" })
  };
  const saved = must<{ id: string } | null>(
    await supabase.from("wr_reports").upsert(values, { onConflict: "org_unit_id,iso_week" }).select("id").single(),
    null
  );
  if (!saved) throw new WeeklyDbError("Không lưu được báo cáo tuần.");

  const months = parsed.data.year
    .filter((m) => m.planned !== null && m.done !== null)
    .map((m) => ({ org_unit_id: unitId, month: `${m.month}-01`, planned: m.planned, done: m.done, updated_by: actor.employeeId }));
  if (months.length) must(await supabase.from("wr_pm_monthly").upsert(months, { onConflict: "org_unit_id,month" }), null);

  await markSource(blocking ? "error" : "ok", parsed.issues.filter((i) => i.level === "error"));
  const { error } = await writeXuongAudit(supabase, {
    actorId: actor.employeeId,
    entity: "wr_reports",
    entityId: saved.id,
    action: source === "gsheet" ? "sync" : "upload",
    onBehalf: onBehalfOf(actor, unitId),
    newValue: { week, rows: rowCount, errors: blocking, warnings: parsed.issues.length - blocking }
  });
  if (error) throw new WeeklyDbError(error);
  return { week, blocking, warnings: parsed.issues.length - blocking, rows: rowCount };
};

// ---------- Gửi / nhận / trả lại ----------
export const applyWeeklyAction = async (
  supabase: SupabaseClient,
  actor: XuongActor,
  report: DbReport,
  action: WeeklyAction,
  reason: string,
  deadline: WeeklyDeadlineConfig,
  overrideStored?: WeeklyStored
): Promise<void> => {
  const now = new Date();
  const at = now.toISOString();
  // "Đã xem": không đổi trạng thái, chỉ ghi bước nhận (core_approvals approve cấp 2) + nhật ký.
  if (action === "seen") {
    const recorded = await recordApproval(supabase, {
      entity: "wr_reports",
      entityId: report.id,
      action: "approve",
      level: 2,
      reason: null,
      actorId: actor.employeeId,
      at
    });
    if (recorded.error) throw new WeeklyDbError(recorded.error);
    const { error } = await writeXuongAudit(supabase, {
      actorId: actor.employeeId,
      entity: "wr_reports",
      entityId: report.id,
      action: "seen",
      oldValue: null,
      newValue: { status: report.status },
      reason: null
    });
    if (error) throw new WeeklyDbError(error);
    return;
  }
  let patch: Record<string, unknown>;
  let newValue: Record<string, unknown>;
  let oldValue: Record<string, unknown> = { status: report.status };
  const resubmit = action === "submit" && Boolean(report.sent_at);
  if (action === "submit") {
    const late = lateMinutes(now, weekDeadline(report.iso_week, deadline.weekday, deadline.time));
    const stored = overrideStored ?? report.data;
    if (!stored) throw new WeeklyUserError("Chưa có dữ liệu. Nhập số liệu hoặc bấm Đồng bộ trước khi gửi.");
    patch = {
      status: "pending",
      // Gửi lại sau khi Cập nhật: giữ số phút trễ của lần gửi đầu.
      late_minutes: resubmit ? report.late_minutes : late,
      data: stored,
      snapshot: { ...stored, frozenAt: at },
      error_count: stored.issues.filter((i) => i.level === "error").length,
      ...(stored.data.nextWeekLeaves ? { next_week_leaves: stored.data.nextWeekLeaves } : {})
    };
    newValue = { status: "pending", lateMinutes: resubmit ? report.late_minutes : late, resubmit };
    const info = stored.data.info;
    if (info.pmPlanned !== null && info.pmDone !== null) {
      await supabase.from("wr_pm_monthly").upsert(
        {
          org_unit_id: report.org_unit_id,
          month: `${weekMonth(report.iso_week)}-01`,
          planned: info.pmPlanned,
          done: info.pmDone,
          updated_by: actor.employeeId
        },
        { onConflict: "org_unit_id,month" }
      );
    }
  } else {
    // Cập nhật sau khi gửi: về bước Cập nhật sổ việc. Bản đã gửi lưu vào nhật ký (lịch sử).
    patch = { status: "draft" };
    newValue = { status: "draft" };
    oldValue = { status: report.status, sentAt: report.sent_at, snapshot: report.snapshot };
  }
  patch.updated_by = actor.employeeId;
  // Ghi có điều kiện trạng thái cũ để hai người bấm cùng lúc không đè nhau.
  const updated = must<{ id: string }[]>(
    await supabase.from("wr_reports").update(patch).eq("id", report.id).eq("status", report.status).select("id"),
    []
  );
  if (!updated.length) throw new WeeklyUserError("Báo cáo vừa được người khác thay đổi. Tải lại trang.", 409);
  const reopenReason = reason.trim() || "Đội trưởng cập nhật sau khi gửi";
  // Bảng chỉ giữ status; ai gửi / mở lại lúc nào ghi core_approvals (docs/13 mục 3).
  const recorded = await recordApproval(supabase, {
    entity: "wr_reports",
    entityId: report.id,
    action,
    level: null,
    reason: action === "reopen" ? reopenReason : null,
    actorId: actor.employeeId,
    at
  });
  if (recorded.error) throw new WeeklyDbError(recorded.error);
  const { error } = await writeXuongAudit(supabase, {
    actorId: actor.employeeId,
    entity: "wr_reports",
    entityId: report.id,
    action: resubmit ? "resubmit" : action,
    onBehalf: onBehalfOf(actor, report.org_unit_id),
    oldValue,
    newValue,
    reason: action === "reopen" ? reopenReason : reason.trim() || null
  });
  if (error) throw new WeeklyDbError(error);
};
