import type {
  AppData,
  DashboardMetrics,
  ProgressModifiedField,
  ProgressPercent,
  ProgressRecord,
  Task
} from "@/types/domain";
import {
  getActiveTasksByReporter,
  getReportablePersonnel,
  hasSubmittedAnyReport,
  hasSubmittedReportForDate
} from "@/lib/reportingPersonnel";
import { getProgressForTask } from "@/lib/progressIndex";

export const percentOptions: readonly ProgressPercent[] = [0, 25, 50, 75, 100];

export const valveMilestoneDefinitions = [
  { key: "isolated", label: "Đã tháo nguồn, tháo khí", threshold: 10 },
  { key: "workshop", label: "Đã mang về Workshop", threshold: 20 },
  { key: "separated", label: "Đã tách Actuator và Body", threshold: 30 },
  { key: "overhauled", label: "Đã thực hiện xong BDSC", threshold: 50 },
  { key: "painted", label: "Đã sơn xong", threshold: 60 },
  { key: "site", label: "Đã mang ra Site", threshold: 70 },
  { key: "connected", label: "Đã đấu điện, khí", threshold: 100 }
] as const;

export type ValveMilestoneStage =
  | "pending"
  | (typeof valveMilestoneDefinitions)[number]["key"];

export const matchesValveMilestoneStage = (
  percent: ProgressPercent,
  stage: ValveMilestoneStage
): boolean => {
  if (stage === "pending") return percent < valveMilestoneDefinitions[0].threshold;

  const milestoneIndex = valveMilestoneDefinitions.findIndex(
    (milestone) => milestone.key === stage
  );
  if (milestoneIndex < 0) return false;

  const milestone = valveMilestoneDefinitions[milestoneIndex];
  const nextMilestone = valveMilestoneDefinitions[milestoneIndex + 1];
  return nextMilestone
    ? percent >= milestone.threshold && percent < nextMilestone.threshold
    : percent >= milestone.threshold;
};

export const roundPercentToOneDecimal = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
};

export const formatPercent = (value: number): string =>
  `${roundPercentToOneDecimal(value).toFixed(1)}%`;

export const normalizePercent = (value: unknown): ProgressPercent => {
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue)) return 0;
  return Math.max(0, Math.min(100, Math.round(numberValue)));
};

export interface ProgressEditableFields {
  readonly percent: ProgressPercent;
  readonly note: string;
  readonly photoPaths: readonly string[];
}

export const mergeProgressFields = (
  previous: ProgressEditableFields,
  update: ProgressEditableFields,
  modifiedFields: readonly ProgressModifiedField[]
): ProgressEditableFields => {
  const modified = new Set(modifiedFields);
  return {
    percent: modified.has("percent") ? update.percent : previous.percent,
    note: modified.has("note") ? update.note : previous.note,
    photoPaths: modified.has("photos") ? update.photoPaths : previous.photoPaths
  };
};

export const requiresProgressRegressionConfirmation = (
  previousPercent: number | null | undefined,
  nextPercent: number,
  modifiedFields: readonly ProgressModifiedField[]
): boolean =>
  typeof previousPercent === "number" &&
  modifiedFields.includes("percent") &&
  nextPercent < previousPercent;

export const getTaskProgress = (
  progress: readonly ProgressRecord[],
  taskId: string,
  reportDate: string
): ProgressRecord | null => {
  // Tương đương sort ổn định theo submittedAt giảm dần rồi lấy phần tử đầu.
  let best: ProgressRecord | null = null;
  for (const record of getProgressForTask(progress, taskId)) {
    if (record.reportDate !== reportDate) continue;
    if (
      !best ||
      (best.submittedAt ?? "").localeCompare(record.submittedAt ?? "") < 0
    ) {
      best = record;
    }
  }
  return best;
};

export const getTaskPercent = (
  progress: readonly ProgressRecord[],
  taskId: string,
  reportDate: string
): ProgressPercent => {
  return getTaskProgress(progress, taskId, reportDate)?.percent ?? 0;
};

export const getTaskCumulativePercent = (
  progress: readonly ProgressRecord[],
  taskId: string,
  throughReportDate?: string
): ProgressPercent => {
  return getTaskCumulativeProgress(progress, taskId, throughReportDate)?.percent ?? 0;
};

export const getTaskCumulativeProgress = (
  progress: readonly ProgressRecord[],
  taskId: string,
  throughReportDate?: string
): ProgressRecord | null => {
  // Tương đương sort ổn định theo (reportDate, submittedAt) giảm dần rồi lấy phần tử đầu.
  let best: ProgressRecord | null = null;
  for (const record of getProgressForTask(progress, taskId)) {
    if (throughReportDate && !(record.reportDate <= throughReportDate)) continue;
    if (!best) {
      best = record;
      continue;
    }
    const reportDateDelta = best.reportDate.localeCompare(record.reportDate);
    if (
      reportDateDelta < 0 ||
      (reportDateDelta === 0 &&
        (best.submittedAt ?? "").localeCompare(record.submittedAt ?? "") < 0)
    ) {
      best = record;
    }
  }
  return best;
};

