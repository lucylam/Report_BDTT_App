export type XuongRole =
  | "quan_doc"
  | "pho_quan_doc"
  | "truong_don_vi"
  | "tong_hop"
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
  readonly kind: "xuong" | "doi" | "to" | "nhom";
  readonly parentId: string | null;
  readonly sort: number;
}

/** Người đang dùng Cổng Xưởng, dựng ở server từ phiên đăng nhập BDTT. */
export interface XuongActor {
  readonly employeeId: string;
  readonly profileId: string;
  readonly fullName: string;
  readonly title: string;
  readonly workMode: "HC" | "CA";
  readonly unitId: string | null;
  readonly unitName: string | null;
  readonly roles: readonly XuongRoleAssignment[];
}

export interface XuongEmployeeRow {
  readonly id: string;
  readonly fullName: string;
  readonly title: string;
  readonly workMode: "HC" | "CA";
  readonly unitId: string | null;
  readonly crew: number | null;
  readonly hasAccount: boolean;
  readonly roles: readonly XuongRoleAssignment[];
}
