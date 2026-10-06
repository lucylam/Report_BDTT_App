import { getOrgTaskSubgroup } from "@/lib/organization";
import type { Profile, Task } from "@/types/domain";

export interface LeaderTaskCreateRequiredInput {
  readonly taskName: unknown;
  readonly tagname?: unknown;
  readonly wo: unknown;
  readonly donVi: unknown;
  readonly section: unknown;
  readonly startDate: unknown;
  readonly finishDate: unknown;
  readonly priority: unknown;
  readonly progressMode: unknown;
  readonly specialtyGroup: unknown;
  readonly assigneeUsername: unknown;
  readonly reporterUsername: unknown;
}

export type LeaderTaskEditRequiredInput = Omit<
  LeaderTaskCreateRequiredInput,
  "assigneeUsername" | "reporterUsername"
>;

const hasText = (value: unknown): boolean =>
  typeof value === "string" && value.trim().length > 0;

type TaskOrgPerson = Pick<Profile, "fullName" | "username" | "orgGroup" | "subgroup" | "orgRole">;

export interface TaskSpecialtySource {
  readonly assignedTo: string | null;
  readonly resourceName: string;
  readonly nhom: string;
  readonly taskSource?: "plan" | "ad_hoc";
}

const normalizeComparable = (value: string): string =>
  value.trim().replace(/\s+/g, " ").toLocaleUpperCase("vi");

export const getLeaderTaskSpecialties = (
  tasks: readonly TaskSpecialtySource[]
): string[] => {
  const specialties = new Map<string, string>();
  tasks
    .filter((task) => task.taskSource !== "ad_hoc")
    .forEach((task) => {
      const name = task.nhom.trim();
      const key = normalizeComparable(name);
      if (key && !specialties.has(key)) specialties.set(key, name);
    });
  return [...specialties.values()].sort((left, right) => left.localeCompare(right, "vi"));
};

export const inferLeaderTaskSpecialty = ({
  assigneeId,
  assigneeResourceName,
  orgGroup,
  tasks
}: {
  readonly assigneeId: string;
  readonly assigneeResourceName: string;
  readonly orgGroup: string;
  readonly tasks: readonly TaskSpecialtySource[];
}): string | null => {
  const normalizedResourceName = normalizeComparable(assigneeResourceName);
  const matchingTasks = tasks.filter((task) =>
    task.assignedTo === assigneeId ||
    (!task.assignedTo &&
      Boolean(normalizedResourceName) &&
      normalizeComparable(task.resourceName) === normalizedResourceName)
  );
  const planTasks = matchingTasks.filter((task) => task.taskSource !== "ad_hoc");
  const sourceTasks = planTasks.length > 0
    ? planTasks
    : matchingTasks.filter(
      (task) => normalizeComparable(task.nhom) !== normalizeComparable(orgGroup)
    );
  const counts = new Map<string, { readonly name: string; readonly count: number }>();
  sourceTasks.forEach((task) => {
    const name = task.nhom.trim();
    if (!name) return;
    const key = normalizeComparable(name);
    const current = counts.get(key);
    counts.set(key, { name: current?.name ?? name, count: (current?.count ?? 0) + 1 });
  });

  return [...counts.values()]
    .sort((left, right) =>
      right.count - left.count || left.name.localeCompare(right.name, "vi")
    )[0]?.name ?? null;
};

export const inferLeaderTaskOrg = (
  assignee: TaskOrgPerson | null,
  reporter: TaskOrgPerson | null,
  people: readonly TaskOrgPerson[]
): { readonly orgGroup: string; readonly subgroup: string; readonly leaderName: string | null } | null => {
  if (!assignee || !reporter) return null;
  const orgGroup = assignee.orgGroup.trim();
  if (!orgGroup || orgGroup !== reporter.orgGroup.trim()) return null;

  const assigneeSubgroup = getOrgTaskSubgroup(assignee.username, assignee.subgroup);
  const reporterSubgroup = getOrgTaskSubgroup(reporter.username, reporter.subgroup);
  if (assigneeSubgroup && reporterSubgroup && assigneeSubgroup !== reporterSubgroup) {
    return null;
  }

  const leader = people.find((person) =>
    person.orgGroup.trim() === orgGroup && person.orgRole === "nhomTruong"
  );
  return {
    orgGroup,
    subgroup: assigneeSubgroup || reporterSubgroup,
    leaderName: leader?.fullName.trim() || null
  };
};

export const getLeaderTaskLocations = (
  tasks: readonly Pick<Task, "donVi" | "section">[]
): { readonly unit: string; readonly sections: readonly string[] }[] => {
  const sectionsByUnit = new Map<string, Set<string>>();
  tasks.forEach((task) => {
    const unit = task.donVi.trim();
    const section = task.section.trim();
    if (!unit || !section) return;
    const sections = sectionsByUnit.get(unit) ?? new Set<string>();
    sections.add(section);
    sectionsByUnit.set(unit, sections);
  });
  return [...sectionsByUnit].sort(([left], [right]) => left.localeCompare(right, "vi"))
    .map(([unit, sections]) => ({
      unit,
      sections: [...sections].sort((left, right) => left.localeCompare(right, "vi"))
    }));
};

export const getMissingLeaderTaskCreateFields = (
  input: LeaderTaskCreateRequiredInput
): string[] => {
  const missingFields = getMissingLeaderTaskEditFields(input);

  if (!hasText(input.assigneeUsername)) missingFields.push("Người thực hiện");
  if (!hasText(input.reporterUsername)) missingFields.push("Người báo cáo");

  return missingFields;
};

export const getMissingLeaderTaskEditFields = (
  input: LeaderTaskEditRequiredInput
): string[] => {
  const missingFields: string[] = [];

  if (!hasText(input.taskName)) missingFields.push("Tên công việc");
  if (!hasText(input.wo)) missingFields.push("WorkOrder");
  if (!hasText(input.donVi)) missingFields.push("Đơn vị chủ quản");
  if (!hasText(input.section)) missingFields.push("Section");
  if (!hasText(input.startDate)) missingFields.push("Ngày bắt đầu");
  if (!hasText(input.finishDate)) missingFields.push("Ngày kết thúc");
  if (![1, 2, 3].includes(Number(input.priority))) missingFields.push("Mức ưu tiên");
  if (input.progressMode !== "continuous" && input.progressMode !== "binary") {
    missingFields.push("Chế độ tiến độ");
  }
  if (!hasText(input.specialtyGroup)) missingFields.push("Nhóm chuyên môn");
  return missingFields;
};
