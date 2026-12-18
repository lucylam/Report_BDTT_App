/**
 * Giả lập cục bộ (localStorage) cho module Kế hoạch nghỉ phép (/api/xuong/nghi-phep/bang*) trong Chế độ Test.
 * Lần đầu mở 1 đơn vị/tháng: đọc dữ liệu thật (chỉ đọc GET) làm gốc vào localStorage, sau đó mọi thao tác
 * sửa ô, xác nhận, duyệt cấp 1/2, trả lại, mở lại đều chạy bằng logic thật và lưu cục bộ — không ghi lên Supabase.
 */
import { defaultLeaveRow, type MonthKey } from "@/lib/xuong/leave/calendar";
import { leaveDecisionNotice, leavePendingNotice } from "@/lib/xuong/leave/notify";
import { pushTestNotification } from "@/lib/xuong/testNotifyStore";
import { DEFAULT_LEAVE_CODES, isValidLeaveCell, parseLeaveInput } from "@/lib/xuong/leave/codes";
import type { LeavePerson, ShiftPattern } from "@/lib/xuong/leave/types";
import type {
  LeaveApprovalResponse,
  LeaveApprovalUnitView,
  LeaveBalanceRowView,
  LeaveConfigResponse,
  LeaveHolidayView,
  LeavePlanResponse,
  LeaveRowSaved,
  LeaveRowView
} from "@/lib/xuong/leave/view";
import { officialVnHolidaysForYear } from "@/lib/xuong/leave/vnHolidays";
import { BALANCE_SEED_START_MONTH, BALANCE_SEED_YEAR, LEAVE_BALANCES_2026 } from "@/lib/xuong/leave/balances2026";
import type { LeaveBalanceBase } from "@/lib/xuong/leave/sums";
import { applyCellChanges, canEditLeaveRow, needsLeaveConfirm, canRequestLeaveChange, checkPlanAction, NVX_UNIT, type LeavePlanAction } from "@/lib/xuong/leave/workflow";
import { canXuong, getViewableUnitIds, getXuongToday, isXuongManager, isXuongViewer } from "@/lib/xuong/permissions";
import { SEED_PERSONNEL_ROWS } from "@/lib/xuong/testPersonas";
import type { XuongActor } from "@/lib/xuong/types";

// v2: bản v1 lưu bảng điền sẵn chưa có ngày lễ (01/01 vẫn NM). v3: có quỹ phép thật 2026 → đổi khóa để bỏ bản cũ.
export const TEST_LEAVE_DB_KEY = "xuong_test_leave_v3";

type LeaveCache = Record<string, LeavePlanResponse>;

const loadLeaveCache = (): LeaveCache => {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(TEST_LEAVE_DB_KEY);
    if (raw) return JSON.parse(raw) as LeaveCache;
  } catch {
    // ignore corrupt cache
  }
  return {};
};

const saveLeaveCache = (cache: LeaveCache): void => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TEST_LEAVE_DB_KEY, JSON.stringify(cache));
  } catch {
    // ignore quota error
  }
};

export const resetTestLeaveCache = (): void => {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TEST_LEAVE_DB_KEY);
};

const jsonRes = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Tính lại units, permissions, me, canEdit/canRequestChange của LeavePlanResponse theo vai trò đóng vai. */
const applyActorToPlanResponse = (base: LeavePlanResponse, actor: XuongActor, today: string): LeavePlanResponse => {
  const allowedIds = getViewableUnitIds(
    actor,
    base.units.map((u) => u.id),
    today
  );
  const units = base.units.filter((u) => allowedIds.includes(u.id));
  const unit = base.unit;
  const planRef = base.plan ? { unitId: unit.id, status: base.plan.status } : null;
  const viewAudit =
    Boolean(base.plan) && (isXuongManager(actor, today) || canXuong(actor, "plan.decideChange", { unitId: unit.id, today }));

  return {
    ...base,
    units,
    me: { employeeId: actor.employeeId, fullName: actor.fullName },
    permissions: {
      editUnit: canXuong(actor, "plan.editUnit", { unitId: unit.id, today }),
      approveL1: unit.id !== NVX_UNIT && canXuong(actor, "plan.approveL1", { unitId: unit.id, today }),
      approveL2: canXuong(actor, "plan.approveL2", { unitId: unit.id, today }),
      returnPlan: isXuongManager(actor, today),
      reopen: isXuongManager(actor, today),
      exportAnnex: canXuong(actor, "annex.export", { unitId: unit.id, today }),
      viewAudit,
      decideChange: canXuong(actor, "plan.decideChange", { unitId: unit.id, today })
    },
    rows: base.rows.map((r) => ({
      ...r,
      canEdit: planRef ? canEditLeaveRow(actor, planRef, r.person.id, today, r.person.crew) : false,
      canRequestChange: planRef ? canRequestLeaveChange(actor, planRef, r.person.id, today) : false
    }))
  };
};

