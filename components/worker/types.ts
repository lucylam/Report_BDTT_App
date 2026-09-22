import type { ProgressModifiedField, ProgressPercent } from "@/types/domain";

export type WorkerFilter = "today" | "all" | "todo" | "progress" | "done" | "p1" | "cancelled";

export type SaveState = "idle" | "draft" | "saving" | "saved" | "offline" | "error";

export type WorkerProgressField = ProgressModifiedField;

export interface WorkerProgressUpdate {
  readonly percent: ProgressPercent;
  readonly note: string;
  readonly photoPath?: string;
  readonly photoPaths?: readonly string[];
  readonly modifiedFields: readonly WorkerProgressField[];
}

export type QueueSyncState = "idle" | "syncing" | "synced" | "failed";

export type WorkerProgressDraftMap = Readonly<Record<string, WorkerProgressUpdate>>;
