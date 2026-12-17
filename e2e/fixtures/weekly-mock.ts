/**
 * Giả lập API /api/xuong/bao-cao-tuan/* cho e2e (không cần DB, không gọi Google).
 * Dùng LOGIC THẬT của lib/xuong/weekly (đọc .xlsx, kiểm lỗi, tính số, quyền) trên bộ nhớ của test,
 * với file .xlsx tuần 49 thật của 3 đội ở e2e/fixtures/bao-cao-tuan.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page, Route } from "@playwright/test";
import type { XuongActor } from "@/lib/xuong/types";
import {
  canReadApprovedXuongWeekly,
  canReceiveWeekly,
  canSendWeekly,
  canSyncWeekly,
  canViewXuongWeekly,
  weeklyPermissions,
  weeklySentOnly,
  weeklyTransitionError,
  weeklyVisibleTeams
} from "@/lib/xuong/weekly/access";
import { computeTeamWeek, computeXuongWeek, pctOf } from "@/lib/xuong/weekly/compute";
import { countBlocking, parseWeeklyTabs } from "@/lib/xuong/weekly/parse";
import { SPECIALTY_TITLES, type WeeklyTeamId } from "@/lib/xuong/weekly/template";
import type { WeeklyStatus, WeeklyStored } from "@/lib/xuong/weekly/types";
import type { WeeklyTeamResponse, WeeklyXuongResponse } from "@/lib/xuong/weekly/view";
import { shiftWeek, weekDeadline } from "@/lib/xuong/weekly/week";
import { readWeeklyXlsx } from "@/lib/xuong/weekly/xlsx";

export const CURRENT_WEEK = "2026-W50";
const DIR = join(__dirname, "bao-cao-tuan");
export const fixturePath = (name: string): string => join(DIR, `${name}.xlsx`);

const TEAMS = [
  { id: "tbch", name: "Đội TB Chấp hành", shortName: "TBCH" },
  { id: "tbhtdk", name: "Đội TB Hệ thống điều khiển", shortName: "TBHTĐK" },
  { id: "tbdl", name: "Đội TB Đo lường", shortName: "TBĐL" }
];
const EMPLOYEES = readFileSync(join(__dirname, "../../docs/cong-quan-ly-xuong/reference/data/nhan-su.csv"), "utf8")
  .split(/\r?\n/)
  .slice(1)
  .map((line) => line.split(","))
  .filter((cols) => /^\d{6}$/.test(cols[0] ?? ""));
const NAMES = Object.fromEntries(EMPLOYEES.map((cols) => [cols[0], cols[1]]));
const IDS = new Set(Object.keys(NAMES));

export type WeeklyMockUser = "ktv" | "lead" | "leadTbch" | "qd";
const r = (role: string, scopeUnitId: string | null = null) => ({ role, label: role, scopeUnitId, validTo: null });
const USERS: Record<WeeklyMockUser, { actor: XuongActor; meRoles: unknown[] }> = {
  ktv: { actor: { employeeId: "000329", profileId: "p1", fullName: NAMES["000329"], title: "KTV", workMode: "office", unitId: "tbdl", unitName: "Đội TB Đo lường", roles: [] }, meRoles: [] },
  lead: {
    actor: { employeeId: "000332", profileId: "p2", fullName: NAMES["000332"], title: "Đội trưởng", workMode: "office", unitId: "tbdl", unitName: "Đội TB Đo lường", roles: [{ role: "unit_head", scopeUnitId: "tbdl", validFrom: "2026-01-01", validTo: null }] },
    meRoles: [r("unit_head", "tbdl")]
  },
  leadTbch: {
    actor: { employeeId: "000126", profileId: "p3", fullName: NAMES["000126"], title: "Đội trưởng", workMode: "office", unitId: "tbch", unitName: "Đội TB Chấp hành", roles: [{ role: "unit_head", scopeUnitId: "tbch", validFrom: "2026-01-01", validTo: null }] },
    meRoles: [r("unit_head", "tbch")]
  },
  qd: {
    actor: { employeeId: "000101", profileId: "p4", fullName: NAMES["000101"], title: "Quản đốc", workMode: "office", unitId: "nvx", unitName: "Nhân viên Xưởng", roles: [{ role: "manager", scopeUnitId: null, validFrom: "2026-01-01", validTo: null }] },
    meRoles: [r("manager")]
  }
};

interface MockReport {
  status: WeeklyStatus;
  stored: WeeklyStored;
  snapshot: WeeklyStored | null;
  sentAt: string | null;
  returnReason: string | null;
  log: { at: string; actorName: string; text: string }[];
}

export interface WeeklyMockState {
  reports: Map<string, MockReport>;
  actions: string[];
  /** Tuần báo cáo Xưởng đã được Quản đốc duyệt & chốt (pr_reports.status = da_gui). */
  prApproved: Set<string>;
}

