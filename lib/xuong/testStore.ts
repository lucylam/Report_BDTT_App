/**
 * Kho dữ liệu localStorage cho Chế độ Test (đóng vai).
 * Nạp 100% DỮ LIỆU THẬT từ các báo cáo tuần 3 đội (testWeeklySeed.json) + 55 nhân sự thật (testPersonas.ts),
 * lưu cục bộ trên trình duyệt, tuyệt đối không ghi lên Supabase.
 */
import { PORTAL_MODULES, type AccessiblePortalModule } from "@/lib/portalModules";
import { buildPersonnelView } from "@/lib/xuong/personnel";
import { getXuongToday } from "@/lib/xuong/permissions";
import { getTestPersona, SEED_PERSONNEL_ROWS, toTestXuongMe } from "@/lib/xuong/testPersonas";
import { handleTestAdminRequest, resetTestAdminCache } from "@/lib/xuong/testAdminStore";
import { handleTestDelegationRequest, resetTestDelegations, withTestDelegations } from "@/lib/xuong/testDelegationStore";
import { handleTestFiRequest, resetTestFiCache, testFiRole } from "@/lib/xuong/testFiStore";
import { handleTestLeaveRequest, resetTestLeaveCache } from "@/lib/xuong/testLeaveStore";
import rawSeed from "@/lib/xuong/testWeeklySeed.json";
import {
  canApproveXuongWeekly,
  canComposeXuongWeekly,
  canEditWeeklyBook,
  canReadApprovedXuongWeekly,
  canReceiveWeekly,
  canSendWeekly,
  canViewXuongWeekly,
  weeklyPermissions,
  weeklySentOnly,
  weeklyTransitionError,
  weeklyVisibleTeams,
  xuongTransitionError,
  type WeeklyAction,
  type XuongWeeklyAction
} from "@/lib/xuong/weekly/access";
import { officialVnHolidaysForYear } from "@/lib/xuong/leave/vnHolidays";
import { computeTeamWeek, composeXuongSnapshot, pctOf, snapshotTeams, type XuongSnapshot } from "@/lib/xuong/weekly/compute";
import {
  buildWeeklyDataFromBook,
  DEFAULT_BDDK_GROUPS,
  deriveTaskTitle,
  mergeBddkGroups,
  SECTION_TO_KIND,
  sumBddkGroups,
  type WeeklyBookSectionKey
} from "@/lib/xuong/weekly/tasks";
import { SPECIALTY_TITLES, type WeeklyTeamId } from "@/lib/xuong/weekly/template";
import type {
  PrReportRecord,
  WeeklyBddkGroupRow,
  WeeklyInfo,
  WeeklyLeaveSummaryItem,
  WeeklyMonthRow,
  WeeklyRow,
  WeeklyStatus,
  WeeklyStored,
  WeeklyTaskKind,
  WeeklyTaskRecord
} from "@/lib/xuong/weekly/types";
import { isWeeklyLocked } from "@/lib/xuong/weekly/types";
import type { WeeklyAuditItem, WeeklyHistoryItem, WeeklyTeamRef, WeeklyTeamResponse, WeeklyXuongResponse } from "@/lib/xuong/weekly/view";
import { isIsoWeek, isoWeekOf, weekDeadline, weekFriday, weekMonth, type IsoWeek } from "@/lib/xuong/weekly/week";
import type { XuongActor } from "@/lib/xuong/types";
import { listTestNotifications, markTestNotificationsRead, pushTestNotification, resetTestNotifications, testRoleHolders } from "@/lib/xuong/testNotifyStore";
import { weeklyNotice } from "@/lib/xuong/weekly/notify";

export const TEST_ACCOUNT_KEY = "xuong_test_account";
export const TEST_MODE_KEY = "xuong_test_mode";
export const TEST_ROLE_KEY = "xuong_test_role";
export const TEST_DB_KEY = "xuong_test_db_v4";

const buildTestPortalModules = (actor: XuongActor): AccessiblePortalModule[] => {
  const isAdmin = actor.roles.some((r) => r.role === "admin");
  const primaryRole = actor.roles[0]?.role ?? "staff";
  return [
    {
      key: "xuong",
      label: "Xưởng Điều khiển",
      shortLabel: "Xưởng ĐK",
      description: "Cổng vận hành nội bộ của Xưởng Điều khiển.",
      icon: "dashboard",
      adminHref: "/xuong",
      workerHref: "/xuong",
      href: "/xuong",
      role: primaryRole
    },
    ...PORTAL_MODULES.map((m) => ({
      ...m,
      href: isAdmin ? m.adminHref : m.workerHref,
      role: isAdmin ? "admin" : "worker"
    })),
    {
      key: "fi",
      label: "Sáng kiến FI",
      shortLabel: "FI",
      description: "Đăng ký, xét duyệt và theo dõi sáng kiến cải tiến (SK-CTKT), ma trận KHMT",
      icon: "lightbulb" as AccessiblePortalModule["icon"],
      adminHref: "/xuong/fi",
      workerHref: "/xuong/fi",
      href: "/xuong/fi",
      role: testFiRole(actor)
    }
  ];
};

const SEED = rawSeed as unknown as Readonly<Record<"tbch_W49" | "tbhtdk_W49" | "tbdl_W49" | "tbdl_W50", WeeklyStored>>;

