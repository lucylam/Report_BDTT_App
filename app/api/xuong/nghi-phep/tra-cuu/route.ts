import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dateToMonth, shiftMonth, type MonthKey } from "@/lib/xuong/leave/calendar";
import { codeMap, leaveBaseCode } from "@/lib/xuong/leave/codes";
import { isIsoDate, jsonError, withXuong } from "@/lib/xuong/leave/http";
import {
  findPlan,
  loadBalanceBases,
  loadEmployeeNames,
  loadLeaveCodes,
  loadLeaveUnits,
  loadPeopleByUnit,
  loadPlanRows,
  type DbPlan,
  type DbPlanRow
} from "@/lib/xuong/leave/server";
import { leaveBalanceFromBase } from "@/lib/xuong/leave/sums";
import type { LeaveCode } from "@/lib/xuong/leave/types";
import type { LeaveAdhocView, LeaveLookupDay, LeaveLookupPerson, LeaveLookupResult, LeaveUnitRef } from "@/lib/xuong/leave/view";
import { canXuong, getXuongToday, isXuongManager } from "@/lib/xuong/permissions";
import type { XuongActor } from "@/lib/xuong/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const addDays = (iso: string, delta: number): string => {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
};

/** Người tra cứu được: QĐ toàn Xưởng; trưởng đơn vị trong đơn vị mình (docs/11 #19, Tạm). */
const lookupPeople = async (
  supabase: SupabaseClient,
  actor: XuongActor,
  month: MonthKey,
  units: readonly LeaveUnitRef[],
  today: string
): Promise<LeaveLookupPerson[]> => {
  const allowed = units.filter((unit) => canXuong(actor, "leave.lookup", { unitId: unit.id, today }));
  const byUnit = await loadPeopleByUnit(supabase, month);
  return allowed.flatMap((unit) =>
    (byUnit.get(unit.id) ?? []).map((person) => ({
      id: person.id,
      fullName: person.fullName,
      title: person.title,
      unitId: unit.id,
      unitName: unit.name
    }))
  );
};

interface MonthData {
  readonly plan: DbPlan | null;
  readonly row: DbPlanRow | null;
}

const loadMonthData = async (supabase: SupabaseClient, unitId: string, month: MonthKey, employeeId: string): Promise<MonthData> => {
  const plan = await findPlan(supabase, unitId, month);
  if (!plan) return { plan: null, row: null };
  const [row] = (await loadPlanRows(supabase, [plan.id])).filter((item) => item.employee_id === employeeId);
  return { plan, row: row ?? null };
};

const toDay = (iso: string, data: MonthData | undefined, codes: ReadonlyMap<string, LeaveCode>): LeaveLookupDay => {
  const index = Number(iso.slice(8)) - 1;
  const code = data?.row?.cells[index] ?? "";
  const info = codes.get(leaveBaseCode(code) ?? "");
  return {
    day: iso,
    code,
    codeName: info?.name ?? null,
    away: Boolean(info?.away),
    adjusted: Boolean(data?.row?.adjusted_days?.includes(index)),
    planStatus: data?.plan?.status ?? null
  };
};

/**
 * Tra cứu khi duyệt đơn trên app công ty (docs/03 mục 7), tối ưu điện thoại.
 * - Không có ?nv: danh sách người tra cứu được.
 * - ?nv=000331&tu=2027-02-17[&den=2027-02-19]: kế hoạch các ngày, số phép còn lại, lý do, nghỉ đột xuất tháng.
 */
