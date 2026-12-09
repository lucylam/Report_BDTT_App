/**
 * Đọc/ghi báo cáo tuần (wr_*) bằng service role. Chỉ gọi từ API server SAU khi đã có XuongActor
 * và đã kiểm quyền (lib/xuong/weekly/access.ts). Mọi ghi kèm core_audit_log.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { writeXuongAudit } from "@/lib/xuong/audit";
import type { XuongActor } from "@/lib/xuong/types";
import { computeTeamWeek, pctOf, type TeamWeekView } from "@/lib/xuong/weekly/compute";
import { countBlocking, parseWeeklyTabs } from "@/lib/xuong/weekly/parse";
import { WEEKLY_TEAM_IDS, type WeeklyTeamId } from "@/lib/xuong/weekly/template";
import type {
  RawTabs,
  WeeklyData,
  WeeklyIssue,
  WeeklySource,
  WeeklyStatus,
  WeeklyStored
} from "@/lib/xuong/weekly/types";
import { isWeeklyLocked } from "@/lib/xuong/weekly/types";
import type { WeeklyAuditItem, WeeklyHistoryItem, WeeklyReportMeta, WeeklySourceInfo, WeeklyTeamRef } from "@/lib/xuong/weekly/view";
import { lateMinutes, shiftWeek, weekDeadline, weekMonday, type IsoWeek } from "@/lib/xuong/weekly/week";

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
export interface DbReport {
  readonly id: string;
  readonly org_unit_id: string;
  readonly iso_week: string;
  readonly status: WeeklyStatus;
  readonly source: WeeklySource;
  readonly data: WeeklyStored | null;
  readonly snapshot: (WeeklyStored & { readonly frozenAt?: string }) | null;
  readonly error_count: number;
  readonly synced_at: string | null;
  readonly synced_by: string | null;
  readonly sent_at: string | null;
  readonly sent_by: string | null;
  readonly late_minutes: number | null;
  readonly received_at: string | null;
  readonly received_by: string | null;
  readonly returned_at: string | null;
  readonly returned_by: string | null;
  readonly return_reason: string | null;
}

const REPORT_COLUMNS =
  "id, org_unit_id, iso_week, status, source, data, snapshot, error_count, synced_at, synced_by, sent_at, sent_by, late_minutes, received_at, received_by, returned_at, returned_by, return_reason";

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
    weekday: Number.isInteger(weekday) && weekday >= 1 && weekday <= 7 ? weekday : 5,
    time: typeof value?.time === "string" && /^\d{2}:\d{2}$/.test(value.time) ? value.time : "14:00"
  };
};

// ---------- Báo cáo ----------
export const loadReport = async (supabase: SupabaseClient, unitId: string, week: IsoWeek): Promise<DbReport | null> =>
  must<DbReport | null>(
    await supabase.from("wr_reports").select(REPORT_COLUMNS).eq("org_unit_id", unitId).eq("iso_week", week).maybeSingle(),
    null
  );

export const loadReportsForWeek = async (supabase: SupabaseClient, week: IsoWeek): Promise<DbReport[]> =>
  must<DbReport[]>(await supabase.from("wr_reports").select(REPORT_COLUMNS).eq("iso_week", week), []);

/** Báo cáo các tuần trước (tối đa `count` tuần), mới nhất trước. */
export const loadHistoryReports = async (
  supabase: SupabaseClient,
  unitIds: readonly string[],
  week: IsoWeek,
  count = 6
): Promise<DbReport[]> => {
  const from = shiftWeek(week, -count);
  return must<DbReport[]>(
    await supabase
      .from("wr_reports")
      .select(REPORT_COLUMNS)
      .in("org_unit_id", [...unitIds])
      .gte("iso_week", from)
      .lt("iso_week", week)
      .order("iso_week", { ascending: false }),
    []
  );
};

export const loadWeekList = async (supabase: SupabaseClient, unitIds: readonly string[]): Promise<IsoWeek[]> => {
  const rows = must<{ iso_week: string }[]>(
    await supabase.from("wr_reports").select("iso_week").in("org_unit_id", [...unitIds]).order("iso_week", { ascending: false }).limit(200),
    []
  );
  return [...new Set(rows.map((r) => r.iso_week))];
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
    bddkPct: info?.bddkKeHoach ? pctOf(info.bddkThucHien ?? 0, info.bddkKeHoach) : null,
    scdxPct: info?.scdxTong ? pctOf(info.scdxDat ?? 0, info.scdxTong) : null,
    sentAt: report.sent_at,
    lateMinutes: report.late_minutes
  };
};

