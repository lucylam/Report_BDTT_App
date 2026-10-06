"use client";

import { useMemo, useState } from "react";
import { TaskDesktopWorkspace } from "@/components/admin/tasks/TaskDesktopWorkspace";
import { TaskFilterToolbar } from "@/components/admin/tasks/TaskFilterToolbar";
import { TaskKpiStrip } from "@/components/admin/tasks/TaskKpiStrip";
import { TaskMobileCards } from "@/components/admin/tasks/TaskMobileCards";
import { LeaderTaskManager } from "@/components/admin/tasks/LeaderTaskManager";
import {
  getTaskColumnFilterCount,
  matchesTaskColumnFilters,
  type TaskColumnFilterMap,
  type TaskColumnKey
} from "@/components/tasks/taskColumnFilters";
import {
  buildTaskKpis,
  buildTaskOrgScopes,
  buildTaskRows,
  getTaskOrgGroups,
  getTaskSubgroups,
  matchesTaskOrgScope,
  matchesTaskPlanDate,
  matchesTaskQuery,
  uniqueValues,
  type QuickFilter,
  type StatusFilter,
  type TaskRow
} from "@/components/admin/tasks/taskTableModel";
import { Widget, WidgetHeader } from "@/components/ui";
import { formatSubgroupLabel } from "@/lib/organization";
import type { AppData } from "@/types/domain";

interface TasksTableProps {
  readonly data: AppData;
  readonly limit?: number;
  readonly canManage?: boolean;
  readonly canDelete?: boolean;
  readonly canDownloadPhotos?: boolean;
  readonly onDataChanged?: () => Promise<void>;
  readonly initialQuery?: string;
  readonly listTitle?: string;
  readonly taskSource?: "all" | "ad_hoc";
}

const matchesQuickFilter = (row: TaskRow, quickFilter: QuickFilter): boolean => {
  if (quickFilter === "adHoc") return row.task.taskSource === "ad_hoc";
  if (quickFilter === "p1Open") {
    return row.task.priority === 1 && !row.task.isCancelled && row.percent < 100;
  }
  if (quickFilter === "cancelled") return row.status === "cancelled";
  if (quickFilter === "notStarted") return row.status === "notStarted";
  if (quickFilter === "inProgress") return row.status === "inProgress";
  return true;
};

