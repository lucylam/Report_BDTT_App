export type XuongRole =
  | "manager"
  | "deputy_manager"
  | "unit_head"
  | "coordinator"
  | "admin";

export interface XuongRoleAssignment {
  readonly role: XuongRole;
  /** null = toàn Xưởng */
  readonly scopeUnitId: string | null;
  readonly validFrom: string;
  readonly validTo: string | null;
}

export interface XuongOrgUnit {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
  readonly kind: "workshop" | "team" | "section" | "group";
  readonly parentId: string | null;
  readonly sort: number;
}

/** Người đang dùng Cổng Xưởng, dựng ở server từ phiên đăng nhập BDTT. */
export interface XuongActor {
  readonly employeeId: string;
  readonly profileId: string;
  readonly fullName: string;
  readonly title: string;
  readonly workMode: "office" | "shift";
  readonly unitId: string | null;
  readonly unitName: string | null;
  readonly roles: readonly XuongRoleAssignment[];
}

export interface XuongEmployeeRow {
  readonly id: string;
  readonly fullName: string;
  readonly title: string;
  readonly workMode: "office" | "shift";
  readonly unitId: string | null;
  readonly crew: number | null;
  readonly hasAccount: boolean;
  readonly roles: readonly XuongRoleAssignment[];
}