const TEST_SHIFT_PATTERN: ShiftPattern = {
  anchor: "2026-01-01",
  cycle: ["N", "N", "Đ", "Đ", "", "", "", ""],
  crewOffset: 2
};

const ALL_SEED_UNITS = SEED_PERSONNEL_ROWS.units.map((u) => ({
  id: u.id,
  name: u.name,
  shortName: u.short_name
}));

/** Ngày lễ chính thức trong 1 tháng (yyyy-mm), tính bằng code như bảng thật (loadHolidays). */
export const testHolidaysForMonth = (month: string): LeaveHolidayView[] =>
  officialVnHolidaysForYear(Number(month.slice(0, 4))).filter((item) => item.day.startsWith(`${month}-`));

const SEED_BALANCE_BY_ID = new Map(LEAVE_BALANCES_2026.map((row) => [row.employeeId, row]));
const SEED_START = BALANCE_SEED_START_MONTH.slice(0, 7);

/**
 * Quỹ phép trong Chế độ Test = số thật năm 2026 (mốc 12/2026). Test không có bảng đã duyệt trước mốc,
 * nên phần cố định của tháng mốc = số dư mở đầu. Tháng/năm khác: chưa có quỹ (như bảng thật).
 */
export const testBalanceBase = (employeeId: string, month: string): LeaveBalanceBase | null => {
  const row = SEED_BALANCE_BY_ID.get(employeeId);
  if (!row || month !== SEED_START) return null;
  return { phepDuocNghi: row.entitledDays, phepConTruoc: row.openingDays, gioNbConTruoc: row.openingCompHours };
};

const testBalanceView = (
  employeeId: string,
  month: string
): Pick<LeaveBalanceRowView, "phepDuocNghi" | "startMonth" | "tonPhepDau" | "tonGioNbDau" | "note" | "phepConTruoc" | "gioNbConTruoc"> => {
  const row = Number(month.slice(0, 4)) === BALANCE_SEED_YEAR ? SEED_BALANCE_BY_ID.get(employeeId) : undefined;
  if (!row) {
    return { phepDuocNghi: null, startMonth: null, tonPhepDau: null, tonGioNbDau: null, note: null, phepConTruoc: null, gioNbConTruoc: null };
  }
  const base = testBalanceBase(employeeId, month);
  return {
    phepDuocNghi: row.entitledDays,
    startMonth: SEED_START,
    tonPhepDau: row.openingDays,
    tonGioNbDau: row.openingCompHours,
    note: row.note,
    phepConTruoc: base?.phepConTruoc ?? null,
    gioNbConTruoc: base?.gioNbConTruoc ?? null
  };
};

type AppendixRow = { unit: string; id: string; cells: string[]; crew: number | null };
const decemberMemos: Record<string, string> = {
  tbdl: "12/TTr - TBĐL", tbhtdk: "13/TTr-TBHTĐK", tbch: "12/TTr-TBCH-2026", tructa: "12/TTr - TCĐK"
};
const newEmployeeNote = "Số ngày phép sẽ nghỉ theo lũy kế số tháng làm việc vì đây là nhân sự mới.";

