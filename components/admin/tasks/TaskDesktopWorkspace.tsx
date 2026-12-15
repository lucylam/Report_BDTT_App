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
        <div className="v10-table-wrap min-h-0 flex-1 overflow-x-auto overflow-y-auto">
          {columnFilterCount > 0 ? (
            <div className="sticky top-0 z-40 flex min-h-10 items-center justify-between gap-2 border-b border-[var(--v10-card-outer-ring)] bg-[var(--v10-emerald-soft)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--primary-strong)] backdrop-blur-md">
              <span>{columnFilterCount} cột đang lọc</span>
              <button
                className="focus-ring pressable min-h-7 rounded-full px-3 hover:bg-[var(--v10-card)]"
                onClick={onClearColumnFilters}
                type="button"
              >
                Xóa tất cả
              </button>
            </div>
          ) : null}
          <table className="v10-table w-full min-w-[1020px] table-fixed text-left text-[13.5px] [&_thead_th]:px-2 [&_thead_th:first-child]:pl-4 [&_thead_th:last-child]:pr-4">
            <thead className={`sticky z-20 ${columnFilterCount > 0 ? "top-10" : "top-0"}`}>
              <tr>
                <th className="sticky left-0 z-30 w-[14%] pl-4 pr-3">
                  {renderHeader("tag", "Tagname")}
                </th>
                <th className="w-[11%]">{renderHeader("section", "Section")}</th>
                <th className="w-[13%]">{renderHeader("group", "Nhóm chuyên môn")}</th>
                <th className="w-[9%]">{renderHeader("unit", "Đơn vị")}</th>
                <th className="w-[6%]">{renderHeader("priority", "P", "center")}</th>
                <th className="w-[13.5%]">{renderHeader("resource", "Resource")}</th>
                <th className="w-[9.5%]">{renderHeader("progress", "Tiến độ", "center")}</th>
                <th className="w-[12%]">{renderHeader("status", "Trạng thái")}</th>
                <th className="w-[12%] pr-4">{renderHeader("dates", "Start / Finish")}</th>
              </tr>
            </thead>
            <tbody>
            {rows.map((row) => {
              const { task, percent, status } = row;
              const selected = selectedRow?.task.id === task.id;
              return (
                <tr
                  aria-pressed={selected}
                  className={`group cursor-pointer transition-colors ${
                    selected ? "bg-[var(--v10-emerald-soft)]" : "hover:bg-[var(--v10-emerald-soft)]/50"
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
                    className={`sticky left-0 z-10 py-2.5 pl-4 pr-3 transition-colors ${
                      selected
                        ? "bg-[var(--v10-emerald-soft)]"
                        : "bg-[var(--v10-card-solid)] group-hover:bg-[var(--v10-emerald-soft)]/50"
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
              className="focus-ring pressable inline-flex min-h-9 items-center justify-center rounded-xl border border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] px-4 text-[13px] font-semibold text-[var(--primary-strong)] hover:border-[var(--v10-card-hover-border)] hover:bg-[var(--v10-emerald-soft)]"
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