export const getTaskReportingProgress = (
  progress: readonly ProgressRecord[],
  taskId: string,
  reportDate: string
): ProgressRecord | null => {
  const cumulative = getTaskCumulativeProgress(progress, taskId, reportDate);
  if (!cumulative) return null;

  return {
    ...cumulative,
    reportDate,
  };
};

export const calculateMetrics = (
  data: AppData,
  reportDate: string
): DashboardMetrics => {
  const activeTasks = data.tasks.filter((task) => !task.isCancelled);
  const cancelled = data.tasks.filter((task) => task.isCancelled).length;
  const percents = activeTasks.map((task) =>
    getTaskCumulativePercent(data.progress, task.id, reportDate)
  );
  const completed = percents.filter((percent) => percent === 100).length;
  const inProgress = percents.filter(
    (percent) => percent > 0 && percent < 100
  ).length;
  const notStarted = percents.filter((percent) => percent === 0).length;
  const reportablePersonnel = getReportablePersonnel(data.profiles, activeTasks);
  const activeTasksByReporter = getActiveTasksByReporter(activeTasks);
  const priorityOpen = activeTasks.filter((task) => {
    return (
      task.priority === 1 &&
      getTaskCumulativePercent(data.progress, task.id, reportDate) < 100
    );
  }).length;
  const overdue = activeTasks.filter((task) => {
    const percent = getTaskCumulativePercent(data.progress, task.id, reportDate);
    return task.finishDate < reportDate && percent < 100;
  }).length;
  const totalPercent = percents.reduce<number>((sum, percent) => sum + percent, 0);

  return {
    totalTasks: activeTasks.length,
    completed,
    inProgress,
    notStarted,
    cancelled,
    unsubmittedWorkers: reportablePersonnel.filter(
      (profile) =>
        !hasSubmittedReportForDate({
          activeTasks: activeTasksByReporter.get(profile.id) ?? [],
          progress: data.progress,
          profileId: profile.id,
          reportDate
        })
    ).length,
    priorityOpen,
    overdue,
    overallPercent:
      activeTasks.length === 0 ? 0 : roundPercentToOneDecimal(totalPercent / activeTasks.length)
  };
};

export const calculateCumulativeMetrics = (
  data: AppData,
  overdueDate: string
): DashboardMetrics => {
  const activeTasks = data.tasks.filter((task) => !task.isCancelled);
  const cancelled = data.tasks.length - activeTasks.length;
  const percents = activeTasks.map((task) =>
    getTaskCumulativePercent(data.progress, task.id)
  );
  const completed = percents.filter((percent) => percent === 100).length;
  const inProgress = percents.filter(
    (percent) => percent > 0 && percent < 100
  ).length;
  const notStarted = percents.filter((percent) => percent === 0).length;
  const reportablePersonnel = getReportablePersonnel(data.profiles, activeTasks);
  const activeTasksByReporter = getActiveTasksByReporter(activeTasks);
  const priorityOpen = activeTasks.filter(
    (task) =>
      task.priority === 1 &&
      getTaskCumulativePercent(data.progress, task.id) < 100
  ).length;
  const overdue = activeTasks.filter(
    (task) =>
      task.finishDate < overdueDate &&
      getTaskCumulativePercent(data.progress, task.id) < 100
  ).length;
  const totalPercent = percents.reduce<number>((sum, percent) => sum + percent, 0);

  return {
    totalTasks: activeTasks.length,
    completed,
    inProgress,
    notStarted,
    cancelled,
    unsubmittedWorkers: reportablePersonnel.filter(
      (profile) =>
        !hasSubmittedAnyReport({
          activeTasks: activeTasksByReporter.get(profile.id) ?? [],
          progress: data.progress,
          profileId: profile.id
        })
    ).length,
    priorityOpen,
    overdue,
    overallPercent:
      activeTasks.length === 0 ? 0 : roundPercentToOneDecimal(totalPercent / activeTasks.length)
  };
};

export const groupCompletion = (
  tasks: readonly Task[],
  progress: readonly ProgressRecord[],
  reportDate: string,
  key: "nhom" | "donVi"
): Array<{ name: string; percent: number; total: number }> => {
  const groups = new Map<string, { total: number; percentSum: number }>();
  tasks
    .filter((task) => !task.isCancelled)
    .forEach((task) => {
      const name = task[key] || "Chưa phân loại";
      const current = groups.get(name) ?? { total: 0, percentSum: 0 };
      groups.set(name, {
        total: current.total + 1,
        percentSum:
          current.percentSum + getTaskPercent(progress, task.id, reportDate)
      });
    });

  return Array.from(groups.entries())
    .map(([name, value]) => ({
      name,
      total: value.total,
      percent: value.total === 0 ? 0 : roundPercentToOneDecimal(value.percentSum / value.total)
    }))
    .sort((left, right) => right.total - left.total);
};
