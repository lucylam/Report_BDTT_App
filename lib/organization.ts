import type { OrgRole } from "@/types/domain";

interface OrganizationPerson {
  readonly fullName: string;
  readonly username: string;
  readonly orgGroup: string;
  readonly subgroup: string;
  readonly orgRole: OrgRole;
}

export const ORG_ROLE_VALUES: readonly OrgRole[] = [
  "toTruong",
  "nhomTruong",
  "nhomPho",
  "pnt",
  "member",
  "supervisor",
  "placeholder"
];

export const getOrgRoleLabel = (role: OrgRole): string => {
  if (role === "toTruong") return "Tổ trưởng";
  if (role === "nhomTruong") return "Nhóm trưởng";
  if (role === "nhomPho") return "Nhóm phó";
  if (role === "pnt") return "PNT";
  if (role === "supervisor") return "Giám sát báo cáo";
  if (role === "placeholder") return "Nhân sự chưa có tài khoản";
  return "Thành viên";
};

export const getOrgScopeKey = (orgGroup: string, subgroup: string): string =>
  `${orgGroup.trim()}::${subgroup.trim()}`;

export const getOrgTaskSubgroup = (_username: string, subgroup: string): string =>
  subgroup.trim();

export const getSubgroupLeaderName = (
  orgGroup: string,
  subgroup: string,
  profiles: readonly OrganizationPerson[] = []
): string => profiles.find(
  (person) =>
    person.orgRole === "pnt" &&
    person.orgGroup.trim() === orgGroup.trim() &&
    person.subgroup.trim() === subgroup.trim()
)?.fullName.trim() ?? "";

export const formatSubgroupLabel = (
  orgGroup: string,
  subgroup: string,
  profiles: readonly OrganizationPerson[] = []
): string => {
  const leaderName = getSubgroupLeaderName(orgGroup, subgroup, profiles);
  return leaderName ? `${subgroup} · ${leaderName}` : subgroup;
};
