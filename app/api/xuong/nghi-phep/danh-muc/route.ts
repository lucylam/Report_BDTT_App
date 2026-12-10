import { NextResponse } from "next/server";
import { jsonError, monthFromQuery, withXuong } from "@/lib/xuong/leave/http";
import {
  loadBalanceBases,
  loadBalanceRows,
  loadEmployeeNames,
  loadHolidays,
  loadLeaveCodes,
  loadLeaveUnits,
  loadPeopleByUnit,
  loadShiftPattern
} from "@/lib/xuong/leave/server";
import type { LeaveAdjustmentView, LeaveBalanceRowView, LeaveConfigResponse } from "@/lib/xuong/leave/view";
import { canXuong, getXuongToday, isXuongViewer } from "@/lib/xuong/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Danh mục & quỹ phép (màn 6, docs/09): mã, ngày lễ năm, lịch ca, hạn các bước;
 * quỹ phép theo phạm vi: Tổng hợp/QĐ toàn Xưởng, trưởng đơn vị đơn vị mình, CBCNV của mình.
 */
export const GET = (request: Request): Promise<NextResponse> =>
  withXuong(request, async ({ supabase, actor }) => {
    const month = monthFromQuery(new URL(request.url).searchParams.get("thang"));
    if (!month) return jsonError(400, "Tháng không hợp lệ (yyyy-mm).");
    const year = Number(month.slice(0, 4));
    const today = getXuongToday();
    const [codes, holidays, pattern, units, peopleByUnit, settings] = await Promise.all([
      loadLeaveCodes(supabase),
      loadHolidays(supabase, `${year}-01-01`, `${year}-12-31`),
      loadShiftPattern(supabase),
      loadLeaveUnits(supabase),
      loadPeopleByUnit(supabase, month),
      supabase.from("core_settings").select("value").eq("key", "leave.deadlines").maybeSingle()
    ]);

    const canEditBalances = canXuong(actor, "balance.edit", { today });
    const seeAll = canEditBalances || isXuongViewer(actor, today);
    const people = units.flatMap((unit) =>
      (peopleByUnit.get(unit.id) ?? [])
        .filter(
          (person) =>
            seeAll ||
            person.id === actor.employeeId ||
            canXuong(actor, "balance.viewUnit", { unitId: unit.id, today })
        )
        .map((person) => ({ person, unit }))
    );
    const ids = people.map((item) => item.person.id);
    const [balances, bases, adjustments] = await Promise.all([
      loadBalanceRows(supabase, ids, year),
      loadBalanceBases(supabase, ids, month, codes),
      ids.length
        ? supabase
            .from("lv_balance_adjustments")
            .select("id, employee_id, month, kind, delta, reason, created_by, created_at")
            .in("employee_id", ids)
            .gte("month", `${year}-01-01`)
            .lte("month", `${year}-12-01`)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [], error: null })
    ]);
    if (adjustments.error) return jsonError(500, adjustments.error.message);
    const balanceById = new Map(balances.map((row) => [row.employee_id, row]));
    const rows: LeaveBalanceRowView[] = people.map(({ person, unit }) => {
      const balance = balanceById.get(person.id);
      const base = bases.get(person.id) ?? null;
      return {
        employeeId: person.id,
        fullName: person.fullName,
        unitId: unit.id,
        unitName: unit.name,
        year,
        phepDuocNghi: balance ? Number(balance.entitled_days) : null,
        startMonth: balance ? balance.start_month.slice(0, 7) : null,
        tonPhepDau: balance ? Number(balance.opening_days) : null,
        tonGioNbDau: balance ? Number(balance.opening_comp_hours) : null,
        note: balance?.note ?? null,
        phepConTruoc: base?.phepConTruoc ?? null,
        gioNbConTruoc: base?.gioNbConTruoc ?? null
      };
    });
    const adjData = (adjustments.data ?? []) as {
      id: string; employee_id: string; month: string; kind: "leave_days" | "comp_hours"; delta: number | string; reason: string; created_by: string | null; created_at: string;
    }[];
    const names = await loadEmployeeNames(supabase, adjData.map((row) => row.created_by));
    const nameOf = new Map(people.map((item) => [item.person.id, item.person.fullName]));
    const adjustmentViews: LeaveAdjustmentView[] = adjData.map((row) => ({
      id: row.id,
      employeeId: row.employee_id,
      employeeName: nameOf.get(row.employee_id) ?? row.employee_id,
      month: row.month.slice(0, 7),
      kind: row.kind,
      delta: Number(row.delta),
      reason: row.reason,
      createdByName: row.created_by ? names.get(row.created_by) ?? row.created_by : null,
      createdAt: row.created_at
    }));

    const body: LeaveConfigResponse = {
      ok: true,
      year,
      month,
      codes,
      holidays,
      shiftPattern: pattern,
      deadlines: ((settings.data as { value?: Record<string, number> } | null)?.value ?? null) as Record<string, number> | null,
      balances: rows,
      adjustments: adjustmentViews,
      canEditBalances,
      canEditHolidays: canXuong(actor, "config.editHolidaysQuota", { today })
    };
    return NextResponse.json(body);
  });