interface LocalReport {
  id: string;
  unitId: WeeklyTeamId;
  week: IsoWeek;
  status: WeeklyStatus;
  cutoffDate: string;
  bddkGroups: WeeklyBddkGroupRow[];
  cmTotal: number | null;
  cmPassed: number | null;
  cmFailed: number | null;
  cmMonitoring: number | null;
  cmCarry?: number;
  comment: string;
  proposal: string;
  proposalToWorkshop: boolean;
  snapshot: WeeklyStored | null;
  sentAt: string | null;
  sentByName: string | null;
  receivedAt: string | null;
  receivedByName: string | null;
  returnedAt: string | null;
  returnReason: string | null;
  audit: WeeklyAuditItem[];
  /** Các bản đã gửi trước khi bấm Cập nhật (lịch sử). */
  revisions?: { at: string; snapshot: WeeklyStored | null }[];
  reopenNote?: string | null;
}

interface LocalTestDb {
  reports: Record<string, LocalReport>;
  tasks: WeeklyTaskRecord[];
  months: Record<string, WeeklyMonthRow[]>;
  prReports: Record<string, PrReportRecord>;
  prSnapshots?: Record<string, XuongSnapshot>;
}

const TEAMS: readonly WeeklyTeamRef[] = [
  { id: "tbch", name: "Đội TB Chấp hành", shortName: "TBCH" },
  { id: "tbhtdk", name: "Đội TB Hệ thống điều khiển", shortName: "TBHTĐK" },
  { id: "tbdl", name: "Đội TB Đo lường", shortName: "TBĐL" }
];

const NAMES: Readonly<Record<string, string>> = Object.fromEntries(
  SEED_PERSONNEL_ROWS.employees.map((e) => [e.id, e.full_name])
);

const LEAVES_BY_UNIT: Readonly<Record<string, readonly WeeklyLeaveSummaryItem[]>> = {
  tbdl: [{ employeeId: "000334", fullName: "Phan Thanh Sang", days: ["2026-12-16", "2026-12-17"], summary: "Phan Thanh Sang: 16/12 (P), 17/12 (P)" }],
  tbch: [{ employeeId: "001422", fullName: "Trương Đức Anh", days: ["2026-12-18"], summary: "Trương Đức Anh: 18/12 (P)" }],
  tbhtdk: []
};

const currentWeekNow = (): IsoWeek => isoWeekOf(getXuongToday());

/** Phân bổ tổng BDĐK thật của đội (kh/th) vào các Tổ chuyên môn mặc định sao cho tổng KH và tổng TH khớp 100%. */
const splitRealBddkToGroups = (unitId: WeeklyTeamId, totalKh: number, totalTh: number): WeeklyBddkGroupRow[] => {
  const defs = DEFAULT_BDDK_GROUPS[unitId] ?? [];
  if (!defs.length) return [];
  const baseKh = Math.floor(totalKh / defs.length);
  const remKh = totalKh - baseKh * defs.length;
  const baseTh = Math.floor(totalTh / defs.length);
  const remTh = totalTh - baseTh * defs.length;
  return defs.map((def, i) => {
    const kh = baseKh + (i < remKh ? 1 : 0);
    const thThang = baseTh + (i < remTh ? 1 : 0);
    return {
      code: def.code,
      name: def.name,
      kh,
      thTuan: Math.round(thThang * 0.45),
      thThang,
      lyDo: "",
      ghiChu: ""
    };
  });
};

const BOOK_SECTION_KEYS: readonly WeeklyBookSectionKey[] = [
  "pm_backlog",
  "corrective",
  "adhoc",
  "other",
  "targets",
  "projects",
  "specialty",
  "next_week"
];

/** Chuyển toàn bộ các dòng thật từ báo cáo Excel (sections 3–9) sang WeeklyTaskRecord cho Sổ sống. */
const rowsToTasks = (unitId: WeeklyTeamId, stored: WeeklyStored, nowIso: string): WeeklyTaskRecord[] => {
  const out: WeeklyTaskRecord[] = [];
  let sort = 0;
  for (const secKey of BOOK_SECTION_KEYS) {
    const kind = SECTION_TO_KIND[secKey];
    const rows: readonly WeeklyRow[] = stored.data.sections[secKey] ?? [];
    for (const r of rows) {
      const detail = { ...r.v };
      const owner = detail.owner ?? "";
      const progress = kind === "bddk_ton" || kind === "tuan_toi" || kind === "khmt" ? 0 : Math.round(r.pct ?? 0);
      const closed = kind === "bddk_ton" && detail.resolved === "x";
      const done = closed || (kind !== "khmt" && kind !== "tuan_toi" && kind !== "bddk_ton" && progress >= 100);
      const statusText =
        kind === "chuyen_nganh"
          ? (detail.current_action ?? "")
          : kind === "bddk_ton"
            ? (detail.action_plan ?? "")
            : (detail.status_note ?? "");
      out.push({
        id: `${unitId}-${secKey}-${r.id}-${sort}`,
        orgUnitId: unitId,
        kind,
        title: deriveTaskTitle(kind, detail, r.id),
        detail,
        assigneeId: /^\d{6}$/.test(owner) ? owner : null,
        assigneeText: owner
          .split(",")
          .map((c) => c.trim())
          .filter(Boolean)
          .map((c) => NAMES[c] ?? c)
          .join(", "),
        progress,
        statusText,
        state: done ? "xong" : "mo",
        closed,
        doneAt: done ? nowIso : null,
        reportToXuong: kind === "du_an" && detail.to_workshop === "x",
        repeatWeekly: kind === "tuan_toi" && detail.repeat === "x",
        lastConfirmedWeek: null,
        sortOrder: sort++,
        updatedAt: nowIso
      });
    }
  }
  return out;
};

