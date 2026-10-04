import { getStatusLabel, type StatusFilter } from "@/components/admin/tasks/taskTableModel";
import type { ProgressPercent, Task } from "@/types/domain";

export const taskColumnKeys = [
  "tag",
  "section",
  "group",
  "unit",
  "priority",
  "resource",
  "dates",
  "status",
  "progress"
] as const;

export type TaskColumnKey = (typeof taskColumnKeys)[number];
export type TaskColumnFilterMap = Partial<Record<TaskColumnKey, readonly string[]>>;

export interface TaskColumnFilterRow {
  readonly task: Task;
  readonly percent: ProgressPercent;
  readonly status: StatusFilter;
}

export interface TaskColumnFilterOption {
  readonly label: string;
  readonly value: string;
}

const EMPTY_VALUE = "N/A";

const getValue = (value: string): string => value.trim() || EMPTY_VALUE;

const getColumnOption = (
  row: TaskColumnFilterRow,
  key: TaskColumnKey
): TaskColumnFilterOption => {
  const { task } = row;

  if (key === "tag") {
    const tagname = getValue(task.tagname);
    const wo = getValue(task.wo);
    return { label: `${tagname} · WO ${wo}`, value: `${tagname}\u0000${wo}` };
  }
  if (key === "section") {
    const value = getValue(task.section);
    return { label: value, value };
  }
  if (key === "group") {
    const value = getValue(task.nhom);
    return { label: value, value };
  }
  if (key === "unit") {
    const value = getValue(task.donVi);
    return { label: value, value };
  }
  if (key === "priority") {
    const value = String(task.priority);
    return { label: `P${value}`, value };
  }
  if (key === "resource") {
    const value = getValue(task.resourceName);
    return { label: value, value };
  }
  if (key === "dates") {
    const startDate = getValue(task.startDate);
    const finishDate = getValue(task.finishDate);
    return {
      label: `S: ${startDate} · F: ${finishDate}`,
      value: `${startDate}\u0000${finishDate}`
    };
  }
  if (key === "status") {
    return { label: getStatusLabel(row.status), value: row.status };
  }

  return task.isCancelled
    ? { label: "NA", value: "NA" }
    : { label: `${row.percent}%`, value: String(row.percent) };
};

export const buildTaskColumnFilterOptions = (
  rows: readonly TaskColumnFilterRow[],
  key: TaskColumnKey
): TaskColumnFilterOption[] => {
  const uniqueOptions = new Map<string, TaskColumnFilterOption>();

  rows.forEach((row) => {
    const option = getColumnOption(row, key);
    uniqueOptions.set(option.value, option);
  });

  return [...uniqueOptions.values()].sort((left, right) => {
    if (key === "priority" || key === "progress") {
      const leftNumber = Number(left.value);
      const rightNumber = Number(right.value);
      if (Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) {
        return leftNumber - rightNumber;
      }
      if (Number.isFinite(leftNumber)) return -1;
      if (Number.isFinite(rightNumber)) return 1;
    }
    return left.label.localeCompare(right.label, "vi", { numeric: true });
  });
};

export const matchesTaskColumnFilters = (
  row: TaskColumnFilterRow,
  filters: TaskColumnFilterMap
): boolean => taskColumnKeys.every((key) => {
  const selectedValues = filters[key];
  if (!selectedValues || selectedValues.length === 0) return true;
  return selectedValues.includes(getColumnOption(row, key).value);
});

export const getTaskColumnFilterCount = (filters: TaskColumnFilterMap): number =>
  taskColumnKeys.filter((key) => (filters[key]?.length ?? 0) > 0).length;

export const normalizeTaskColumnSearch = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLocaleLowerCase("vi")
    .trim();
