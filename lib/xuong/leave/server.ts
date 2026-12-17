/**
 * Đọc/ghi dữ liệu kế hoạch nghỉ phép (lv_*) bằng service role. Chỉ gọi từ API server,
 * SAU khi đã có XuongActor (getXuongContext). Quyền kiểm ở route bằng permissions.ts/workflow.ts.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { activeApproval, lastApproval, loadApprovals, type ApprovalRecord } from "@/lib/xuong/approvals";
import { writeXuongAudit } from "@/lib/xuong/audit";
import { auditActorLabel, readDelegationTag } from "@/lib/xuong/delegation";
import { canXuong, getViewableUnitIds, getXuongToday, isXuongManager } from "@/lib/xuong/permissions";
import type { XuongActor } from "@/lib/xuong/types";
import {
  dateToMonth,
  daysInMonth,
  defaultLeaveRow,
  formatVnDateTime,
  monthToDate,
  shiftMonth,
  type MonthKey
} from "@/lib/xuong/leave/calendar";
import { leaveRowIssues } from "@/lib/xuong/leave/checks";
import { computeLeaveBalance, type LeaveBalanceBase } from "@/lib/xuong/leave/sums";
import type {
  LeaveAdjustment,
  LeaveBalanceInput,
  LeaveCode,
  LeaveHistoryRow,
  LeaveIssue,
  LeavePerson,
  LeavePlanStatus,
  ShiftPattern
} from "@/lib/xuong/leave/types";
import type {
  LeaveAuditView,
  LeaveChangeRequestView,
  LeaveHolidayView,
  LeavePlanHeader,
  LeaveUnitRef
} from "@/lib/xuong/leave/view";
import { canDecideLeaveChange, compareLeavePeople, LEAVE_STATUS_LABELS } from "@/lib/xuong/leave/workflow";
import { mergeOfficialVnHolidays } from "@/lib/xuong/leave/vnHolidays";

export class LeaveDbError extends Error {}

type Result<T> = { readonly data: T | null; readonly error: { readonly message: string } | null };

const must = <T>(result: Result<T>, fallback: T): T => {
  if (result.error) throw new LeaveDbError(result.error.message);
  return result.data ?? fallback;
};

const isMissingLeaveSchema = (message: string): boolean => /lv_(codes|plans|plan_rows|balances|holidays)/i.test(message);

export const leaveErrorResponse = (error: unknown): { readonly status: number; readonly error: string } => {
  const message = error instanceof Error ? error.message : String(error);
  if (isMissingLeaveSchema(message) && /does not exist|schema cache|not find/i.test(message)) {
    return { status: 503, error: "Chưa áp dụng migration kế hoạch nghỉ phép (lv_*) trên Supabase." };
  }
  return { status: 500, error: message };
};

// ---------- Cấu hình ----------
interface DbCode {
  readonly code: string;
  readonly typing_key: string;
  readonly name: string;
  readonly sum_col: LeaveCode["sumCol"];
  readonly quota: LeaveCode["quota"];
  readonly quota_amount: number | string;
  readonly away: boolean;
  readonly legend_style: string | null;
  readonly sort: number;
  readonly active: boolean;
}

export const loadLeaveCodes = async (supabase: SupabaseClient): Promise<LeaveCode[]> => {
  const rows = must<DbCode[]>(
    await supabase
      .from("lv_codes")
      .select("code, typing_key, name, sum_col, quota, quota_amount, away, legend_style, sort, active")
      .order("sort"),
    []
  );
  return rows.map((row) => ({
    code: row.code,
    typingKey: row.typing_key,
    name: row.name,
    sumCol: row.sum_col,
    quota: row.quota,
    quotaAmount: Number(row.quota_amount),
    away: row.away,
    legendStyle: row.legend_style,
    sort: row.sort,
    active: row.active
  }));
};

export const loadHolidays = async (
  supabase: SupabaseClient,
  from: string,
  to: string
): Promise<LeaveHolidayView[]> => {
  const rows = must<{ day: string; name: string }[]>(
    await supabase.from("lv_holidays").select("day, name").gte("day", from).lte("day", to).order("day"),
    []
  ).map((row) => ({ day: row.day, name: row.name }));
  return mergeOfficialVnHolidays(from, to, rows);
};

export const loadShiftPattern = async (supabase: SupabaseClient): Promise<ShiftPattern | null> => {
  const row = must<{ cycle: string[]; anchor: string; crew_offset: number } | null>(
    await supabase.from("lv_shift_patterns").select("cycle, anchor, crew_offset").eq("id", 1).maybeSingle(),
    null
  );
  return row ? { cycle: row.cycle, anchor: row.anchor, crewOffset: row.crew_offset } : null;
};

export const loadLeaveUnits = async (supabase: SupabaseClient): Promise<LeaveUnitRef[]> =>
  must<{ id: string; name: string; short_name: string; kind: string }[]>(
    await supabase.from("core_org_units").select("id, name, short_name, kind").eq("active", true).order("sort"),
    []
  )
    .filter((unit) => unit.kind !== "workshop")
    .map((unit) => ({ id: unit.id, name: unit.name, shortName: unit.short_name }));

/** Đơn vị người này xem được bảng kế hoạch (docs/02 mục 4). Admin thuần cấu hình: không có. */
export const viewableLeaveUnits = (actor: XuongActor, units: readonly LeaveUnitRef[], today = getXuongToday()): LeaveUnitRef[] => {
  const ids = new Set(getViewableUnitIds(actor, units.map((unit) => unit.id), today));
  return units.filter((unit) => ids.has(unit.id) && canXuong(actor, "plan.view", { unitId: unit.id, today }));
};

