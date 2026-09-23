import type {
  WorkerProgressDraftMap,
  WorkerProgressField,
  WorkerProgressUpdate
} from "@/components/worker/types";
import { getProgressPhotoPaths } from "@/lib/photo";
import { getTaskReportingProgress } from "@/lib/progress";
import type { ProgressRecord, Task } from "@/types/domain";

const normalizePhotoPath = (value: string | undefined): string => value ?? "";

const normalizePhotoPaths = (value: readonly string[] | undefined): string =>
  (value ?? []).join("\n");

const normalizeModifiedFields = (
  fields: readonly WorkerProgressField[]
): string => [...new Set(fields)].sort().join("\n");

const haveSamePhotoPaths = (
  left: Pick<ProgressRecord, "photoPath" | "photoPaths"> | null,
  right: Pick<WorkerProgressUpdate, "photoPath" | "photoPaths">
): boolean =>
  normalizePhotoPaths(getProgressPhotoPaths(left)) ===
  normalizePhotoPaths(getProgressPhotoPaths(right));

export const getChangedWorkerProgressFields = (
  current: Pick<ProgressRecord, "percent" | "note" | "photoPath" | "photoPaths"> | null,
  update: WorkerProgressUpdate
): WorkerProgressField[] => {
  const requestedFields = new Set(update.modifiedFields);
  return (["percent", "note", "photos"] as const).filter((field) => {
    if (!requestedFields.has(field)) return false;
    if (field === "percent") return update.percent !== (current?.percent ?? 0);
    if (field === "note") return update.note !== (current?.note ?? "");
    return !haveSamePhotoPaths(current, update);
  });
};

export const mergeWorkerProgressUpdates = (
  current: WorkerProgressUpdate | undefined,
  update: WorkerProgressUpdate
): WorkerProgressUpdate => ({
  ...update,
  modifiedFields: Array.from(
    new Set([...(current?.modifiedFields ?? []), ...update.modifiedFields])
  )
});

export const isSameWorkerProgressUpdate = (
  left: WorkerProgressUpdate,
  right: WorkerProgressUpdate
): boolean => {
  return (
    left.percent === right.percent &&
    left.note === right.note &&
    normalizePhotoPath(left.photoPath) === normalizePhotoPath(right.photoPath) &&
    normalizePhotoPaths(left.photoPaths) === normalizePhotoPaths(right.photoPaths) &&
    normalizeModifiedFields(left.modifiedFields) ===
      normalizeModifiedFields(right.modifiedFields)
  );
};

export const isSameProgressUpdate = (
  current: Pick<ProgressRecord, "percent" | "note" | "photoPath" | "photoPaths"> | null,
  update: WorkerProgressUpdate
): boolean => {
  return (
    (current?.percent ?? 0) === update.percent &&
    (current?.note ?? "") === update.note &&
    normalizePhotoPath(current?.photoPath) === normalizePhotoPath(update.photoPath) &&
    normalizePhotoPaths(current?.photoPaths) === normalizePhotoPaths(update.photoPaths)
  );
};

export const mergeProgressWithDrafts = (
  progress: readonly ProgressRecord[],
  drafts: WorkerProgressDraftMap,
  userId: string,
  reportDate: string
): ProgressRecord[] => {
  const draftEntries = Object.entries(drafts);
  if (draftEntries.length === 0) return [...progress];

  const draftTaskIds = new Set(draftEntries.map(([taskId]) => taskId));
  const committedRecords = progress.filter(
    (record) => !(record.reportDate === reportDate && draftTaskIds.has(record.taskId))
  );

  return [
    ...committedRecords,
    ...draftEntries.map(([taskId, draft]) => ({
      taskId,
      userId,
      reportDate,
      percent: draft.percent,
      note: draft.note,
      photoPath: draft.photoPath,
      photoPaths: draft.photoPaths
    }))
  ];
};

export interface WorkerProgressReviewItem {
  readonly task: Task;
  readonly previous: Pick<
    ProgressRecord,
    "percent" | "note" | "photoPath" | "photoPaths"
  > | null;
  readonly update: WorkerProgressUpdate;
  readonly modifiedFields: readonly WorkerProgressField[];
}

export const buildWorkerProgressReviewItems = (
  tasks: readonly Task[],
  progress: readonly ProgressRecord[],
  drafts: WorkerProgressDraftMap,
  reportDate: string
): WorkerProgressReviewItem[] => {
  const taskById = new Map(tasks.map((task) => [task.id, task]));

  return Object.entries(drafts).flatMap(([taskId, update]) => {
    const task = taskById.get(taskId);
    if (!task || task.isCancelled) return [];
    const previous = getTaskReportingProgress(progress, taskId, reportDate);
    const modifiedFields = getChangedWorkerProgressFields(previous, update);
    if (modifiedFields.length === 0) return [];
    return [{ task, previous, update, modifiedFields }];
  });
};
