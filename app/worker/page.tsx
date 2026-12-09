"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CancelReasonDialog } from "@/components/worker/CancelReasonDialog";
import {
  ProgressRegressionDialog,
  type ProgressRegressionCandidate
} from "@/components/worker/ProgressRegressionDialog";
import { WorkerDesktopView } from "@/components/worker/WorkerDesktopView";
import { WorkerMobileView } from "@/components/worker/WorkerMobileView";
import { AppLoadingState } from "@/components/ui";
import {
  isSameWorkerProgressUpdate,
  getChangedWorkerProgressFields,
  matchesWorkerProgressReview,
  mergeWorkerProgressUpdates,
  mergeProgressWithDrafts
} from "@/components/worker/progressDrafts";
import {
  matchesWorkerTaskAssignee,
  matchesWorkerTaskDate,
  matchesWorkerTaskPriority,
  matchesWorkerTaskQuery,
  matchesWorkerTaskReportDate,
  isWorkerValveMilestoneFilter,
  matchesWorkerValveMilestone,
  sortWorkerTasks,
  type WorkerPriorityFilter
} from "@/components/worker/taskView";
import type {
  QueueSyncState,
  SaveState,
  WorkerFilter,
  WorkerProgressDraftMap,
  WorkerProgressUpdate
} from "@/components/worker/types";
import { getOperationalReportDate } from "@/lib/date";
import { getProgressPhotoPaths, isInlinePhotoPath } from "@/lib/photo";
import {
  createOfflinePhotoReference,
  isOfflinePhotoReference,
  readOfflinePhoto,
  removeOfflinePhotos,
  storeOfflinePhoto
} from "@/lib/offlinePhotoStore";
import {
  getTaskCumulativePercent,
  getTaskReportingProgress
} from "@/lib/progress";
import {
  canReportBdttTask,
  canUseTbchPn1ValveFilters,
  isGlobalReadOnlyAccount,
  isReadOnlyBdttAccount
} from "@/lib/permissions";
import { useAppData } from "@/hooks/useAppData";
import type {
  ProgressModifiedField,
  ProgressPercent,
  Task
} from "@/types/domain";

const matchesFilter = (
  task: Task,
  percent: ProgressPercent,
  filter: WorkerFilter,
  reportDate: string
): boolean => {
  if (filter === "all") return true;
  if (filter === "cancelled") return task.isCancelled;
  if (task.isCancelled) return false;
  if (filter === "today") {
    return percent < 100 && (!task.startDate || task.startDate <= reportDate);
  }
  if (filter === "todo") return percent === 0;
  if (filter === "progress") return percent > 0 && percent < 100;
  if (filter === "done") return percent === 100;
  if (filter === "p1") return task.priority === 1 && percent < 100;
  if (isWorkerValveMilestoneFilter(filter)) {
    return matchesWorkerValveMilestone(percent, filter);
  }
  return false;
};

interface WorkerProgressPayload {
  readonly taskId: string;
  readonly userId: string;
  readonly reportDate: string;
  readonly percent: ProgressPercent;
  readonly note: string;
  readonly photoPath?: string;
  readonly photoPaths?: readonly string[];
  readonly modifiedFields: readonly ProgressModifiedField[];
  readonly confirmProgressRegression?: boolean;
  readonly trialRunId?: string | null;
  readonly campaignId?: string;
  readonly campaignVersion?: number;
}

interface SubmittedProgressResult {
  readonly reportDate: string;
  readonly progress: Pick<
    WorkerProgressPayload,
    "percent" | "note" | "photoPath" | "photoPaths"
  >;
}

interface WorkerApiErrorPayload {
  readonly code?: string;
  readonly error?: string;
  readonly previousPercent?: number;
  readonly requestedPercent?: number;
}

class ProgressRegressionRequiredError extends Error {
  readonly previousPercent: number;
  readonly requestedPercent: number;

  constructor(message: string, previousPercent: number, requestedPercent: number) {
    super(message);
    this.name = "ProgressRegressionRequiredError";
    this.previousPercent = previousPercent;
    this.requestedPercent = requestedPercent;
  }
}

