"use client";

import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge, EmptyState } from "@/components/ui";
import { createPercentOnlyWorkerProgressUpdate } from "@/components/worker/progressDrafts";
import type { WorkerTaskGroup } from "@/components/worker/taskView";
import type {
  WorkerProgressDraftMap,
  WorkerProgressUpdate
} from "@/components/worker/types";
import {
  getTaskCumulativePercent,
  getTaskReportingProgress,
  percentOptions
} from "@/lib/progress";
import type { ProgressPercent, ProgressRecord, Task } from "@/types/domain";

interface WorkerDesktopTaskListProps {
  readonly taskGroups: readonly WorkerTaskGroup[];
  readonly progress: readonly ProgressRecord[];
  readonly reportDate: string;
  readonly selectedTask: Task | null;
  readonly reviewDrafts: WorkerProgressDraftMap;
  readonly isUpdating: boolean;
  readonly onChange: (taskId: string, update: WorkerProgressUpdate) => void;
  readonly onSelectTask: (taskId: string) => void;
}

interface QuickMenuPosition {
  readonly top: number;
  readonly left: number;
}

const taskGridClass =
  "grid-cols-[minmax(105px,0.85fr)_minmax(0,2.15fr)_52px_minmax(68px,0.75fr)_minmax(105px,0.85fr)_64px]";