// ---------- Nhật ký ----------
const ACTION_TEXT: Readonly<Record<string, string>> = {
  dong_bo: "Đồng bộ từ Google Sheet",
  tai_file: "Tải file .xlsx",
  gui: "Đội trưởng gửi Quản đốc",
  nhan: "Quản đốc đã nhận",
  tra_lai: "Quản đốc trả lại"
};

export const loadReportAudit = async (
  supabase: SupabaseClient,
  reportId: string,
  names: Readonly<Record<string, string>>
): Promise<WeeklyAuditItem[]> => {
  const rows = must<{ at: string; actor_id: string | null; action: string; new_value: unknown; reason: string | null }[]>(
    await supabase
      .from("core_audit_log")
      .select("at, actor_id, action, new_value, reason")
      .eq("entity", "wr_reports")
      .eq("entity_id", reportId)
      .order("at", { ascending: false })
      .limit(50),
    []
  );
  return rows.map((row) => {
    const value = (row.new_value ?? {}) as { loi?: number; dong?: number; tre_phut?: number };
    let text = ACTION_TEXT[row.action] ?? row.action;
    if (row.action === "dong_bo" || row.action === "tai_file") text += ` · ${value.dong ?? 0} dòng, ${value.loi ?? 0} lỗi chặn`;
    if (row.action === "gui" && value.tre_phut) text += ` · trễ ${value.tre_phut} phút`;
    if (row.reason) text += `: ${row.reason}`;
    return { at: row.at, actorName: row.actor_id ? names[row.actor_id] ?? row.actor_id : "Hệ thống", text };
  });
};

// ---------- Nguồn Google Sheet ----------
export interface DbSource {
  readonly org_unit_id: string;
  readonly sheet_id: string;
  readonly enabled: boolean;
  readonly last_sync_at: string | null;
  readonly last_status: "ok" | "loi" | null;
  readonly last_errors: readonly WeeklyIssue[] | null;
}

export const loadSources = async (supabase: SupabaseClient): Promise<DbSource[]> =>
  must<DbSource[]>(
    await supabase.from("wr_gsheet_sources").select("org_unit_id, sheet_id, enabled, last_sync_at, last_status, last_errors"),
    []
  );