const readWorkerApiErrorPayload = async (
  response: Response
): Promise<WorkerApiErrorPayload | null> =>
  (await response.json().catch(() => null)) as WorkerApiErrorPayload | null;

const readWorkerApiError = async (
  response: Response,
  fallback: string
): Promise<string> => {
  const result = await readWorkerApiErrorPayload(response);
  return result?.error || fallback;
};

const submitProgressToDatabase = async ({
  task,
  update,
  worker
}: {
  readonly task: Task;
  readonly update: WorkerProgressPayload;
  readonly worker: {
    readonly username: string;
    readonly fullName: string;
    readonly resourceName: string;
  };
}): Promise<SubmittedProgressResult> => {
  const response = await fetch("/api/progress/submit", {
    method: "POST",
    headers: {
      "content-type": "application/json"
    },
    body: JSON.stringify({
      trialRunId: update.trialRunId ?? null,
      campaignId: update.campaignId ?? task.campaignId,
      campaignVersion: update.campaignVersion,
      update,
      task,
      worker
    })
  });

  if (!response.ok) {
    const result = await readWorkerApiErrorPayload(response);
    const message = result?.error || "Khong ghi duoc tien do vao DB web.";
    if (
      response.status === 409 &&
      result?.code === "PROGRESS_REGRESSION_CONFIRMATION_REQUIRED" &&
      typeof result.previousPercent === "number" &&
      typeof result.requestedPercent === "number"
    ) {
      throw new ProgressRegressionRequiredError(
        message,
        result.previousPercent,
        result.requestedPercent
      );
    }
    if (response.status === 408 || response.status === 429 || response.status >= 500) {
      throw new TypeError(message);
    }
    throw new Error(message);
  }

  const result = (await response.json().catch(() => null)) as
    | {
        readonly reportDate?: string;
        readonly progress?: {
          readonly percent?: ProgressPercent;
          readonly note?: string;
          readonly photoPath?: string;
          readonly photoPaths?: readonly string[];
        };
      }
    | null;
  return {
    reportDate: result?.reportDate || update.reportDate,
    progress: {
      percent: result?.progress?.percent ?? update.percent,
      note: result?.progress?.note ?? update.note,
      photoPath: result?.progress?.photoPath ?? update.photoPath,
      photoPaths: result?.progress?.photoPaths ?? update.photoPaths
    }
  };
};

const uploadProgressPhotos = async ({
  task,
  reportDate,
  photoPaths,
  trialRunId
}: {
  readonly task: Task;
  readonly reportDate: string;
  readonly photoPaths: readonly string[];
  readonly trialRunId?: string | null;
}): Promise<string[]> => {
  const uploadedPaths: string[] = [];
  for (const source of photoPaths) {
    const dataUrl = isOfflinePhotoReference(source)
      ? await readOfflinePhoto(source)
      : source;
    if (!isInlinePhotoPath(dataUrl)) {
      uploadedPaths.push(dataUrl);
      continue;
    }

    const response = await fetch("/api/photos/upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        task,
        reportDate,
        dataUrl,
        trialRunId: trialRunId ?? null,
        campaignId: task.campaignId
      })
    });

    if (!response.ok) {
      const message = await readWorkerApiError(response, "Khong upload duoc anh len storage.");
      if (response.status === 408 || response.status === 429 || response.status >= 500) {
        throw new TypeError(message);
      }
      throw new Error(message);
    }
    const result = (await response.json()) as { readonly photoPath?: string };
    if (!result.photoPath) {
      throw new Error("API upload anh khong tra ve storage path.");
    }
    uploadedPaths.push(result.photoPath);
  }
  return uploadedPaths;
};

const submitCancelToDatabase = async ({
  task,
  cancelReason,
  trialRunId
}: {
  readonly task: Task;
  readonly cancelReason: string;
  readonly trialRunId?: string | null;
}): Promise<void> => {
  const response = await fetch("/api/tasks/cancel", {
    method: "POST",
    headers: {
      "content-type": "application/json"
    },
    body: JSON.stringify({
      task,
      cancelReason,
      trialRunId: trialRunId ?? null,
      campaignId: task.campaignId
    })
  });

  if (!response.ok) {
    const message = await readWorkerApiError(response, "Khong cancel duoc task tren DB web.");
    if (response.status === 408 || response.status === 429 || response.status >= 500) {
      throw new TypeError(message);
    }
    throw new Error(message);
  }
};