export const GET = (request: Request): Promise<NextResponse> =>
  withXuong(request, async ({ supabase, actor }) => {
    const url = new URL(request.url);
    const today = getXuongToday();
    const from = url.searchParams.get("tu") ?? today;
    const to = url.searchParams.get("den") ?? from;
    if (!isIsoDate(from) || !isIsoDate(to) || to < from) return jsonError(400, "Ngày không hợp lệ.");
    if (addDays(from, 31) < to) return jsonError(400, "Tra tối đa 31 ngày.");
    const month = dateToMonth(from);
    const units = await loadLeaveUnits(supabase);
    const people = await lookupPeople(supabase, actor, month, units, today);
    if (!people.length && !units.some((unit) => canXuong(actor, "leave.lookup", { unitId: unit.id, today }))) {
      return jsonError(403, "Chỉ Quản đốc, Đội trưởng, Tổ trưởng TC dùng màn tra cứu.");
    }
    const employeeId = url.searchParams.get("nv");
    if (!employeeId) return NextResponse.json({ ok: true, month, people });

    const person = people.find((item) => item.id === employeeId);
    if (!person) return jsonError(403, "Người này ngoài phạm vi tra cứu của bạn.");
    const codes = await loadLeaveCodes(supabase);
    const map = codeMap(codes);

    const stripFrom = addDays(from, -3);
    const stripTo = addDays(from, 3);
    const firstMonth = dateToMonth(stripFrom < from ? stripFrom : from);
    const lastMonth = dateToMonth(stripTo > to ? stripTo : to);
    const monthData = new Map<string, MonthData>();
    for (let m = firstMonth; m <= lastMonth; m = shiftMonth(m, 1)) {
      const unitsInMonth = await loadPeopleByUnit(supabase, m);
      const unitId = [...unitsInMonth.entries()].find(([, list]) => list.some((item) => item.id === employeeId))?.[0] ?? person.unitId;
      monthData.set(m, await loadMonthData(supabase, unitId, m, employeeId));
    }

    const days: LeaveLookupDay[] = [];
    for (let day = from; day <= to; day = addDays(day, 1)) days.push(toDay(day, monthData.get(dateToMonth(day)), map));
    const strip: LeaveLookupDay[] = [];
    for (let day = stripFrom; day <= stripTo; day = addDays(day, 1)) strip.push(toDay(day, monthData.get(dateToMonth(day)), map));

    const current = monthData.get(month);
    const bases = await loadBalanceBases(supabase, [employeeId], month, codes);
    const base = bases.get(employeeId) ?? null;
    const balance = base ? leaveBalanceFromBase(base, current?.row?.cells ?? [], codes) : null;

    // Nghỉ đột xuất đã ghi nhận trong tháng (trong phạm vi người xem).
    const adhocRows = await supabase
      .from("lv_adhoc_logs")
      .select("id, employee_id, day, note, created_by")
      .gte("day", `${month}-01`)
      .lt("day", `${shiftMonth(month, 1)}-01`)
      .in("employee_id", people.map((item) => item.id))
      .order("day");
    if (adhocRows.error) return jsonError(500, adhocRows.error.message);
    const adhocData = (adhocRows.data ?? []) as { id: string; employee_id: string; day: string; note: string | null; created_by: string | null }[];
    const names = await loadEmployeeNames(supabase, adhocData.map((row) => row.created_by));
    const counter = new Map<string, number>();
    const adhoc: LeaveAdhocView[] = adhocData.map((row) => {
      const nth = (counter.get(row.employee_id) ?? 0) + 1;
      counter.set(row.employee_id, nth);
      const who = people.find((item) => item.id === row.employee_id);
      return {
        id: row.id,
        employeeId: row.employee_id,
        employeeName: who?.fullName ?? row.employee_id,
        unitName: who?.unitName ?? "",
        day: row.day,
        note: row.note,
        loggedByName: row.created_by ? names.get(row.created_by) ?? row.created_by : null,
        nth
      };
    });

    const body: LeaveLookupResult = {
      ok: true,
      person,
      from,
      to,
      days,
      strip,
      note: current?.row?.note ?? "",
      phepCon: balance?.phepCon ?? null,
      gioNbCon: balance?.gioNbCon ?? null,
      canLogAdhoc: canXuong(actor, "leave.lookup", { unitId: person.unitId, today }) || isXuongManager(actor, today),
      adhoc
    };
    return NextResponse.json(body);
  });
