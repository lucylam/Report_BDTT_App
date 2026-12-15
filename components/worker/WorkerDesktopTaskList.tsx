"use client";

import { createPortal } from "react-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getStatus,
  getStatusLabel,
  getStatusTone,
  type StatusFilter
} from "@/components/admin/tasks/taskTableModel";
import { Badge, EmptyState } from "@/components/ui";
import { TaskColumnFilterHeader } from "@/components/tasks/TaskColumnFilterHeader";
import {
  buildTaskColumnFilterOptions,
  getTaskColumnFilterCount,
  type TaskColumnFilterMap,
  type TaskColumnFilterRow,
  type TaskColumnKey
} from "@/components/tasks/taskColumnFilters";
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
  readonly columnFilters: TaskColumnFilterMap;
  readonly filterSourceRows: readonly TaskColumnFilterRow[];
  readonly onColumnFilterChange: (key: TaskColumnKey, values: readonly string[]) => void;
  readonly onClearColumnFilters: () => void;
}

interface QuickMenuPosition {
  readonly top: number;
  readonly left: number;
}

const taskGridClass =
  "grid-cols-[minmax(150px,18fr)_minmax(88px,9fr)_minmax(120px,11fr)_minmax(90px,8fr)_minmax(44px,4fr)_minmax(150px,16fr)_minmax(125px,13fr)_minmax(110px,13fr)_minmax(84px,8fr)]";

const getQuickPercentOptions = (task: Task): readonly ProgressPercent[] =>
  task.progressMode === "binary" ? [0, 100] : percentOptions;

const getProgressToneClass = (
  status: StatusFilter
): string => {
  if (status === "cancelled") {
    return "bg-[var(--danger)] text-[var(--on-danger)] shadow-sm";
  }
  if (status === "completed") {
    return "bg-[var(--success)] text-[var(--on-success)] shadow-sm hover:bg-[var(--success-strong)]";
  }
  if (status === "notStarted") {
    return "bg-[var(--warning)] text-[var(--on-warning)] shadow-sm hover:bg-[var(--warning-strong)]";
  }
  return "bg-[var(--info)] text-[var(--on-info)] shadow-sm hover:bg-[var(--info-strong)]";
};

