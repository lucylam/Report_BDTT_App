/**
 * Đọc/ghi Sổ công việc sống (cv_tasks, cv_task_updates) và số liệu tuần (wr_reports, wr_pm_monthly) trên Supabase.
 * Chỉ gọi từ server API SAU khi đã kiểm quyền bằng lib/xuong/weekly/access.ts.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { writeXuongAudit } from "@/lib/xuong/audit";
import { onBehalfOf } from "@/lib/xuong/delegation";
import type { XuongActor } from "@/lib/xuong/types";
import { loadNextWeekLeaves } from "@/lib/xuong/weekly/leaves";
import { WeeklyDbError, WeeklyUserError, type DbReport } from "@/lib/xuong/weekly/server";
import {
  buildWeeklyDataFromBook,
  DEFAULT_BDDK_GROUPS,
  deriveTaskTitle,
  mergeBddkGroups,
  sumBddkGroups
} from "@/lib/xuong/weekly/tasks";
import type { WeeklyTeamId } from "@/lib/xuong/weekly/template";
import type {
  WeeklyBddkGroupDef,
  WeeklyBddkGroupRow,
  WeeklyData,
  WeeklyInfo,
  WeeklyIssue,
  WeeklyLeaveSummaryItem,
  WeeklyMonthRow,
  WeeklyStored,
  WeeklyTaskKind,
  WeeklyTaskRecord,
  WeeklyTaskState
} from "@/lib/xuong/weekly/types";
import { isWeeklyLocked } from "@/lib/xuong/weekly/types";
import type { WeeklyMemberRef } from "@/lib/xuong/weekly/view";
import { weekFriday, weekMonday, weekMonth, type IsoWeek } from "@/lib/xuong/weekly/week";

type Result<T> = { readonly data: T | null; readonly error: { readonly message: string } | null };
const must = <T>(result: Result<T>, fallback: T): T => {
  if (result.error) throw new WeeklyDbError(result.error.message);
  return result.data ?? fallback;
};

interface DbTaskRow {
  readonly id: string;
  readonly org_unit_id: string;
  readonly kind: WeeklyTaskKind;
  readonly title: string;
  readonly detail: Record<string, string> | null;
  readonly assignee_id: string | null;
  readonly assignee_text: string | null;
  readonly progress: number;
  readonly status_text: string | null;
  readonly state: WeeklyTaskState;
  readonly closed: boolean;
  readonly done_at: string | null;
  readonly report_to_xuong: boolean;
  readonly repeat_weekly: boolean;
  readonly last_confirmed_week: IsoWeek | null;
  readonly sort_order: number;
  readonly updated_at: string;
}

const TASK_COLS =
  "id, org_unit_id, kind, title, detail, assignee_id, assignee_text, progress, status_text, state, closed, done_at, report_to_xuong, repeat_weekly, last_confirmed_week, sort_order, updated_at";

const mapTask = (r: DbTaskRow): WeeklyTaskRecord => ({
  id: r.id,
  orgUnitId: r.org_unit_id,
  kind: r.kind,
  title: r.title,
  detail: r.detail ?? {},
  assigneeId: r.assignee_id,
  assigneeText: r.assignee_text ?? "",
  progress: r.progress ?? 0,
  statusText: r.status_text ?? "",
  state: r.state,
  closed: Boolean(r.closed),
  doneAt: r.done_at,
  reportToXuong: Boolean(r.report_to_xuong),
  repeatWeekly: Boolean(r.repeat_weekly),
  lastConfirmedWeek: r.last_confirmed_week,
  sortOrder: r.sort_order ?? 0,
  updatedAt: r.updated_at
});

const isMissingBookSchema = (msg: string): boolean =>
  /cv_(tasks|task_updates)/i.test(msg) && /does not exist|schema cache|not find/i.test(msg);

export const loadBddkGroupDefs = async (supabase: SupabaseClient, unitId: string): Promise<readonly WeeklyBddkGroupDef[]> => {
  const res = await supabase.from("core_settings").select("value").eq("key", "weekly.bddk_groups").maybeSingle();
  const map = (res.data as { value?: Record<string, WeeklyBddkGroupDef[]> } | null)?.value;
  const list = map?.[unitId];
  if (Array.isArray(list) && list.length) return list;
  return DEFAULT_BDDK_GROUPS[unitId] ?? [];
};

export const loadUnitMembers = async (supabase: SupabaseClient, unitId: string): Promise<WeeklyMemberRef[]> => {
  const res = await supabase
    .from("core_employee_assignments")
    .select("employee_id, core_employees!core_employee_assignments_employee_id_fkey(id, full_name, title)")
    .eq("org_unit_id", unitId)
    .is("valid_to", null);
  if (res.error) return [];
  const rows = (res.data ?? []) as unknown as { core_employees: { id: string; full_name: string; title: string } | null }[];
  return rows
    .map((r) => r.core_employees)
    .filter((e): e is { id: string; full_name: string; title: string } => Boolean(e))
    .map((e) => ({ id: e.id, fullName: e.full_name, title: e.title }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName, "vi"));
};

export const loadMonthNumbers = async (supabase: SupabaseClient, unitId: string, year: string): Promise<WeeklyMonthRow[]> => {
  const rows = must<{ month: string; planned: number; done: number }[]>(
    await supabase
      .from("wr_pm_monthly")
      .select("month, planned, done")
      .eq("org_unit_id", unitId)
      .gte("month", `${year}-01-01`)
      .lte("month", `${year}-12-31`)
      .order("month"),
    []
  );
  return rows.map((r) => ({ month: r.month.slice(0, 7), planned: r.planned, done: r.done }));
};

export const loadLiveTasks = async (supabase: SupabaseClient, unitId: string): Promise<WeeklyTaskRecord[]> => {
  const res = await supabase
    .from("cv_tasks")
    .select(TASK_COLS)
    .eq("org_unit_id", unitId)
    .neq("state", "huy")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (res.error) {
    if (isMissingBookSchema(res.error.message)) return [];
    throw new WeeklyDbError(res.error.message);
  }
  return ((res.data ?? []) as DbTaskRow[]).map(mapTask);
};

export const loadHistoryLedger = async (
  supabase: SupabaseClient,
  unitId: string,
  options: { readonly year: number; readonly kind?: WeeklyTaskKind | null; readonly q?: string | null }
): Promise<WeeklyTaskRecord[]> => {
  let query = supabase
    .from("cv_tasks")
    .select(TASK_COLS)
    .eq("org_unit_id", unitId)
    .eq("state", "xong")
    .gte("done_at", `${options.year}-01-01T00:00:00Z`)
    .lte("done_at", `${options.year}-12-31T23:59:59Z`)
    .order("done_at", { ascending: false })
    .limit(500);
  if (options.kind) query = query.eq("kind", options.kind);
  const res = await query;
  if (res.error) {
    if (isMissingBookSchema(res.error.message)) return [];
    throw new WeeklyDbError(res.error.message);
  }
  const items = ((res.data ?? []) as DbTaskRow[]).map(mapTask);
  const q = (options.q ?? "").trim().toLowerCase();
  if (!q) return items;
  return items.filter((item) => {
    const hay = [item.title, item.statusText, item.assigneeText, ...Object.values(item.detail)].join(" ").toLowerCase();
    return hay.includes(q);
  });
};

/** Dựng WeeklyData sống cho tuần chưa khóa từ cv_tasks + wr_reports + wr_pm_monthly + lv_*. */
export const compileLiveBookForWeek = async (params: {
  readonly supabase: SupabaseClient;
  readonly unitId: WeeklyTeamId;
  readonly week: IsoWeek;
  readonly report: DbReport | null;
  readonly prevReport: DbReport | null;
}): Promise<{
  readonly data: WeeklyData;
  readonly issues: readonly WeeklyIssue[];
  readonly tasks: readonly WeeklyTaskRecord[];
  readonly bddkGroups: readonly WeeklyBddkGroupRow[];
  readonly nextWeekLeaves: readonly WeeklyLeaveSummaryItem[];
}> => {
  const { supabase, unitId, week, report, prevReport } = params;
  const year = weekMonth(week).slice(0, 4);
  const [groupDefs, tasks, months, nextWeekLeaves] = await Promise.all([
    loadBddkGroupDefs(supabase, unitId),
    loadLiveTasks(supabase, unitId),
    loadMonthNumbers(supabase, unitId, year),
    loadNextWeekLeaves(supabase, unitId, week)
  ]);

  // Nếu tuần này chưa có bddk_groups nhưng tuần trước cùng tháng có → kế thừa KH & TH lũy kế tuần trước.
  const sameMonthPrev =
    prevReport && weekMonth(prevReport.iso_week) === weekMonth(week) && Array.isArray(prevReport.bddk_groups)
      ? prevReport.bddk_groups.map((g) => ({ ...g, thTuan: 0 }))
      : null;
  const rawGroups = Array.isArray(report?.bddk_groups) ? report.bddk_groups : sameMonthPrev;
  const bddkGroups = mergeBddkGroups(groupDefs, rawGroups);
  const sums = sumBddkGroups(bddkGroups);
  const hasGroupNumbers = bddkGroups.some((g) => g.kh > 0 || g.thThang > 0);
  const savedInfo = report?.data?.data?.info;

  const info: WeeklyInfo = {
    team: unitId,
    week,
    cutoffDate: report?.cutoff_date ?? savedInfo?.cutoffDate ?? weekFriday(week),
    pmPlanned: hasGroupNumbers ? sums.kh : (savedInfo?.pmPlanned ?? null),
    pmDone: hasGroupNumbers ? sums.th : (savedInfo?.pmDone ?? null),
    cmTotal: savedInfo?.cmTotal ?? null,
    cmPassed: savedInfo?.cmPassed ?? null,
    cmFailed: savedInfo?.cmFailed ?? null,
    cmMonitoring: savedInfo?.cmMonitoring ?? null,
    cmCarry: savedInfo?.cmCarry ?? 0,
    comment: savedInfo?.comment ?? "",
    proposal: savedInfo?.proposal ?? "",
    proposalToWorkshop: Boolean(savedInfo?.proposalToWorkshop)
  };

  const built = buildWeeklyDataFromBook({
    info,
    bddkGroups,
    year: months,
    tasks,
    prevSentAt: prevReport?.sent_at ?? null,
    nextWeekLeaves
  });
  return { ...built, tasks, bddkGroups, nextWeekLeaves };
};

