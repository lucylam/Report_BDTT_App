"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AccountMenu } from "@/components/AccountMenu";
import { CompanyBrand } from "@/components/CompanyBrand";
import { DeveloperMark } from "@/components/DeveloperMark";
import { GlobalNotifications } from "@/components/GlobalNotifications";
import { ModeSwitch } from "@/components/ModeSwitch";
import { ModuleSwitcher } from "@/components/ModuleSwitcher";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Alert, Icon, PageHeader, Widget, WidgetHeader, type IconName } from "@/components/ui";
import { CountdownBanner } from "@/components/worker/CountdownBanner";
import { SummaryPills } from "@/components/worker/SummaryPills";
import {
  DailyCompletionChart,
  HistoryUpdateList,
  ProgressDonutChart,
  type HistoryRow,
  type HistoryTaskUpdate
} from "@/components/worker/WorkerMobileView";
import { WorkerDesktopTaskDetail } from "@/components/worker/WorkerDesktopTaskDetail";
import { WorkerDesktopTaskList } from "@/components/worker/WorkerDesktopTaskList";
import { WorkerPendingUpdateBar } from "@/components/worker/WorkerPendingUpdateBar";
import { WorkerSearchControls } from "@/components/worker/WorkerSearchControls";
import { useXuongWorkspace } from "@/components/xuong/XuongWorkspace";
import { getStatus } from "@/components/admin/tasks/taskTableModel";
import {
  getTaskColumnFilterCount,
  matchesTaskColumnFilters,
  type TaskColumnFilterMap,
  type TaskColumnFilterRow,
  type TaskColumnKey
} from "@/components/tasks/taskColumnFilters";
import {
  getTaskAssigneeOptions,
  getTaskUnitOptions,
  getWorkerReportDateOptions,
  groupWorkerTasks,
  type WorkerGroupMode,
  type WorkerPriorityFilter
} from "@/components/worker/taskView";
import type {
  QueueSyncState,
  SaveState,
  WorkerFilter,
  WorkerProgressDraftMap,
  WorkerProgressUpdate
} from "@/components/worker/types";
import { formatViDate, getPlanReportDates, getReportHistoryDates } from "@/lib/date";
import {
  formatPercent,
  getTaskCumulativePercent,
  getTaskPercent,
  getTaskProgress
} from "@/lib/progress";
import type { AuthAccount, PlanVersion, Profile, ProgressPercent, ProgressRecord, Task } from "@/types/domain";

interface WorkerDesktopViewProps {
  readonly account: AuthAccount;
  readonly worker: Profile;
  readonly allTasks: readonly Task[];
  readonly filteredTasks: readonly Task[];
  readonly progress: readonly ProgressRecord[];
  readonly reportDate: string;
  readonly displayProgress: readonly ProgressRecord[];
  readonly filter: WorkerFilter;
  readonly searchQuery: string;
  readonly selectedTaskDate: string;
  readonly selectedReportDate: string;
  readonly selectedPriority: WorkerPriorityFilter;
  readonly selectedAssignee: string;
  readonly selectedUnit: string;
  readonly showValveMilestoneFilters: boolean;
  readonly isOnline: boolean;
  readonly isReviewingUpdates: boolean;
  readonly lastSyncedAt: string | null;
  readonly pendingUpdateCount: number;
  readonly planVersion?: PlanVersion;
  readonly queuedUpdateCount: number;
  readonly queueSyncState: QueueSyncState;
  readonly isSubmittingUpdates: boolean;
  readonly saveStates: Readonly<Record<string, SaveState>>;
  readonly reviewDrafts: WorkerProgressDraftMap;
  readonly onFilterChange: (filter: WorkerFilter) => void;
  readonly onSearchChange: (query: string) => void;
  readonly onAssigneeChange: (assignee: string) => void;
  readonly onTaskDateChange: (date: string) => void;
  readonly onReportDateChange: (date: string) => void;
  readonly onPriorityChange: (priority: WorkerPriorityFilter) => void;
  readonly onUnitChange: (unit: string) => void;
  readonly onChange: (taskId: string, update: WorkerProgressUpdate) => void;
  readonly onCancel: (taskId: string) => void;
  readonly onDiscardUpdates: () => void;
  readonly onExitReview: () => void;
  readonly onReviewUpdates: () => void;
  readonly onSubmitUpdates: () => void;
  readonly onLogout: () => void;
}