export const WorkerDesktopTaskList = ({
  taskGroups,
  progress,
  reportDate,
  selectedTask,
  reviewDrafts,
  isUpdating,
  onChange,
  onSelectTask,
  columnFilters,
  filterSourceRows,
  onColumnFilterChange,
  onClearColumnFilters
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
  const columnFilterCount = getTaskColumnFilterCount(columnFilters);
  const renderHeader = (key: TaskColumnKey, label: string, align?: "left" | "center") => (
    <TaskColumnFilterHeader
      align={align}
      label={label}
      onChange={(values) => onColumnFilterChange(key, values)}
      options={buildTaskColumnFilterOptions(filterSourceRows, key)}
      selectedValues={columnFilters[key] ?? []}
    />
  );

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

  if (taskGroups.length === 0 && columnFilterCount === 0) {
    return (
      <EmptyState
        description="Thử chọn bộ lọc “Tất cả” hoặc xóa từ khóa tìm kiếm. Nếu vẫn trống, có thể bạn chưa được giao hạng mục nào. Hãy liên hệ nhóm trưởng."
        title="Không có hạng mục"
      />
    );
  }

  return (
    <div className="min-w-[1040px] pr-1">
      {columnFilterCount > 0 ? (
        <div className="sticky top-0 z-40 flex min-h-10 items-center justify-between gap-2 border-y border-[var(--line)] bg-[var(--primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--primary-strong)]">
          <span>{columnFilterCount} cột đang lọc</span>
          <button
            className="focus-ring pressable min-h-8 rounded-full px-3 hover:bg-[var(--surface)]"
            onClick={onClearColumnFilters}
            type="button"
          >
            Xóa tất cả
          </button>
        </div>
      ) : null}
      <div
        className={`sticky z-30 grid min-h-10 items-center border-y border-[var(--v10-card-outer-ring)] bg-[var(--v10-emerald-soft)]/50 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--text-soft)] backdrop-blur-md ${columnFilterCount > 0 ? "top-10" : "top-0"} ${taskGridClass}`}
      >
        <span className="py-1.5 pl-2 pr-2">{renderHeader("tag", "Tagname")}</span>
        <span className="py-1.5 pr-2">{renderHeader("section", "Section")}</span>
        <span className="py-1.5 pr-2">{renderHeader("group", "Nhóm chuyên môn")}</span>
        <span className="py-1.5 pr-2">{renderHeader("unit", "Đơn vị")}</span>
        <span className="py-1.5 pr-2">{renderHeader("priority", "P", "center")}</span>
        <span className="py-1.5 pr-2">{renderHeader("resource", "Resource")}</span>
        <span className="py-1.5 pr-2">{renderHeader("dates", "Start / Finish")}</span>
        <span className="py-1.5 pr-2">{renderHeader("status", "Trạng thái")}</span>
        <span className="py-1.5 pr-1">{renderHeader("progress", "Tiến độ", "center")}</span>
      </div>

      <div className="mt-2 space-y-2">
        {taskGroups.length === 0 ? (
          <EmptyState
            description="Hãy đổi lựa chọn trong bộ lọc cột hoặc xóa tất cả bộ lọc cột."
            title="Không có hạng mục phù hợp"
          />
        ) : taskGroups.map((group) => {
          const isCollapsed = collapsedGroups.has(group.key);
          return (
            <section key={group.key}>
              <button
                aria-expanded={!isCollapsed}
                className={`focus-ring pressable sticky z-20 mb-1 flex min-h-10 w-full items-center justify-between gap-3 rounded-xl border px-3 py-1.5 text-left text-[13.5px] font-semibold shadow-sm ${columnFilterCount > 0 ? "top-[5.25rem]" : "top-11"} ${
                  isCollapsed
                    ? "border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] text-[var(--primary-strong)] backdrop-blur-md"
                    : "border-[var(--v10-emerald)] bg-[linear-gradient(135deg,#1b805c_0%,#14684a_100%)] text-white"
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
                <div className="v10-table-wrap overflow-hidden">
                  {group.tasks.map((task) => {
                    const percent = getTaskCumulativePercent(progress, task.id, reportDate);
                    const status = getStatus(task, percent);
                    const selected = selectedTask?.id === task.id;
                    const reviewFields = reviewDrafts[task.id]?.modifiedFields ?? [];
                    const reviewLabel = reviewFields
                      .map((field) => field === "percent" ? "Tiến độ" : field === "note" ? "Ghi chú" : "Ảnh")
                      .join(" · ");
                    const isHighlighted = reviewFields.length > 0;
                    const isQuickMenuOpen = openTaskId === task.id;
                    return (
                      <div
                        className={`relative grid min-h-[4rem] items-stretch border-b border-[var(--v10-card-outer-ring)] last:border-b-0 ${taskGridClass} ${
                          selected
                            ? "z-[1] bg-[var(--v10-emerald-soft)] ring-1 ring-inset ring-[var(--v10-emerald)]"
                            : isHighlighted
                              ? "bg-[var(--warning-soft)]"
                              : "bg-transparent hover:bg-[var(--v10-emerald-soft)]/45"
                        }`}
                        key={task.id}
                      >
                        <button
                          aria-pressed={selected}
                          className="focus-ring pressable col-span-8 grid min-w-0 grid-cols-subgrid items-center rounded-none text-left"
                          onClick={() => onSelectTask(task.id)}
                          type="button"
                        >
                          <span className="min-w-0 py-2 pl-3 pr-3" title={`${task.tagname || "N/A"} · WO ${task.wo || "N/A"}`}>
                            <span className="block break-words font-mono text-sm font-semibold leading-5 text-[var(--foreground)]">
                              {task.tagname || "N/A"}
                            </span>
                            <span className="block break-all text-xs font-medium leading-5 text-[var(--text-muted)]">
                              WO {task.wo || "N/A"}
                            </span>
                            {isHighlighted ? (
                              <span className="block break-words text-[10px] font-semibold leading-4 text-[var(--warning-strong)]">
                                Đã sửa: {reviewLabel}
                              </span>
                            ) : null}
                          </span>

                          <span className="min-w-0 break-words py-2 pr-3 text-sm leading-5" title={task.section || "N/A"}>
                            {task.section || "N/A"}
                          </span>

                          <span className="min-w-0 break-words py-2 pr-3 text-sm leading-5" title={task.nhom || "N/A"}>
                            {task.nhom || "N/A"}
                          </span>

                          <span className="min-w-0 break-words py-2 pr-3 text-sm leading-5" title={task.donVi || "N/A"}>
                            {task.donVi || "N/A"}
                          </span>

                          <span className="py-2 pr-3 text-sm font-semibold text-[var(--danger)]">
                            P{task.priority}
                          </span>

                          <span className="min-w-0 break-words py-2 pr-3 text-sm leading-5" title={task.resourceName || "N/A"}>
                            {task.resourceName || "N/A"}
                          </span>

                          <span className="min-w-0 py-2 pr-3" title={`Start Time: ${task.startDate || "N/A"} · Finish Time: ${task.finishDate || "N/A"}`}>
                            <span className="block whitespace-nowrap text-xs font-medium leading-5 tabular-nums">
                              S: {task.startDate || "N/A"}
                            </span>
                            <span className="block whitespace-nowrap text-xs font-medium leading-5 tabular-nums text-[var(--text-muted)]">
                              F: {task.finishDate || "N/A"}
                            </span>
                          </span>

                          <span className="min-w-0 py-2 pr-3">
                            <Badge
                              className="min-h-8 w-fit min-w-[88px] whitespace-nowrap px-3 py-1 leading-none"
                              solid
                              tone={getStatusTone(status)}
                            >
                              {getStatusLabel(status)}
                            </Badge>
                          </span>
                        </button>

                        <div className="relative flex items-center justify-center py-2 pr-1">
                          <button
                            ref={isQuickMenuOpen ? triggerRef : undefined}
                            aria-expanded={isQuickMenuOpen}
                            aria-haspopup="menu"
                            aria-label={
                              task.isCancelled
                                ? `${task.tagname} đã hủy`
                                : `Báo cáo nhanh tiến độ cho ${task.tagname}, hiện tại ${percent}%`
                            }
                            className={`focus-ring pressable inline-flex min-h-9 w-[58px] items-center justify-center whitespace-nowrap rounded-full px-2 text-sm font-semibold tabular-nums disabled:cursor-not-allowed disabled:opacity-60 ${getProgressToneClass(status)}`}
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
              className="v10-dialog fixed z-[1000] flex gap-1.5 rounded-full p-1.5"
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
                    className={`focus-ring pressable inline-flex h-10 w-10 items-center justify-center rounded-full border text-[12px] font-semibold tabular-nums transition ${
                      selected
                        ? "border-[var(--v10-emerald)] bg-[linear-gradient(135deg,#1b805c_0%,#14684a_100%)] text-white"
                        : "border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] text-[var(--foreground)] hover:border-[var(--v10-card-hover-border)] hover:bg-[var(--v10-emerald-soft)] hover:text-[var(--primary-strong)]"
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
