import { useState } from "react";
import { Badge, EmptyState } from "@/components/ui";
import { getTaskCumulativePercent } from "@/lib/progress";
import type { ProgressRecord, Task } from "@/types/domain";
import type { WorkerTaskGroup } from "@/components/worker/taskView";
import type { WorkerProgressDraftMap } from "@/components/worker/types";

interface WorkerDesktopTaskListProps {
  readonly taskGroups: readonly WorkerTaskGroup[];
  readonly progress: readonly ProgressRecord[];
  readonly reportDate: string;
  readonly selectedTask: Task | null;
  readonly reviewDrafts: WorkerProgressDraftMap;
  readonly onSelectTask: (taskId: string) => void;
}

const percentTone = (percent: number): string => {
  if (percent === 100) return "bg-[var(--success)]";
  if (percent > 0) return "bg-[var(--info)]";
  return "bg-[var(--warning)]";
};

export const WorkerDesktopTaskList = ({
  taskGroups,
  progress,
  reportDate,
  selectedTask,
  reviewDrafts,
  onSelectTask
}: WorkerDesktopTaskListProps): React.ReactElement => {
  const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(
    () => new Set(taskGroups.slice(1).map((group) => group.key))
  );

  const toggleGroup = (groupKey: string): void => {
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

  if (taskGroups.length === 0) {
    return (
      <EmptyState
        description="Thử chọn bộ lọc “Tất cả” hoặc xóa từ khóa tìm kiếm. Nếu vẫn trống, có thể bạn chưa được giao hạng mục nào. Hãy liên hệ nhóm trưởng."
        title="Không có hạng mục"
      />
    );
  }

  return (
    <div className="space-y-4">
      {taskGroups.map((group) => {
        const isCollapsed = collapsedGroups.has(group.key);
        return (
          <section key={group.key}>
            <button
              aria-expanded={!isCollapsed}
              className={`focus-ring pressable sticky top-0 z-10 mb-2 flex min-h-12 w-full items-center justify-between gap-3 rounded-[var(--radius-card)] border px-4 text-left text-sm font-semibold shadow-[var(--shadow-soft-sm)] ${
                isCollapsed
                  ? "border-[var(--line)] bg-[var(--surface)] text-[var(--primary-strong)]"
                  : "border-[var(--primary)] bg-[var(--primary-strong)] text-[var(--primary-contrast)]"
              }`}
              onClick={() => toggleGroup(group.key)}
              type="button"
            >
              <span className="min-w-0">
                <span className="block truncate">{group.label}</span>
                <span
                  className={`mt-0.5 block text-xs font-semibold ${
                    isCollapsed ? "text-[var(--text-muted)]" : "text-[var(--primary-contrast)] opacity-75"
                  }`}
                >
                  {group.tasks.length} hạng mục
                </span>
              </span>
              <span
                className={`flex shrink-0 items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold ring-1 ${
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
              <div className="space-y-2">
                {group.tasks.map((task) => {
                  const percent = getTaskCumulativePercent(progress, task.id, reportDate);
                  const selected = selectedTask?.id === task.id;
                  const reviewFields = reviewDrafts[task.id]?.modifiedFields ?? [];
                  const isHighlighted = reviewFields.length > 0;
                  const reviewLabel = reviewFields
                    .map((field) => field === "percent" ? "Tiến độ" : field === "note" ? "Ghi chú" : "Ảnh")
                    .join(" · ");
                  return (
                    <button
                      aria-pressed={selected}
                      className={`focus-ring pressable w-full rounded-[var(--radius-card)] border bg-[var(--surface)] p-3 text-left shadow-[var(--shadow-soft-sm)] transition ${
                        selected
                          ? "border-[var(--primary)] ring-4 ring-[var(--primary-soft)]"
                          : isHighlighted
                            ? "border-[var(--warning)] bg-[var(--warning-soft)] ring-2 ring-[var(--warning-soft)]"
                          : "border-[var(--border-strong)] hover:border-[var(--primary)] hover:bg-[var(--primary-soft)]"
                      }`}
                      key={task.id}
                      onClick={() => onSelectTask(task.id)}
                      type="button"
                    >
                      <div className="grid grid-cols-[minmax(110px,0.9fr)_minmax(0,1.7fr)_72px] items-center gap-3">
                        <div className="min-w-0">
                          <p className="break-words font-mono text-base font-semibold text-[var(--info-strong)]">
                            {task.tagname}
                          </p>
                          <p className="mt-1 text-xs font-medium text-[var(--text-muted)]">
                            WO {task.wo || "N/A"}
                          </p>
                          {isHighlighted ? (
                            <Badge className="mt-2 whitespace-normal" tone="warning">
                              Đã sửa: {reviewLabel}
                            </Badge>
                          ) : null}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--foreground)]">
                            {task.taskName}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <Badge solid tone="danger">P{task.priority}</Badge>
                            <Badge solid tone="info">{task.donVi || "N/A"}</Badge>
                            <Badge solid tone="neutral">{task.section || "N/A"}</Badge>
                            {task.isCancelled ? <Badge solid tone="danger">Cancel</Badge> : null}
                          </div>
                          <p className="mt-2 truncate text-xs font-medium tabular-nums text-[var(--text-muted)]">
                            Start Time: {task.startDate || "N/A"} · Finish: {task.finishDate || "N/A"}
                          </p>
                        </div>
                        <div>
                          <p className="text-right text-base font-semibold tabular-nums">
                            {task.isCancelled ? "NA" : `${percent}%`}
                          </p>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-muted)] ring-1 ring-[var(--border)]">
                            <div
                              className={`h-full rounded-full ${percentTone(percent)}`}
                              style={{ width: `${task.isCancelled ? 0 : percent}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};