export const buildLocalSeedLeavePlan = (unitId: string, month: string, actor: XuongActor, today: string, appendix?: AppendixRow[]): LeavePlanResponse => {
  const holidays = testHolidaysForMonth(month);
  const holidaySet = new Set(holidays.map((item) => item.day));
  const unitMeta = SEED_PERSONNEL_ROWS.units.find((u) => u.id === unitId) ?? SEED_PERSONNEL_ROWS.units[0];
  const empById = new Map(SEED_PERSONNEL_ROWS.employees.map((e) => [e.id, e]));
  const members = appendix
    ? appendix.filter(row => row.unit === unitId).map(row => ({ employee_id: row.id, crew: row.crew || null }))
    : SEED_PERSONNEL_ROWS.assignments.filter(a => a.org_unit_id === unitId);
  const rows: LeaveRowView[] = members
    .flatMap<LeaveRowView>((a) => {
      const emp = empById.get(a.employee_id);
      if (!emp) return [];
      const person: LeavePerson = {
        id: emp.id,
        fullName: emp.full_name,
        title: appendix && unitId === "tructa" && emp.id === "001038" ? "Tổ trưởng" : emp.title,
        workMode: emp.work_mode,
        crew: a.crew
      };
      const defaults = defaultLeaveRow(person, month, holidaySet, TEST_SHIFT_PATTERN);
      return [
        {
          person,
          cells: [...(appendix?.find(row => row.unit === unitId && row.id === emp.id)?.cells ?? defaults)],
          defaults,
          note: appendix && ["001496", "001506"].includes(emp.id) ? newEmployeeNote : "",
          confirmedAt: null,
          adjustedDays: [],
          balanceBase: testBalanceBase(emp.id, month),
          canEdit: false,
          canRequestChange: false,
          updatedAt: null
        }
      ];
    });

  const base: LeavePlanResponse = {
    ok: true,
    month,
    unit: { id: unitMeta.id, name: unitMeta.name, shortName: unitMeta.short_name },
    units: ALL_SEED_UNITS,
    plan: {
      id: `test-plan-${unitId}-${month}`,
      unitId,
      month,
      status: "draft",
      l1By: null,
      l1ByName: null,
      l1At: null,
      qdBy: null,
      qdByName: null,
      qdAt: null,
      returnedByName: null,
      returnedAt: null,
      returnReason: null,
      reopenedByName: null,
      reopenedAt: null,
      reopenReason: null,
      toTrinhNo: appendix ? decemberMemos[unitId] ?? null : null
    },
    canCreate: true,
    rows,
    codes: DEFAULT_LEAVE_CODES,
    holidays,
    shiftPattern: TEST_SHIFT_PATTERN,
    me: { employeeId: actor.employeeId, fullName: actor.fullName },
    permissions: {
      editUnit: false,
      approveL1: false,
      approveL2: false,
      returnPlan: false,
      reopen: false,
      exportAnnex: false,
      viewAudit: false,
      decideChange: false
    },
    changeRequests: [],
    audit: []
  };

  return applyActorToPlanResponse(base, actor, today);
};

const loadOrBuildCachedPlan = async (
  unitId: string,
  month: string,
  actor: XuongActor,
  today: string,
  cache: LeaveCache,
  nativeFetch?: typeof window.fetch
): Promise<LeavePlanResponse> => {
  const key = `${unitId}|${month}`;
  let cached = cache[key];
  if (month === "2026-12" && (process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_XUONG_TEST_MODE === "1")) {
    const versionedId = "test-december-appendix-" + unitId;
    if (cached?.plan?.id !== versionedId) {
      const appendix = (await import("./leave/december2026.json")).default;
      const seed = buildLocalSeedLeavePlan(unitId, month, actor, today, appendix);
      // Keep prior simulations accessible under their original storage entry.
      if (cached?.plan) cache["archive|" + key] = cached;
      cached = { ...seed, plan: { ...seed.plan!, id: versionedId } };
    }
  }
  if (!cached && nativeFetch) {
    try {
      const realRes = await nativeFetch(`/api/xuong/nghi-phep/bang?donVi=${encodeURIComponent(unitId)}&thang=${encodeURIComponent(month)}`, {
        cache: "no-store"
      });
      if (realRes.ok) {
        cached = (await realRes.json()) as LeavePlanResponse;
      }
    } catch {
      // ignore network error and fall back to local seed
    }
  }
  if (!cached) {
    cached = buildLocalSeedLeavePlan(unitId, month, actor, today);
  }
  cache[key] = cached;
  saveLeaveCache(cache);
  return cached;
};

