import { NextResponse } from "next/server";
import decemberAppendix from "@/lib/xuong/leave/december2026.json";
import { writeXuongAudit, type XuongAuditEntry } from "@/lib/xuong/audit";
import { onBehalfOf } from "@/lib/xuong/delegation";
import { defaultLeaveRow } from "@/lib/xuong/leave/calendar";
import { isValidLeaveCell, parseLeaveInput } from "@/lib/xuong/leave/codes";
import { asText, jsonError, monthFromQuery, readJson, withXuong } from "@/lib/xuong/leave/http";
import {
  canCreatePlanForMonth,
  createPlanWithDefaults,
  findPlan,
  findPlanById,
  insertMissingRows,
  loadBalanceBases,
  loadChangeRequests,
  loadEmployeeNames,
  loadLeaveUnits,
  loadMonthConfig,
  loadPeopleByUnit,
  approvalPeople,
  loadPlanApprovalStates,
  loadPlanAudit,
  loadPlanRows,
  toPlanHeader,
  viewableLeaveUnits,
  type DbPlanRow
} from "@/lib/xuong/leave/server";
import type { LeavePlanResponse, LeaveRowSaved, LeaveRowView } from "@/lib/xuong/leave/view";
import { applyCellChanges, canEditLeaveRow, canRequestLeaveChange, NVX_UNIT } from "@/lib/xuong/leave/workflow";
import { canXuong, getXuongToday, isXuongManager } from "@/lib/xuong/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Bảng tháng của một đơn vị: ?donVi=tbch&thang=2027-02.
 * Chưa có bảng và tháng nằm trong cửa sổ lập kế hoạch → hệ thống tạo, điền sẵn (docs/03 mục 1.1, 5).
 */