type DesktopTab = "tasks" | "overview" | "history";

const tabs: readonly {
  readonly key: DesktopTab;
  readonly label: string;
  readonly icon: IconName;
}[] = [
  { key: "tasks", label: "Nhập liệu hôm nay", icon: "list" },
  { key: "overview", label: "Tổng quan", icon: "chart" },
  { key: "history", label: "Lịch sử", icon: "history" }
];

const sidebarNavTypographyStyle = {
  fontFamily: "var(--font-sans)",
  fontSize: "0.9375rem",
  fontWeight: 600,
  lineHeight: "1.375rem"
};

const SEARCH_INPUT_ID = "worker-desktop-task-search";

export const WorkerDesktopView = ({
  account,
  worker,
  allTasks,
  filteredTasks,
  progress,
  reportDate,
  displayProgress,
  filter,
  searchQuery,
  selectedTaskDate,
  selectedReportDate,
  selectedPriority,
  selectedAssignee,
  selectedUnit,
  showValveMilestoneFilters,
  isOnline,
  isReviewingUpdates,
  lastSyncedAt,
  pendingUpdateCount,
  planVersion,
  queuedUpdateCount,
  queueSyncState,
  isSubmittingUpdates,
  saveStates,
  reviewDrafts,
  onFilterChange,
  onSearchChange,
  onAssigneeChange,
  onTaskDateChange,
  onReportDateChange,
  onPriorityChange,
  onUnitChange,
  onChange,
  onCancel,
  onDiscardUpdates,
  onExitReview,
  onReviewUpdates,
  onSubmitUpdates,
  onLogout
}: WorkerDesktopViewProps): React.ReactElement => {
  const { hasNavigation } = useXuongWorkspace();
  const isAdminAccount = account.role === "admin";
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(
    filteredTasks[0]?.id ?? null
  );
  const [groupMode, setGroupMode] = useState<WorkerGroupMode>("unit");
  const [tab, setTab] = useState<DesktopTab>("tasks");
  const [selectedHistoryDate, setSelectedHistoryDate] = useState<string | null>(null);
  const [columnFilters, setColumnFilters] = useState<TaskColumnFilterMap>({});
  const reviewUpdates = (): void => {
    setTab("tasks");
    onReviewUpdates();
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target;
      const isTyping =
        target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey || isTyping) {
        return;
      }
      event.preventDefault();
      setTab("tasks");
      onFilterChange("all");
      onUnitChange("");
      document.getElementById(SEARCH_INPUT_ID)?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onFilterChange, onUnitChange]);

  const activeTasks = allTasks.filter((task) => !task.isCancelled);
  const percents: readonly ProgressPercent[] = activeTasks.map((task) =>
    getTaskCumulativePercent(progress, task.id, reportDate)
  );
  const completedCount = percents.filter((percent) => percent === 100).length;
  const inProgressCount = percents.filter(
    (percent) => percent > 0 && percent < 100
  ).length;
  const notStartedCount = percents.filter((percent) => percent === 0).length;
  const overallPercent =
    percents.length === 0
      ? 0
      : Math.round(
          percents.reduce<number>((total, percent) => total + percent, 0) /
            percents.length
        );
  const p1Open = allTasks.filter(
    (task) =>
      !task.isCancelled &&
      task.priority === 1 &&
      getTaskCumulativePercent(progress, task.id, reportDate) < 100
  ).length;
  const taskFilterRows = useMemo<readonly TaskColumnFilterRow[]>(() =>
    filteredTasks.map((task) => {
      const percent = getTaskCumulativePercent(displayProgress, task.id, reportDate);
      return { task, percent, status: getStatus(task, percent) };
    }),
  [displayProgress, filteredTasks, reportDate]);
  const columnFilteredTasks = useMemo(
    () => taskFilterRows
      .filter((row) => matchesTaskColumnFilters(row, columnFilters))
      .map((row) => row.task),
    [columnFilters, taskFilterRows]
  );
  const taskGroups = groupWorkerTasks(columnFilteredTasks, groupMode);
  const columnFilterCount = getTaskColumnFilterCount(columnFilters);
  const taskDateOptions = getPlanReportDates(allTasks);
  const reportDateOptions = getWorkerReportDateOptions(allTasks, progress);
  const assigneeOptions = getTaskAssigneeOptions(allTasks);
  const unitOptions = getTaskUnitOptions(allTasks);
  const reportDates = getReportHistoryDates(
    allTasks,
    progress.map((record) => record.reportDate),
    reportDate
  );
  const historyRows: readonly HistoryRow[] = [...reportDates]
    .reverse()
    .map((date) => {
      const updates = allTasks
        .map((task) => {
          const record = getTaskProgress(progress, task.id, date);
          return record && record.percent > 0 ? { task, record } : null;
        })
        .filter((item): item is HistoryTaskUpdate => item !== null);

      return {
        completed: allTasks.filter(
          (task) => !task.isCancelled && getTaskPercent(progress, task.id, date) === 100
        ).length,
        date,
        updates
      };
    });
  const selectedTask = useMemo(() => {
    return (
      columnFilteredTasks.find((task) => task.id === selectedTaskId) ??
      columnFilteredTasks[0] ??
      null
    );
  }, [columnFilteredTasks, selectedTaskId]);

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
    setSelectedTaskId(null);
  };

  const clearColumnFilters = (): void => {
    setColumnFilters({});
    setSelectedTaskId(null);
  };

  const sectionTabs = (
    <nav
      aria-label="Điều hướng công việc"
      className={hasNavigation ? "mt-3 flex flex-wrap gap-1 border-t border-[var(--line)] pt-2 [&>button]:w-auto" : "mt-4 flex-1 space-y-1"}
    >
      {tabs.map((item) => (
        <DesktopNavButton
          active={item.key === tab}
          icon={item.icon}
          key={item.key}
          label={item.label}
          onClick={() => setTab(item.key)}
        />
      ))}
    </nav>
  );

  return (
    <main className="xuong-module-page hidden min-h-dvh w-full max-w-[100vw] overflow-x-hidden p-3 lg:block 2xl:p-4">
      <div className="app-shell desktop-shell-grid mx-auto grid min-h-[calc(100dvh-1.5rem)] w-full max-w-none overflow-hidden rounded-[var(--radius-panel)] 2xl:min-h-[calc(100dvh-2rem)]">
        {!hasNavigation ? (
          <aside className="desktop-sidebar-safe flex border-r border-[var(--line)] bg-[var(--surface)] p-4">
            <div className="flex min-h-full w-full flex-col">
              <Link
                className="focus-ring rounded-[var(--radius-card)] p-1"
                href="/"
              >
                <CompanyBrand variant="sidebar" />
              </Link>
              <ModuleSwitcher
                activeModule="bdtt"
                bdttHref={isAdminAccount ? "/admin" : "/worker"}
                className="mt-4"
                compact
              />

              {sectionTabs}

              <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface-muted)] p-3">
                <p className="text-[11px] font-semibold uppercase text-[var(--text-soft)]">
                  Phiên làm việc
                </p>
                <p className="mt-2 truncate text-sm font-semibold text-[var(--foreground)]">
                  {account.fullName}
                </p>
                <p className="mt-0.5 truncate text-xs font-semibold text-[var(--text-muted)]">
                  {worker.orgTitle}
                </p>
              </div>
              <DeveloperMark className="mt-3" compact />
            </div>
          </aside>
        ) : null}

        <section className="min-w-0">
          <header className="border-b border-[var(--line)] bg-[var(--surface)]/96 px-5 py-5 backdrop-blur-xl">
            <div className="grid min-w-0 gap-3 min-[1800px]:grid-cols-[minmax(18rem,1fr)_auto] min-[1800px]:items-center">
              <PageHeader
                className="min-w-0"
                description={`Ngày báo cáo: ${formatViDate(reportDate)} · ${worker.orgTitle}${planVersion ? ` · KH cập nhật ${new Date(planVersion.importedAt).toLocaleString("vi-VN")}` : ""}`}
                eyebrow={`Công việc · BDTT ${reportDate.slice(0, 4)}`}
                title="Báo cáo tiến độ"
              />

              <div className="flex min-w-0 flex-wrap items-center gap-2 min-[1800px]:justify-end">
                <p
                  aria-live="polite"
                  className={`inline-flex min-h-8 items-center rounded-full px-3 text-xs font-semibold ${
                    isOnline
                      ? "bg-[var(--success-soft)] text-[var(--success)]"
                      : "bg-[var(--warning-soft)] text-[var(--warning-strong)]"
                  }`}
                >
                  {isOnline ? "Trực tuyến" : "Ngoại tuyến"}
                </p>
                <GlobalNotifications />
                <ThemeToggle />
                <ModeSwitch activeMode="workspace" showSupervision={isAdminAccount} />
                <AccountMenu
                  account={account}
                  onLogout={onLogout}
                  showInstallButton
                  statusLabel={isOnline ? "Trực tuyến" : "Ngoại tuyến"}
                  statusTone={isOnline ? "success" : "warning"}
                />
              </div>
            </div>
            {hasNavigation ? sectionTabs : null}
          </header>

          <div className="min-w-0 px-5 pb-6 pt-4">
            <div className="mx-auto flex w-full max-w-none min-w-0 flex-col gap-4">
              {tab === "tasks" ? <CountdownBanner /> : null}

              {tab === "tasks" ? (
                <TasksWorkspace
                  allTasks={allTasks}
                  assigneeOptions={assigneeOptions}
                  completedCount={completedCount}
                  displayProgress={displayProgress}
                  filter={filter}
                  filteredTasks={columnFilteredTasks}
                  groupMode={groupMode}
                  columnFilters={columnFilters}
                  columnFilterCount={columnFilterCount}
                  filterSourceRows={taskFilterRows}
                  inProgressCount={inProgressCount}
                  isOnline={isOnline}
                  isReviewingUpdates={isReviewingUpdates}
                  isSubmittingUpdates={isSubmittingUpdates}
                  lastSyncedAt={lastSyncedAt}
                  notStartedCount={notStartedCount}
                  onCancel={onCancel}
                  onChange={onChange}
                  onClearColumnFilters={clearColumnFilters}
                  onColumnFilterChange={updateColumnFilter}
                  onDiscardUpdates={onDiscardUpdates}
                  onExitReview={onExitReview}
                  onFilterChange={onFilterChange}
                  onGroupModeChange={setGroupMode}
                  onSearchChange={onSearchChange}
                  onAssigneeChange={onAssigneeChange}
                   onPriorityChange={onPriorityChange}
                   onReportDateChange={onReportDateChange}
                   onTaskDateChange={onTaskDateChange}
                  onUnitChange={onUnitChange}
                  onSelectTask={setSelectedTaskId}
                  onReviewUpdates={reviewUpdates}
                  onSubmitUpdates={onSubmitUpdates}
                  p1Open={p1Open}
                  pendingUpdateCount={pendingUpdateCount}
                  queuedUpdateCount={queuedUpdateCount}
                  queueSyncState={queueSyncState}
                  reportDate={reportDate}
                  reviewDrafts={reviewDrafts}
                  saveStates={saveStates}
                  searchQuery={searchQuery}
                  selectedAssignee={selectedAssignee}
                   selectedPriority={selectedPriority}
                   selectedReportDate={selectedReportDate}
                   selectedTaskDate={selectedTaskDate}
                  selectedUnit={selectedUnit}
                  showValveMilestoneFilters={showValveMilestoneFilters}
                  selectedTask={selectedTask}
                  taskGroups={taskGroups}
                   taskDateOptions={taskDateOptions}
                   reportDateOptions={reportDateOptions}
                  unitOptions={unitOptions}
                />
              ) : null}

              {tab === "overview" ? (
                <OverviewWorkspace
                  activeTasks={activeTasks}
                  completedCount={completedCount}
                  historyRows={historyRows}
                  inProgressCount={inProgressCount}
                  notStartedCount={notStartedCount}
                  overallPercent={overallPercent}
                  p1Open={p1Open}
                  percents={percents}
                />
              ) : null}

              {tab === "history" ? (
                <HistoryWorkspace
                  historyRows={historyRows}
                  selectedHistoryDate={selectedHistoryDate}
                  onSelectedHistoryDateChange={setSelectedHistoryDate}
                />
              ) : null}

            </div>
          </div>
        </section>
      </div>
    </main>
  );
};