const WorkerPage = (): React.ReactElement => {
  const router = useRouter();
  const {
    cancelTask,
    currentAccount,
    currentProfile,
    data,
    flushQueue,
    logout,
    queueCancelTask,
    queueProgress,
    refreshRemoteData,
    updateProgress
  } = useAppData();
  const [currentReportDate, setCurrentReportDate] = useState<string>(() =>
    getOperationalReportDate()
  );
  // Báo cáo sau ngày Finish vẫn là tiến độ hiện hành và phải xuất hiện trong Workspace.
  const reportDate = currentReportDate;
  const [filter, setFilter] = useState<WorkerFilter>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedUnit, setSelectedUnit] = useState<string>("");
  const [selectedTaskDate, setSelectedTaskDate] = useState<string>("");
  const [selectedReportDate, setSelectedReportDate] = useState<string>("");
  const [selectedPriority, setSelectedPriority] = useState<WorkerPriorityFilter>("");
  const [selectedAssignee, setSelectedAssignee] = useState<string>("");
  const [cancelTaskId, setCancelTaskId] = useState<string | null>(null);
  const [draftUpdates, setDraftUpdates] = useState<WorkerProgressDraftMap>({});
  const [isReviewingUpdates, setIsReviewingUpdates] = useState<boolean>(false);
  const [isSubmittingUpdates, setIsSubmittingUpdates] = useState<boolean>(false);
  const [progressRegressions, setProgressRegressions] = useState<
    readonly ProgressRegressionCandidate[]
  >([]);
  const [saveStates, setSaveStates] = useState<Record<string, SaveState>>({});
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === "undefined" ? true : navigator.onLine
  );
  const [queueSyncState, setQueueSyncState] = useState<QueueSyncState>("idle");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const refreshDataInFlightRef = useRef<boolean>(false);
  const isSyncingQueueRef = useRef<boolean>(false);
  const syncContextRef = useRef({
    cancelTask,
    currentProfile,
    data,
    flushQueue,
    updateProgress
  });

  useEffect(() => {
    const refreshReportDate = (): void => {
      const nextReportDate = getOperationalReportDate();
      setCurrentReportDate((current) =>
        current === nextReportDate ? current : nextReportDate
      );
    };
    const intervalId = window.setInterval(refreshReportDate, 30_000);
    window.addEventListener("focus", refreshReportDate);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshReportDate);
    };
  }, []);

  useEffect(() => {
    const refreshWhenVisible = (): void => {
      if (
        document.visibilityState !== "visible" ||
        !navigator.onLine ||
        refreshDataInFlightRef.current
      ) {
        return;
      }

      refreshDataInFlightRef.current = true;
      void refreshRemoteData({ background: true })
        .catch((error: unknown) => {
          console.warn("[WorkerPage.refreshRemoteData]", error);
        })
        .finally(() => {
          refreshDataInFlightRef.current = false;
        });
    };
    const intervalId = window.setInterval(refreshWhenVisible, 30_000);

    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [refreshRemoteData]);

  useEffect(() => {
    syncContextRef.current = {
      cancelTask,
      currentProfile,
      data,
      flushQueue,
      updateProgress
    };
  }, [cancelTask, currentProfile, data, flushQueue, updateProgress]);

  useEffect(() => {
    if (!data) return;
    if (!currentAccount) router.replace("/login");
    if (currentAccount?.mustChangePassword) router.replace("/change-password");
    if (isReadOnlyBdttAccount(currentAccount)) {
      router.replace(isGlobalReadOnlyAccount(currentAccount) ? "/admin" : "/admin/tasks");
    }
  }, [currentAccount, data, router]);

  const syncOfflineQueue = useCallback(async (): Promise<void> => {
    if (isSyncingQueueRef.current) return;
    const {
      cancelTask: applyCancel,
      currentProfile: profile,
      data: currentData,
      flushQueue: flushSyncedItems,
      updateProgress: applyProgress
    } = syncContextRef.current;
    const queue = currentData?.offlineQueue ?? [];
    if (!currentData || !profile || queue.length === 0 || !navigator.onLine) return;

    isSyncingQueueRef.current = true;
    setQueueSyncState("syncing");
    try {
      const syncedItemIds: string[] = [];
      let failedCount = 0;
      for (const queued of queue) {
        try {
          const task = currentData.tasks.find((item) => item.id === queued.taskId);
          if (!task) continue;
          if (
            queued.campaignId &&
            queued.campaignId !== currentData.selectedCampaign?.id
          ) {
            failedCount += 1;
            continue;
          }
          if ((queued.trialRunId ?? null) !== (currentData.trialRun?.id ?? null)) {
            if (queued.kind === "progress") {
              await removeOfflinePhotos(getProgressPhotoPaths(queued));
            }
            syncedItemIds.push(queued.id);
            continue;
          }

          if (queued.kind === "cancelTask") {
            await submitCancelToDatabase({
              task,
              cancelReason: queued.cancelReason,
              trialRunId: queued.trialRunId ?? null
            });
            applyCancel(queued.taskId, queued.cancelReason);
            syncedItemIds.push(queued.id);
            continue;
          }

          const queuedPhotoPaths = getProgressPhotoPaths(queued);
          const photoPaths = await uploadProgressPhotos({
            task,
            reportDate: queued.reportDate,
            photoPaths: queuedPhotoPaths,
            trialRunId: queued.trialRunId ?? null
          });
          const payload: WorkerProgressPayload = {
            taskId: queued.taskId,
            userId: queued.userId,
            reportDate: queued.reportDate,
            percent: queued.percent,
            note: queued.note,
            photoPath: photoPaths[0],
            photoPaths,
            modifiedFields: queued.modifiedFields ?? ["percent", "note", "photos"],
            confirmProgressRegression: queued.confirmProgressRegression,
            trialRunId: queued.trialRunId ?? null,
            campaignId: queued.campaignId ?? task.campaignId,
            campaignVersion: queued.campaignVersion
          };

          const submitted = await submitProgressToDatabase({
            task,
            update: payload,
            worker: {
              username: profile.username,
              fullName: profile.fullName,
              resourceName: profile.resourceName
            }
          });
          applyProgress({
            ...payload,
            ...submitted.progress,
            reportDate: submitted.reportDate
          });
          await removeOfflinePhotos(queuedPhotoPaths);
          syncedItemIds.push(queued.id);
        } catch (error) {
          failedCount += 1;
          console.error("[WorkerPage.syncOfflineQueue.item]", error);
        }
      }

      if (syncedItemIds.length > 0) {
        flushSyncedItems(syncedItemIds);
      }
      if (failedCount > 0) {
        setQueueSyncState("failed");
      } else {
        setQueueSyncState("synced");
        setLastSyncedAt(new Date().toISOString());
      }
    } catch (error) {
      setQueueSyncState("failed");
      console.error("[WorkerPage.syncOfflineQueue]", error);
    } finally {
      isSyncingQueueRef.current = false;
    }
  }, []);

  useEffect(() => {
    const online = (): void => {
      setIsOnline(true);
    };
    const offline = (): void => setIsOnline(false);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
    };
  }, []);

  const queueLength = data?.offlineQueue.length ?? 0;
  useEffect(() => {
    if (!isOnline || queueLength === 0) return;
    const initialSyncTimer = window.setTimeout(() => {
      void syncOfflineQueue();
    }, 0);
    const retryTimer = window.setInterval(() => {
      if (navigator.onLine) void syncOfflineQueue();
    }, 30_000);
    const handleVisibility = (): void => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        void syncOfflineQueue();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.clearTimeout(initialSyncTimer);
      window.clearInterval(retryTimer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [isOnline, queueLength, syncOfflineQueue]);

  const worker = currentProfile;
  const showValveMilestoneFilters = canUseTbchPn1ValveFilters(worker);
  const pendingUpdateCount = Object.keys(draftUpdates).length;
  const displayProgress = useMemo(() => {
    if (!data || !worker) return [];
    return mergeProgressWithDrafts(
      data.progress,
      draftUpdates,
      worker.id,
      reportDate
    );
  }, [data, draftUpdates, reportDate, worker]);

  const allWorkerTasks = useMemo(() => {
    if (!data || !worker) return [];
    return data.tasks.filter((task) =>
      canReportBdttTask(worker, task, data.profiles)
    );
  }, [data, worker]);

  const filteredTasks = useMemo(() => {
    if (!data) return [];
    return sortWorkerTasks(
      allWorkerTasks.filter((task) => {
        const percent = getTaskCumulativePercent(data.progress, task.id, reportDate);
        const filterDate = selectedTaskDate || reportDate;
        return (
          matchesWorkerProgressReview(task.id, draftUpdates, isReviewingUpdates) &&
          matchesFilter(task, percent, filter, filterDate) &&
          matchesWorkerTaskAssignee(task, selectedAssignee) &&
          matchesWorkerTaskDate(task, selectedTaskDate) &&
          matchesWorkerTaskReportDate(task.id, data.progress, selectedReportDate) &&
          matchesWorkerTaskPriority(task, selectedPriority) &&
          (!selectedUnit || task.donVi === selectedUnit) &&
          matchesWorkerTaskQuery(task, searchQuery)
        );
      }),
      data.progress,
      reportDate
    );
  }, [
    allWorkerTasks,
    data,
    draftUpdates,
    filter,
    isReviewingUpdates,
    reportDate,
    searchQuery,
    selectedAssignee,
    selectedPriority,
    selectedReportDate,
    selectedTaskDate,
    selectedUnit
  ]);

  if (!data || !currentAccount || !worker || currentAccount.mustChangePassword || isReadOnlyBdttAccount(currentAccount)) {
    return (
      <AppLoadingState
        description="Đang đồng bộ danh sách công việc và tiến độ gần nhất của bạn."
        icon="list"
        title="Đang mở công việc"
      />
    );
  }

  const handleChange = (
    taskId: string,
    update: WorkerProgressUpdate
  ): void => {
    const task = data.tasks.find((item) => item.id === taskId);
    if (!task || task.isCancelled || isSubmittingUpdates) return;

    const committedProgress = getTaskReportingProgress(
      data.progress,
      taskId,
      reportDate
    );
    const mergedUpdate = mergeWorkerProgressUpdates(
      draftUpdates[taskId],
      update
    );
    const normalizedUpdate = {
      ...mergedUpdate,
      modifiedFields: getChangedWorkerProgressFields(
        committedProgress,
        mergedUpdate
      )
    };
    const matchesCommitted = normalizedUpdate.modifiedFields.length === 0;
    if (
      matchesCommitted &&
      isReviewingUpdates &&
      Boolean(draftUpdates[taskId]) &&
      pendingUpdateCount === 1
    ) {
      setIsReviewingUpdates(false);
    }

    setDraftUpdates((current) => {
      const next = { ...current };
      if (matchesCommitted) {
        delete next[taskId];
      } else {
        next[taskId] = normalizedUpdate;
      }
      return next;
    });
    setSaveStates((current) => ({
      ...current,
      [taskId]: matchesCommitted ? "idle" : "draft"
    }));
  };

  const discardDraftUpdates = (): void => {
    const taskIds = Object.keys(draftUpdates);
    if (taskIds.length === 0 || isSubmittingUpdates) return;

    setDraftUpdates({});
    setIsReviewingUpdates(false);
    setSaveStates((current) => {
      const next = { ...current };
      taskIds.forEach((taskId) => {
        next[taskId] = "idle";
      });
      return next;
    });
  };

  const queueOfflineProgress = async (
    taskId: string,
    payload: WorkerProgressPayload
  ): Promise<void> => {
    const sourcePhotoPaths = getProgressPhotoPaths(payload);
    const previousQueuedItem = data.offlineQueue.find(
      (item) =>
        item.kind === "progress" &&
        item.taskId === payload.taskId &&
        item.userId === payload.userId &&
        item.reportDate === payload.reportDate
    );
    const storedPhotoPaths: string[] = [];
    for (const [index, photoPath] of sourcePhotoPaths.entries()) {
      if (!isInlinePhotoPath(photoPath)) {
        storedPhotoPaths.push(photoPath);
        continue;
      }
      const reference = createOfflinePhotoReference(
        `${payload.taskId}-${payload.reportDate}-${index}`
      );
      await storeOfflinePhoto(reference, photoPath);
      storedPhotoPaths.push(reference);
    }
    const offlinePayload: WorkerProgressPayload = {
      ...payload,
      photoPath: storedPhotoPaths[0],
      photoPaths: storedPhotoPaths,
      trialRunId: payload.trialRunId ?? null
    };
    queueProgress(offlinePayload);
    updateProgress(offlinePayload);
    if (previousQueuedItem?.kind === "progress") {
      await removeOfflinePhotos(
        getProgressPhotoPaths(previousQueuedItem).filter(
          (path) => !storedPhotoPaths.includes(path)
        )
      );
    }
    setSaveStates((current) => ({ ...current, [taskId]: "offline" }));
    setQueueSyncState("idle");
  };

  const submitDraftUpdates = async (
    confirmedRegressionTaskIds: ReadonlySet<string> = new Set()
  ): Promise<void> => {
    const entries = Object.entries(draftUpdates);
    if (entries.length === 0 || isSubmittingUpdates) return;

    const regressions = entries.flatMap(([taskId, update]) => {
      if (!update.modifiedFields.includes("percent")) return [];
      const task = data.tasks.find((item) => item.id === taskId);
      if (!task) return [];
      const previousPercent = getTaskCumulativePercent(data.progress, taskId, reportDate);
      if (update.percent >= previousPercent) return [];
      return [{
        taskId,
        tagname: task.tagname,
        wo: task.wo,
        previousPercent,
        nextPercent: update.percent
      }];
    });
    const unconfirmedRegressions = regressions.filter(
      (candidate) => !confirmedRegressionTaskIds.has(candidate.taskId)
    );
    if (unconfirmedRegressions.length > 0) {
      setProgressRegressions(unconfirmedRegressions);
      return;
    }

    const submittedUpdates = new Map<string, WorkerProgressUpdate>();
    setIsSubmittingUpdates(true);
    setSaveStates((current) => {
      const next = { ...current };
      entries.forEach(([taskId]) => {
        next[taskId] = "saving";
      });
      return next;
    });

    try {
      for (const [taskId, update] of entries) {
        const task = data.tasks.find((item) => item.id === taskId);
        if (!task || task.isCancelled) {
          submittedUpdates.set(taskId, update);
          continue;
        }

        const payload: WorkerProgressPayload = {
          taskId,
          userId: worker.id,
          reportDate,
          percent: update.percent,
          note: update.note,
          photoPath: update.photoPath,
          photoPaths: update.photoPaths,
          modifiedFields: update.modifiedFields,
          confirmProgressRegression: confirmedRegressionTaskIds.has(taskId),
          trialRunId: data.trialRun?.id ?? null,
          campaignId: data.selectedCampaign?.id ?? task.campaignId,
          campaignVersion: data.selectedCampaign?.version
        };

        let payloadForOfflineRetry = payload;
        try {
          if (isOnline) {
            const uploadedPhotoPaths = await uploadProgressPhotos({
              task,
              reportDate,
              photoPaths: getProgressPhotoPaths(payload),
              trialRunId: payload.trialRunId ?? null
            });
            const persistedPayload: WorkerProgressPayload = {
              ...payload,
              photoPath: uploadedPhotoPaths[0],
              photoPaths: uploadedPhotoPaths
            };
            payloadForOfflineRetry = persistedPayload;
            const submitted = await submitProgressToDatabase({
              task,
              update: persistedPayload,
              worker: {
                username: worker.username,
                fullName: worker.fullName,
                resourceName: worker.resourceName
              }
            });
            updateProgress({
              ...persistedPayload,
              ...submitted.progress,
              reportDate: submitted.reportDate
            });
            setSaveStates((current) => ({ ...current, [taskId]: "saved" }));
          } else {
            await queueOfflineProgress(taskId, payload);
          }
          submittedUpdates.set(taskId, update);
        } catch (error) {
          console.error("[WorkerPage.submitDraftUpdates]", error);
          if (error instanceof ProgressRegressionRequiredError) {
            setSaveStates((current) => ({ ...current, [taskId]: "draft" }));
            setProgressRegressions((current) => [
              ...current.filter((candidate) => candidate.taskId !== taskId),
              {
                taskId,
                tagname: task.tagname,
                wo: task.wo,
                previousPercent: error.previousPercent,
                nextPercent: error.requestedPercent
              }
            ]);
          } else if (error instanceof TypeError) {
            try {
              await queueOfflineProgress(taskId, payloadForOfflineRetry);
              submittedUpdates.set(taskId, update);
            } catch (queueError) {
              console.error("[WorkerPage.submitDraftUpdates.queueOffline]", queueError);
              setSaveStates((current) => ({ ...current, [taskId]: "error" }));
            }
          } else {
            setSaveStates((current) => ({ ...current, [taskId]: "error" }));
          }
        }
      }

      if (submittedUpdates.size > 0) {
        setDraftUpdates((current) => {
          const next = { ...current };
          submittedUpdates.forEach((submittedUpdate, taskId) => {
            const currentUpdate = next[taskId];
            if (
              currentUpdate &&
              isSameWorkerProgressUpdate(currentUpdate, submittedUpdate)
            ) {
              delete next[taskId];
            }
          });
          return next;
        });
      }
    } finally {
      setIsSubmittingUpdates(false);
      setIsReviewingUpdates(false);
    }
  };

  const handleCancel = (taskId: string): void => {
    const task = data.tasks.find((item) => item.id === taskId);
    if (!task || task.isCancelled) return;
    setCancelTaskId(taskId);
  };

  const confirmCancel = async (cancelReason: string): Promise<void> => {
    if (!cancelTaskId) return;
    const taskId = cancelTaskId;
    const task = data.tasks.find((item) => item.id === taskId);
    if (!task || task.isCancelled) return;

    setSaveStates((current) => ({ ...current, [taskId]: "saving" }));
    try {
      if (isOnline) {
        await submitCancelToDatabase({
          task,
          cancelReason,
          trialRunId: data.trialRun?.id ?? null
        });
        cancelTask(taskId, cancelReason);
        setSaveStates((current) => ({ ...current, [taskId]: "saved" }));
      } else {
        cancelTask(taskId, cancelReason);
        queueCancelTask(taskId, worker.id, cancelReason, data.trialRun?.id ?? null);
        setSaveStates((current) => ({ ...current, [taskId]: "offline" }));
      }
      setCancelTaskId(null);
    } catch (error) {
      console.error("[WorkerPage.confirmCancel]", error);
      if (error instanceof TypeError) {
        cancelTask(taskId, cancelReason);
        queueCancelTask(taskId, worker.id, cancelReason, data.trialRun?.id ?? null);
        setSaveStates((current) => ({ ...current, [taskId]: "offline" }));
        setCancelTaskId(null);
      } else {
        setSaveStates((current) => ({ ...current, [taskId]: "error" }));
      }
    }
  };

  const cancelCandidate =
    data.tasks.find((task) => task.id === cancelTaskId) ?? null;

  const handleTaskDateChange = (date: string): void => {
    setSelectedTaskDate(date);
    if (date) setFilter("all");
  };

  const handleReportDateChange = (date: string): void => {
    setSelectedReportDate(date);
    if (date) setFilter("all");
  };

  const reviewDraftUpdates = (): void => {
    if (pendingUpdateCount === 0 || isSubmittingUpdates) return;
    setFilter("all");
    setSearchQuery("");
    setSelectedUnit("");
    setSelectedTaskDate("");
    setSelectedReportDate("");
    setSelectedPriority("");
    setSelectedAssignee("");
    setIsReviewingUpdates(true);
  };

  return (
    <>
      <WorkerMobileView
        account={currentAccount}
        allTasks={allWorkerTasks}
        displayProgress={displayProgress}
        filter={filter}
        filteredTasks={filteredTasks}
        isOnline={isOnline}
        isReviewingUpdates={isReviewingUpdates}
        isSubmittingUpdates={isSubmittingUpdates}
        lastSyncedAt={lastSyncedAt}
        onCancel={handleCancel}
        onChange={handleChange}
        onDiscardUpdates={discardDraftUpdates}
        onExitReview={() => setIsReviewingUpdates(false)}
        onFilterChange={setFilter}
        onLogout={logout}
        onSearchChange={setSearchQuery}
        onAssigneeChange={setSelectedAssignee}
        onPriorityChange={setSelectedPriority}
        onReportDateChange={handleReportDateChange}
        onTaskDateChange={handleTaskDateChange}
        onUnitChange={setSelectedUnit}
        onReviewUpdates={reviewDraftUpdates}
        onSubmitUpdates={() => {
          void submitDraftUpdates();
        }}
        pendingUpdateCount={pendingUpdateCount}
        queuedUpdateCount={queueLength}
        queueSyncState={queueSyncState}
        progress={data.progress}
        reportDate={reportDate}
        reviewDrafts={draftUpdates}
        saveStates={saveStates}
        searchQuery={searchQuery}
        selectedAssignee={selectedAssignee}
        selectedPriority={selectedPriority}
        selectedReportDate={selectedReportDate}
        selectedTaskDate={selectedTaskDate}
        selectedUnit={selectedUnit}
        showValveMilestoneFilters={showValveMilestoneFilters}
      />
      <WorkerDesktopView
        account={currentAccount}
        allTasks={allWorkerTasks}
        displayProgress={displayProgress}
        filter={filter}
        filteredTasks={filteredTasks}
        isOnline={isOnline}
        isReviewingUpdates={isReviewingUpdates}
        isSubmittingUpdates={isSubmittingUpdates}
        lastSyncedAt={lastSyncedAt}
        onCancel={handleCancel}
        onChange={handleChange}
        onDiscardUpdates={discardDraftUpdates}
        onExitReview={() => setIsReviewingUpdates(false)}
        onFilterChange={setFilter}
        onLogout={logout}
        onSearchChange={setSearchQuery}
        onAssigneeChange={setSelectedAssignee}
        onPriorityChange={setSelectedPriority}
        onReportDateChange={handleReportDateChange}
        onTaskDateChange={handleTaskDateChange}
        onUnitChange={setSelectedUnit}
        onReviewUpdates={reviewDraftUpdates}
        onSubmitUpdates={() => {
          void submitDraftUpdates();
        }}
        pendingUpdateCount={pendingUpdateCount}
        planVersion={data.planVersion}
        queuedUpdateCount={queueLength}
        queueSyncState={queueSyncState}
        progress={data.progress}
        reportDate={reportDate}
        reviewDrafts={draftUpdates}
        saveStates={saveStates}
        searchQuery={searchQuery}
        selectedAssignee={selectedAssignee}
        selectedPriority={selectedPriority}
        selectedReportDate={selectedReportDate}
        selectedTaskDate={selectedTaskDate}
        selectedUnit={selectedUnit}
        showValveMilestoneFilters={showValveMilestoneFilters}
        worker={worker}
      />
      {cancelCandidate ? (
        <CancelReasonDialog
          onClose={() => setCancelTaskId(null)}
          onConfirm={confirmCancel}
          task={cancelCandidate}
        />
      ) : null}
      {progressRegressions.length > 0 ? (
        <ProgressRegressionDialog
          candidates={progressRegressions}
          onClose={() => setProgressRegressions([])}
          onConfirm={() => {
            const confirmedTaskIds = new Set(
              progressRegressions.map((candidate) => candidate.taskId)
            );
            setProgressRegressions([]);
            void submitDraftUpdates(confirmedTaskIds);
          }}
        />
      ) : null}
    </>
  );
};

export default WorkerPage;