export const GET = (request: Request): Promise<NextResponse> =>
  withXuong(request, async ({ supabase, actor }) => {
    const url = new URL(request.url);
    const month = monthFromQuery(url.searchParams.get("thang"));
    if (!month) return jsonError(400, "Tháng không hợp lệ (yyyy-mm).");
    const today = getXuongToday();
    const units = viewableLeaveUnits(actor, await loadLeaveUnits(supabase), today);
    if (!units.length) return jsonError(403, "Bạn không có quyền xem bảng kế hoạch nghỉ phép.");
    const wanted = url.searchParams.get("donVi");
    const unit =
      units.find((item) => item.id === wanted) ??
      units.find((item) => item.id === actor.unitId) ??
      units[0];
    if (wanted && wanted !== unit.id) return jsonError(403, "Bạn không xem được bảng của đơn vị này.");

    // Cấu hình tháng, nhân sự và bảng có sẵn không phụ thuộc nhau: đọc song song.
    const [config, peopleByUnit, existingPlan] = await Promise.all([
      loadMonthConfig(supabase, month),
      loadPeopleByUnit(supabase, month, unit.id),
      findPlan(supabase, unit.id, month)
    ]);
    const people = peopleByUnit.get(unit.id) ?? [];
    let plan = existingPlan;
    const canCreate = !plan && canCreatePlanForMonth(month, today);
    if (!plan && canCreate) plan = await createPlanWithDefaults(supabase, actor, unit.id, month, people, config);

    let rows: DbPlanRow[] = [];
    if (plan) {
      rows = await loadPlanRows(supabase, [plan.id]);
      rows = [...rows, ...(await insertMissingRows(supabase, plan, people, rows, month, config))];
    }
    // Người có dòng nhưng đã rời đơn vị: vẫn hiện (cuối bảng) để không mất dữ liệu.
    const listed = new Set(people.map((person) => person.id));
    const leftIds = rows.filter((row) => !listed.has(row.employee_id)).map((row) => row.employee_id);
    const planId = plan?.id ?? null;
    const viewAudit =
      Boolean(plan) && (isXuongManager(actor, today) || canXuong(actor, "plan.decideChange", { unitId: unit.id, today }));
    // Sau khi có dòng: tên người đã rời, quỹ phép, tên người duyệt, đề nghị đổi, nhật ký — chạy song song.
    const leftNamesPromise = loadEmployeeNames(supabase, leftIds);
    const allPeoplePromise = leftNamesPromise.then((leftNames) => [
      ...people,
      ...leftIds.map((id) => ({ id, fullName: leftNames.get(id) ?? id, title: "", workMode: "office" as const, crew: null }))
    ]);
    const approvalPromise = planId ? loadPlanApprovalStates(supabase, [planId]).then((map) => map.get(planId)) : Promise.resolve(undefined);
    const [allPeople, bases, [approvalState, names], changeRequests, audit] = await Promise.all([
      allPeoplePromise,
      loadBalanceBases(supabase, [...people.map((person) => person.id), ...leftIds], month, config.codes),
      approvalPromise.then(async (state) =>
        [state, state ? await loadEmployeeNames(supabase, approvalPeople([state])) : new Map<string, string>()] as const
      ),
      plan ? loadChangeRequests(supabase, actor, [plan], units) : Promise.resolve([]),
      planId && viewAudit
        ? allPeoplePromise.then((everyone) => loadPlanAudit(supabase, planId, everyone))
        : Promise.resolve([])
    ]);
    const rowById = new Map(rows.map((row) => [row.employee_id, row]));
    const planRef = plan ? { unitId: unit.id, status: plan.status } : null;

    const rowViews: LeaveRowView[] = plan
      ? allPeople
          .filter((person) => rowById.has(person.id))
          .map((person) => {
            const row = rowById.get(person.id) as DbPlanRow;
            const appendix = month === "2026-12" && unit.id === "tructa"
              ? decemberAppendix.find(item => item.unit === unit.id && item.id === person.id)
              : undefined;
            const displayPerson = appendix ? {
              ...person, crew: appendix.crew || null,
              title: appendix.crew === 0 ? "Tổ trưởng" : person.title
            } : person;
            return {
              person: displayPerson,
              cells: row.cells,
              defaults: defaultLeaveRow(person, month, config.holidaySet, config.pattern),
              note: row.note,
              confirmedAt: row.confirmed_at,
              adjustedDays: (row.adjusted_days ?? []).map(Number),
              balanceBase: bases.get(person.id) ?? null,
              canEdit: planRef ? canEditLeaveRow(actor, planRef, person.id, today, person.crew) : false,
              canRequestChange: planRef ? canRequestLeaveChange(actor, planRef, person.id, today) : false,
              updatedAt: row.updated_at
            };
          })
      : [];


    const body: LeavePlanResponse = {
      ok: true,
      month,
      unit,
      units,
      plan: plan ? toPlanHeader(plan, names, approvalState) : null,
      canCreate,
      rows: rowViews,
      codes: config.codes,
      holidays: config.holidays,
      shiftPattern: config.pattern,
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
      changeRequests,
      audit
    };
    return NextResponse.json(body);
  });

interface PatchBody {
  readonly planId?: unknown;
  readonly changes?: unknown;
  readonly notes?: unknown;
}

const MAX_CHANGES = 2000;

/**
 * Lưu tự động: { planId, changes: [{employeeId, day (0-based), value}], notes: [{employeeId, note}] }.
 * Áp lên dữ liệu hiện tại trong DB (không ghi đè cả dòng) → hai người sửa cùng lúc không mất ô của nhau.
 * Ô không có quyền sửa bị bỏ qua và báo lại (skipped).
 */