const createSeedDb = (): LocalTestDb => {
  const curWeek = currentWeekNow();
  const nowIso = new Date().toISOString();

  const tasks: WeeklyTaskRecord[] = [
    ...rowsToTasks("tbdl", SEED.tbdl_W50, nowIso),
    ...rowsToTasks("tbch", SEED.tbch_W49, nowIso),
    ...rowsToTasks("tbhtdk", SEED.tbhtdk_W49, nowIso)
  ];

  const makeFromReal = (
    unitId: WeeklyTeamId,
    week: IsoWeek,
    stored: WeeklyStored,
    status: WeeklyStatus,
    senderName: string | null,
    approvedBy: string | null
  ): LocalReport => {
    const info = stored.data.info;
    const groups = splitRealBddkToGroups(unitId, info.pmPlanned ?? 0, info.pmDone ?? 0);
    const enrichedData = {
      ...stored.data,
      info: { ...info, week },
      bddkGroups: groups,
      nextWeekLeaves: LEAVES_BY_UNIT[unitId] ?? []
    };
    const frozenSnapshot: WeeklyStored | null = isWeeklyLocked(status) ? { data: enrichedData, issues: stored.issues } : null;
    const audit: WeeklyAuditItem[] = [];
    if (approvedBy) audit.push({ at: nowIso, actorName: approvedBy, text: "Quản đốc đã nhận" });
    if (senderName) audit.push({ at: nowIso, actorName: senderName, text: "Đội trưởng gửi Quản đốc" });
    if (!audit.length) audit.push({ at: nowIso, actorName: "Trần Chí Bằng", text: "Nạp dữ liệu báo cáo thật (Test)" });

    return {
      id: `${unitId}-${week}`,
      unitId,
      week,
      status,
      cutoffDate: info.cutoffDate ?? weekFriday(week),
      bddkGroups: groups,
      cmTotal: info.cmTotal,
      cmPassed: info.cmPassed,
      cmFailed: info.cmFailed,
      cmMonitoring: info.cmMonitoring,
      cmCarry: info.cmCarry ?? 0,
      comment: info.comment,
      proposal: info.proposal,
      proposalToWorkshop: info.proposalToWorkshop,
      snapshot: frozenSnapshot,
      sentAt: senderName ? nowIso : null,
      sentByName: senderName,
      receivedAt: approvedBy ? nowIso : null,
      receivedByName: approvedBy,
      returnedAt: null,
      returnReason: null,
      audit
    };
  };

  const reports: Record<string, LocalReport> = {
    // Tuần 49 thật của cả 3 đội (đã duyệt để có lịch sử & so sánh tuần trước)
    "tbch|2026-W49": makeFromReal("tbch", "2026-W49", SEED.tbch_W49, "approved", "Lý Ngọc Lĩnh", "Quách Kía"),
    "tbhtdk|2026-W49": makeFromReal("tbhtdk", "2026-W49", SEED.tbhtdk_W49, "approved", "Võ Quang Minh", "Quách Kía"),
    "tbdl|2026-W49": makeFromReal("tbdl", "2026-W49", SEED.tbdl_W49, "approved", "Nguyễn Thanh Hải", "Quách Kía"),
    // Tuần hiện tại: cả 3 đội dừng ở bước "Cập nhật sổ việc" (đang soạn) để Đội trưởng tự thử luồng nhập → gửi
    [`tbch|${curWeek}`]: makeFromReal("tbch", curWeek, SEED.tbch_W49, "draft", null, null),
    [`tbhtdk|${curWeek}`]: makeFromReal("tbhtdk", curWeek, SEED.tbhtdk_W49, "draft", null, null),
    [`tbdl|${curWeek}`]: makeFromReal("tbdl", curWeek, SEED.tbdl_W50, "draft", null, null)
  };

  const months: Record<string, WeeklyMonthRow[]> = {
    tbdl: [...SEED.tbdl_W50.data.year],
    tbch: [...SEED.tbch_W49.data.year],
    tbhtdk: [...SEED.tbhtdk_W49.data.year]
  };

  return { reports, tasks, months, prReports: {} };
};

export const loadTestDb = (): LocalTestDb => {
  if (typeof window === "undefined") return createSeedDb();
  try {
    const raw = window.localStorage.getItem(TEST_DB_KEY);
    if (raw) return JSON.parse(raw) as LocalTestDb;
  } catch {
    // ignore corrupt cache
  }
  const fresh = createSeedDb();
  saveTestDb(fresh);
  return fresh;
};

export const saveTestDb = (db: LocalTestDb): boolean => {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(TEST_DB_KEY, JSON.stringify(db));
    return true;
  } catch {
    return false;
  }
};

const testStorageError = (): Response => jsonRes({
  ok: false,
  error: "Bộ nhớ Test trên máy đã đầy hoặc bị chặn. Chưa lưu thay đổi. Hãy giảm số ảnh hoặc đặt lại dữ liệu mẫu nếu không cần giữ bản cũ."
}, 507);

export const resetTestDb = (): void => {
  saveTestDb(createSeedDb());
  resetTestLeaveCache();
  resetTestAdminCache();
  resetTestFiCache();
  resetTestNotifications();
  resetTestDelegations();
};

