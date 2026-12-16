/**
 * Giả lập API /api/xuong/nghi-phep/* cho e2e (không cần DB). Trạng thái giữ trong bộ nhớ của test,
 * nên đi được cả luồng: điền → xác nhận → trưởng đơn vị duyệt → QĐ duyệt → phụ lục.
 */
import type { Page, Route } from "@playwright/test";
import { defaultLeaveRow, isMonthKey, type MonthKey } from "@/lib/xuong/leave/calendar";
import { DEFAULT_LEAVE_CODES } from "@/lib/xuong/leave/codes";
import type { LeavePerson, LeavePlanStatus } from "@/lib/xuong/leave/types";
import type { LeavePlanResponse } from "@/lib/xuong/leave/view";

export type LeaveMockUser = "ktv" | "lead" | "qd";

export const LEAVE_MONTH: MonthKey = "2027-02";

const UNIT = { id: "tbdl", name: "Đội TB Đo lường", shortName: "TBĐL" };

const PEOPLE: readonly LeavePerson[] = [
  { id: "000332", fullName: "Nguyễn Thanh Hải", title: "Đội trưởng", workMode: "office", crew: null },
  { id: "000901", fullName: "Trần Văn An", title: "Kỹ sư", workMode: "office", crew: null },
  { id: "000902", fullName: "Lê Thị Bình", title: "Kỹ thuật viên", workMode: "office", crew: null },
  { id: "000329", fullName: "Huỳnh Chí Hiền", title: "Kỹ thuật viên", workMode: "office", crew: null },
  { id: "000903", fullName: "Phạm Minh Châu", title: "Kỹ thuật viên", workMode: "office", crew: null },
  { id: "000904", fullName: "Võ Quốc Dũng", title: "Kỹ thuật viên", workMode: "office", crew: null }
];

const HOLIDAYS = ["04", "05", "06", "07", "08", "09", "10"].map((d) => ({ day: `2027-02-${d}`, name: "Tết Nguyên đán" }));

const ME: Record<LeaveMockUser, { employeeId: string; fullName: string; title: string; unitId: string; unitName: string; roles: unknown[] }> = {
  ktv: { employeeId: "000329", fullName: "Huỳnh Chí Hiền", title: "Kỹ thuật viên", unitId: "tbdl", unitName: UNIT.name, roles: [] },
  lead: {
    employeeId: "000332",
    fullName: "Nguyễn Thanh Hải",
    title: "Đội trưởng",
    unitId: "tbdl",
    unitName: UNIT.name,
    roles: [{ role: "unit_head", label: "Đội trưởng", scopeUnitId: "tbdl", validTo: null }]
  },
  qd: {
    employeeId: "000101",
    fullName: "Quách Kía",
    title: "Quản đốc",
    unitId: "nvx",
    unitName: "Nhân viên Xưởng",
    roles: [{ role: "manager", label: "Quản đốc", scopeUnitId: null, validTo: null }]
  }
};

export interface LeaveMockState {
  status: LeavePlanStatus;
  rows: Map<string, { cells: string[]; note: string; confirmedAt: string | null }>;
  patches: unknown[];
  actions: string[];
  /** Lý do / nhận xét của thao tác gần nhất. */
  lastReason?: string;
  toTrinhNo: string | null;
}

export const createLeaveState = (): LeaveMockState => {
  const holidays = new Set(HOLIDAYS.map((item) => item.day));
  return {
    status: "draft",
    rows: new Map(
      PEOPLE.map((person) => [person.id, { cells: defaultLeaveRow(person, LEAVE_MONTH, holidays, null), note: "", confirmedAt: null }])
    ),
    patches: [],
    actions: [],
    toTrinhNo: null
  };
};

const defaults = (person: LeavePerson, month = LEAVE_MONTH): string[] =>
  defaultLeaveRow(person, month, new Set(HOLIDAYS.map((item) => item.day)), null);