export const PATCH = (request: Request): Promise<NextResponse> =>
  withXuong(request, async ({ supabase, actor }) => {
    const body = await readJson<PatchBody>(request);
    if (!body || typeof body.planId !== "string") return jsonError(400, "Thiếu mã bảng.");
    const changes = Array.isArray(body.changes) ? body.changes.slice(0, MAX_CHANGES + 1) : [];
    const notes = Array.isArray(body.notes) ? body.notes : [];
    if (changes.length > MAX_CHANGES) return jsonError(400, "Quá nhiều ô trong một lần lưu.");

    const plan = await findPlanById(supabase, body.planId);
    if (!plan) return jsonError(404, "Không tìm thấy bảng kế hoạch.");
    const today = getXuongToday();
    if (!canXuong(actor, "plan.view", { unitId: plan.org_unit_id, today })) {
      return jsonError(403, "Bạn không xem được bảng của đơn vị này.");
    }
    const month = plan.month.slice(0, 7);
    const config = await loadMonthConfig(supabase, month);

    const byEmployee = new Map<string, { day: number; value: string }[]>();
    for (const raw of changes as { employeeId?: unknown; day?: unknown; value?: unknown }[]) {
      if (typeof raw?.employeeId !== "string" || typeof raw.day !== "number" || typeof raw.value !== "string") {
        return jsonError(400, "Dữ liệu ô không hợp lệ.");
      }
      const parsed = parseLeaveInput(raw.value, config.codes);
      if (parsed === null || !isValidLeaveCell(parsed, config.codes)) return jsonError(400, `Không có mã "${raw.value}".`);
      const list = byEmployee.get(raw.employeeId) ?? [];
      list.push({ day: raw.day, value: parsed });
      byEmployee.set(raw.employeeId, list);
    }
    const noteByEmployee = new Map<string, string>();
    for (const raw of notes as { employeeId?: unknown; note?: unknown }[]) {
      if (typeof raw?.employeeId !== "string") return jsonError(400, "Dữ liệu ghi chú không hợp lệ.");
      noteByEmployee.set(raw.employeeId, asText(raw.note, 2000));
    }

    const targetIds = [...new Set([...byEmployee.keys(), ...noteByEmployee.keys()])];
    // Kíp của chủ dòng: xét quyền Tổ trưởng kíp (chỉ cần khi người sửa giữ vai trò này).
    const crewOf = new Map<string, number | null>();
    if (actor.roles.some((role) => role.role === "crew_head")) {
      const people = (await loadPeopleByUnit(supabase, month, plan.org_unit_id)).get(plan.org_unit_id) ?? [];
      for (const person of people) crewOf.set(person.id, person.crew);
    }
    const rows = (await loadPlanRows(supabase, [plan.id])).filter((row) => targetIds.includes(row.employee_id));
    const planRef = { unitId: plan.org_unit_id, status: plan.status };
    const saved: LeaveRowSaved[] = [];
    const audits: XuongAuditEntry[] = [];
    let skipped = 0;

    for (const row of rows) {
      const cellChanges = byEmployee.get(row.employee_id) ?? [];
      const newNote = noteByEmployee.get(row.employee_id);
      if (!canEditLeaveRow(actor, planRef, row.employee_id, today, crewOf.get(row.employee_id))) {
        skipped += cellChanges.length + (newNote !== undefined ? 1 : 0);
        continue;
      }
      const applied = applyCellChanges(row.cells, cellChanges);
      const noteChanged = newNote !== undefined && newNote !== row.note;
      if (!applied.changed.length && !noteChanged) continue;
      const unconfirm = Boolean(row.confirmed_at) && row.employee_id === actor.employeeId;
      const update: Record<string, unknown> = { cells: applied.cells, updated_by: actor.employeeId };
      if (noteChanged) update.note = newNote;
      if (unconfirm) update.confirmed_at = null;
      const result = await supabase
        .from("lv_plan_rows")
        .update(update)
        .eq("plan_id", plan.id)
        .eq("employee_id", row.employee_id)
        .select("employee_id, cells, note, confirmed_at, updated_at")
        .single();
      if (result.error) return jsonError(400, result.error.message);
      const data = result.data as { employee_id: string; cells: string[]; note: string; confirmed_at: string | null; updated_at: string };
      saved.push({ employeeId: data.employee_id, cells: data.cells, note: data.note, confirmedAt: data.confirmed_at, updatedAt: data.updated_at });
      const oldCells = Object.fromEntries(applied.changed.map((item) => [item.day, item.old]));
      const newCells = Object.fromEntries(applied.changed.map((item) => [item.day, item.value]));
      audits.push({
        actorId: actor.employeeId,
        entity: "lv_plan_rows",
        entityId: `${plan.id}:${row.employee_id}`,
        action: "update",
        onBehalf: onBehalfOf(actor, plan.org_unit_id, today),
        oldValue: { cells: oldCells, ...(noteChanged ? { note: row.note } : {}) },
        newValue: { cells: newCells, ...(noteChanged ? { note: newNote } : {}), status: plan.status }
      });
    }
    skipped += targetIds.filter((id) => !rows.some((row) => row.employee_id === id)).length;
    if (audits.length) {
      const audit = await writeXuongAudit(supabase, audits);
      if (audit.error) return jsonError(500, `Đã lưu nhưng chưa ghi được nhật ký: ${audit.error}`);
    }
    return NextResponse.json({ ok: true, saved, skipped });
  });