export const loadEmployeeNames = async (
  supabase: SupabaseClient,
  ids: readonly (string | null | undefined)[]
): Promise<Map<string, string>> => {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (!unique.length) return new Map();
  const rows = must<{ id: string; full_name: string }[]>(
    await supabase.from("core_employees").select("id, full_name").in("id", unique),
    []
  );
  return new Map(rows.map((row) => [row.id, row.full_name]));
};

// ---------- Người trong đơn vị theo tháng ----------
interface DbAssignmentPerson {
  readonly employee_id: string;
  readonly org_unit_id: string;
  readonly crew: number | null;
  readonly valid_from: string;
  readonly valid_to: string | null;
  readonly core_employees: {
    readonly id: string;
    readonly full_name: string;
    readonly title: string;
    readonly work_mode: "office" | "shift";
    readonly active: boolean;
  } | null;
}

/** Người thuộc đơn vị trong tháng (phân công giao với tháng), sắp theo chức danh rồi tên. */
export const loadPeopleByUnit = async (
  supabase: SupabaseClient,
  month: MonthKey,
  unitId?: string
): Promise<Map<string, LeavePerson[]>> => {
  const first = monthToDate(month);
  const last = `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;
  let query = supabase
    .from("core_employee_assignments")
    .select("employee_id, org_unit_id, crew, valid_from, valid_to, core_employees!core_employee_assignments_employee_id_fkey(id, full_name, title, work_mode, active)")
    .lte("valid_from", last)
    .or(`valid_to.is.null,valid_to.gte.${first}`);
  if (unitId) query = query.eq("org_unit_id", unitId);
  const rows = must<DbAssignmentPerson[]>((await query) as unknown as Result<DbAssignmentPerson[]>, []);
  const byUnit = new Map<string, LeavePerson[]>();
  const seen = new Set<string>();
  for (const row of [...rows].sort((a, b) => b.valid_from.localeCompare(a.valid_from))) {
    const employee = row.core_employees;
    if (!employee || !employee.active) continue;
    const key = `${row.org_unit_id}:${employee.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const list = byUnit.get(row.org_unit_id) ?? [];
    list.push({
      id: employee.id,
      fullName: employee.full_name,
      title: employee.title,
      workMode: employee.work_mode,
      crew: row.crew
    });
    byUnit.set(row.org_unit_id, list);
  }
  for (const list of byUnit.values()) list.sort(compareLeavePeople);
  return byUnit;
};