export interface SaveNumbersPayload {
  readonly cutoffDate: string | null;
  readonly bddkGroups: readonly WeeklyBddkGroupRow[];
  readonly cmTotal: number | null;
  readonly cmPassed: number | null;
  readonly cmFailed: number | null;
  readonly cmMonitoring: number | null;
  readonly cmCarry?: number;
  readonly comment: string;
  readonly proposal: string;
  readonly proposalToWorkshop: boolean;
  readonly monthUpdates?: readonly { readonly month: string; readonly planned: number; readonly done: number }[];
}

export const saveWeeklyNumbers = async (
  supabase: SupabaseClient,
  actor: XuongActor,
  unitId: WeeklyTeamId,
  week: IsoWeek,
  payload: SaveNumbersPayload
): Promise<{ readonly reportId: string }> => {
  const existing = must<{ id: string; status: DbReport["status"]; data: WeeklyStored | null } | null>(
    await supabase.from("wr_reports").select("id, status, data").eq("org_unit_id", unitId).eq("iso_week", week).maybeSingle(),
    null
  );
  if (existing && isWeeklyLocked(existing.status)) {
    throw new WeeklyUserError("Báo cáo tuần này đã gửi nên đã khóa. Bấm Cập nhật để sửa rồi gửi lại.", 409);
  }
  const defs = await loadBddkGroupDefs(supabase, unitId);
  const groups = mergeBddkGroups(defs, payload.bddkGroups);
  const sums = sumBddkGroups(groups);
  const hasGroups = groups.some((g) => g.kh > 0 || g.thThang > 0);
  const cutoffDate = payload.cutoffDate || weekFriday(week);
  const info: WeeklyInfo = {
    team: unitId,
    week,
    cutoffDate,
    pmPlanned: hasGroups ? sums.kh : null,
    pmDone: hasGroups ? sums.th : null,
    cmTotal: payload.cmTotal,
    cmPassed: payload.cmPassed,
    cmFailed: payload.cmFailed,
    cmMonitoring: payload.cmMonitoring,
    cmCarry: payload.cmCarry ?? existing?.data?.data.info.cmCarry ?? 0,
    comment: payload.comment,
    proposal: payload.proposal,
    proposalToWorkshop: payload.proposalToWorkshop
  };

  const [tasks, months, nextWeekLeaves] = await Promise.all([
    loadLiveTasks(supabase, unitId),
    loadMonthNumbers(supabase, unitId, weekMonth(week).slice(0, 4)),
    loadNextWeekLeaves(supabase, unitId, week)
  ]);
  const compiled = buildWeeklyDataFromBook({
    info,
    bddkGroups: groups,
    year: months,
    tasks,
    prevSentAt: null,
    nextWeekLeaves
  });
  const stored: WeeklyStored = { data: compiled.data, issues: compiled.issues };
  const blocking = compiled.issues.filter((i) => i.level === "error").length;

  const values = {
    org_unit_id: unitId,
    iso_week: week,
    week_start: weekMonday(week),
    cutoff_date: cutoffDate,
    bddk_groups: groups,
    next_week_leaves: nextWeekLeaves,
    data: stored,
    error_count: blocking,
    source: "web" as const,
    updated_by: actor.employeeId,
    ...(existing ? {} : { created_by: actor.employeeId, status: "draft" })
  };
  const saved = must<{ id: string } | null>(
    await supabase.from("wr_reports").upsert(values, { onConflict: "org_unit_id,iso_week" }).select("id").single(),
    null
  );
  if (!saved) throw new WeeklyDbError("Không lưu được số liệu tuần.");

  if (payload.monthUpdates?.length) {
    const rows = payload.monthUpdates
      .filter((m) => /^\d{4}-\d{2}$/.test(m.month))
      .map((m) => ({
        org_unit_id: unitId,
        month: `${m.month}-01`,
        planned: Math.max(0, Math.round(m.planned)),
        done: Math.max(0, Math.round(m.done)),
        updated_by: actor.employeeId
      }));
    if (rows.length) must(await supabase.from("wr_pm_monthly").upsert(rows, { onConflict: "org_unit_id,month" }), null);
  }

  await writeXuongAudit(supabase, {
    actorId: actor.employeeId,
    entity: "wr_reports",
    entityId: saved.id,
    action: "save_numbers",
    onBehalf: onBehalfOf(actor, unitId),
    newValue: { week, pmPlanned: info.pmPlanned, pmDone: info.pmDone, cmTotal: info.cmTotal }
  });
  return { reportId: saved.id };
};