const TasksWorkspace = ({
  allTasks,
  assigneeOptions,
  completedCount,
  displayProgress,
  filter,
  filteredTasks,
  groupMode,
  columnFilters,
  columnFilterCount,
  filterSourceRows,
  inProgressCount,
  isOnline,
  isReviewingUpdates,
  isSubmittingUpdates,
  lastSyncedAt,
  notStartedCount,
  onCancel,
  onChange,
  onClearColumnFilters,
  onColumnFilterChange,
  onDiscardUpdates,
  onExitReview,
  onFilterChange,
  onGroupModeChange,
  onSearchChange,
  onAssigneeChange,
  onPriorityChange,
  onReportDateChange,
  onTaskDateChange,
  onUnitChange,
  onSelectTask,
  onReviewUpdates,
  onSubmitUpdates,
  p1Open,
  pendingUpdateCount,
  queuedUpdateCount,
  queueSyncState,
  reportDate,
  reviewDrafts,
  saveStates,
  searchQuery,
  selectedAssignee,
  selectedPriority,
  selectedReportDate,
  selectedTaskDate,
  selectedUnit,
  showValveMilestoneFilters,
  selectedTask,
  taskGroups,
  taskDateOptions,
  reportDateOptions,
  unitOptions
}: {
  readonly allTasks: readonly Task[];
  readonly assigneeOptions: readonly string[];
  readonly completedCount: number;
  readonly displayProgress: readonly ProgressRecord[];
  readonly filter: WorkerFilter;
  readonly filteredTasks: readonly Task[];
  readonly groupMode: WorkerGroupMode;
  readonly columnFilters: TaskColumnFilterMap;
  readonly columnFilterCount: number;
  readonly filterSourceRows: readonly TaskColumnFilterRow[];
  readonly inProgressCount: number;
  readonly isOnline: boolean;
  readonly isReviewingUpdates: boolean;
  readonly isSubmittingUpdates: boolean;
  readonly lastSyncedAt: string | null;
  readonly notStartedCount: number;
  readonly onCancel: (taskId: string) => void;
  readonly onChange: (taskId: string, update: WorkerProgressUpdate) => void;
  readonly onClearColumnFilters: () => void;
  readonly onColumnFilterChange: (key: TaskColumnKey, values: readonly string[]) => void;
  readonly onDiscardUpdates: () => void;
  readonly onExitReview: () => void;
  readonly onFilterChange: (filter: WorkerFilter) => void;
  readonly onGroupModeChange: (groupMode: WorkerGroupMode) => void;
  readonly onSearchChange: (query: string) => void;
  readonly onAssigneeChange: (assignee: string) => void;
  readonly onPriorityChange: (priority: WorkerPriorityFilter) => void;
  readonly onReportDateChange: (date: string) => void;
  readonly onTaskDateChange: (date: string) => void;
  readonly onUnitChange: (unit: string) => void;
  readonly onSelectTask: (taskId: string) => void;
  readonly onReviewUpdates: () => void;
  readonly onSubmitUpdates: () => void;
  readonly p1Open: number;
  readonly pendingUpdateCount: number;
  readonly queuedUpdateCount: number;
  readonly queueSyncState: QueueSyncState;
  readonly reportDate: string;
  readonly reviewDrafts: WorkerProgressDraftMap;
  readonly saveStates: Readonly<Record<string, SaveState>>;
  readonly searchQuery: string;
  readonly selectedAssignee: string;
  readonly selectedPriority: WorkerPriorityFilter;
  readonly selectedReportDate: string;
  readonly selectedTaskDate: string;
  readonly selectedUnit: string;
  readonly showValveMilestoneFilters: boolean;
  readonly selectedTask: Task | null;
  readonly taskGroups: ReturnType<typeof groupWorkerTasks>;
  readonly taskDateOptions: readonly string[];
  readonly reportDateOptions: readonly string[];
  readonly unitOptions: readonly string[];
}): React.ReactElement => {
  const getTaskShare = (count: number): number =>
    allTasks.length === 0 ? 0 : (count / allTasks.length) * 100;

  return (
    <section className="grid min-w-0 gap-3">
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <WorkspaceMetric
          filter="all"
          icon="workorder"
          label="Tổng hạng mục"
          onFilterChange={onFilterChange}
          selected={filter === "all"}
          tone="neutral"
          value={allTasks.length}
        />
        <WorkspaceMetric
          filter="todo"
          icon="list"
          label="Chưa làm"
          onFilterChange={onFilterChange}
          percentage={getTaskShare(notStartedCount)}
          selected={filter === "todo"}
          tone="warning"
          value={notStartedCount}
        />
        <WorkspaceMetric
          filter="progress"
          icon="chart"
          label="Đang làm"
          onFilterChange={onFilterChange}
          percentage={getTaskShare(inProgressCount)}
          selected={filter === "progress"}
          tone="info"
          value={inProgressCount}
        />
        <WorkspaceMetric
          filter="done"
          icon="check"
          label="Hoàn thành"
          onFilterChange={onFilterChange}
          percentage={getTaskShare(completedCount)}
          selected={filter === "done"}
          tone="success"
          value={completedCount}
        />
        <WorkspaceMetric
          filter="p1"
          icon="bell"
          label="P1 chưa xong"
          onFilterChange={onFilterChange}
          percentage={getTaskShare(p1Open)}
          selected={filter === "p1"}
          tone="danger"
          value={p1Open}
        />
      </section>

      <WorkerPendingUpdateBar
        isOnline={isOnline}
        isReviewing={isReviewingUpdates}
        isSubmitting={isSubmittingUpdates}
        lastSyncedAt={lastSyncedAt}
        onDiscard={onDiscardUpdates}
        onExitReview={onExitReview}
        onReview={onReviewUpdates}
        onSubmit={onSubmitUpdates}
        pendingCount={pendingUpdateCount}
        queuedCount={queuedUpdateCount}
        syncState={queueSyncState}
      />

      {isReviewingUpdates ? (
        <Alert tone="warning">
          <strong>Bộ lọc xem lại:</strong> đang hiển thị {pendingUpdateCount} hạng mục có thay đổi chưa gửi. Các trường có nền vàng là nội dung sẽ được cập nhật.
        </Alert>
      ) : null}

      <Widget>
        <WidgetHeader
          icon="search"
          subtitle="Tìm nhanh hoặc mở bộ lọc theo ngày, trạng thái và người thực hiện"
          title="Bộ lọc công việc"
        />
        <WorkerSearchControls
          assigneeOptions={assigneeOptions}
          filter={filter}
          groupMode={groupMode}
          inputId={SEARCH_INPUT_ID}
          onFilterChange={onFilterChange}
          onGroupModeChange={onGroupModeChange}
          onSearchChange={onSearchChange}
          onAssigneeChange={onAssigneeChange}
          onPriorityChange={onPriorityChange}
          onReportDateChange={onReportDateChange}
          onTaskDateChange={onTaskDateChange}
          onUnitChange={onUnitChange}
          resultLabel={`${filteredTasks.length}/${allTasks.length} hạng mục, nhấn / để tìm`}
          searchQuery={searchQuery}
          selectedAssignee={selectedAssignee}
          selectedPriority={selectedPriority}
          selectedReportDate={selectedReportDate}
          selectedTaskDate={selectedTaskDate}
          taskDateOptions={taskDateOptions}
          reportDateOptions={reportDateOptions}
          selectedUnit={selectedUnit}
          showValveMilestoneFilters={showValveMilestoneFilters}
          unitOptions={unitOptions}
        />
      </Widget>

      <section className="grid min-w-0 gap-3 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Widget className="min-w-0">
          <WidgetHeader
            icon="list"
            subtitle={`Hiển thị ${filteredTasks.length}/${allTasks.length} dòng phù hợp${columnFilterCount > 0 ? ` · ${columnFilterCount} cột đang lọc` : ""}`}
            title="Danh sách công việc"
          />
          <div className="max-h-[calc(100dvh-8rem)] overflow-auto pr-1">
            <WorkerDesktopTaskList
              isUpdating={isSubmittingUpdates}
              columnFilters={columnFilters}
              filterSourceRows={filterSourceRows}
              onChange={onChange}
              onClearColumnFilters={onClearColumnFilters}
              onColumnFilterChange={onColumnFilterChange}
              onSelectTask={onSelectTask}
              progress={displayProgress}
              reportDate={reportDate}
              reviewDrafts={isReviewingUpdates ? reviewDrafts : {}}
              selectedTask={selectedTask}
              taskGroups={taskGroups}
            />
          </div>
        </Widget>

        <Widget className="min-w-0 self-start">
          <WorkerDesktopTaskDetail
            onCancel={onCancel}
            onChange={onChange}
            progress={displayProgress}
            reportDate={reportDate}
            reviewFields={isReviewingUpdates && selectedTask ? reviewDrafts[selectedTask.id]?.modifiedFields ?? [] : []}
            saveStates={saveStates}
            task={selectedTask}
          />
        </Widget>
      </section>
    </section>
  );
};