const planResponse = (state: LeaveMockState, user: LeaveMockUser, month: MonthKey): LeavePlanResponse => {
  const me = ME[user];
  const open = state.status === "draft" || state.status === "returned";
  const lead = user === "lead";
  const qd = user === "qd";
  return {
    ok: true,
    month,
    unit: UNIT,
    units: qd ? [UNIT, { id: "tbch", name: "Đội TB Chấp hành", shortName: "TBCH" }] : [UNIT],
    plan: {
      id: "plan-tbdl",
      unitId: UNIT.id,
      month: `${month}-01`,
      status: state.status,
      l1By: null,
      l1ByName: state.status !== "draft" ? "Nguyễn Thanh Hải" : null,
      l1At: state.status !== "draft" ? "2027-01-25T02:00:00Z" : null,
      qdBy: null,
      qdByName: state.status === "approved" ? "Quách Kía" : null,
      qdAt: state.status === "approved" ? "2027-01-27T02:00:00Z" : null,
      returnedByName: null,
      returnedAt: null,
      returnReason: null,
      reopenedByName: null,
      reopenedAt: null,
      reopenReason: null,
      toTrinhNo: state.toTrinhNo
    },
    canCreate: true,
    rows: PEOPLE.map((person, index) => {
      const row = state.rows.get(person.id)!;
      const self = person.id === me.employeeId;
      const defaultCells = defaults(person, month);
      return {
        person,
        cells: month === LEAVE_MONTH ? row.cells : defaultCells,
        defaults: defaultCells,
        note: row.note,
        confirmedAt: row.confirmedAt,
        adjustedDays: [],
        balanceBase: { phepDuocNghi: 15 + index, phepConTruoc: 12 + index, gioNbConTruoc: index * 4 },
        canEdit: state.status === "approved" ? false : self ? open : lead || qd,
        canRequestChange: self && state.status === "approved",
        updatedAt: null
      };
    }),
    codes: DEFAULT_LEAVE_CODES,
    holidays: HOLIDAYS,
    shiftPattern: null,
    me: { employeeId: me.employeeId, fullName: me.fullName },
    permissions: {
      editUnit: lead || qd,
      approveL1: lead,
      approveL2: qd,
      returnPlan: qd,
      reopen: qd,
      exportAnnex: lead || qd,
      viewAudit: lead || qd,
      decideChange: lead || qd
    },
    changeRequests: [],
    audit: []
  };
};

const json = (route: Route, body: unknown, status = 200): Promise<void> => route.fulfill({ status, json: body });

