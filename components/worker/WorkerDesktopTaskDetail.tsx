import { Alert, EmptyState, Icon } from "@/components/ui";
import { TaskReportTimeline } from "@/components/tasks/TaskReportTimeline";
import { ProgressEditor } from "@/components/worker/ProgressEditor";
import type {
  SaveState,
  WorkerProgressField,
  WorkerProgressUpdate
} from "@/components/worker/types";
import { getTaskReportingProgress } from "@/lib/progress";
import type { ProgressRecord, Task } from "@/types/domain";

interface WorkerDesktopTaskDetailProps {
  readonly task: Task | null;
  readonly progress: readonly ProgressRecord[];
  readonly reportDate: string;
  readonly saveStates: Readonly<Record<string, SaveState>>;
  readonly reviewFields: readonly WorkerProgressField[];
  readonly onChange: (taskId: string, update: WorkerProgressUpdate) => void;
  readonly onCancel: (taskId: string) => void;
}

export const WorkerDesktopTaskDetail = ({
  task,
  progress,
  reportDate,
  saveStates,
  reviewFields,
  onChange,
  onCancel
}: WorkerDesktopTaskDetailProps): React.ReactElement => {
  if (!task) {
    return (
      <EmptyState
        description="Chọn một hạng mục trong danh sách để cập nhật tiến độ."
        title="Chưa chọn hạng mục"
      />
    );
  }

  const currentProgress = getTaskReportingProgress(progress, task.id, reportDate);

  return (
    <>
      <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--primary-strong)]">
        Hạng mục đang chọn
      </p>
      <h2 className="mt-1 font-mono text-[18px] font-bold">{task.tagname}</h2>
      <p className="mt-1 text-sm leading-5 text-[var(--text-muted)]">{task.taskName}</p>
      <div className="v10-subcard mt-3 grid grid-cols-2 overflow-hidden text-[13px]">
        <Info label="Đơn vị" value={task.donVi} />
        <Info label="Section" value={task.section} />
        <Info label="Priority" value={`P${task.priority}`} />
        <Info label="Thời lượng" value={task.duration || "N/A"} />
        <Info label="Start Time" value={task.startDate || "N/A"} />
        <Info label="Finish Time" value={task.finishDate || "N/A"} />
      </div>
      <div className="mt-3 border-t border-[var(--line)] pt-3">
        {task.isCancelled ? (
          <Alert tone="danger">
            Hạng mục này đã được hủy và đã báo cho admin.
            {task.cancelReason ? (
              <span className="mt-2 block font-medium text-[var(--text-muted)]">
                Lý do: {task.cancelReason}
              </span>
            ) : null}
          </Alert>
        ) : (
          <>
            <TaskReportTimeline
              className="mb-3"
              refreshKey={currentProgress?.submittedAt}
              taskId={task.id}
            />
            <ProgressEditor
              highlightedFields={reviewFields}
              key={task.id}
              onChange={(update) => onChange(task.id, update)}
              progress={currentProgress}
              saveState={saveStates[task.id] ?? "idle"}
              task={task}
            />
            <button
              className="focus-ring pressable mt-3 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3 text-[13.5px] font-semibold text-[var(--danger-strong)] hover:bg-[var(--danger)] hover:text-white"
              onClick={() => onCancel(task.id)}
              type="button"
            >
              <Icon name="close" />
              Hủy hạng mục
            </button>
          </>
        )}
      </div>
    </>
  );
};

const Info = ({
  label,
  value
}: {
  readonly label: string;
  readonly value: string;
}): React.ReactElement => {
  return (
    <div className="border-b border-r border-[var(--v10-card-outer-ring)] px-3 py-2 [&:nth-child(2n)]:border-r-0 [&:nth-last-child(-n+2)]:border-b-0">
      <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-soft)]">{label}</p>
      <p className="mt-0.5 text-[13px] font-semibold">{value || "N/A"}</p>
    </div>
  );
};
