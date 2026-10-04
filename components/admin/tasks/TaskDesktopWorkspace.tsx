import { TaskDetailPanel } from "@/components/admin/tasks/TaskDetailPanel";
import { Badge } from "@/components/ui";
import { TaskColumnFilterHeader } from "@/components/tasks/TaskColumnFilterHeader";
import {
  buildTaskColumnFilterOptions,
  getTaskColumnFilterCount,
  type TaskColumnFilterMap,
  type TaskColumnKey
} from "@/components/tasks/taskColumnFilters";
import {
  getProgressLabel,
  getStatusLabel,
  getStatusTone,
  type TaskRow
} from "@/components/admin/tasks/taskTableModel";
import type { AppData } from "@/types/domain";

interface TaskDesktopWorkspaceProps {
  readonly data: AppData;
  readonly canManage: boolean;
  readonly canDelete: boolean;
  readonly canDownloadPhotos: boolean;
  readonly onDataChanged: () => Promise<void>;
  readonly rows: readonly TaskRow[];
  readonly selectedTaskId: string | null;
  readonly onSelectTask: (taskId: string) => void;
  readonly columnFilters: TaskColumnFilterMap;
  readonly filterSourceRows: readonly TaskRow[];
  readonly onColumnFilterChange: (key: TaskColumnKey, values: readonly string[]) => void;
  readonly onClearColumnFilters: () => void;
  readonly showMoreCount: number;
  readonly onShowMore: () => void;
}

export const TaskDesktopWorkspace = ({
  data,
  canManage,
  canDelete,
  canDownloadPhotos,
  onDataChanged,
  rows,
  selectedTaskId,
  onSelectTask,
  columnFilters,
  filterSourceRows,
  onColumnFilterChange,
  onClearColumnFilters,
  showMoreCount,
  onShowMore
}: TaskDesktopWorkspaceProps): React.ReactElement => {
  const selectedRow =
    rows.find((row) => row.task.id === selectedTaskId) ?? rows[0] ?? null;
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

  return (
    <section className="hidden gap-5 lg:grid xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex h-full min-h-[680px] min-w-0 flex-col">
        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface)]">
          {columnFilterCount > 0 ? (
            <div className="sticky top-0 z-40 flex min-h-10 items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--primary-strong)]">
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
          <table className="w-full table-fixed text-left text-sm">
            <thead className={`sticky z-20 border-b border-[var(--line)] bg-[var(--surface)] font-semibold uppercase text-[11px] text-[var(--text-soft)] ${columnFilterCount > 0 ? "top-10" : "top-0"}`}>
              <tr>
                <th className="sticky left-0 z-30 w-[18%] bg-[var(--surface)] py-3 pl-4 pr-3">
                  {renderHeader("tag", "Tagname")}
                </th>
                <th className="w-[8%] py-3 pr-3">{renderHeader("section", "Section")}</th>
                <th className="w-[10%] py-3 pr-3">{renderHeader("group", "Nhóm chuyên môn")}</th>
                <th className="w-[8%] py-3 pr-3">{renderHeader("unit", "Đơn vị")}</th>
                <th className="w-[4%] py-3 pr-3">{renderHeader("priority", "P", "center")}</th>
                <th className="w-[17%] py-3 pr-3">{renderHeader("resource", "Resource")}</th>
                <th className="w-[8%] py-3 pr-3">{renderHeader("progress", "Tiến độ", "center")}</th>
                <th className="w-[13%] py-3 pr-3">{renderHeader("status", "Trạng thái")}</th>
                <th className="w-[14%] py-3 pr-3">{renderHeader("dates", "Start / Finish")}</th>
              </tr>
            </thead>
            <tbody>
            {rows.map((row) => {
              const { task, percent, status } = row;
              const selected = selectedRow?.task.id === task.id;
              return (
                <tr
                  aria-pressed={selected}
                  className={`cursor-pointer border-b border-[var(--border)] ${
                    selected ? "bg-[var(--primary-soft)]" : "hover:bg-[var(--line-soft)]"
                  }`}
                  key={task.id}
                  onClick={() => onSelectTask(task.id)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelectTask(task.id);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                >
                  <td
                    className={`sticky left-0 z-10 py-3 pl-4 pr-3 ${
                      selected ? "bg-[var(--primary-soft)]" : "bg-[var(--surface)]"
                    }`}
                    title={`${task.tagname || "N/A"} · WO ${task.wo || "N/A"}`}
                  >
                    <p className="truncate font-mono font-semibold">{task.tagname || "N/A"}</p>
                    <p className="mt-1 truncate text-xs font-medium text-[var(--text-muted)]">
                      WO {task.wo || "N/A"}
                    </p>
                  </td>
                  <td className="py-3 pr-3" title={task.section || "N/A"}>
                    <span className="block truncate">{task.section || "N/A"}</span>
                  </td>
                  <td className="py-3 pr-3" title={task.nhom || "N/A"}>
                    <span className="block truncate">{task.nhom || "N/A"}</span>
                  </td>
                  <td className="py-3 pr-3" title={task.donVi || "N/A"}>
                    <span className="block truncate">{task.donVi || "N/A"}</span>
                  </td>
                  <td className="py-3 pr-3 font-semibold text-[var(--danger)]">
                    P{task.priority}
                  </td>
                  <td className="py-3 pr-3" title={task.resourceName || "N/A"}>
                    <span className="block truncate">{task.resourceName || "N/A"}</span>
                  </td>
                  <td className="py-3 pr-3">
                    <Badge
                      className="min-h-9 w-[58px] justify-center px-2 text-center leading-4"
                      solid
                      tone={task.isCancelled ? "danger" : getStatusTone(status)}
                    >
                      {getProgressLabel(task, percent)}
                    </Badge>
                  </td>
                  <td className="py-3 pr-3">
                    <Badge
                      className="min-h-8 w-fit min-w-[88px] justify-center whitespace-nowrap px-3 py-1 text-center leading-none"
                      solid
                      tone={getStatusTone(status)}
                    >
                      {getStatusLabel(status)}
                    </Badge>
                  </td>
                  <td className="py-3 pr-3" title={`Start Time: ${task.startDate || "N/A"} · Finish Time: ${task.finishDate || "N/A"}`}>
                    <span className="block whitespace-nowrap text-xs font-medium tabular-nums">
                      S: {task.startDate || "N/A"}
                    </span>
                    <span className="mt-1 block whitespace-nowrap text-xs font-medium tabular-nums text-[var(--text-muted)]">
                      F: {task.finishDate || "N/A"}
                    </span>
                  </td>
                </tr>
              );
            })}
            </tbody>
          </table>
        </div>
        {showMoreCount > 0 ? (
          <div className="flex justify-end pt-2">
            <button
              className="focus-ring pressable inline-flex min-h-10 items-center justify-center rounded-[var(--radius-field)] border border-[var(--primary)] bg-[var(--surface)] px-4 py-2 text-sm font-semibold text-[var(--primary-strong)] shadow-[var(--shadow-soft-sm)] hover:bg-[var(--primary-soft)]"
              onClick={onShowMore}
              type="button"
            >
              Hiển thị thêm {showMoreCount} dòng
            </button>
          </div>
        ) : null}
      </div>
      <TaskDetailPanel
        canDownloadPhotos={canDownloadPhotos}
        canDelete={canDelete}
        canManage={canManage}
        data={data}
        onDataChanged={onDataChanged}
        row={selectedRow}
      />
    </section>
  );
};