// ---------- Quỹ phép ----------
interface DbBalance {
  readonly employee_id: string;
  readonly year: number;
  readonly entitled_days: number | string;
  readonly start_month: string;
  readonly opening_days: number | string;
  readonly opening_comp_hours: number | string;
  readonly note: string | null;
}

export const toBalanceInput = (row: DbBalance): LeaveBalanceInput => ({
  year: row.year,
  phepDuocNghi: Number(row.entitled_days),
  startMonth: row.start_month,
  tonPhepDau: Number(row.opening_days),
  tonGioNbDau: Number(row.opening_comp_hours)
});

export const loadBalanceRows = async (
  supabase: SupabaseClient,
  employeeIds: readonly string[],
  year: number
): Promise<DbBalance[]> => {
  if (!employeeIds.length) return [];
  return must<DbBalance[]>(
    await supabase
      .from("lv_balances")
      .select("employee_id, year, entitled_days, start_month, opening_days, opening_comp_hours, note")
      .eq("year", year)
      .in("employee_id", [...employeeIds]),
    []
  );
};

/**
 * Phần quỹ phép cố định của tháng m cho từng người (còn lại đến hết m-1), tính từ
 * số dư mở đầu + bảng ĐÃ DUYỆT các tháng trước + điều chỉnh. Không lưu số "còn lại".
 */
export const loadBalanceBases = async (
  supabase: SupabaseClient,
  employeeIds: readonly string[],
  month: MonthKey,
  codes: readonly LeaveCode[]
): Promise<Map<string, LeaveBalanceBase | null>> => {
  const out = new Map<string, LeaveBalanceBase | null>(employeeIds.map((id) => [id, null]));
  if (!employeeIds.length) return out;
  const year = Number(month.slice(0, 4));
  const monthDate = monthToDate(month);
  const balances = await loadBalanceRows(supabase, employeeIds, year);
  if (!balances.length) return out;
  const minStart = balances.reduce((min, row) => (row.start_month < min ? row.start_month : min), monthDate);
  const ids = balances.map((row) => row.employee_id);

  const [plans, adjustments] = await Promise.all([
    supabase.from("lv_plans").select("id, month, status").eq("status", "approved").gte("month", minStart).lt("month", monthDate),
    supabase
      .from("lv_balance_adjustments")
      .select("employee_id, month, kind, delta")
      .in("employee_id", ids)
      .gte("month", minStart)
      .lt("month", monthDate)
  ]);
  const planRows = must<{ id: string; month: string; status: LeavePlanStatus }[]>(plans, []);
  const adjRows = must<{ employee_id: string; month: string; kind: LeaveAdjustment["kind"]; delta: number | string }[]>(adjustments, []);
  const planById = new Map(planRows.map((plan) => [plan.id, plan]));
  let history: { plan_id: string; employee_id: string; cells: string[] }[] = [];
  if (planRows.length) {
    history = must<{ plan_id: string; employee_id: string; cells: string[] }[]>(
      await supabase
        .from("lv_plan_rows")
        .select("plan_id, employee_id, cells")
        .in("plan_id", planRows.map((plan) => plan.id))
        .in("employee_id", ids),
      []
    );
  }

  for (const balance of balances) {
    const own: LeaveHistoryRow[] = history
      .filter((row) => row.employee_id === balance.employee_id)
      .map((row) => {
        const plan = planById.get(row.plan_id);
        return { month: plan?.month ?? "", status: plan?.status ?? "draft", cells: row.cells };
      });
    const adj: LeaveAdjustment[] = adjRows
      .filter((row) => row.employee_id === balance.employee_id)
      .map((row) => ({ month: row.month, kind: row.kind, delta: Number(row.delta) }));
    const computed = computeLeaveBalance({
      month,
      balance: toBalanceInput(balance),
      history: own,
      adjustments: adj,
      currentCells: [],
      codes
    });
    out.set(
      balance.employee_id,
      computed
        ? { phepDuocNghi: computed.phepDuocNghi, phepConTruoc: computed.phepConTruoc, gioNbConTruoc: computed.gioNbConTruoc }
        : null
    );
  }
  return out;
};