const buildTestLeaveConfig = (month: string, actor: XuongActor, today: string): LeaveConfigResponse => {
  const year = Number(month.slice(0, 4));
  const seeAll = canXuong(actor, "balance.edit", { today }) || isXuongViewer(actor, today);
  const empById = new Map(SEED_PERSONNEL_ROWS.employees.map((e) => [e.id, e]));
  const balances: LeaveBalanceRowView[] = SEED_PERSONNEL_ROWS.units.flatMap((unit) =>
    SEED_PERSONNEL_ROWS.assignments
      .filter((a) => a.org_unit_id === unit.id)
      .filter(
        (a) =>
          seeAll ||
          a.employee_id === actor.employeeId ||
          canXuong(actor, "balance.viewUnit", { unitId: unit.id, today })
      )
      .flatMap<LeaveBalanceRowView>((a) => {
        const emp = empById.get(a.employee_id);
        if (!emp) return [];
        return [
          {
            employeeId: emp.id,
            fullName: emp.full_name,
            unitId: unit.id,
            unitName: unit.name,
            year,
            ...testBalanceView(emp.id, month)
          }
        ];
      })
  );
  return {
    ok: true,
    year,
    month,
    codes: DEFAULT_LEAVE_CODES,
    holidays: officialVnHolidaysForYear(year),
    shiftPattern: TEST_SHIFT_PATTERN,
    deadlines: null,
    balances,
    adjustments: [],
    // Chế độ Test chỉ xem: ghi quỹ phép/ngày lễ bị chặn để bảo vệ dữ liệu thật.
    canEditBalances: false,
    canEditHolidays: false
  };
};