const parseFile = (bytes: Uint8Array, unitId: string) => parseWeeklyTabs(readWeeklyXlsx(bytes), { unitId, employeeIds: IDS });

/** Đã có sẵn: TBCH, TBHTĐK tuần 49 đã gửi. TBĐL tuần 49 chờ đội tải lên. */
export const createWeeklyState = (): WeeklyMockState => {
  const reports = new Map<string, MockReport>();
  for (const unit of ["tbch", "tbhtdk"]) {
    const parsed = parseFile(readFileSync(fixturePath(`${unit}-2026-W49`)), unit);
    const stored = { data: parsed.data, issues: parsed.issues };
    reports.set(`${unit}|2026-W49`, { status: "pending", stored, snapshot: stored, sentAt: "2026-12-04T06:20:00Z", returnReason: null, log: [] });
  }
  return { reports, actions: [], prApproved: new Set() };
};

const json = (route: Route, body: unknown, status = 200): Promise<void> => route.fulfill({ status, json: body });

/** Lấy file từ multipart/form-data (một file). */
const fileFromMultipart = (body: Buffer, contentType: string): Uint8Array | null => {
  const boundary = /boundary=(.+)$/.exec(contentType)?.[1];
  if (!boundary) return null;
  const marker = Buffer.from(`--${boundary}`);
  let start = body.indexOf(marker);
  while (start >= 0) {
    const next = body.indexOf(marker, start + marker.length);
    const part = body.subarray(start + marker.length, next < 0 ? body.length : next);
    const headerEnd = part.indexOf("\r\n\r\n");
    if (headerEnd > 0 && /filename=/.test(part.subarray(0, headerEnd).toString())) {
      return new Uint8Array(part.subarray(headerEnd + 4, part.length - 2));
    }
    start = next;
  }
  return null;
};

const holidays = new Set<string>();
const storedOf = (rep: MockReport): WeeklyStored => (rep.status === "pending" || rep.status === "approved") && rep.snapshot ? rep.snapshot : rep.stored;

const historyFor = (state: WeeklyMockState, unit: string, week: string) =>
  [...state.reports.entries()]
    .filter(([k]) => k.startsWith(`${unit}|`) && k.split("|")[1] < week && k.split("|")[1] >= shiftWeek(week, -6))
    .map(([k, rep]) => ({ week: k.split("|")[1], data: storedOf(rep).data, rep }))
    .sort((a, b) => b.week.localeCompare(a.week));

const weeksOf = (state: WeeklyMockState): string[] =>
  [...new Set([CURRENT_WEEK, ...[...state.reports.keys()].map((k) => k.split("|")[1])])].sort().reverse();

