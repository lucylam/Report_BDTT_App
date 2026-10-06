import type { OrgRole } from "@/types/domain";

export interface TaskReporterPerson {
  readonly id: string;
  readonly orgGroup: string;
  readonly subgroup: string;
  readonly orgRole: OrgRole;
}

export interface TaskReporterDbProfile {
  readonly id: string;
  readonly username: string | null;
  readonly role?: string | null;
  readonly org_group?: string | null;
  readonly subgroup?: string | null;
  readonly org_role?: string | null;
}

export const createTaskReporterPeople = (
  dbProfiles: readonly TaskReporterDbProfile[]
): TaskReporterPerson[] => dbProfiles.map((profile) => ({
  id: profile.id,
  orgGroup: profile.org_group?.trim() ?? "",
  subgroup: profile.subgroup?.trim() ?? "",
  orgRole: (profile.org_role ?? "member") as OrgRole
}));

export const resolveTaskReporterId = (
  assigneeId: string | null | undefined,
  people: readonly TaskReporterPerson[]
): string | null => {
  if (!assigneeId) return null;
  const assignee = people.find((person) => person.id === assigneeId);
  if (!assignee) return assigneeId;

  if (assignee.subgroup) {
    return (
      people.find(
        (person) =>
          person.orgGroup === assignee.orgGroup &&
          person.subgroup === assignee.subgroup &&
          person.orgRole === "pnt"
      )?.id ?? assigneeId
    );
  }

  if (assignee.orgRole === "member" || assignee.orgRole === "placeholder") {
    return (
      people.find(
        (person) =>
          person.orgGroup === assignee.orgGroup &&
          person.orgRole === "nhomTruong"
      )?.id ?? assigneeId
    );
  }

  return assigneeId;
};