export const handleTestLeaveRequest = async (
  url: URL,
  method: string,
  init: RequestInit | undefined,
  actor: XuongActor,
  nativeFetch?: typeof window.fetch
): Promise<Response | null> => {
  const path = url.pathname;
  const today = getXuongToday();

  // GET /api/xuong/nghi-phep/danh-muc (Quỹ phép): tài khoản test không có phiên thật nên trả dữ liệu mẫu.
  if (path === "/api/xuong/nghi-phep/danh-muc" && method === "GET" && !nativeFetch) {
    const month = url.searchParams.get("thang") ?? today.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) return jsonRes({ ok: false, error: "Tháng không hợp lệ (yyyy-mm)." }, 400);
    return jsonRes(buildTestLeaveConfig(month, actor, today));
  }

  // 0. GET /api/xuong/nghi-phep/duyet (màn Duyệt cho Trưởng đơn vị & Quản đốc)
  if (path === "/api/xuong/nghi-phep/duyet" && method === "GET") {
    const month = url.searchParams.get("thang") ?? today.slice(0, 7);
    const manager = isXuongManager(actor, today);
    const units = ALL_SEED_UNITS.filter((u) => manager || canXuong(actor, "plan.decideChange", { unitId: u.id, today }));
    if (!units.length) return jsonRes({ ok: false, error: "Chỉ Đội trưởng, Tổ trưởng TC và Quản đốc dùng màn Duyệt." }, 403);

    const cache = loadLeaveCache();
    const result: LeaveApprovalUnitView[] = [];
    for (const u of units) {
      const cached = await loadOrBuildCachedPlan(u.id, month, actor, today, cache, nativeFetch);
      result.push({
        unit: cached.unit,
        planId: cached.plan?.id ?? null,
        status: cached.plan?.status ?? null,
        confirmed: cached.rows.filter((r) => Boolean(r.confirmedAt) && needsLeaveConfirm(r.person)).length,
        total: cached.rows.filter((r) => needsLeaveConfirm(r.person)).length,
        errors: 0,
        warnings: 0,
        l1ByName: cached.plan?.l1ByName ?? null,
        l1At: cached.plan?.l1At ?? null,
        qdByName: cached.plan?.qdByName ?? null,
        qdAt: cached.plan?.qdAt ?? null,
        returnReason: cached.plan?.returnReason ?? null,
        qdNote: cached.plan?.qdNote ?? null
      });
    }
    const body: LeaveApprovalResponse = { ok: true, month, units: result, changeRequests: [], isManager: manager };
    return jsonRes(body);
  }

  // 1. GET /api/xuong/nghi-phep/bang
  if (path === "/api/xuong/nghi-phep/bang" && method === "GET") {
    const month = url.searchParams.get("thang") ?? today.slice(0, 7);
    const wanted = url.searchParams.get("donVi");
    const allUnitIds = ALL_SEED_UNITS.map((u) => u.id);
    const viewable = getViewableUnitIds(actor, allUnitIds, today);
    if (!viewable.length) return jsonRes({ ok: false, error: "Bạn không có quyền xem bảng kế hoạch nghỉ phép." }, 403);
    const unitId =
      wanted && viewable.includes(wanted)
        ? wanted
        : !wanted
          ? (viewable.includes(actor.unitId ?? "") ? (actor.unitId as string) : viewable[0])
          : null;
    if (!unitId) return jsonRes({ ok: false, error: "Bạn không xem được bảng của đơn vị này." }, 403);

    const cache = loadLeaveCache();
    const cached = await loadOrBuildCachedPlan(unitId, month, actor, today, cache, nativeFetch);
    return jsonRes(applyActorToPlanResponse(cached, actor, today));
  }

  // 2. PATCH /api/xuong/nghi-phep/bang (lưu ô & ghi chú cục bộ)
  if (path === "/api/xuong/nghi-phep/bang" && method === "PATCH") {
    const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
      planId?: string;
      changes?: { employeeId: string; day: number; value: string }[];
      notes?: { employeeId: string; note: string }[];
    };
    const cache = loadLeaveCache();
    const hitKey = Object.keys(cache).find((k) => cache[k]?.plan?.id === body.planId);
    if (!hitKey) return jsonRes({ ok: false, error: "Không tìm thấy bảng kế hoạch trong bộ nhớ test." }, 404);
    const planResp = cache[hitKey];
    if (!planResp.plan) return jsonRes({ ok: false, error: "Bảng chưa được tạo." }, 404);
    const planRef = { unitId: planResp.unit.id, status: planResp.plan.status };

    const byEmp = new Map<string, { day: number; value: string }[]>();
    for (const raw of body.changes ?? []) {
      const parsed = parseLeaveInput(raw.value, planResp.codes);
      if (parsed === null || !isValidLeaveCell(parsed, planResp.codes)) {
        return jsonRes({ ok: false, error: `Không có mã "${raw.value}".` }, 400);
      }
      const list = byEmp.get(raw.employeeId) ?? [];
      list.push({ day: raw.day, value: parsed });
      byEmp.set(raw.employeeId, list);
    }
    const noteByEmp = new Map<string, string>();
    for (const raw of body.notes ?? []) noteByEmp.set(raw.employeeId, String(raw.note ?? "").slice(0, 2000));

    const now = new Date().toISOString();
    const saved: LeaveRowSaved[] = [];
    let skipped = 0;

    const nextRows = planResp.rows.map((row) => {
      const changes = byEmp.get(row.person.id) ?? [];
      const newNote = noteByEmp.get(row.person.id);
      if (!changes.length && newNote === undefined) return row;
      if (!canEditLeaveRow(actor, planRef, row.person.id, today, row.person.crew)) {
        skipped += changes.length + (newNote !== undefined ? 1 : 0);
        return row;
      }
      const applied = applyCellChanges(row.cells, changes);
      const note = newNote !== undefined ? newNote : row.note;
      const confirmedAt = row.confirmedAt && row.person.id === actor.employeeId ? null : row.confirmedAt;
      const updated = { ...row, cells: applied.cells, note, confirmedAt, updatedAt: now };
      saved.push({ employeeId: row.person.id, cells: updated.cells, note: updated.note, confirmedAt: updated.confirmedAt, updatedAt: now });
      return updated;
    });

    cache[hitKey] = { ...planResp, rows: nextRows };
    saveLeaveCache(cache);
    return jsonRes({ ok: true, saved, skipped });
  }

  // 3. POST /api/xuong/nghi-phep/bang/hanh-dong (xác nhận, duyệt cấp 1/2, trả lại, mở lại)
  if (path === "/api/xuong/nghi-phep/bang/hanh-dong" && method === "POST") {
    const body = JSON.parse(typeof init?.body === "string" ? init.body : "{}") as {
      planId?: string;
      action?: LeavePlanAction;
      reason?: string;
      toTrinhNo?: string;
    };
    if (!body.planId || !body.action) return jsonRes({ ok: false, error: "Thiếu bảng hoặc thao tác." }, 400);
    const cache = loadLeaveCache();
    const hitKey = Object.keys(cache).find((k) => cache[k]?.plan?.id === body.planId);
    if (!hitKey) return jsonRes({ ok: false, error: "Không tìm thấy bảng kế hoạch trong bộ nhớ test." }, 404);
    const planResp = cache[hitKey];
    if (!planResp.plan) return jsonRes({ ok: false, error: "Bảng chưa tồn tại." }, 404);

    const check = checkPlanAction(body.action, {
      actor,
      plan: { unitId: planResp.unit.id, status: planResp.plan.status },
      rowOwnerIds: planResp.rows.map((r) => r.person.id),
      errorCount: 0,
      reason: (body.reason ?? "").trim(),
      today
    });
    if (!check.ok) return jsonRes({ ok: false, error: check.error }, check.status);

    const now = new Date().toISOString();
    let nextPlan = { ...planResp.plan };
    let nextRows = planResp.rows;

    if (body.action === "confirm" || body.action === "unconfirm") {
      nextRows = planResp.rows.map((r) =>
        r.person.id === actor.employeeId ? { ...r, confirmedAt: body.action === "confirm" ? now : null, updatedAt: now } : r
      );
    } else if (body.action === "setToTrinh") {
      nextPlan = { ...nextPlan, toTrinhNo: (body.toTrinhNo ?? "").trim() || null };
    } else {
      nextPlan = {
        ...nextPlan,
        status: check.nextStatus,
        ...(body.action === "approveL1" ? { l1At: now, l1ByName: actor.fullName } : {}),
        ...(body.action === "approveL2" ? { qdAt: now, qdByName: actor.fullName, qdNote: (body.reason ?? "").trim() || null } : {}),
        ...(body.action === "return" ? { returnReason: (body.reason ?? "").trim() } : {})
      };
    }

    cache[hitKey] = { ...planResp, plan: nextPlan, rows: nextRows };
    saveLeaveCache(cache);
    // Chuông thông báo giả lập (đổi vai để thấy).
    const month = planResp.month as MonthKey;
    if (body.action === "approveL1") {
      pushTestNotification({
        roles: [{ role: "manager" }, { role: "deputy_manager" }],
        excludeId: actor.employeeId,
        notice: leavePendingNotice({ unitId: planResp.unit.id, unitName: planResp.unit.name, month, actorName: actor.fullName })
      });
    } else if (body.action === "approveL2" || body.action === "return") {
      pushTestNotification({
        roles: [{ role: "unit_head", scopeUnitId: planResp.unit.id }],
        excludeId: actor.employeeId,
        notice: leaveDecisionNotice({
          decision: body.action,
          unitId: planResp.unit.id,
          unitName: planResp.unit.name,
          month,
          actorName: actor.fullName,
          note: (body.reason ?? "").trim() || null
        })
      });
    }
    return jsonRes({ ok: true, status: nextPlan.status });
  }

  // Các thao tác ghi khác của nghỉ phép tạm chặn để bảo vệ DB thật
  if (method !== "GET") {
    return jsonRes(
      { ok: false, error: "Thao tác này đang tạm khóa trong Chế độ Test để bảo vệ dữ liệu thật trên Supabase." },
      403
    );
  }
  return null;
};