const compactDate = (value: string): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[3]}.${match[2]}` : value || "N/A";
};

const getQuickPercentOptions = (task: Task): readonly ProgressPercent[] =>
  task.progressMode === "binary" ? [0, 100] : percentOptions;

const getProgressToneClass = (
  percent: ProgressPercent,
  isCancelled: boolean
): string => {
  if (isCancelled) {
    return "bg-[var(--surface-muted)] text-[var(--text-muted)]";
  }
  if (percent === 100) {
    return "bg-[var(--success-soft)] text-[var(--success-strong)] hover:bg-[var(--success-soft)]";
  }
  if (percent === 0) {
    return "bg-[var(--warning-soft)] text-[var(--warning-strong)] hover:bg-[var(--warning-soft)]";
  }
  return "bg-[var(--info-soft)] text-[var(--info-strong)] hover:bg-[var(--info-soft)]";
};

export const WorkerDesktopTaskList = ({
  taskGroups,
  progress,
  reportDate,
  selectedTask,
  reviewDrafts,
  isUpdating,
  onChange,
  onSelectTask
}: WorkerDesktopTaskListProps): React.ReactElement => {
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(
    () => new Set(taskGroups.slice(1).map((group) => group.key))
  );
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [menuPosition, setMenuPosition] = useState<QuickMenuPosition>({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const openTask = taskGroups
    .flatMap((group) => group.tasks)
    .find((task) => task.id === openTaskId) ?? null;
  const quickOptions = openTask ? getQuickPercentOptions(openTask) : percentOptions;
  const quickOptionCount = quickOptions.length;

  const closeQuickMenu = useCallback((restoreFocus = false): void => {
    const trigger = triggerRef.current;
    setOpenTaskId(null);
    if (restoreFocus) {
      window.requestAnimationFrame(() => trigger?.focus());
    }
  }, []);

  useEffect(() => {
    if (!openTaskId) return;

    const updateMenuPosition = (): void => {
      const trigger = triggerRef.current;
      if (!trigger) return;

      const gutter = 8;
      const gap = 6;
      const optionSize = 44;
      const optionGap = 6;
      const menuWidth = quickOptionCount * optionSize + (quickOptionCount - 1) * optionGap;
      const triggerRect = trigger.getBoundingClientRect();
      const fitsBelow = triggerRect.bottom + gap + optionSize <= window.innerHeight - gutter;
      const top = fitsBelow
        ? triggerRect.bottom + gap
        : Math.max(gutter, triggerRect.top - optionSize - gap);
      const left = Math.min(
        Math.max(gutter, triggerRect.right - menuWidth),
        window.innerWidth - menuWidth - gutter
      );

      setMenuPosition({ top, left });
    };

    const animationFrameId = window.requestAnimationFrame(updateMenuPosition);
    const handlePointerDown = (event: PointerEvent): void => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (
        !menuRef.current?.contains(target) &&
        !triggerRef.current?.contains(target)
      ) {
        closeQuickMenu();
      }
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") closeQuickMenu(true);
    };

    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(animationFrameId);
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [closeQuickMenu, openTaskId, quickOptionCount]);

  const toggleGroup = (groupKey: string): void => {
    closeQuickMenu();
    setCollapsedGroups((current) => {
      const next = new Set(current);
      if (next.has(groupKey)) {
        next.delete(groupKey);
      } else {
        next.add(groupKey);
      }
      return next;
    });
  };

  const selectQuickPercent = (percent: ProgressPercent): void => {
    if (!openTask || openTask.isCancelled || isUpdating) return;
    const currentProgress = getTaskReportingProgress(
      progress,
      openTask.id,
      reportDate
    );
    onChange(
      openTask.id,
      createPercentOnlyWorkerProgressUpdate(currentProgress, percent)
    );
    closeQuickMenu(true);
  };

  if (taskGroups.length === 0) {
    return (
      <EmptyState
        description="Thử chọn bộ lọc “Tất cả” hoặc xóa từ khóa tìm kiếm. Nếu vẫn trống, có thể bạn chưa được giao hạng mục nào. Hãy liên hệ nhóm trưởng."
        title="Không có hạng mục"
      />
    );
  }

  return (
    <div className="min-w-0">
      <div
        className={`sticky top-0 z-30 grid min-h-8 items-center gap-2 border-y border-[var(--line)] bg-[var(--surface-muted)] px-3 py-1.5 text-[11px] font-semibold text-[var(--text-muted)] ${taskGridClass}`}
      >
        <span>Hạng mục</span>
        <span>Công việc</span>
        <span>Ưu tiên</span>
        <span>Đơn vị</span>
        <span>Ngày thực hiện</span>
        <span className="text-right">Tiến độ</span>
      </div>

      <div className="mt-2 space-y-2">
        {taskGroups.map((group) => {
          const isCollapsed = collapsedGroups.has(group.key);
          return (
            <section key={group.key}>
              <button
                aria-expanded={!isCollapsed}
                className={`focus-ring pressable sticky top-8 z-20 mb-1 flex min-h-10 w-full items-center justify-between gap-3 rounded-[var(--radius-field)] border px-3 py-1.5 text-left text-sm font-semibold shadow-[var(--shadow-soft-sm)] ${
                  isCollapsed
                    ? "border-[var(--line)] bg-[var(--surface)] text-[var(--primary-strong)]"
                    : "border-[var(--primary)] bg-[var(--primary-strong)] text-[var(--primary-contrast)]"
                }`}
                onClick={() => toggleGroup(group.key)}
                type="button"
              >
                <span className="min-w-0 break-words">
                  {group.label}
                  <span className="ml-1.5 text-xs opacity-75">· {group.tasks.length} hạng mục</span>
                </span>
                <span
                  className={`flex shrink-0 items-center gap-2 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${
                    isCollapsed
                      ? "bg-[var(--primary-pale)] text-[var(--primary-strong)] ring-[var(--line)]"
                      : "bg-black/10 text-[var(--primary-contrast)] ring-white/20"
                  }`}
                >
                  {isCollapsed ? "Mở" : "Đóng"}
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 border-b-2 border-r-2 transition-transform ${
                      isCollapsed
                        ? "translate-y-[-1px] rotate-45 border-[var(--primary-strong)]"
                        : "translate-y-[1px] rotate-[225deg] border-[var(--primary-contrast)]"
                    }`}
                  />
                </span>
              </button>

              {isCollapsed ? null : (
                <div className="border-x border-t border-[var(--line)]">
                  {group.tasks.map((task) => {
                    const percent = getTaskCumulativePercent(progress, task.id, reportDate);
                    const selected = selectedTask?.id === task.id;
                    const reviewFields = reviewDrafts[task.id]?.modifiedFields ?? [];
                    const reviewLabel = reviewFields
                      .map((field) => field === "percent" ? "Tiến độ" : field === "note" ? "Ghi chú" : "Ảnh")
                      .join(" · ");
                    const isHighlighted = reviewFields.length > 0;
                    const isQuickMenuOpen = openTaskId === task.id;
                    const section = task.section && task.section !== task.donVi
                      ? task.section
                      : "";

                    return (
                      <div
                        className={`relative grid min-h-[3.25rem] items-stretch gap-2 border-b border-[var(--line)] bg-[var(--surface)] ${taskGridClass} ${
                          selected
                            ? "z-[1] bg-[var(--primary-soft)] ring-1 ring-inset ring-[var(--primary)]"
                            : isHighlighted
                              ? "bg-[var(--warning-soft)]"
                              : "hover:bg-[var(--surface-muted)]"
                        }`}
                        key={task.id}
                      >
                        <button
                          aria-pressed={selected}
                          className="focus-ring pressable col-span-5 grid min-w-0 grid-cols-subgrid items-center gap-2 rounded-none px-3 py-1 text-left"
                          onClick={() => onSelectTask(task.id)}
                          type="button"
                        >
                          <span className="min-w-0">
                            <span className="block break-words font-mono text-sm font-semibold leading-4 text-[var(--info-strong)]">
                              {task.tagname}
                            </span>
                            <span className="mt-0.5 block break-all text-[11px] font-medium leading-4 text-[var(--text-muted)]">
                              WO {task.wo || "N/A"}
                            </span>
                          </span>

                          <span className="min-w-0">
                            <span className="block break-words text-sm font-semibold leading-5 text-[var(--foreground)] [overflow-wrap:anywhere]">
                              {task.taskName}
                            </span>
                            {isHighlighted ? (
                              <span className="mt-0.5 block break-words text-[10px] font-semibold leading-4 text-[var(--warning-strong)]">
                                Đã sửa: {reviewLabel}
                              </span>
                            ) : null}
                          </span>

                          <Badge className="justify-self-start" solid tone="danger">
                            P{task.priority}
                          </Badge>

                          <span className="min-w-0">
                            <Badge className="max-w-full whitespace-normal" solid tone="info">
                              {task.donVi || "N/A"}
                            </Badge>
                            {section ? (
                              <span className="mt-0.5 block break-words text-[10px] leading-4 text-[var(--text-muted)]">
                                {section}
                              </span>
                            ) : null}
                          </span>

                          <span
                            className="break-words text-xs font-medium leading-4 tabular-nums text-[var(--text-muted)]"
                            title={`Start Time: ${task.startDate || "N/A"} · Finish: ${task.finishDate || "N/A"}`}
                          >
                            {compactDate(task.startDate)} → {compactDate(task.finishDate)}
                          </span>
                        </button>

                        <div className="relative flex items-center justify-end py-1 pr-1">
                          <button
                            ref={isQuickMenuOpen ? triggerRef : undefined}
                            aria-expanded={isQuickMenuOpen}
                            aria-haspopup="menu"
                            aria-label={
                              task.isCancelled
                                ? `${task.tagname} đã hủy`
                                : `Báo cáo nhanh tiến độ cho ${task.tagname}, hiện tại ${percent}%`
                            }
                            className={`focus-ring pressable inline-flex min-h-11 min-w-11 items-center justify-center whitespace-nowrap rounded-[var(--radius-field)] px-1.5 text-sm font-semibold tabular-nums disabled:cursor-not-allowed disabled:opacity-60 ${getProgressToneClass(percent, task.isCancelled)}`}
                            disabled={task.isCancelled || isUpdating}
                            onClick={() => setOpenTaskId((current) => current === task.id ? null : task.id)}
                            type="button"
                          >
                            {task.isCancelled ? "NA" : `${percent}%`}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {openTask && typeof document !== "undefined"
        ? createPortal(
            <div
              aria-label={`Chọn tiến độ cho ${openTask.tagname}`}
              className="fixed z-[1000] flex gap-1.5"
              ref={menuRef}
              role="menu"
              style={menuPosition}
            >
              {quickOptions.map((option) => {
                const currentPercent = getTaskCumulativePercent(
                  progress,
                  openTask.id,
                  reportDate
                );
                const selected = option === currentPercent;
                return (
                  <button
                    aria-checked={selected}
                    aria-label={`${option}%`}
                    className={`focus-ring pressable inline-flex h-11 w-11 items-center justify-center rounded-full border text-xs font-semibold tabular-nums shadow-[var(--shadow-soft-sm)] ${
                      selected
                        ? "border-[var(--primary)] bg-[var(--primary-strong)] text-[var(--primary-contrast)]"
                        : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--foreground)] hover:border-[var(--primary)] hover:bg-[var(--primary-soft)] hover:text-[var(--primary-strong)]"
                    }`}
                    key={option}
                    onClick={() => selectQuickPercent(option)}
                    role="menuitemradio"
                    type="button"
                  >
                    {option}
                  </button>
                );
              })}
            </div>,
            document.body
          )
        : null}
    </div>
  );
};