export interface CreateTaskInput {
  readonly kind: WeeklyTaskKind;
  readonly detail: Readonly<Record<string, string>>;
  readonly assigneeId?: string | null;
  readonly assigneeText?: string;
  readonly progress?: number;
  readonly statusText?: string;
  readonly closed?: boolean;
  readonly reportToXuong?: boolean;
  readonly repeatWeekly?: boolean;
  readonly isoWeek?: IsoWeek | null;
}

export const createBookTasks = async (
  supabase: SupabaseClient,
  actor: XuongActor,
  unitId: WeeklyTeamId,
  inputs: readonly CreateTaskInput[]
): Promise<WeeklyTaskRecord[]> => {
  if (!inputs.length) return [];
  const now = new Date().toISOString();
  const rows = inputs.map((item, idx) => {
    const progress = Math.max(0, Math.min(999, Math.round(Number(item.progress ?? 0) || 0)));
    const done = Boolean(item.closed) || (item.kind !== "khmt" && item.kind !== "tuan_toi" && progress >= 100);
    return {
      org_unit_id: unitId,
      kind: item.kind,
      title: deriveTaskTitle(item.kind, item.detail, "Công việc mới"),
      detail: item.detail,
      assignee_id: item.assigneeId || null,
      assignee_text: (item.assigneeText ?? "").trim(),
      created_by: actor.employeeId,
      progress,
      status_text: (item.statusText ?? "").trim(),
      state: done ? "xong" : "mo",
      closed: Boolean(item.closed),
      done_at: done ? now : null,
      report_to_xuong: Boolean(item.reportToXuong),
      repeat_weekly: Boolean(item.repeatWeekly),
      sort_order: idx,
      source: "web",
      updated_at: now
    };
  });
  const created = must<DbTaskRow[]>(await supabase.from("cv_tasks").insert(rows).select(TASK_COLS), []);
  const updateRows = created.map((t, i) => ({
    task_id: t.id,
    by_id: actor.employeeId,
    iso_week: inputs[i]?.isoWeek ?? null,
    progress: t.progress,
    status_text: t.status_text,
    state: t.state,
    no_change: false
  }));
  if (updateRows.length) await supabase.from("cv_task_updates").insert(updateRows);
  if (created.length) {
    const onBehalf = onBehalfOf(actor, unitId);
    await writeXuongAudit(
      supabase,
      created.map((t) => ({
        actorId: actor.employeeId,
        entity: "cv_tasks",
        entityId: t.id,
        action: "create_task",
        onBehalf,
        newValue: { kind: t.kind, title: t.title, progress: t.progress, state: t.state }
      }))
    );
  }
  return created.map(mapTask);
};

