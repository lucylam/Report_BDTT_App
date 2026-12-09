import { NextResponse } from "next/server";
import { jsonError, monthFromQuery, withXuong } from "@/lib/xuong/leave/http";
import {
  loadBalanceBases,
  loadChangeRequests,
  loadEmployeeNames,
  loadLeaveUnits,
  loadMonthConfig,
  loadPeopleByUnit,
  loadPlanRows,
  loadPlansForMonth,
  planIssues
} from "@/lib/xuong/leave/server";
import type { LeaveApprovalResponse, LeaveApprovalUnitView } from "@/lib/xuong/leave/view";
import { canXuong, getXuongToday, isXuongManager } from "@/lib/xuong/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Màn Duyệt (docs/03 mục 6): đơn vị của tháng, trạng thái, xác nhận, lỗi, người duyệt; đề nghị đổi chờ duyệt. */
export const GET = (request: Request): Promise<NextResponse> =>
  withXuong(request, async ({ supabase, actor }) => {
    const month = monthFromQuery(new URL(request.url).searchParams.get("thang"));
    if (!month) return jsonError(400, "Tháng không hợp lệ (yyyy-mm).");
    const today = getXuongToday();
    const manager = isXuongManager(actor, today);
    const allUnits = await loadLeaveUnits(supabase);
    const units = allUnits.filter(
      (unit) => manager || canXuong(actor, "plan.decideChange", { unitId: unit.id, today })
    );
    if (!units.length) return jsonError(403, "Chỉ trưởng đơn vị và Quản đốc dùng màn Duyệt.");

    const [config, peopleByUnit, plans] = await Promise.all([
      loadMonthConfig(supabase, month),
      loadPeopleByUnit(supabase, month),
      loadPlansForMonth(supabase, month)
    ]);
    const visiblePlans = plans.filter((plan) => units.some((unit) => unit.id === plan.org_unit_id));
    const rows = await loadPlanRows(supabase, visiblePlans.map((plan) => plan.id));
    const people = units.flatMap((unit) => peopleByUnit.get(unit.id) ?? []);
    const bases = await loadBalanceBases(supabase, people.map((person) => person.id), month, config.codes);
    const names = await loadEmployeeNames(supabase, visiblePlans.flatMap((plan) => [plan.l1_by, plan.qd_by]));

    const result: LeaveApprovalUnitView[] = units.map((unit) => {
      const plan = visiblePlans.find((item) => item.org_unit_id === unit.id) ?? null;
      const unitRows = plan ? rows.filter((row) => row.plan_id === plan.id) : [];
      const unitPeople = peopleByUnit.get(unit.id) ?? [];
      const issues = plan ? planIssues({ month, people: unitPeople, rows: unitRows, bases, config }) : [];
      return {
        unit,
        planId: plan?.id ?? null,
        status: plan?.status ?? null,
        confirmed: unitRows.filter((row) => row.confirmed_at).length,
        total: plan ? unitRows.length : unitPeople.length,
        errors: issues.filter((issue) => issue.level === "error").length,
        warnings: issues.filter((issue) => issue.level === "warn").length,
        l1ByName: plan?.l1_by ? names.get(plan.l1_by) ?? plan.l1_by : null,
        l1At: plan?.l1_at ?? null,
        qdByName: plan?.qd_by ? names.get(plan.qd_by) ?? plan.qd_by : null,
        qdAt: plan?.qd_at ?? null,
        returnReason: plan?.status === "tra_lai" ? plan.return_reason : null
      };
    });
    const changeRequests = await loadChangeRequests(supabase, actor, visiblePlans, allUnits);
    const body: LeaveApprovalResponse = { ok: true, month, units: result, changeRequests, isManager: manager };
    return NextResponse.json(body);
  });