const OverviewWorkspace = ({
  activeTasks,
  completedCount,
  historyRows,
  inProgressCount,
  notStartedCount,
  overallPercent,
  p1Open,
  percents
}: {
  readonly activeTasks: readonly Task[];
  readonly completedCount: number;
  readonly historyRows: readonly HistoryRow[];
  readonly inProgressCount: number;
  readonly notStartedCount: number;
  readonly overallPercent: number;
  readonly p1Open: number;
  readonly percents: readonly ProgressPercent[];
}): React.ReactElement => (
  <section className="grid gap-3">
    <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <WorkspaceMetric icon="chart" label="Tiến độ tổng" value={formatPercent(overallPercent)} tone="success" />
      <WorkspaceMetric icon="check" label="Hoàn thành" value={completedCount} tone="success" />
      <WorkspaceMetric icon="chart" label="Đang thực hiện" value={inProgressCount} tone="info" />
      <WorkspaceMetric icon="list" label="Chưa thực hiện" value={notStartedCount} tone="warning" />
    </section>

    <section className="grid gap-3 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <ProgressDonutChart
        completed={completedCount}
        inProgress={inProgressCount}
        notStarted={notStartedCount}
        overallPercent={overallPercent}
        total={activeTasks.length}
      />
      <DailyCompletionChart rows={historyRows} />
    </section>

    <section className="grid gap-3 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.65fr)]">
      <Widget>
        <WidgetHeader icon="bell" tone="warning" title="Điểm cần chú ý" subtitle="Theo ngày báo cáo hiện tại" />
        <Alert tone={p1Open > 0 ? "warning" : "success"}>
          Hạng mục P1 chưa xong: <strong>{p1Open}</strong>. Dữ liệu tính theo ngày báo cáo hiện tại.
        </Alert>
      </Widget>
      <Widget>
        <WidgetHeader icon="chart" tone="info" title="Trạng thái hạng mục" subtitle={`Cơ cấu ${activeTasks.length} hạng mục chưa cancel`} />
        <SummaryPills percents={percents} />
      </Widget>
    </section>
  </section>
);