export interface UpdateTaskPatch {
  readonly detail?: Readonly<Record<string, string>>;
  readonly assigneeId?: string | null;
  readonly assigneeText?: string;
  readonly progress?: number;
  readonly statusText?: string;
  readonly state?: WeeklyTaskState;
  readonly closed?: boolean;
  readonly reportToXuong?: boolean;
  readonly repeatWeekly?: boolean;
  readonly noChangeWeek?: IsoWeek;
  readonly isoWeek?: IsoWeek | null;
}

export const updateBookTask = async (
  supabase: SupabaseClient,
  actor: XuongActor,
  unitId: WeeklyTeamId,
  taskId: string,
  patch: UpdateTaskPatch
): Promise<WeeklyTaskRecord> => {
  const cur = must<DbTaskRow | null>(
    await supabase.from("cv_tasks").select(TASK_COLS).eq("id", taskId).eq("org_unit_id", unitId).maybeSingle(),
    null
  );
  if (!cur) throw new WeeklyUserError("Không tìm thấy công việc trong sổ của đội.", 404);
  const now = new Date().toISOString();
  const nextDetail = patch.detail ? { ...(cur.detail ?? {}), ...patch.detail } : (cur.detail ?? {});
  const nextProgress = patch.progress !== undefined ? Math.max(0, Math.min(999, Math.round(patch.progress))) : cur.progress;
  const nextClosed = patch.closed !== undefined ? patch.closed : cur.closed;
  let nextState: WeeklyTaskState = patch.state ?? cur.state;
  if (patch.state === undefined) {
    if (cur.kind === "bddk_ton") nextState = nextClosed ? "xong" : "mo";
    else if (cur.kind !== "khmt" && cur.kind !== "tuan_toi") nextState = nextProgress >= 100 ? "xong" : "mo";
  }
  const doneAt = nextState === "xong" ? (cur.done_at ?? now) : null;
  const values: Record<string, unknown> = {
    detail: nextDetail,
    title: deriveTaskTitle(cur.kind, nextDetail, cur.title),
    progress: nextProgress,
    closed: nextClosed,
    state: nextState,
    done_at: doneAt,
    updated_at: now
  };
  if (patch.assigneeId !== undefined) values.assignee_id = patch.assigneeId || null;
  if (patch.assigneeText !== undefined) values.assignee_text = patch.assigneeText.trim();
  if (patch.statusText !== undefined) values.status_text = patch.statusText;
  if (patch.reportToXuong !== undefined) values.report_to_xuong = patch.reportToXuong;
  if (patch.repeatWeekly !== undefined) values.repeat_weekly = patch.repeatWeekly;
  if (patch.noChangeWeek) values.last_confirmed_week = patch.noChangeWeek;

  const updated = must<DbTaskRow | null>(
    await supabase.from("cv_tasks").update(values).eq("id", taskId).eq("org_unit_id", unitId).select(TASK_COLS).single(),
    null
  );
  if (!updated) throw new WeeklyDbError("Không cập nhật được công việc.");

  await supabase.from("cv_task_updates").insert({
    task_id: taskId,
    by_id: actor.employeeId,
    iso_week: patch.noChangeWeek ?? patch.isoWeek ?? null,
    progress: updated.progress,
    status_text: updated.status_text,
    state: updated.state,
    no_change: Boolean(patch.noChangeWeek)
  });
  const changedKeys = (["title", "progress", "status_text", "state", "closed", "assignee_id", "assignee_text", "report_to_xuong", "repeat_weekly"] as const).filter(
    (key) => JSON.stringify(cur[key as keyof DbTaskRow] ?? null) !== JSON.stringify(updated[key as keyof DbTaskRow] ?? null)
  );
  const detailChanged = JSON.stringify(cur.detail ?? {}) !== JSON.stringify(updated.detail ?? {});
  await writeXuongAudit(supabase, {
    actorId: actor.employeeId,
    entity: "cv_tasks",
    entityId: taskId,
    action: patch.noChangeWeek && !changedKeys.length && !detailChanged ? "confirm_no_change" : "update_task",
    onBehalf: onBehalfOf(actor, unitId),
    oldValue: Object.fromEntries([...changedKeys.map((key) => [key, cur[key as keyof DbTaskRow] ?? null]), ...(detailChanged ? [["detail", cur.detail]] : [])]),
    newValue: Object.fromEntries([
      ...changedKeys.map((key) => [key, updated[key as keyof DbTaskRow] ?? null]),
      ...(detailChanged ? [["detail", updated.detail]] : []),
      ...(patch.noChangeWeek ? [["noChangeWeek", patch.noChangeWeek]] : [])
    ])
  });
  return mapTask(updated);
};

export const deleteBookTask = async (
  supabase: SupabaseClient,
  actor: XuongActor,
  unitId: WeeklyTeamId,
  taskId: string
): Promise<void> => {
  const updated = must<{ id: string }[]>(
    await supabase
      .from("cv_tasks")
      .update({ state: "huy", updated_at: new Date().toISOString() })
      .eq("id", taskId)
      .eq("org_unit_id", unitId)
      .select("id"),
    []
  );
  if (!updated.length) throw new WeeklyUserError("Không tìm thấy công việc để xóa.", 404);
  await writeXuongAudit(supabase, {
    actorId: actor.employeeId,
    entity: "cv_tasks",
    entityId: taskId,
    action: "delete_task",
    onBehalf: onBehalfOf(actor, unitId),
    newValue: { state: "huy" }
  });
};