const jsonRes = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const compileReport = (db: LocalTestDb, unitId: WeeklyTeamId, week: IsoWeek) => {
  const rep = db.reports[`${unitId}|${week}`] ?? null;
  if (rep && isWeeklyLocked(rep.status) && rep.snapshot) {
    return {
      rep,
      data: rep.snapshot.data,
      issues: rep.snapshot.issues,
      tasks: db.tasks.filter((t) => t.orgUnitId === unitId && t.state !== "huy")
    };
  }
  const groups = rep?.bddkGroups ?? mergeBddkGroups(DEFAULT_BDDK_GROUPS[unitId] ?? [], []);
  const sums = sumBddkGroups(groups);
  const hasGroups = groups.some((g) => g.kh > 0 || g.thThang > 0);
  const info: WeeklyInfo = {
    team: unitId,
    week,
    cutoffDate: rep?.cutoffDate ?? weekFriday(week),
    pmPlanned: hasGroups ? sums.kh : null,
    pmDone: hasGroups ? sums.th : null,
    cmTotal: rep?.cmTotal ?? null,
    cmPassed: rep?.cmPassed ?? null,
    cmFailed: rep?.cmFailed ?? null,
    cmMonitoring: rep?.cmMonitoring ?? null,
    cmCarry: rep?.cmCarry ?? 0,
    comment: rep?.comment ?? "",
    proposal: rep?.proposal ?? "",
    proposalToWorkshop: Boolean(rep?.proposalToWorkshop)
  };
  const unitTasks = db.tasks.filter((t) => t.orgUnitId === unitId && t.state !== "huy");
  const built = buildWeeklyDataFromBook({
    info,
    bddkGroups: groups,
    year: db.months[unitId] ?? [],
    tasks: unitTasks,
    prevSentAt: null,
    nextWeekLeaves: LEAVES_BY_UNIT[unitId] ?? []
  });
  return { rep, data: built.data, issues: built.issues, tasks: unitTasks };
};

const historyReportsFor = (db: LocalTestDb, unitId: WeeklyTeamId, week: IsoWeek) =>
  Object.values(db.reports)
    .filter((r) => r.unitId === unitId && r.week < week)
    .sort((a, b) => b.week.localeCompare(a.week));

const holidaysForWeek = (week: IsoWeek) =>
  new Set(officialVnHolidaysForYear(Number(weekMonth(week).slice(0, 4))).map((item) => item.day));

const compileWorkshop = (db: LocalTestDb, week: IsoWeek): XuongSnapshot => {
  const sent = Object.values(db.reports).filter((r) => isWeeklyLocked(r.status) && r.snapshot);
  const reports = sent.filter((r) => r.week === week).map((r) => ({
    unitId: r.unitId,
    status: r.status,
    sentAt: r.sentAt,
    lateMinutes: 0,
    stored: r.snapshot
  }));
  const history = sent.flatMap((r) => r.week < week && r.snapshot
    ? [{ unitId: r.unitId, week: r.week, info: r.snapshot.data.info, groups: r.snapshot.data.bddkGroups }]
    : []
  );
  return composeXuongSnapshot(week, TEAMS, reports, history, holidaysForWeek(week));
};