export const mockLeaveApi = async (page: Page, user: LeaveMockUser, state: LeaveMockState): Promise<void> => {
  const me = ME[user];
  await page.route("**/api/xuong/me", (route) =>
    json(route, {
      ok: true,
      actor: me,
      scopeLabel: user === "qd" ? "Phạm vi: Toàn Xưởng" : user === "lead" ? "Phạm vi: Đội TB Đo lường" : "Phạm vi: Dòng của tôi",
      access: { viewAllUnits: user === "qd", configAdmin: false, auditView: user !== "ktv" }
    })
  );
  await page.route("**/api/modules", (route) => json(route, { ok: true, modules: [] }));

  await page.route(/\/api\/xuong\/nghi-phep\/bang\?/, (route) => {
    const month = new URL(route.request().url()).searchParams.get("thang");
    return json(route, planResponse(state, user, month && isMonthKey(month) ? month : LEAVE_MONTH));
  });
  // PATCH gửi tới /bang (không query).
  await page.route(/\/api\/xuong\/nghi-phep\/bang$/, async (route) => {
    const request = route.request();
    const body = request.postDataJSON() as {
      changes?: { employeeId: string; day: number; value: string }[];
      notes?: { employeeId: string; note: string }[];
    };
    state.patches.push(body);
    const touched = new Set<string>();
    for (const change of body.changes ?? []) {
      const row = state.rows.get(change.employeeId);
      if (!row) continue;
      row.cells[change.day] = change.value;
      if (change.employeeId === me.employeeId) row.confirmedAt = null;
      touched.add(change.employeeId);
    }
    for (const item of body.notes ?? []) {
      const row = state.rows.get(item.employeeId);
      if (row) row.note = item.note;
      touched.add(item.employeeId);
    }
    return json(route, {
      ok: true,
      saved: [...touched].map((id) => ({ employeeId: id, ...state.rows.get(id)!, updatedAt: null })),
      skipped: 0
    });
  });

  await page.route("**/api/xuong/nghi-phep/bang/hanh-dong", async (route) => {
    const body = route.request().postDataJSON() as { action: string; toTrinhNo?: string; reason?: string };
    state.actions.push(body.action);
    state.lastReason = body.reason;
    const row = state.rows.get(me.employeeId);
    switch (body.action) {
      case "confirm":
        if (row) row.confirmedAt = "2027-01-22T03:00:00Z";
        break;
      case "unconfirm":
        if (row) row.confirmedAt = null;
        break;
      case "approveL1":
        state.status = "pending";
        break;
      case "approveL2":
        state.status = "approved";
        break;
      case "return":
        state.status = "returned";
        break;
      case "reopen":
        state.status = "draft";
        break;
      case "setToTrinh":
        state.toTrinhNo = body.toTrinhNo || null;
        break;
    }
    return json(route, { ok: true, status: state.status });
  });

  await page.route(/\/api\/xuong\/nghi-phep\/duyet\?/, (route) => {
    const confirmed = [...state.rows.values()].filter((row) => row.confirmedAt).length;
    return json(route, {
      ok: true,
      month: LEAVE_MONTH,
      isManager: user === "qd",
      changeRequests: [],
      units: [
        {
          unit: UNIT,
          planId: "plan-tbdl",
          status: state.status,
          confirmed,
          total: PEOPLE.length,
          errors: 0,
          warnings: 1,
          l1ByName: state.status !== "draft" ? "Nguyễn Thanh Hải" : null,
          l1At: state.status !== "draft" ? "2027-01-25T02:00:00Z" : null,
          qdByName: null,
          qdAt: null,
          returnReason: null
        }
      ]
    });
  });

  await page.route(/\/api\/xuong\/nghi-phep\/tra-cuu\?/, (route) => {
    const url = new URL(route.request().url());
    const people = PEOPLE.map((person) => ({ id: person.id, fullName: person.fullName, title: person.title, unitId: UNIT.id, unitName: UNIT.name }));
    const nv = url.searchParams.get("nv");
    if (!nv) return json(route, { ok: true, month: LEAVE_MONTH, people });
    const from = url.searchParams.get("tu") ?? `${LEAVE_MONTH}-01`;
    const to = url.searchParams.get("den") ?? from;
    const row = state.rows.get(nv)!;
    const dayView = (iso: string) => {
      const inMonth = iso.startsWith(LEAVE_MONTH);
      const code = inMonth ? row.cells[Number(iso.slice(8)) - 1] ?? "" : "";
      const def = DEFAULT_LEAVE_CODES.find((item) => item.code === code);
      return { day: iso, code, codeName: def?.name ?? null, away: Boolean(def?.away), adjusted: false, planStatus: inMonth ? state.status : null };
    };
    const shift = (iso: string, n: number): string => {
      const d = new Date(`${iso}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + n);
      return d.toISOString().slice(0, 10);
    };
    const days = [];
    for (let d = from; d <= to; d = shift(d, 1)) days.push(dayView(d));
    const strip = [];
    for (let i = -3; i <= 3; i += 1) strip.push(dayView(shift(from, i)));
    return json(route, {
      ok: true,
      person: people.find((item) => item.id === nv),
      from,
      to,
      days,
      strip,
      note: row.note,
      phepCon: 11,
      gioNbCon: 8,
      canLogAdhoc: true,
      adhoc: []
    });
  });
};

/** Ngày 1-based của ô trong tháng thử. */
export const leaveDayIndex = (day: number): number => day - 1;