export const toSourceInfo = (source: DbSource | undefined): WeeklySourceInfo => ({
  configured: Boolean(source?.sheet_id),
  enabled: source?.enabled ?? false,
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
    await supabase.from("wr_gsheet_sources").select("org_unit_id, sheet_id, enabled, last_sync_at, last_status, last_errors").eq("org_unit_id", unitId).maybeSingle(),
    null
  );
  if (!sheetId) {
    if (old) must(await supabase.from("wr_gsheet_sources").delete().eq("org_unit_id", unitId), null);
  } else {
    must(
      await supabase.from("wr_gsheet_sources").upsert(
        { org_unit_id: unitId, sheet_id: sheetId, enabled, updated_by: actor.employeeId, updated_at: new Date().toISOString() },
        { onConflict: "org_unit_id" }
      ),
      null
    );
  }
  const { error } = await writeXuongAudit(supabase, {
    actorId: actor.employeeId,
    entity: "wr_gsheet_sources",
    entityId: unitId,
    action: sheetId ? "cap_nhat_nguon" : "xoa_nguon",
    oldValue: old ? { sheet_id: old.sheet_id, enabled: old.enabled } : null,
    newValue: sheetId ? { sheet_id: sheetId, enabled } : null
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
 * cập nhật wr_month_numbers, ghi nhật ký. Báo cáo tuần đó đã gửi → từ chối (muốn sửa: QĐ trả lại).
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
  const markSource = async (status: "ok" | "loi", errors: readonly WeeklyIssue[]): Promise<void> => {
    if (source !== "gsheet") return;
    must(
      await supabase
        .from("wr_gsheet_sources")
        .update({ last_sync_at: now, last_status: status, last_errors: errors.slice(0, 200) })
        .eq("org_unit_id", unitId),
      null
    );
  };
  if (parsed.fatal || !parsed.data.info.tuan) {
    const message = parsed.fatal ?? "Sheet thiếu tuần báo cáo.";
    await markSource("loi", [{ level: "loi", tab: "0_ThongTin", row: null, col: null, msg: message }]);
    throw new WeeklyUserError(message, 422);
  }
  const week = parsed.data.info.tuan;
  const existing = await loadReport(supabase, unitId, week);
  if (existing && isWeeklyLocked(existing.status)) {
    throw new WeeklyUserError(`Báo cáo ${week} đã gửi nên đã khóa. Muốn sửa: Quản đốc trả lại.`, 409);
  }
  const info = parsed.data.info;
  const blocking = countBlocking(parsed.issues);
  const rowCount = Object.values(parsed.data.sections).reduce((a, rows) => a + rows.length, 0);
  const stored: WeeklyStored = { data: parsed.data, issues: parsed.issues };
  const values = {
    org_unit_id: unitId,
    iso_week: week,
    week_start: weekMonday(week),
    cutoff_date: info.ngayChot,
    bddk_kh: info.bddkKeHoach,
    bddk_th: info.bddkThucHien,
    scdx_total: info.scdxTong,
    scdx_dat: info.scdxDat,
    scdx_chua_dat: info.scdxChuaDat,
    scdx_theo_doi: info.scdxTheoDoi,
    comment: info.nhanXet,
    proposal: info.deXuat,
    proposal_to_xuong: info.deXuatLenXuong,
    source,
    data: stored,
    error_count: blocking,
    synced_at: now,
    synced_by: actor.employeeId,
    updated_at: now
  };
  const saved = must<{ id: string } | null>(
    await supabase.from("wr_reports").upsert(values, { onConflict: "org_unit_id,iso_week" }).select("id").single(),
    null
  );
  if (!saved) throw new WeeklyDbError("Không lưu được báo cáo tuần.");

  const months = parsed.data.year
    .filter((m) => m.keHoach !== null && m.thucHien !== null)
    .map((m) => ({ org_unit_id: unitId, month: `${m.thang}-01`, kh: m.keHoach, th: m.thucHien, updated_at: now }));
  if (months.length) must(await supabase.from("wr_month_numbers").upsert(months, { onConflict: "org_unit_id,month" }), null);

  await markSource(blocking ? "loi" : "ok", parsed.issues.filter((i) => i.level === "loi"));
  const { error } = await writeXuongAudit(supabase, {
    actorId: actor.employeeId,
    entity: "wr_reports",
    entityId: saved.id,
    action: source === "gsheet" ? "dong_bo" : "tai_file",
    newValue: { tuan: week, dong: rowCount, loi: blocking, canh_bao: parsed.issues.length - blocking }
  });
  if (error) throw new WeeklyDbError(error);
  return { week, blocking, warnings: parsed.issues.length - blocking, rows: rowCount };
};

// ---------- Gửi / nhận / trả lại ----------
export const applyWeeklyAction = async (
  supabase: SupabaseClient,
  actor: XuongActor,
  report: DbReport,
  action: "gui" | "nhan" | "tra_lai",
  reason: string,
  deadline: WeeklyDeadlineConfig
): Promise<void> => {
  const now = new Date();
  const at = now.toISOString();
  let patch: Record<string, unknown>;
  let newValue: Record<string, unknown> = { trang_thai: "" };
  if (action === "gui") {
    const late = lateMinutes(now, weekDeadline(report.iso_week, deadline.weekday, deadline.time));
    const stored = report.data;
    if (!stored) throw new WeeklyUserError("Chưa có dữ liệu. Bấm Đồng bộ trước khi gửi.");
    patch = {
      status: "da_gui",
      sent_at: at,
      sent_by: actor.employeeId,
      late_minutes: late,
      snapshot: { ...stored, frozenAt: at },
      return_reason: null,
      updated_at: at
    };
    newValue = { trang_thai: "da_gui", tre_phut: late };
  } else if (action === "nhan") {
    patch = { status: "da_nhan", received_at: at, received_by: actor.employeeId, updated_at: at };
    newValue = { trang_thai: "da_nhan" };
  } else {
    patch = { status: "tra_lai", returned_at: at, returned_by: actor.employeeId, return_reason: reason.trim(), updated_at: at };
    newValue = { trang_thai: "tra_lai" };
  }
  // Ghi có điều kiện trạng thái cũ để hai người bấm cùng lúc không đè nhau.
  const updated = must<{ id: string }[]>(
    await supabase.from("wr_reports").update(patch).eq("id", report.id).eq("status", report.status).select("id"),
    []
  );
  if (!updated.length) throw new WeeklyUserError("Báo cáo vừa được người khác thay đổi. Tải lại trang.", 409);
  const { error } = await writeXuongAudit(supabase, {
    actorId: actor.employeeId,
    entity: "wr_reports",
    entityId: report.id,
    action,
    oldValue: { trang_thai: report.status },
    newValue,
    reason: action === "tra_lai" ? reason : null
  });
  if (error) throw new WeeklyDbError(error);
};