/** Xử lý mọi request /api/xuong/* trong Chế độ Test. Trả null nếu để đi qua mạng thật. */
export const handleTestApiRequest = async (
  urlStr: string,
  init?: RequestInit,
  nativeFetch?: typeof window.fetch
): Promise<Response | null> => {
  const url = new URL(urlStr, window.location.origin);
  const path = url.pathname;
  const method = (init?.method ?? "GET").toUpperCase();
  const isAdminReset = path === "/api/auth/admin-reset-password";
  const isModulesApi = path === "/api/modules";
  const isNotificationsApi = path === "/api/notifications";
  const isLogoutApi = path === "/api/auth/logout";
  if (!path.startsWith("/api/xuong/") && !isAdminReset && !isModulesApi && !isNotificationsApi && !isLogoutApi) {
    return null;
  }

  const today = getXuongToday();
  const basePersona = getTestPersona(window.localStorage.getItem(TEST_ROLE_KEY));
  // Ủy quyền đã tạo trong Chế độ Test: vai đang thử nhận thêm quyền Đội/Tổ trưởng có thời hạn.
  const actor = withTestDelegations(basePersona.actor);
  const persona = { ...basePersona, actor };

  if (isLogoutApi && method === "POST") {
    if (window.localStorage.getItem(TEST_ACCOUNT_KEY) === "1") {
      window.localStorage.removeItem(TEST_ACCOUNT_KEY);
      window.localStorage.removeItem(TEST_MODE_KEY);
      return jsonRes({ ok: true });
    }
    return null;
  }

  if (isModulesApi && method === "GET") {
    return jsonRes({ ok: true, modules: buildTestPortalModules(actor) });
  }

  if (isNotificationsApi) {
    if (method === "POST") {
      const body = (() => {
        try {
          return (typeof init?.body === "string" ? JSON.parse(init.body) : {}) as { notificationIds?: string[]; markAll?: boolean };
        } catch {
          return {};
        }
      })();
      markTestNotificationsRead(actor.employeeId, body.markAll ? "all" : body.notificationIds ?? []);
      return jsonRes({ ok: true });
    }
    return jsonRes({ ok: true, notifications: listTestNotifications(actor.employeeId) });
  }
  const readBody = <T,>(): T => {
    try {
      return (typeof init?.body === "string" ? JSON.parse(init.body) : {}) as T;
    } catch {
      return {} as T;
    }
  };

  if (path === "/api/xuong/uy-quyen") {
    return handleTestDelegationRequest(method, readBody, actor);
  }

  if (isAdminReset || path.startsWith("/api/xuong/quan-tri/")) {
    return handleTestAdminRequest(path, method, url, readBody, actor);
  }

  const db = loadTestDb();

  if (path === "/api/xuong/me") {
    return jsonRes(toTestXuongMe(persona));
  }

  if (path === "/api/xuong/nhan-su") {
    return jsonRes({ ok: true, ...buildPersonnelView(SEED_PERSONNEL_ROWS, actor, today) });
  }

  if (path === "/api/xuong/bao-cao-tuan/nguon") {
    return jsonRes({ ok: true, canEdit: false, serviceAccountEmail: null, sources: [] });
  }

  if (path === "/api/xuong/bao-cao-tuan") {
    const visible = weeklyVisibleTeams(actor, today);
    if (!visible.length) return jsonRes({ ok: false, error: "Đơn vị của bạn không lập báo cáo tuần." }, 403);
    const asked = url.searchParams.get("donVi") as WeeklyTeamId | null;
    if (asked && !visible.includes(asked)) return jsonRes({ ok: false, error: "Bạn không xem được báo cáo đội này." }, 403);
    const unitId = asked ?? (visible.includes(actor.unitId as WeeklyTeamId) ? (actor.unitId as WeeklyTeamId) : visible[0]);
    const currentWeek = currentWeekNow();
    const sentOnly = weeklySentOnly(actor, unitId, today);
    const sentWeeks = Object.values(db.reports)
      .filter((r) => r.unitId === unitId && isWeeklyLocked(r.status))
      .map((r) => r.week)
      .sort()
      .reverse();
    if (sentOnly && !sentWeeks.length) return jsonRes({ ok: false, error: "Đội trưởng chưa gửi báo cáo tuần nào." }, 403);
    const week = url.searchParams.get("tuan") ?? (sentOnly ? (sentWeeks.find((w) => w <= currentWeek) ?? sentWeeks[0]) : currentWeek);
    if (sentOnly && !sentWeeks.includes(week)) return jsonRes({ ok: false, error: "Đội trưởng chưa gửi báo cáo tuần này." }, 403);
    const compiled = compileReport(db, unitId, week);
    const histReps = historyReportsFor(db, unitId, week).filter((r) => !sentOnly || isWeeklyLocked(r.status));
    const histInputs = histReps.map((r) => ({ week: r.week, data: (r.snapshot ?? compileReport(db, unitId, r.week)).data }));
    const view = computeTeamWeek({
      week,
      data: compiled.data,
      issues: compiled.issues,
      status: compiled.rep?.status ?? "draft",
      history: histInputs,
      holidays: holidaysForWeek(week)
    });
    const historyItems: WeeklyHistoryItem[] = histReps.map((r) => {
      const info = (r.snapshot?.data ?? compileReport(db, unitId, r.week).data).info;
      return {
        week: r.week,
        status: r.status,
        bddkPct: info.pmPlanned ? pctOf(info.pmDone ?? 0, info.pmPlanned) : null,
        scdxPct: info.cmTotal ? pctOf(info.cmPassed ?? 0, info.cmTotal) : null,
        sentAt: r.sentAt,
        lateMinutes: 0
      };
    });
    const members = SEED_PERSONNEL_ROWS.assignments
      .filter((a) => a.org_unit_id === unitId)
      .map((a) => SEED_PERSONNEL_ROWS.employees.find((e) => e.id === a.employee_id))
      .filter((e): e is NonNullable<typeof e> => Boolean(e))
      .map((e) => ({ id: e.id, fullName: e.full_name, title: e.title }));

    const allWeeks = [...new Set([currentWeek, week, ...Object.values(db.reports).map((r) => r.week)])].sort().reverse();

    const body: WeeklyTeamResponse = {
      ok: true,
      teams: TEAMS.filter((t) => visible.includes(t.id as WeeklyTeamId)),
      unitId,
      week,
      currentWeek,
      weeks: sentOnly ? sentWeeks : allWeeks,
      deadline: weekDeadline(week),
      permissions: weeklyPermissions(actor, unitId, today),
      specialtyTitle: SPECIALTY_TITLES[unitId],
      report: compiled.rep
        ? {
            id: compiled.rep.id,
            status: compiled.rep.status,
            source: "web",
            syncedAt: null,
            syncedByName: null,
            sentAt: compiled.rep.sentAt,
            sentByName: compiled.rep.sentByName,
            lateMinutes: 0,
            receivedAt: compiled.rep.receivedAt,
            receivedByName: compiled.rep.receivedByName,
            returnedAt: compiled.rep.returnedAt,
            returnReason: compiled.rep.returnReason,
            frozen: isWeeklyLocked(compiled.rep.status) && Boolean(compiled.rep.snapshot)
          }
        : null,
      data: compiled.data,
      issues: compiled.issues,
      view,
      history: historyItems,
      audit: compiled.rep?.audit ?? [],
      source: { configured: false, enabled: false, lastSyncAt: null, lastStatus: null },
      names: NAMES,
      bddkGroups: compiled.data.bddkGroups,
      tasks: sentOnly ? undefined : compiled.tasks,
      nextWeekLeaves: compiled.data.nextWeekLeaves,
      members
    };
    return jsonRes(body);
  }

  if (path === "/api/xuong/bao-cao-tuan/so-lieu" && method === "PUT") {
    const b = readBody<{
      donVi: WeeklyTeamId;
      tuan: IsoWeek;
      cutoffDate?: string | null;
      bddkGroups?: WeeklyBddkGroupRow[];
      cmTotal?: number | null;
      cmPassed?: number | null;
      cmFailed?: number | null;
      cmMonitoring?: number | null;
      cmCarry?: number;
      comment?: string;
      proposal?: string;
      proposalToWorkshop?: boolean;
      monthUpdates?: { month: string; planned: number; done: number }[];
    }>();
    if (!canEditWeeklyBook(actor, b.donVi, today)) return jsonRes({ ok: false, error: "Chỉ Đội trưởng / Tổ trưởng đội này được sửa." }, 403);
    const key = `${b.donVi}|${b.tuan}`;
    const cur = db.reports[key];
    if (cur && isWeeklyLocked(cur.status)) return jsonRes({ ok: false, error: "Báo cáo đã gửi nên đã khóa." }, 409);
    const now = new Date().toISOString();
    db.reports[key] = {
      id: cur?.id ?? `${b.donVi}-${b.tuan}`,
      unitId: b.donVi,
      week: b.tuan,
      status: cur?.status ?? "draft",
      cutoffDate: b.cutoffDate || weekFriday(b.tuan),
      bddkGroups: mergeBddkGroups(DEFAULT_BDDK_GROUPS[b.donVi] ?? [], b.bddkGroups),
      cmTotal: b.cmTotal ?? null,
      cmPassed: b.cmPassed ?? null,
      cmFailed: b.cmFailed ?? null,
      cmMonitoring: b.cmMonitoring ?? null,
      cmCarry: Number.isSafeInteger(b.cmCarry) ? Math.max(0, b.cmCarry ?? 0) : cur?.cmCarry ?? 0,
      comment: b.comment ?? "",
      proposal: b.proposal ?? "",
      proposalToWorkshop: Boolean(b.proposalToWorkshop),
      snapshot: null,
      sentAt: cur?.sentAt ?? null,
      sentByName: cur?.sentByName ?? null,
      receivedAt: cur?.receivedAt ?? null,
      receivedByName: cur?.receivedByName ?? null,
      returnedAt: cur?.returnedAt ?? null,
      returnReason: cur?.returnReason ?? null,
      revisions: cur?.revisions,
      reopenNote: cur?.reopenNote,
      audit: [{ at: now, actorName: actor.fullName, text: "Lưu số liệu tuần (Test)" }, ...(cur?.audit ?? [])]
    };
    if (b.monthUpdates?.length) {
      const list = [...(db.months[b.donVi] ?? [])];
      for (const m of b.monthUpdates) {
        const idx = list.findIndex((x) => x.month === m.month);
        if (idx >= 0) list[idx] = m;
        else list.push(m);
      }
      db.months[b.donVi] = list;
    }
    if (!saveTestDb(db)) return testStorageError();
    return jsonRes({ ok: true, reportId: db.reports[key].id });
  }

  if (path === "/api/xuong/bao-cao-tuan/cong-viec") {
    if (method === "GET") {
      const unitId = (url.searchParams.get("donVi") ?? "tbdl") as WeeklyTeamId;
      const year = Number(url.searchParams.get("year") ?? today.slice(0, 4));
      const kind = url.searchParams.get("kind") as WeeklyTaskKind | null;
      const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
      const items = db.tasks.filter((t) => {
        if (t.orgUnitId !== unitId || t.state !== "xong") return false;
        if (t.doneAt && !t.doneAt.startsWith(String(year))) return false;
        if (kind && t.kind !== kind) return false;
        if (q && ![t.title, t.statusText, t.assigneeText, ...Object.values(t.detail)].join(" ").toLowerCase().includes(q)) return false;
        return true;
      });
      return jsonRes({ ok: true, unitId, year, items });
    }
    if (method === "POST") {
      const b = readBody<{ donVi: WeeklyTeamId; items: { kind: WeeklyTaskKind; detail?: Record<string, string>; assigneeText?: string; progress?: number; statusText?: string }[] }>();
      if (!canEditWeeklyBook(actor, b.donVi, today)) return jsonRes({ ok: false, error: "Không có quyền thêm." }, 403);
      const now = new Date().toISOString();
      const added: WeeklyTaskRecord[] = (b.items ?? []).map((item, idx) => {
        const progress = Math.max(0, Math.min(100, Math.round(Number(item.progress ?? 0) || 0)));
        const done = item.kind !== "khmt" && item.kind !== "tuan_toi" && progress >= 100;
        const detail = item.detail ?? {};
        return {
          id: `local-${Date.now()}-${idx}`,
          orgUnitId: b.donVi,
          kind: item.kind,
          title: deriveTaskTitle(item.kind, detail, "Công việc mới"),
          detail,
          assigneeId: null,
          assigneeText: item.assigneeText ?? "",
          progress,
          statusText: item.statusText ?? "",
          state: done ? "xong" : "mo",
          closed: false,
          doneAt: done ? now : null,
          reportToXuong: false,
          repeatWeekly: false,
          lastConfirmedWeek: null,
          sortOrder: db.tasks.length + idx,
          updatedAt: now
        };
      });
      db.tasks.push(...added);
      if (!saveTestDb(db)) return testStorageError();
      return jsonRes({ ok: true, tasks: added });
    }
    if (method === "PATCH") {
      const b = readBody<{
        donVi: WeeklyTeamId;
        id: string;
        detail?: Record<string, string>;
        assigneeText?: string;
        progress?: number;
        statusText?: string;
        closed?: boolean;
        reportToXuong?: boolean;
        repeatWeekly?: boolean;
        noChangeWeek?: IsoWeek;
      }>();
      if (!canEditWeeklyBook(actor, b.donVi, today)) return jsonRes({ ok: false, error: "Không có quyền sửa." }, 403);
      const idx = db.tasks.findIndex((t) => t.id === b.id && t.orgUnitId === b.donVi);
      if (idx < 0) return jsonRes({ ok: false, error: "Không tìm thấy công việc." }, 404);
      const cur = db.tasks[idx];
      const nextDetail = b.detail ? { ...cur.detail, ...b.detail } : cur.detail;
      const nextProgress = b.progress !== undefined ? b.progress : cur.progress;
      const nextClosed = b.closed !== undefined ? b.closed : cur.closed;
      const done = cur.kind === "bddk_ton" ? nextClosed : cur.kind !== "khmt" && cur.kind !== "tuan_toi" && nextProgress >= 100;
      const now = new Date().toISOString();
      db.tasks[idx] = {
        ...cur,
        detail: nextDetail,
        title: deriveTaskTitle(cur.kind, nextDetail, cur.title),
        assigneeText: b.assigneeText !== undefined ? b.assigneeText : cur.assigneeText,
        progress: nextProgress,
        statusText: b.statusText !== undefined ? b.statusText : cur.statusText,
        closed: nextClosed,
        state: done ? "xong" : "mo",
        doneAt: done ? (cur.doneAt ?? now) : null,
        reportToXuong: b.reportToXuong !== undefined ? b.reportToXuong : cur.reportToXuong,
        repeatWeekly: b.repeatWeekly !== undefined ? b.repeatWeekly : cur.repeatWeekly,
        lastConfirmedWeek: b.noChangeWeek ?? cur.lastConfirmedWeek,
        updatedAt: now
      };
      if (!saveTestDb(db)) return testStorageError();
      return jsonRes({ ok: true, task: db.tasks[idx] });
    }
    if (method === "DELETE") {
      const unitId = url.searchParams.get("donVi") as WeeklyTeamId;
      const id = url.searchParams.get("id") ?? "";
      if (!canEditWeeklyBook(actor, unitId, today)) return jsonRes({ ok: false, error: "Không có quyền xóa." }, 403);
      db.tasks = db.tasks.map((t) => (t.id === id && t.orgUnitId === unitId ? { ...t, state: "huy" } : t));
      if (!saveTestDb(db)) return testStorageError();
      return jsonRes({ ok: true });
    }
  }

  if (path === "/api/xuong/bao-cao-tuan/hanh-dong" && method === "POST") {
    const b = readBody<{ donVi: WeeklyTeamId; tuan: IsoWeek; action: WeeklyAction; lyDo?: string }>();
    const allowed = b.action === "seen" ? canReceiveWeekly(actor, today) : canSendWeekly(actor, b.donVi, today);
    if (!allowed) {
      if (b.action === "seen") return jsonRes({ ok: true, skipped: true });
      return jsonRes({ ok: false, error: b.action === "submit" ? "Chỉ Đội trưởng đội này được gửi báo cáo." : "Chỉ Đội trưởng đội này được cập nhật báo cáo đã gửi." }, 403);
    }
    const key = `${b.donVi}|${b.tuan}`;
    const compiled = compileReport(db, b.donVi, b.tuan);
    const rep = compiled.rep;
    if (!rep && b.action !== "submit") return jsonRes({ ok: false, error: "Tuần này chưa có báo cáo." }, 404);
    const blocking = compiled.issues.filter((i) => i.level === "error").length;
    if (b.action === "seen" && (!rep || rep.receivedAt || !isWeeklyLocked(rep.status))) return jsonRes({ ok: true, skipped: true });
    const problem = weeklyTransitionError(b.action, rep?.status ?? "draft", { blocking });
    if (problem) return jsonRes({ ok: false, error: problem }, 409);
    const teamName = TEAMS.find((t) => t.id === b.donVi)?.name ?? b.donVi;
    const note = (b.lyDo ?? "").trim();

    const now = new Date().toISOString();
    const base: LocalReport = rep ?? {
      id: `${b.donVi}-${b.tuan}`,
      unitId: b.donVi,
      week: b.tuan,
      status: "draft",
      cutoffDate: weekFriday(b.tuan),
      bddkGroups: mergeBddkGroups(DEFAULT_BDDK_GROUPS[b.donVi] ?? [], []),
      cmTotal: null,
      cmPassed: null,
      cmFailed: null,
      cmMonitoring: null,
      cmCarry: 0,
      comment: "",
      proposal: "",
      proposalToWorkshop: false,
      snapshot: null,
      sentAt: null,
      sentByName: null,
      receivedAt: null,
      receivedByName: null,
      returnedAt: null,
      returnReason: null,
      audit: []
    };
    let notification: Parameters<typeof pushTestNotification>[0] | undefined;
    if (b.action === "submit") {
      const resubmit = Boolean(base.sentAt);
      base.status = "pending";
      base.sentAt = now;
      base.sentByName = actor.fullName;
      base.snapshot = { data: compiled.data, issues: compiled.issues };
      base.returnReason = null;
      base.receivedAt = null;
      base.receivedByName = null;
      base.audit.unshift({ at: now, actorName: actor.fullName, text: resubmit ? "Đội trưởng gửi lại bản cập nhật" : "Đội trưởng gửi Quản đốc" });
      notification = {
        roles: [{ role: "manager" }, { role: "deputy_manager" }],
        excludeId: actor.employeeId,
        notice: weeklyNotice({ kind: resubmit ? "resubmitted" : "submitted", unitId: b.donVi, teamName, week: b.tuan, actorName: actor.fullName, note: resubmit ? base.reopenNote ?? null : null })
      };
      base.reopenNote = null;
    } else if (b.action === "reopen") {
      // Cập nhật sau khi gửi: bản đã gửi giữ lại trong lịch sử.
      base.revisions = [{ at: base.sentAt ?? now, snapshot: base.snapshot }, ...(base.revisions ?? [])];
      base.status = "draft";
      base.snapshot = null;
      base.reopenNote = note || null;
      base.audit.unshift({ at: now, actorName: actor.fullName, text: `Đội trưởng mở lại để cập nhật${note ? `: ${note}` : ""}` });
    } else {
      base.receivedAt = now;
      base.receivedByName = actor.fullName;
      base.audit.unshift({ at: now, actorName: actor.fullName, text: "Quản đốc đã xem" });
      const head = testRoleHolders([{ role: "unit_head", scopeUnitId: b.donVi }]);
      notification = {
        employeeIds: head,
        excludeId: actor.employeeId,
        notice: weeklyNotice({ kind: "seen", unitId: b.donVi, teamName, week: b.tuan, actorName: actor.fullName })
      };
    }
    db.reports[key] = base;
    if (!saveTestDb(db)) return testStorageError();
    if (notification) pushTestNotification(notification);
    return jsonRes({ ok: true });
  }

  if (path === "/api/xuong/bao-cao-tuan/xuong") {
    if (method === "GET") {
      if (!canReadApprovedXuongWeekly(actor, today)) return jsonRes({ ok: false, error: "Bạn không có quyền xem báo cáo Xưởng." }, 403);
      const currentWeek = currentWeekNow();
      const approvedOnly = !canViewXuongWeekly(actor, today);
      const approvedWeeks = Object.values(db.prReports)
        .filter((p) => p.status === "da_gui")
        .map((p) => p.week)
        .sort()
        .reverse();
      if (approvedOnly && !approvedWeeks.length) return jsonRes({ ok: false, error: "Chưa có báo cáo Xưởng nào được Quản đốc duyệt." }, 403);
      const week = url.searchParams.get("tuan") ?? (approvedOnly ? (approvedWeeks.find((w) => w <= currentWeek) ?? approvedWeeks[0]) : currentWeek);
      if (approvedOnly && !approvedWeeks.includes(week)) return jsonRes({ ok: false, error: "Báo cáo Xưởng tuần này chưa được Quản đốc duyệt." }, 403);
      if (!isIsoWeek(week)) return jsonRes({ ok: false, error: "Tuần không hợp lệ (yyyy-Www)." }, 400);
      const frozen = db.prReports[week]?.status === "da_gui" ? db.prSnapshots?.[week] : null;
      const snapshot = frozen ?? compileWorkshop(db, week);
      const allWeeks = [...new Set([currentWeek, week, ...Object.values(db.reports).map((r) => r.week)])].sort().reverse();
      const body: WeeklyXuongResponse = {
        ok: true,
        week,
        currentWeek,
        weeks: approvedOnly ? approvedWeeks : allWeeks,
        permissions: weeklyPermissions(actor, actor.unitId ?? "", today),
        teams: snapshotTeams(snapshot, TEAMS),
        view: snapshot.view,
        prReport: db.prReports[week] ?? null,
        names: NAMES
      };
      return jsonRes(body);
    }
    if (method === "PUT") {
      const b = readBody<{ tuan: IsoWeek; backlogText?: string; highlights?: string; qdComment?: string }>();
      if (!canComposeXuongWeekly(actor, today)) return jsonRes({ ok: false, error: "Chỉ Tổng hợp hoặc Quản đốc được soạn." }, 403);
      const cur = db.prReports[b.tuan];
      if (cur?.status === "da_gui") return jsonRes({ ok: false, error: "Báo cáo Xưởng đã duyệt chốt." }, 409);
      db.prReports[b.tuan] = {
        id: cur?.id ?? `pr-${b.tuan}`,
        week: b.tuan,
        status: cur?.status ?? "nhap",
        backlogText: b.backlogText ?? cur?.backlogText ?? "",
        highlights: b.highlights ?? cur?.highlights ?? "",
        qdComment: canApproveXuongWeekly(actor, today) ? (b.qdComment ?? cur?.qdComment ?? "") : (cur?.qdComment ?? ""),
        submittedByName: cur?.submittedByName ?? null,
        submittedAt: cur?.submittedAt ?? null,
        approvedByName: cur?.approvedByName ?? null,
        approvedAt: cur?.approvedAt ?? null,
        frozen: false
      };
      if (!saveTestDb(db)) return testStorageError();
      return jsonRes({ ok: true });
    }
    if (method === "POST") {
      const b = readBody<{ tuan: IsoWeek; action: XuongWeeklyAction }>();
      const allowed = b.action === "chuyen_qd" ? canComposeXuongWeekly(actor, today) : canApproveXuongWeekly(actor, today);
      if (!allowed) return jsonRes({ ok: false, error: "Không có quyền thực hiện thao tác này." }, 403);
      const cur: PrReportRecord = db.prReports[b.tuan] ?? {
        id: `pr-${b.tuan}`,
        week: b.tuan,
        status: "nhap",
        backlogText: "",
        highlights: "",
        qdComment: "",
        submittedByName: null,
        submittedAt: null,
        approvedByName: null,
        approvedAt: null,
        frozen: false
      };
      const err = xuongTransitionError(b.action, cur.status);
      if (err) return jsonRes({ ok: false, error: err }, 409);
      const now = new Date().toISOString();
      if (b.action === "duyet") {
        db.prSnapshots ??= {};
        db.prSnapshots[b.tuan] = compileWorkshop(db, b.tuan);
      } else if (b.action === "tra_lai" && db.prSnapshots) {
        delete db.prSnapshots[b.tuan];
      }
      db.prReports[b.tuan] =
        b.action === "chuyen_qd"
          ? { ...cur, status: "cho_qd", submittedByName: actor.fullName, submittedAt: now }
          : b.action === "duyet"
            ? { ...cur, status: "da_gui", approvedByName: actor.fullName, approvedAt: now, frozen: true }
            : { ...cur, status: "nhap", frozen: false };
      if (!saveTestDb(db)) return testStorageError();
      return jsonRes({ ok: true });
    }
  }

  // Sáng kiến FI: dữ liệu mẫu cục bộ, không đọc/ghi bảng fi_* thật.
  if (path === "/api/xuong/fi" || path.startsWith("/api/xuong/fi/")) {
    return handleTestFiRequest(url, method, init, actor);
  }

  // Kế hoạch nghỉ phép: chạy 100% cục bộ trong localStorage theo đúng vai trò đang đóng vai.
  if (path.startsWith("/api/xuong/nghi-phep")) {
    const isTestAccount = typeof window !== "undefined" && window.localStorage.getItem(TEST_ACCOUNT_KEY) === "1";
    return handleTestLeaveRequest(url, method, init, actor, isTestAccount ? undefined : nativeFetch);
  }

  return null;
};