const HistoryWorkspace = ({
  historyRows,
  selectedHistoryDate,
  onSelectedHistoryDateChange
}: {
  readonly historyRows: readonly HistoryRow[];
  readonly selectedHistoryDate: string | null;
  readonly onSelectedHistoryDateChange: (date: string | null) => void;
}): React.ReactElement => (
  <section className="grid gap-3">
    <Widget>
      <WidgetHeader
        icon="history"
        subtitle={`${historyRows.reduce((total, row) => total + row.updates.length, 0)} cập nhật`}
        title="Lịch sử ngày báo cáo"
      />
      <div className="grid gap-2 xl:grid-cols-2">
        {historyRows.map((row) => {
          const isSelected = selectedHistoryDate === row.date;
          return (
            <article className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface)]" key={row.date}>
              <button
                aria-expanded={isSelected}
                className="focus-ring pressable flex min-h-16 w-full items-center justify-between gap-3 p-3 text-left"
                onClick={() =>
                  onSelectedHistoryDateChange(isSelected ? null : row.date)
                }
                type="button"
              >
                <span>
                  <span className="block font-semibold">{formatViDate(row.date)}</span>
                  <span className="mt-1 block text-sm text-[var(--text-muted)]">
                    {row.updates.length} hạng mục có cập nhật
                  </span>
                </span>
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-field)] border text-sm font-semibold ${
                    isSelected
                      ? "border-[var(--primary)] bg-[var(--primary-strong)] text-[var(--primary-contrast)]"
                      : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--primary-strong)]"
                  }`}
                >
                  {isSelected ? "-" : "+"}
                </span>
              </button>
              {isSelected ? <HistoryUpdateList updates={row.updates} /> : null}
            </article>
          );
        })}
      </div>
    </Widget>
  </section>
);

const DesktopNavButton = ({
  active,
  icon,
  label,
  onClick
}: {
  readonly active: boolean;
  readonly icon: IconName;
  readonly label: string;
  readonly onClick: () => void;
}): React.ReactElement => (
  <button
    aria-pressed={active}
    className={`focus-ring flex min-h-11 w-full items-center gap-2 rounded-xl border-0 bg-transparent px-3 text-left text-sm font-semibold leading-5 tracking-normal no-underline transition ${
      active
        ? "bg-[var(--primary-soft)] text-[var(--foreground)]"
        : "text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
    }`}
    onClick={onClick}
    style={sidebarNavTypographyStyle}
    type="button"
  >
    <Icon className={active ? "text-[var(--primary-strong)]" : ""} name={icon} />
    <span className="break-words">{label}</span>
  </button>
);

const WorkspaceMetric = ({
  filter,
  icon,
  label,
  onFilterChange,
  percentage,
  selected = false,
  tone,
  value
}: {
  readonly filter?: WorkerFilter;
  readonly icon: IconName;
  readonly label: string;
  readonly onFilterChange?: (filter: WorkerFilter) => void;
  readonly percentage?: number;
  readonly selected?: boolean;
  readonly tone: "neutral" | "info" | "success" | "warning" | "danger";
  readonly value: number | string;
}): React.ReactElement => {
  const colorClass: Record<typeof tone, string> = {
    neutral: "text-[var(--foreground)]",
    info: "text-[var(--info-strong)]",
    success: "text-[var(--success-strong)]",
    warning: "text-[var(--warning-strong)]",
    danger: "text-[var(--danger-strong)]"
  };
  const selectedSurfaceClass: Record<typeof tone, string> = {
    neutral: "!bg-[var(--surface-muted)]",
    info: "!bg-[var(--info-soft)]",
    success: "!bg-[var(--success-soft)]",
    warning: "!bg-[var(--warning-soft)]",
    danger: "!bg-[var(--danger-soft)]"
  };
  const content = (
    <>
      <div className="flex min-w-0 items-center gap-2 pr-6">
        <Icon name={icon} />
        <span className="min-w-0 text-xs font-semibold uppercase leading-5 text-current [overflow-wrap:anywhere]">
          {label}
        </span>
      </div>
      <div className="mt-2 flex min-w-0 items-end justify-between gap-3">
        <span className="block text-2xl font-semibold tabular-nums text-current">{value}</span>
        {percentage !== undefined ? (
          <span className="shrink-0 text-sm font-semibold tabular-nums text-current">
            {formatPercent(percentage)}
          </span>
        ) : null}
      </div>
      {selected ? <span className="sr-only">Bộ lọc đang được chọn</span> : null}
    </>
  );

  if (filter && onFilterChange) {
    return (
      <button
        aria-label={`Lọc theo ${label}: ${value} hạng mục${percentage !== undefined ? `, ${formatPercent(percentage)}` : ""}`}
        aria-pressed={selected}
        className={`focus-ring pressable metric-card min-w-0 cursor-pointer rounded-[var(--radius-card)] p-4 text-left transition-colors motion-reduce:transition-none ${colorClass[tone]} ${
          selected
            ? `!border-current ring-2 ring-current ring-offset-2 ring-offset-[var(--background)] ${selectedSurfaceClass[tone]}`
            : "hover:border-current hover:bg-[var(--surface-muted)]"
        }`}
        onClick={() => onFilterChange(filter)}
        type="button"
      >
        {content}
      </button>
    );
  }

  return (
    <article className={`metric-card min-w-0 rounded-[var(--radius-card)] p-4 ${colorClass[tone]}`}>
      {content}
    </article>
  );
};