export const mockWeeklyApi = async (page: Page, user: WeeklyMockUser, state: WeeklyMockState): Promise<void> => {
  const { actor, meRoles } = USERS[user];
  await page.route("**/api/xuong/me", (route) =>
    json(route, { ok: true, actor: { ...actor, roles: meRoles }, scopeLabel: "", access: { viewAllUnits: user === "qd", configAdmin: false, auditView: user !== "ktv" } })
  );
  await page.route("**/api/modules", (route) => json(route, { ok: true, modules: [] }));

  await page.route(/\/api\/xuong\/bao-cao-tuan(\?.*)?$/, (route) => {
    const url = new URL(route.request().url());
    const visible = weeklyVisibleTeams(actor, "2026-12-09");
    if (!visible.length) return json(route, { ok: false, error: "Đơn vị của bạn không lập báo cáo tuần." }, 403);
    const unit = (url.searchParams.get("donVi") ?? (visible.includes(actor.unitId as WeeklyTeamId) ? actor.unitId : visible[0])) as WeeklyTeamId;
    const sentOnly = weeklySentOnly(actor, unit, "2026-12-09");
    const sentWeeks = [...state.reports.entries()]
      .filter(([k, r]) => k.startsWith(`${unit}|`) && (r.status === "pending" || r.status === "approved"))
      .map(([k]) => k.split("|")[1])
      .sort()
      .reverse();
    if (sentOnly && !sentWeeks.length) return json(route, { ok: false, error: "Đội trưởng chưa gửi báo cáo tuần nào." }, 403);
    const week = url.searchParams.get("tuan") ?? (sentOnly ? sentWeeks[0] : CURRENT_WEEK);
    if (sentOnly && !sentWeeks.includes(week)) return json(route, { ok: false, error: "Đội trưởng chưa gửi báo cáo tuần này." }, 403);
    const rep = state.reports.get(`${unit}|${week}`) ?? null;
    const history = historyFor(state, unit, week);
    const stored = rep ? storedOf(rep) : null;
    const body: WeeklyTeamResponse = {
      ok: true,
      teams: TEAMS.filter((t) => visible.includes(t.id as WeeklyTeamId)),
      unitId: unit,
      week,
      currentWeek: CURRENT_WEEK,
      weeks: sentOnly ? sentWeeks : weeksOf(state),
      deadline: weekDeadline(week),
      permissions: weeklyPermissions(actor, unit, "2026-12-09"),
      specialtyTitle: SPECIALTY_TITLES[unit],
      report: rep
        ? { id: `${unit}-${week}`, status: rep.status, source: "xlsx", syncedAt: "2026-12-04T03:00:00Z", syncedByName: null, sentAt: rep.sentAt, sentByName: null, lateMinutes: 0, receivedAt: null, receivedByName: null, returnedAt: null, returnReason: rep.returnReason, frozen: rep.status === "pending" || rep.status === "approved" }
        : null,
      data: stored?.data ?? null,
      issues: stored?.issues ?? [],
      view: rep && stored ? computeTeamWeek({ week, data: stored.data, issues: stored.issues, status: rep.status, history, holidays }) : null,
      history: history.map((h) => ({
        week: h.week,
        status: h.rep.status,
        bddkPct: h.data.info.pmPlanned ? pctOf(h.data.info.pmDone ?? 0, h.data.info.pmPlanned) : null,
        scdxPct: h.data.info.cmTotal ? pctOf(h.data.info.cmPassed ?? 0, h.data.info.cmTotal) : null,
        sentAt: h.rep.sentAt,
        lateMinutes: 0
      })),
      audit: rep?.log ?? [],
      source: { configured: false, enabled: false, lastSyncAt: null, lastStatus: null },
      names: NAMES
    };
    return json(route, body);
  });

  await page.route(/\/api\/xuong\/bao-cao-tuan\/xuong(\?.*)?$/, (route) => {
    if (!canReadApprovedXuongWeekly(actor, "2026-12-09")) return json(route, { ok: false, error: "Không có quyền" }, 403);
    const approvedOnly = !canViewXuongWeekly(actor, "2026-12-09");
    const approvedWeeks = [...state.prApproved].sort().reverse();
    if (approvedOnly && !approvedWeeks.length) return json(route, { ok: false, error: "Chưa có báo cáo Xưởng nào được Quản đốc duyệt." }, 403);
    const week = new URL(route.request().url()).searchParams.get("tuan") ?? (approvedOnly ? approvedWeeks[0] : "2026-W49");
    if (approvedOnly && !approvedWeeks.includes(week)) return json(route, { ok: false, error: "Báo cáo Xưởng tuần này chưa được Quản đốc duyệt." }, 403);
    const inputs = TEAMS.map((t) => {
      const rep = state.reports.get(`${t.id}|${week}`) ?? null;
      const stored = rep ? storedOf(rep) : null;
      const view = rep && stored ? computeTeamWeek({ week, data: stored.data, issues: stored.issues, status: rep.status, history: historyFor(state, t.id, week), holidays }) : null;
      return { unitId: t.id, name: t.name, status: rep?.status ?? null, sentAt: rep?.sentAt ?? null, lateMinutes: 0, view, data: stored?.data ?? null };
    });
    const body: WeeklyXuongResponse = {
      ok: true,
      week,
      currentWeek: CURRENT_WEEK,
      weeks: approvedOnly ? approvedWeeks : weeksOf(state),
      permissions: weeklyPermissions(actor, actor.unitId ?? "", "2026-12-09"),
      teams: inputs.map((t) => ({
        unitId: t.unitId,
        name: t.name,
        status: t.status,
        sentAt: t.sentAt,
        lateMinutes: t.lateMinutes,
        bddkPct: t.view?.bddk.pct ?? null,
        paceLabel: t.view?.bddk.pace.label ?? null,
        paceTone: t.view?.bddk.pace.tone ?? null,
        scdxPct: t.view?.scdx.pct ?? null,
        notOk: t.view?.notOk.length ?? 0,
        backlog: t.view?.backlog.open.length ?? 0,
        cutoff: t.view?.bddk.cutoff ?? null
      })),
      view: computeXuongWeek(week, inputs),
      names: NAMES
    };
    return json(route, body);
  });

  await page.route("**/api/xuong/bao-cao-tuan/tai-file", async (route) => {
    const req = route.request();
    const body = req.postDataBuffer();
    let file = body ? fileFromMultipart(body, (await req.allHeaders())["content-type"] ?? "") : null;
    // Chrome có thể không đưa nội dung file vào yêu cầu bị chặn: lấy theo tên file trong e2e/fixtures.
    const filename = /filename="([^"]+)\.xlsx"/.exec(body?.toString("latin1") ?? "")?.[1];
    if ((!file || file[0] !== 0x50) && filename && /^[\w-]+$/.test(filename)) file = new Uint8Array(readFileSync(fixturePath(filename)));
    const unit = /name="donVi"\r\n\r\n(\w+)/.exec(body?.toString("latin1") ?? "")?.[1] ?? "";
    if (!file) return json(route, { ok: false, error: "Không đọc được file" }, 400);
    if (!canSyncWeekly(actor, unit, "2026-12-09")) return json(route, { ok: false, error: "Không có quyền" }, 403);
    const parsed = parseFile(file, unit);
    if (parsed.fatal || !parsed.data.info.week) return json(route, { ok: false, error: parsed.fatal }, 422);
    const week = parsed.data.info.week;
    const key = `${unit}|${week}`;
    const old = state.reports.get(key);
    if (old && (old.status === "pending" || old.status === "approved")) return json(route, { ok: false, error: `Báo cáo ${week} đã gửi nên đã khóa.` }, 409);
    const blocking = countBlocking(parsed.issues);
    const rows = Object.values(parsed.data.sections).reduce((a, x) => a + x.length, 0);
    state.reports.set(key, {
      status: old?.status ?? "draft",
      stored: { data: parsed.data, issues: parsed.issues },
      snapshot: old?.snapshot ?? null,
      sentAt: old?.sentAt ?? null,
      returnReason: old?.returnReason ?? null,
      log: [{ at: new Date().toISOString(), actorName: actor.fullName, text: `Tải file .xlsx · ${rows} dòng, ${blocking} lỗi chặn` }, ...(old?.log ?? [])]
    });
    state.actions.push(`tai-file:${key}`);
    return json(route, { ok: true, week, blocking, warnings: parsed.issues.length - blocking, rows, message: `Đã đọc ${rows} dòng tuần ${week.slice(6)}, ${blocking ? `còn ${blocking} lỗi chặn gửi` : "không có lỗi chặn"}.` });
  });

  await page.route("**/api/xuong/bao-cao-tuan/hanh-dong", async (route) => {
    const body = route.request().postDataJSON() as { donVi: string; tuan: string; action: "submit" | "reopen" | "seen"; lyDo?: string };
    const allowed = body.action === "seen" ? canReceiveWeekly(actor, "2026-12-09") : canSendWeekly(actor, body.donVi, "2026-12-09");
    if (!allowed) return json(route, { ok: false, error: "Không có quyền" }, 403);
    const rep = state.reports.get(`${body.donVi}|${body.tuan}`);
    if (!rep) return json(route, { ok: false, error: "Chưa có báo cáo" }, 404);
    const problem = weeklyTransitionError(body.action, rep.status, { blocking: countBlocking(rep.stored.issues) });
    if (problem) return json(route, { ok: false, error: problem }, 409);
    const at = new Date().toISOString();
    if (body.action === "submit") Object.assign(rep, { status: "pending", sentAt: at, snapshot: rep.stored, returnReason: null });
    if (body.action === "reopen") Object.assign(rep, { status: "draft" });
    rep.log.unshift({ at, actorName: actor.fullName, text: body.action });
    state.actions.push(`${body.action}:${body.donVi}|${body.tuan}`);
    return json(route, { ok: true });
  });
};