// ---------- Bảng tháng ----------
export interface DbPlan {
  readonly id: string;
  readonly org_unit_id: string;
  readonly month: string;
  readonly status: LeavePlanStatus;
  readonly memo_no: string | null;
}

export interface DbPlanRow {
  readonly plan_id: string;
  readonly employee_id: string;
  readonly cells: string[];
  readonly note: string;
  readonly confirmed_at: string | null;
  readonly adjusted_days: number[] | null;
  readonly updated_at: string | null;
}

const PLAN_COLUMNS = "id, org_unit_id, month, status, memo_no";
const ROW_COLUMNS = "plan_id, employee_id, cells, note, confirmed_at, adjusted_days, updated_at";

export const findPlan = async (supabase: SupabaseClient, unitId: string, month: MonthKey): Promise<DbPlan | null> =>
  must<DbPlan | null>(
    await supabase.from("lv_plans").select(PLAN_COLUMNS).eq("org_unit_id", unitId).eq("month", monthToDate(month)).maybeSingle(),
    null
  );

export const findPlanById = async (supabase: SupabaseClient, planId: string): Promise<DbPlan | null> =>
  must<DbPlan | null>(await supabase.from("lv_plans").select(PLAN_COLUMNS).eq("id", planId).maybeSingle(), null);

export const loadPlansForMonth = async (supabase: SupabaseClient, month: MonthKey): Promise<DbPlan[]> =>
  must<DbPlan[]>(await supabase.from("lv_plans").select(PLAN_COLUMNS).eq("month", monthToDate(month)), []);

export const loadPlanRows = async (supabase: SupabaseClient, planIds: readonly string[]): Promise<DbPlanRow[]> => {
  if (!planIds.length) return [];
  return must<DbPlanRow[]>(await supabase.from("lv_plan_rows").select(ROW_COLUMNS).in("plan_id", [...planIds]), []);
};

/** Cửa sổ tạo bảng: từ tháng trước đến 2 tháng sau (giờ Việt Nam). */
export const canCreatePlanForMonth = (month: MonthKey, today = getXuongToday()): boolean => {
  const current = dateToMonth(today);
  return month >= shiftMonth(current, -1) && month <= shiftMonth(current, 2);
};

export interface LeaveMonthConfig {
  readonly codes: LeaveCode[];
  readonly holidays: LeaveHolidayView[];
  readonly holidaySet: Set<string>;
  readonly pattern: ShiftPattern | null;
}

