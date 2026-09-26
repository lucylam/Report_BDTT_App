import { DEFAULT_REPORT_DATE } from "@/lib/date";
import {
  getTaskCumulativePercent,
  matchesValveMilestoneStage,
  type ValveMilestoneStage
} from "@/lib/progress";
import type {
  WorkerFilter,
  WorkerValveMilestoneFilter
} from "@/components/worker/types";
import type { ProgressPercent, ProgressRecord, Task } from "@/types/domain";

export type WorkerGroupMode = "unit" | "section";
export type WorkerPriorityFilter = "" | "1" | "2" | "3";

const valveStageByFilter: Readonly<Record<WorkerValveMilestoneFilter, ValveMilestoneStage>> = {
  "valve-pending": "pending",
  "valve-isolated": "isolated",
  "valve-workshop": "workshop",
  "valve-separated": "separated",
  "valve-overhauled": "overhauled",
  "valve-painted": "painted",
  "valve-site": "site",
  "valve-connected": "connected"
};

export const isWorkerValveMilestoneFilter = (
  filter: WorkerFilter
): filter is WorkerValveMilestoneFilter => filter in valveStageByFilter;

export const matchesWorkerValveMilestone = (
  percent: ProgressPercent,
  filter: WorkerValveMilestoneFilter
): boolean => matchesValveMilestoneStage(percent, valveStageByFilter[filter]);

export interface WorkerTaskGroup {
  readonly key: string;
  readonly label: string;
  readonly tasks: readonly Task[];
}

export const normalizeSearchText = (value: string): string => {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
};

export const matchesWorkerTaskQuery = (
  task: Task,
  query: string
): boolean => {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return true;

  const haystack = normalizeSearchText(
    [
      task.tagname,
      task.wo,
      task.taskName,
      task.donVi,
      task.section,
      task.nhom,
      task.duration,
      `p${task.priority}`
    ].join(" ")
  );
  return haystack.includes(normalizedQuery);
};

export const matchesWorkerTaskDate = (
  task: Task,
  selectedDate: string
): boolean => {
  if (!selectedDate) return true;
  if (!task.startDate && !task.finishDate) return false;
  if (task.startDate && selectedDate < task.startDate) return false;
  if (task.finishDate && selectedDate > task.finishDate) return false;
  return true;
};

export const matchesWorkerTaskReportDate = (
  taskId: string,
  progress: readonly ProgressRecord[],
  selectedReportDate: string
): boolean => {
  if (!selectedReportDate) return true;
  const latestReportDate = progress
    .filter((record) => record.taskId === taskId)
    .reduce<string>(
      (latest, record) =>
        record.reportDate > latest ? record.reportDate : latest,
      ""
    );
  return latestReportDate === selectedReportDate;
};

export const getWorkerReportDateOptions = (
  tasks: readonly Task[],
  progress: readonly ProgressRecord[]
): readonly string[] => {
  const taskIds = new Set(tasks.map((task) => task.id));
  const latestDateByTask = new Map<string, string>();
  progress.forEach((record) => {
    if (!taskIds.has(record.taskId)) return;
    const current = latestDateByTask.get(record.taskId) ?? "";
    if (record.reportDate > current) {
      latestDateByTask.set(record.taskId, record.reportDate);
    }
  });
  return Array.from(new Set(latestDateByTask.values())).sort((left, right) =>
    right.localeCompare(left)
  );
};

export const matchesWorkerTaskPriority = (
  task: Task,
  selectedPriority: WorkerPriorityFilter
): boolean => {
  return !selectedPriority || task.priority === Number(selectedPriority);
};

export const matchesWorkerTaskAssignee = (
  task: Task,
  selectedAssignee: string
): boolean => {
  return (
    !selectedAssignee ||
    normalizeSearchText(task.resourceName) === normalizeSearchText(selectedAssignee)
  );
};

export const getWorkerTaskStatusWeight = (
  task: Task,
  percent: ProgressPercent
): number => {
  if (task.isCancelled) return 5;
  if (task.priority === 1 && percent < 100) return 0;
  if (percent > 0 && percent < 100) return 1;
  if (percent === 0) return 2;
  if (percent === 100) return 3;
  return 4;
};

export const sortWorkerTasks = (
  tasks: readonly Task[],
  progress: readonly ProgressRecord[],
  reportDate = DEFAULT_REPORT_DATE
): readonly Task[] => {
  return [...tasks].sort((first, second) => {
    const firstPercent = getTaskCumulativePercent(progress, first.id, reportDate);
    const secondPercent = getTaskCumulativePercent(progress, second.id, reportDate);
    const statusDelta =
      getWorkerTaskStatusWeight(first, firstPercent) -
      getWorkerTaskStatusWeight(second, secondPercent);
    if (statusDelta !== 0) return statusDelta;

    const priorityDelta = first.priority - second.priority;
    if (priorityDelta !== 0) return priorityDelta;

    const finishDelta = first.finishDate.localeCompare(second.finishDate);
    if (finishDelta !== 0) return finishDelta;

    return first.tagname.localeCompare(second.tagname, "vi", {
      numeric: true,
      sensitivity: "base"
    });
  });
};

export const groupWorkerTasks = (
  tasks: readonly Task[],
  groupMode: WorkerGroupMode
): readonly WorkerTaskGroup[] => {
  const groups = new Map<string, Task[]>();
  tasks.forEach((task) => {
    const value = groupMode === "unit" ? task.donVi : task.section;
    const label = value || "Chưa phân nhóm";
    const current = groups.get(label) ?? [];
    groups.set(label, [...current, task]);
  });

  return Array.from(groups.entries())
    .map(([label, items]) => ({
      key: normalizeSearchText(label) || "unknown",
      label,
      tasks: items
    }))
    .sort((first, second) =>
      first.label.localeCompare(second.label, "vi", {
        numeric: true,
        sensitivity: "base"
      })
    );
};

export const getTaskUnitOptions = (
  tasks: readonly Task[]
): readonly string[] => {
  return Array.from(new Set(tasks.map((task) => task.donVi).filter(Boolean)))
    .sort((first, second) =>
      first.localeCompare(second, "vi", { numeric: true, sensitivity: "base" })
    );
};

export const getTaskAssigneeOptions = (
  tasks: readonly Task[]
): readonly string[] => {
  const options = new Map<string, string>();
  tasks.forEach((task) => {
    const name = task.resourceName.trim();
    const key = normalizeSearchText(name);
    if (key && !options.has(key)) options.set(key, name);
  });

  return Array.from(options.values()).sort((first, second) =>
    first.localeCompare(second, "vi", { numeric: true, sensitivity: "base" })
  );
};
