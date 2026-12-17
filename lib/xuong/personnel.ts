import {
  getViewableUnitIds,
  hasXuongRole,
  isXuongManager
} from "@/lib/xuong/permissions";
import type {
  XuongActor,
  XuongEmployeeRow,
  XuongOrgUnit,
  XuongRole,
  XuongRoleAssignment
} from "@/lib/xuong/types";

export interface DbPersonnelRows {
  readonly units: readonly {
    readonly id: string;
    readonly name: string;
    readonly short_name: string;
    readonly kind: XuongOrgUnit["kind"];
    readonly parent_id: string | null;
    readonly sort: number;
  }[];
  readonly employees: readonly {
    readonly id: string;
    readonly full_name: string;
    readonly title: string;
    readonly work_mode: "office" | "shift";
    readonly auth_user_id: string | null;
  }[];
  readonly assignments: readonly {
    readonly employee_id: string;
    readonly org_unit_id: string;
    readonly crew: number | null;
    readonly valid_from: string;
    readonly valid_to: string | null;
  }[];
  readonly roles: readonly {
    readonly employee_id: string;
    readonly role: XuongRole;
    readonly scope_unit_id: string | null;
    readonly valid_from: string;
    readonly valid_to: string | null;
    readonly scope_crew?: number | null;
    readonly delegated_by?: string | null;
  }[];
}

export interface PersonnelView {
  readonly units: readonly XuongOrgUnit[];
  readonly employees: readonly XuongEmployeeRow[];
  /** Có được xem vai trò của người khác và tình trạng tài khoản không. */
  readonly showRoles: boolean;
}

const isActiveOn = (row: { readonly valid_from: string; readonly valid_to: string | null }, today: string): boolean =>
  row.valid_from <= today && (row.valid_to === null || row.valid_to >= today);

/**
 * Lọc nhân sự theo phạm vi: QĐ/PQĐ/Tổng hợp/Admin cấu hình thấy toàn Xưởng;
 * trưởng đơn vị thấy đơn vị mình; CBCNV thấy đơn vị mình.
 * Vai trò của người khác + tình trạng tài khoản: chỉ QĐ/PQĐ và admin (theo RLS read_own của core_role_assignments).
 */
export const buildPersonnelView = (
  rows: DbPersonnelRows,
  actor: XuongActor,
  today: string
): PersonnelView => {
  const units: XuongOrgUnit[] = rows.units
    .map((unit) => ({
      id: unit.id,
      name: unit.name,
      shortName: unit.short_name,
      kind: unit.kind,
      parentId: unit.parent_id,
      sort: unit.sort
    }))
    .sort((a, b) => a.sort - b.sort);

  const configAdmin = hasXuongRole(actor, "admin", null, today);
  const showRoles = configAdmin || isXuongManager(actor, today);
  const allUnitIds = units.map((unit) => unit.id);
  const viewable = new Set(configAdmin ? allUnitIds : getViewableUnitIds(actor, allUnitIds, today));

  const currentAssignment = new Map<string, DbPersonnelRows["assignments"][number]>();
  for (const row of rows.assignments) {
    if (!isActiveOn(row, today)) continue;
    const existing = currentAssignment.get(row.employee_id);
    if (!existing || existing.valid_from < row.valid_from) currentAssignment.set(row.employee_id, row);
  }

  const rolesByEmployee = new Map<string, XuongRoleAssignment[]>();
  for (const row of rows.roles) {
    if (!isActiveOn(row, today)) continue;
    if (!showRoles && row.employee_id !== actor.employeeId) continue;
    const list = rolesByEmployee.get(row.employee_id) ?? [];
    list.push({
      role: row.role,
      scopeUnitId: row.scope_unit_id,
      validFrom: row.valid_from,
      validTo: row.valid_to,
      scopeCrew: row.scope_crew ?? null,
      delegatedBy: row.delegated_by ?? null
    });
    rolesByEmployee.set(row.employee_id, list);
  }

  const unitSort = new Map(units.map((unit) => [unit.id, unit.sort]));
  const employees: XuongEmployeeRow[] = rows.employees
    .map((employee) => {
      const assignment = currentAssignment.get(employee.id) ?? null;
      return {
        id: employee.id,
        fullName: employee.full_name,
        title: employee.title,
        workMode: employee.work_mode,
        unitId: assignment?.org_unit_id ?? null,
        crew: assignment?.crew ?? null,
        hasAccount: showRoles ? Boolean(employee.auth_user_id) : false,
        roles: rolesByEmployee.get(employee.id) ?? []
      };
    })
    .filter((employee) => employee.unitId !== null && viewable.has(employee.unitId))
    .sort(
      (a, b) =>
        (unitSort.get(a.unitId ?? "") ?? 99) - (unitSort.get(b.unitId ?? "") ?? 99) ||
        a.fullName.localeCompare(b.fullName, "vi")
    );

  return {
    units: units.filter((unit) => viewable.has(unit.id) || unit.kind === "workshop"),
    employees,
    showRoles
  };
};