export const loadMonthConfig = async (supabase: SupabaseClient, month: MonthKey): Promise<LeaveMonthConfig> => {
  const last = `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;
  const [codes, holidays, pattern] = await Promise.all([
    loadLeaveCodes(supabase),
    loadHolidays(supabase, monthToDate(month), last),
    loadShiftPattern(supabase)
  ]);
  return { codes, holidays, holidaySet: new Set(holidays.map((item) => item.day)), pattern };
};

/** Tạo bảng tháng (điền sẵn mọi người) — "Hệ thống" tạo khi có người mở bảng trong cửa sổ cho phép. */
export const createPlanWithDefaults = async (
  supabase: SupabaseClient,
  actor: XuongActor,
  unitId: string,
  month: MonthKey,
  people: readonly LeavePerson[],
  config: LeaveMonthConfig
): Promise<DbPlan> => {
  const inserted = await supabase
    .from("lv_plans")
    .insert({ org_unit_id: unitId, month: monthToDate(month), created_by: actor.employeeId, updated_by: actor.employeeId })
    .select(PLAN_COLUMNS)
    .single();
  if (inserted.error) {
    // Hai người mở cùng lúc: bảng đã có → đọc lại.
    const existing = await findPlan(supabase, unitId, month);
    if (existing) return existing;
    throw new LeaveDbError(inserted.error.message);
  }
  const plan = inserted.data as DbPlan;
  await insertMissingRows(supabase, plan, people, [], month, config);
  await writeXuongAudit(supabase, {
    actorId: null,
    entity: "lv_plans",
    entityId: plan.id,
    action: "create",
    newValue: { unit: unitId, month, rows: people.length, openedBy: actor.employeeId }
  });
  return plan;
};

/** Người mới vào đơn vị sau khi tạo bảng: thêm dòng điền sẵn (chỉ khi bảng chưa duyệt). */
export const insertMissingRows = async (
  supabase: SupabaseClient,
  plan: DbPlan,
  people: readonly LeavePerson[],
  existing: readonly DbPlanRow[],
  month: MonthKey,
  config: LeaveMonthConfig
): Promise<DbPlanRow[]> => {
  if (plan.status === "approved") return [];
  const have = new Set(existing.map((row) => row.employee_id));
  const missing = people.filter((person) => !have.has(person.id));
  if (!missing.length) return [];
  const result = await supabase
    .from("lv_plan_rows")
    .upsert(
      missing.map((person) => ({
        plan_id: plan.id,
        employee_id: person.id,
        cells: defaultLeaveRow(person, month, config.holidaySet, config.pattern),
        note: ""
      })),
      { onConflict: "plan_id,employee_id", ignoreDuplicates: true }
    )
    .select(ROW_COLUMNS);
  return must<DbPlanRow[]>(result as unknown as Result<DbPlanRow[]>, []);
};

/** Các bước duyệt còn hiệu lực của một bảng (đọc từ core_approvals). */
export interface PlanApprovalState {
  readonly l1: ApprovalRecord | null;
  readonly qd: ApprovalRecord | null;
  readonly returned: ApprovalRecord | null;
  readonly reopened: ApprovalRecord | null;
}

export const planApprovalState = (records: readonly ApprovalRecord[]): PlanApprovalState => ({
  l1: activeApproval(records, 1),
  qd: activeApproval(records, 2),
  returned: lastApproval(records, "return"),
  reopened: lastApproval(records, "reopen")
});

/** Mã NV xuất hiện trong các bước duyệt (để nạp tên một lần). */
export const approvalPeople = (states: readonly PlanApprovalState[]): string[] =>
  states.flatMap((state) => [state.l1?.createdBy, state.qd?.createdBy, state.returned?.createdBy, state.reopened?.createdBy])
    .filter((id): id is string => Boolean(id));

export const loadPlanApprovalStates = async (
  supabase: SupabaseClient,
  planIds: readonly string[]
): Promise<Map<string, PlanApprovalState>> => {
  const records = await loadApprovals(supabase, "lv_plans", planIds);
  return new Map([...records].map(([id, list]) => [id, planApprovalState(list)]));
};

const EMPTY_STATE: PlanApprovalState = { l1: null, qd: null, returned: null, reopened: null };

export const toPlanHeader = (
  plan: DbPlan,
  names: ReadonlyMap<string, string>,
  state: PlanApprovalState = EMPTY_STATE
): LeavePlanHeader => {
  const name = (id: string | null | undefined): string | null => (id ? names.get(id) ?? id : null);
  return {
    id: plan.id,
    unitId: plan.org_unit_id,
    month: dateToMonth(plan.month),
    status: plan.status,
    l1By: state.l1?.createdBy ?? null,
    l1ByName: name(state.l1?.createdBy),
    l1At: state.l1?.createdAt ?? null,
    qdBy: state.qd?.createdBy ?? null,
    qdByName: name(state.qd?.createdBy),
    qdAt: state.qd?.createdAt ?? null,
    qdNote: state.qd?.reason ?? null,
    returnedByName: name(state.returned?.createdBy),
    returnedAt: state.returned?.createdAt ?? null,
    returnReason: plan.status === "returned" ? state.returned?.reason ?? null : null,
    reopenedByName: name(state.reopened?.createdBy),
    reopenedAt: state.reopened?.createdAt ?? null,
    reopenReason: plan.status === "draft" && !state.l1 ? state.reopened?.reason ?? null : null,
    toTrinhNo: plan.memo_no
  };
};

/** Kiểm tra tự động cả bảng (dùng khi duyệt và ở màn Duyệt). */
export const planIssues = (input: {
  readonly month: MonthKey;
  readonly people: readonly LeavePerson[];
  readonly rows: readonly DbPlanRow[];
  readonly bases: ReadonlyMap<string, LeaveBalanceBase | null>;
  readonly config: LeaveMonthConfig;
}): LeaveIssue[] => {
  const byId = new Map(input.rows.map((row) => [row.employee_id, row]));
  return input.people.flatMap((person) => {
    const row = byId.get(person.id);
    if (!row) return [];
    return leaveRowIssues({
      person,
      month: input.month,
      cells: row.cells,
      note: row.note,
      balanceBase: input.bases.get(person.id) ?? null,
      holidays: input.config.holidaySet,
      codes: input.config.codes
    });
  });
};

// ---------- Đề nghị đổi ----------
interface DbChangeRequest {
  readonly id: string;
  readonly plan_id: string;
  readonly employee_id: string;
  readonly days: number[];
  readonly old_codes: string[];
  readonly new_code: string;
  readonly reason: string;
  readonly status: "pending" | "approved" | "rejected";
  readonly created_at: string;
}

export const loadChangeRequests = async (
  supabase: SupabaseClient,
  actor: XuongActor,
  plans: readonly DbPlan[],
  units: readonly LeaveUnitRef[],
  options: { readonly onlyPending?: boolean } = {}
): Promise<LeaveChangeRequestView[]> => {
  if (!plans.length) return [];
  let query = supabase
    .from("lv_change_requests")
    .select("id, plan_id, employee_id, days, old_codes, new_code, reason, status, created_at")
    .in("plan_id", plans.map((plan) => plan.id))
    .order("created_at", { ascending: false });
  if (options.onlyPending) query = query.eq("status", "pending");
  const rows = must<DbChangeRequest[]>(await query, []);
  const today = getXuongToday();
  const planById = new Map(plans.map((plan) => [plan.id, plan]));
  const unitById = new Map(units.map((unit) => [unit.id, unit]));
  const approvals = await loadApprovals(supabase, "lv_change_requests", rows.filter((row) => row.status !== "pending").map((row) => row.id));
  const decision = (id: string): ApprovalRecord | null => {
    const list = approvals.get(id) ?? [];
    return list.filter((item) => item.action === "approve" || item.action === "reject").pop() ?? null;
  };
  const names = await loadEmployeeNames(supabase, [
    ...rows.map((row) => row.employee_id),
    ...rows.map((row) => decision(row.id)?.createdBy)
  ]);
  return rows
    .filter((row) => {
      const plan = planById.get(row.plan_id);
      if (!plan) return false;
      return (
        row.employee_id === actor.employeeId ||
        canXuong(actor, "plan.decideChange", { unitId: plan.org_unit_id, today }) ||
        isXuongManager(actor, today)
      );
    })
    .map((row) => {
      const plan = planById.get(row.plan_id) as DbPlan;
      const decided = decision(row.id);
      return {
        id: row.id,
        planId: row.plan_id,
        unitId: plan.org_unit_id,
        unitName: unitById.get(plan.org_unit_id)?.name ?? plan.org_unit_id,
        month: dateToMonth(plan.month),
        employeeId: row.employee_id,
        employeeName: names.get(row.employee_id) ?? row.employee_id,
        days: row.days,
        oldCodes: row.old_codes,
        newCode: row.new_code,
        reason: row.reason,
        status: row.status,
        createdAt: row.created_at,
        decidedByName: decided?.createdBy ? names.get(decided.createdBy) ?? decided.createdBy : null,
        decidedAt: decided?.createdAt ?? null,
        decideNote: decided?.reason ?? null,
        canDecide: row.status === "pending" && canDecideLeaveChange(actor, plan.org_unit_id, row.employee_id, today)
      };
    });
};

// ---------- Nhật ký ----------
interface DbAudit {
  readonly created_at: string;
  readonly created_by: string | null;
  readonly entity: string;
  readonly entity_id: string;
  readonly action: string;
  readonly old_value: Record<string, unknown> | null;
  readonly new_value: Record<string, unknown> | null;
  readonly reason: string | null;
}

const describeCells = (oldValue: Record<string, unknown> | null, newValue: Record<string, unknown> | null): string => {
  const oldCells = (oldValue?.cells ?? {}) as Record<string, string>;
  const newCells = (newValue?.cells ?? {}) as Record<string, string>;
  const days = Object.keys(newCells).map(Number).sort((a, b) => a - b);
  const parts = days.slice(0, 8).map((day) => `ngày ${day + 1}: ${oldCells[day] || "trống"} → ${newCells[day] || "trống"}`);
  if (days.length > 8) parts.push(`… (${days.length} ô)`);
  if (newValue && "note" in newValue) parts.push("sửa lý do, nơi nghỉ");
  return parts.join("; ");
};

/** Lịch sử của một bảng: duyệt/trả lại/mở lại/sửa ô. Không hiện nội dung ghi chú (riêng tư). */
export const loadPlanAudit = async (
  supabase: SupabaseClient,
  planId: string,
  people: readonly LeavePerson[]
): Promise<LeaveAuditView[]> => {
  const rows = must<DbAudit[]>(
    await supabase
      .from("core_audit_log")
      .select("created_at, created_by, entity, entity_id, action, old_value, new_value, reason")
      .or(`and(entity.eq.lv_plans,entity_id.eq.${planId}),and(entity.eq.lv_plan_rows,entity_id.like.${planId}:*)`)
      .order("created_at", { ascending: false })
      .limit(80),
    []
  );
  const names = await loadEmployeeNames(supabase, [
    ...rows.map((row) => row.created_by),
    ...rows.map((row) => readDelegationTag(row.new_value)?.thay ?? null)
  ]);
  const personName = new Map(people.map((person) => [person.id, person.fullName]));
  return rows.map((row) => {
    const actorName = row.created_by
      ? auditActorLabel(names.get(row.created_by) ?? row.created_by, row.new_value, (id) => names.get(id))
      : "Hệ thống";
    let text: string;
    if (row.entity === "lv_plan_rows") {
      const owner = row.entity_id.split(":")[1] ?? "";
      const who = personName.get(owner) ?? owner;
      if (row.action === "change_request") text = `Duyệt đề nghị đổi của ${who}: ${describeCells(row.old_value, row.new_value)}`;
      else if (row.action === "confirm") text = `${who} xác nhận đã điền`;
      else if (row.action === "unconfirm") text = `${who} bỏ xác nhận để sửa`;
      else text = `Sửa dòng ${who}: ${describeCells(row.old_value, row.new_value)}`;
    } else {
      const status = (row.new_value?.status as LeavePlanStatus | undefined) ?? null;
      const label = status ? LEAVE_STATUS_LABELS[status] : "";
      text =
        {
          create: "Tạo bảng tháng, điền sẵn",
          approve_l1: "Đội/Tổ trưởng duyệt, gửi Quản đốc",
          approve_l2: "Quản đốc duyệt, khóa bảng",
          return: "Quản đốc trả lại",
          reopen: "Quản đốc mở lại bảng đã duyệt",
          set_memo_no: `Ghi số tờ trình ${String(row.new_value?.memo_no ?? "")}`
        }[row.action] ?? `${row.action}${label ? ` → ${label}` : ""}`;
    }
    if (row.reason) text += `. Lý do: ${row.reason}`;
    return { at: formatVnDateTime(row.created_at), actorName, text };
  });
};