export const TasksTable = ({
  data,
  limit = 50,
  canManage = false,
  canDelete = false,
  canDownloadPhotos = true,
  onDataChanged = async () => undefined,
  initialQuery = "",
  listTitle = "Danh sách hạng mục",
  taskSource = "all"
}: TasksTableProps): React.ReactElement => {
  const [query, setQuery] = useState<string>(initialQuery);
  const [group, setGroup] = useState<string>("all");
  const [orgGroup, setOrgGroup] = useState<string>("all");
  const [subgroup, setSubgroup] = useState<string>("all");
  const [unit, setUnit] = useState<string>("all");
  const [section, setSection] = useState<string>("all");
  const [priority, setPriority] = useState<string>("all");
  const [planDate, setPlanDate] = useState<string>("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");
  const [visibleCount, setVisibleCount] = useState<number>(limit);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [columnFilters, setColumnFilters] = useState<TaskColumnFilterMap>({});

  const sourceTasks = useMemo(
    () => data.tasks.filter((task) => taskSource === "all" || task.taskSource === taskSource),
    [data.tasks, taskSource]
  );
  const allRows = useMemo(
    () => buildTaskRows({ ...data, tasks: sourceTasks }),
    [data, sourceTasks]
  );
  const kpis = useMemo(() => buildTaskKpis(allRows), [allRows]);
  const groups = useMemo(() => uniqueValues(sourceTasks, "nhom"), [sourceTasks]);
  const orgScopes = useMemo(
    () => buildTaskOrgScopes(sourceTasks, data.profiles),
    [sourceTasks, data.profiles]
  );
  const orgGroups = useMemo(
    () => getTaskOrgGroups(orgScopes),
    [orgScopes]
  );
  const subgroups = useMemo(
    () => getTaskSubgroups(orgScopes, orgGroup),
    [orgGroup, orgScopes]
  );
  const subgroupLabels = useMemo(
    () => Object.fromEntries(
      subgroups.map((item) => [item, formatSubgroupLabel(orgGroup, item, data.profiles)])
    ),
    [data.profiles, orgGroup, subgroups]
  );
  const units = useMemo(() => uniqueValues(sourceTasks, "donVi"), [sourceTasks]);
  const sections = useMemo(() => uniqueValues(sourceTasks, "section"), [sourceTasks]);

  const resetVisibleRows = (): void => setVisibleCount(limit);

  const toolbarFilteredRows = allRows.filter((row) => {
    const matchesGroup = group === "all" || row.task.nhom === group;
    const matchesOrg = matchesTaskOrgScope(orgScopes.get(row.task.id), orgGroup, subgroup);
    const matchesUnit = unit === "all" || row.task.donVi === unit;
    const matchesSection = section === "all" || row.task.section === section;
    const matchesPriority = priority === "all" || String(row.task.priority) === priority;
    const matchesPlanDate = matchesTaskPlanDate(row.task, planDate);
    const matchesStatus = status === "all" || row.status === status;
    return (
      matchesTaskQuery(row.task, query) &&
      matchesGroup &&
      matchesOrg &&
      matchesUnit &&
      matchesSection &&
      matchesPriority &&
      matchesPlanDate &&
      matchesStatus &&
      matchesQuickFilter(row, quickFilter)
    );
  });
  const filteredRows = toolbarFilteredRows.filter((row) =>
    matchesTaskColumnFilters(row, columnFilters)
  );
  const rows = filteredRows.slice(0, visibleCount);
  const showMoreCount = Math.min(limit, Math.max(0, filteredRows.length - visibleCount));
  const columnFilterCount = getTaskColumnFilterCount(columnFilters);
  const selectedRow =
    rows.find((row) => row.task.id === selectedTaskId) ?? rows[0] ?? null;

  const updateFilter = <T,>(setter: (value: T) => void, value: T): void => {
    setter(value);
    resetVisibleRows();
    setSelectedTaskId(null);
  };

  const updateOrgGroup = (value: string): void => {
    setOrgGroup(value);
    setSubgroup("all");
    resetVisibleRows();
    setSelectedTaskId(null);
  };

  const updateColumnFilter = (
    key: TaskColumnKey,
    values: readonly string[]
  ): void => {
    setColumnFilters((current) => {
      const next: TaskColumnFilterMap = { ...current };
      if (values.length > 0) next[key] = values;
      else delete next[key];
      return next;
    });
    resetVisibleRows();
    setSelectedTaskId(null);
  };

  const clearColumnFilters = (): void => {
    setColumnFilters({});
    resetVisibleRows();
    setSelectedTaskId(null);
  };

  const selectKpi = (key: keyof typeof kpis): void => {
    setStatus("all");
    setQuickFilter("all");
    setColumnFilters({});
    if (key === "adHoc") setQuickFilter("adHoc");
    if (key === "completed") setStatus("completed");
    if (key === "inProgress") setStatus("inProgress");
    if (key === "notStarted") setStatus("notStarted");
    if (key === "cancelled") setStatus("cancelled");
    if (key === "p1Open") setQuickFilter("p1Open");
    resetVisibleRows();
    setSelectedTaskId(null);
  };

  const resetFilters = (): void => {
    setQuery("");
    setGroup("all");
    setOrgGroup("all");
    setSubgroup("all");
    setUnit("all");
    setSection("all");
    setPriority("all");
    setPlanDate("");
    setStatus("all");
    setQuickFilter("all");
    setColumnFilters({});
    resetVisibleRows();
    setSelectedTaskId(null);
  };

  return (
    <section className="grid gap-2 lg:gap-4">
      <TaskKpiStrip kpis={kpis} onSelect={selectKpi} />

      <TaskFilterToolbar
        group={group}
        groups={groups}
        kpis={kpis}
        columnFilterCount={columnFilterCount}
        onClearColumnFilters={clearColumnFilters}
        onGroupChange={(value) => updateFilter(setGroup, value)}
        onOrgGroupChange={updateOrgGroup}
        onPriorityChange={(value) => updateFilter(setPriority, value)}
        onPlanDateChange={(value) => updateFilter(setPlanDate, value)}
        onQueryChange={(value) => updateFilter(setQuery, value)}
        onQuickFilterChange={(value) => updateFilter(setQuickFilter, value)}
        onReset={resetFilters}
        onSectionChange={(value) => updateFilter(setSection, value)}
        onStatusChange={(value) => updateFilter(setStatus, value)}
        onSubgroupChange={(value) => updateFilter(setSubgroup, value)}
        onUnitChange={(value) => updateFilter(setUnit, value)}
        priority={priority}
        planDate={planDate}
        orgGroup={orgGroup}
        orgGroups={orgGroups}
        query={query}
        quickFilter={quickFilter}
        resultLabel={`${filteredRows.length}/${allRows.length} hạng mục`}
        section={section}
        sections={sections}
        status={status}
        subgroup={subgroup}
        subgroupLabels={subgroupLabels}
        subgroups={subgroups}
        unit={unit}
        units={units}
      />

      <Widget className="p-2 lg:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <WidgetHeader
            className="mb-0 min-w-[min(100%,18rem)] flex-1"
            icon="list"
            subtitle={`Hiển thị ${rows.length}/${filteredRows.length} dòng phù hợp`}
            title={listTitle}
          />
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2 sm:flex-initial sm:justify-end">
            <p className="shrink-0 rounded-full bg-[var(--surface-muted)] px-2.5 py-1.5 text-xs font-semibold text-[var(--foreground)] ring-1 ring-[var(--border-strong)] lg:px-3 lg:py-2 lg:text-sm">
              Tổng dữ liệu: {allRows.length} hạng mục
            </p>
            {canManage ? (
              <LeaderTaskManager
                data={data}
                onChanged={onDataChanged}
                row={selectedRow}
                showCreate
              />
            ) : null}
          </div>
        </div>

        <div className="mt-2 lg:mt-4">
          <TaskDesktopWorkspace
            canDelete={canDelete}
            canDownloadPhotos={canDownloadPhotos}
            canManage={canManage}
            data={data}
            onDataChanged={onDataChanged}
            onSelectTask={setSelectedTaskId}
            columnFilters={columnFilters}
            filterSourceRows={toolbarFilteredRows}
            onClearColumnFilters={clearColumnFilters}
            onColumnFilterChange={updateColumnFilter}
            onShowMore={() => setVisibleCount((current) => current + limit)}
            rows={rows}
            selectedTaskId={selectedTaskId}
            showMoreCount={showMoreCount}
          />
          <TaskMobileCards
            canDelete={canDelete}
            canDownloadPhotos={canDownloadPhotos}
            canManage={canManage}
            data={data}
            onDataChanged={onDataChanged}
            rows={rows}
          />
        </div>

        {showMoreCount > 0 ? (
          <div className="mt-3 flex justify-end lg:hidden">
            <button
              className="focus-ring pressable inline-flex min-h-10 items-center justify-center rounded-[var(--radius-field)] border border-[var(--primary)] bg-[var(--surface)] px-4 py-2 text-sm font-semibold text-[var(--primary-strong)] shadow-[var(--shadow-soft-sm)] hover:bg-[var(--primary-soft)]"
              onClick={() => setVisibleCount((current) => current + limit)}
              type="button"
            >
              Hiển thị thêm {showMoreCount} dòng
            </button>
          </div>
        ) : null}
      </Widget>
    </section>
  );
};
