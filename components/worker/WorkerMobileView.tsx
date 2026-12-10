"use client";

import { useState } from "react";
import type { EChartsOption } from "echarts";
import { ExcelLikeChart } from "@/components/admin/ExcelLikeChart";
import {
  MobileAppHeader,
  MobileBottomNavigation
} from "@/components/MobileAppChrome";
import { ModeSwitch } from "@/components/ModeSwitch";
import { Alert, Badge, Icon, WidgetHeader, type IconName } from "@/components/ui";
import { CountdownBanner } from "@/components/worker/CountdownBanner";
import { SummaryPills } from "@/components/worker/SummaryPills";
import { WorkerGroupedTaskList } from "@/components/worker/WorkerGroupedTaskList";
import { WorkerPendingUpdateBar } from "@/components/worker/WorkerPendingUpdateBar";
import { WorkerSearchControls } from "@/components/worker/WorkerSearchControls";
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
import type { AuthAccount, ProgressRecord, Task } from "@/types/domain";

interface WorkerMobileViewProps {
  readonly account: AuthAccount;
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

type MobileTab = "tasks" | "overview" | "history";

export type HistoryTaskUpdate = {
  readonly task: Task;
  readonly record: ProgressRecord;
};

export type HistoryRow = {
  readonly date: string;
  readonly completed: number;
  readonly updates: readonly HistoryTaskUpdate[];
};

const tabs: readonly { readonly key: MobileTab; readonly label: string; readonly icon: IconName }[] = [
  { key: "tasks", label: "Nhập liệu", icon: "list" },
  { key: "overview", label: "Tổng quan", icon: "chart" },
  { key: "history", label: "Lịch sử", icon: "history" }
];

export const WorkerMobileView = ({
  account,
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
}: WorkerMobileViewProps): React.ReactElement => {
  const isAdminAccount = account.role === "admin";
  const [tab, setTab] = useState<MobileTab>("tasks");
  const [groupMode, setGroupMode] = useState<WorkerGroupMode>("unit");
  const [selectedHistoryDate, setSelectedHistoryDate] = useState<string | null>(null);
  const reviewUpdates = (): void => {
    setTab("tasks");
    onReviewUpdates();
  };

  const activeTasks = allTasks.filter((task) => !task.isCancelled);
  const percents = activeTasks.map((task) =>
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
  const taskGroups = groupWorkerTasks(filteredTasks, groupMode);
  const taskDateOptions = getPlanReportDates(allTasks);
  const reportDateOptions = getWorkerReportDateOptions(allTasks, progress);
  const assigneeOptions = getTaskAssigneeOptions(allTasks);
  const unitOptions = getTaskUnitOptions(allTasks);
  const reportDates = getReportHistoryDates(
    allTasks,
    progress.map((record) => record.reportDate),
    reportDate
  );
  const historyRows = [...reportDates]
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

  return (
    <main
      className="worker-mobile-view mobile-native-page min-h-dvh w-full max-w-[100vw] overflow-x-hidden px-2 pb-[calc(var(--mobile-bottom-nav-height)+var(--safe-bottom)+0.75rem)] pt-2 sm:px-3 lg:hidden"
    >
      <div className="app-shell mobile-native-shell min-h-[calc(100dvh-1rem)] w-full max-w-none overflow-hidden rounded-[var(--radius-panel)]">
      <MobileAppHeader
        account={account}
        accountStatusLabel={isOnline ? "Trực tuyến" : "Ngoại tuyến"}
        accountStatusTone={isOnline ? "success" : "warning"}
        activeModule="bdtt"
        bdttHref={isAdminAccount ? "/admin" : "/worker"}
        contextAction={
          <ModeSwitch
            activeMode="workspace"
            className="w-full max-w-none text-[11px]"
            showSupervision={isAdminAccount}
          />
        }
        onLogout={onLogout}
        showInstallButton
        title={`BDTT ${reportDate.slice(0, 4)}`}
      />

      {tab === "tasks" ? (
        <>
          {!isOnline ? (
            <div
              aria-live="polite"
              className="bg-[var(--warning-soft)] px-4 py-3 text-sm text-[var(--warning-strong)]"
            >
              Đang ngoại tuyến. Cập nhật sẽ được lưu tạm và đồng bộ khi có mạng.
            </div>
          ) : null}
          <CountdownBanner />

          <section className="space-y-2 border-b border-[var(--line)] bg-[var(--surface)] px-3 py-2">
            <SummaryPills percents={percents} />
            {isReviewingUpdates ? (
              <div className="rounded-[var(--radius-field)] border border-[var(--warning)] bg-[var(--warning-soft)] px-3 py-2">
                <p className="text-sm font-semibold text-[var(--warning-strong)]">
                  Bộ lọc: {pendingUpdateCount} hạng mục có thay đổi chưa gửi
                </p>
                <p className="mt-1 text-xs leading-5 text-[var(--text-muted)]">
                  Các trường có nền vàng là nội dung sẽ được cập nhật.
                </p>
              </div>
            ) : null}
            <WorkerSearchControls
              assigneeOptions={assigneeOptions}
              filter={filter}
              groupMode={groupMode}
              inputId="worker-mobile-task-search"
              onFilterChange={onFilterChange}
              onGroupModeChange={setGroupMode}
              onSearchChange={onSearchChange}
              onAssigneeChange={onAssigneeChange}
              onPriorityChange={onPriorityChange}
              onReportDateChange={onReportDateChange}
              onTaskDateChange={onTaskDateChange}
              onUnitChange={onUnitChange}
              resultLabel={`${filteredTasks.length}/${allTasks.length} hạng mục`}
              searchQuery={searchQuery}
              selectedAssignee={selectedAssignee}
              selectedPriority={selectedPriority}
              selectedReportDate={selectedReportDate}
              selectedTaskDate={selectedTaskDate}
              reportDateOptions={reportDateOptions}
              taskDateOptions={taskDateOptions}
              selectedUnit={selectedUnit}
              showValveMilestoneFilters={showValveMilestoneFilters}
              unitOptions={unitOptions}
            />
          </section>

          <section className="space-y-2 px-3 py-2.5 pb-[calc(var(--mobile-bottom-nav-height)+var(--safe-bottom)+4rem)]">
            <WorkerGroupedTaskList
              onCancel={onCancel}
              onChange={onChange}
              progress={displayProgress}
              reportDate={reportDate}
              reviewDrafts={isReviewingUpdates ? reviewDrafts : {}}
              saveStates={saveStates}
              taskGroups={taskGroups}
            />
          </section>
        </>
      ) : null}

      {tab === "overview" ? (
        <section className="space-y-3 px-3 pb-[calc(var(--mobile-bottom-nav-height)+var(--safe-bottom)+4rem)] pt-3">
          <section className="glass-card rounded-[var(--radius-card)] p-3">
            <WidgetHeader
              icon="chart"
              subtitle={`Cơ cấu ${activeTasks.length} hạng mục chưa cancel`}
              title="Trạng thái hạng mục"
              tone="info"
            />
            <SummaryPills percents={percents} />
          </section>
          <ProgressDonutChart
            completed={completedCount}
            inProgress={inProgressCount}
            notStarted={notStartedCount}
            overallPercent={overallPercent}
            total={activeTasks.length}
          />
          <DailyCompletionChart rows={historyRows} />
          <section className="glass-card rounded-[var(--radius-card)] p-3">
            <WidgetHeader
              icon="bell"
              subtitle="Theo ngày báo cáo hiện tại"
              title="Tổng quan cá nhân"
              tone="warning"
            />
            <Alert tone={p1Open > 0 ? "warning" : "success"}>
              P1 chưa xong: <strong>{p1Open}</strong>.
            </Alert>
          </section>
        </section>
      ) : null}

      {tab === "history" ? (
        <section className="space-y-2 px-3 pb-[calc(var(--mobile-bottom-nav-height)+var(--safe-bottom)+4rem)] pt-3">
          {historyRows.map((row) => {
            const isSelected = selectedHistoryDate === row.date;
            return (
              <article className="glass-card overflow-hidden rounded-[var(--radius-card)]" key={row.date}>
                <button
                  aria-expanded={isSelected}
                  className="focus-ring pressable flex min-h-16 w-full items-center justify-between gap-3 p-3 text-left"
                  onClick={() =>
                    setSelectedHistoryDate((current) =>
                      current === row.date ? null : row.date
                    )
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
                    {isSelected ? "−" : "+"}
                  </span>
                </button>
                {isSelected ? <HistoryUpdateList updates={row.updates} /> : null}
              </article>
            );
          })}
        </section>
      ) : null}

      </div>

      <WorkerPendingUpdateBar
        className="fixed right-3 bottom-[calc(var(--mobile-bottom-nav-height)+var(--safe-bottom)+0.5rem)] z-50"
        compact
        isOnline={isOnline}
        isReviewing={isReviewingUpdates}
        isSubmitting={isSubmittingUpdates}
        lastSyncedAt={lastSyncedAt}
        onDiscard={onDiscardUpdates}
        onExitReview={onExitReview}
        onReview={reviewUpdates}
        onSubmit={onSubmitUpdates}
        pendingCount={pendingUpdateCount}
        queuedCount={queuedUpdateCount}
        syncState={queueSyncState}
      />

      <MobileBottomNavigation
        ariaLabel="Điều hướng Workspace"
        items={tabs.map((item) => ({
          active: item.key === tab,
          icon: item.icon,
          key: item.key,
          label: item.label,
          onSelect: () => setTab(item.key)
        }))}
      />
    </main>
  );
};

export const ProgressDonutChart = ({
  completed,
  inProgress,
  notStarted,
  overallPercent,
  total
}: {
  readonly completed: number;
  readonly inProgress: number;
  readonly notStarted: number;
  readonly overallPercent: number;
  readonly total: number;
}): React.ReactElement => {
  const completedPercent = Math.max(0, Math.min(100, overallPercent));
  const option: EChartsOption = {
    animationDuration: 500,
    aria: { enabled: true },
    color: ["var(--chart-done-strong)", "var(--chart-remaining-soft)"],
    legend: {
      bottom: 0,
      icon: "square",
      itemHeight: 12,
      itemWidth: 12,
      textStyle: workerChartTextStyle
    },
    series: [
      {
        avoidLabelOverlap: true,
        center: ["50%", "45%"],
        data: [
          { name: "Đã thực hiện", value: completedPercent },
          { name: "Còn lại", value: 100 - completedPercent }
        ],
        emphasis: { scale: true, scaleSize: 5 },
        itemStyle: {
          borderColor: "var(--surface)",
          borderRadius: 5,
          borderWidth: 3
        },
        label: { show: false },
        labelLine: { show: false },
        radius: ["55%", "78%"],
        type: "pie"
      }
    ],
    tooltip: workerChartTooltip("%")
  };

  return (
    <section className="glass-card mobile-chart-card rounded-[var(--radius-card)] p-4 sm:p-5">
      <WorkerChartTitle
        subtitle={`${total} hạng mục đang theo dõi`}
        title="Tiến độ tổng"
      />
      <div className="grid content-center gap-4 pt-2 sm:grid-cols-[minmax(14rem,1fr)_minmax(15rem,0.85fr)] sm:items-center">
        <div className="relative mx-auto w-full max-w-[360px]">
          <ExcelLikeChart
            ariaLabel={`Tiến độ tổng ${formatPercent(completedPercent)}`}
            className="min-h-[280px]"
            height={280}
            option={option}
          />
          <div className="pointer-events-none absolute inset-x-0 top-[45%] flex -translate-y-1/2 flex-col items-center justify-center px-2 text-center">
            <p className="text-3xl font-semibold tabular-nums text-[var(--primary-strong)] sm:text-4xl">
              {formatPercent(completedPercent)}
            </p>
            <p className="mt-1 text-sm font-semibold text-[var(--text-muted)]">Đã thực hiện</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-2 gap-y-4 text-xs sm:grid-cols-1">
          <ChartStat label="Hoàn thành" tone="success" value={completed} />
          <ChartStat label="Đang thực hiện" tone="info" value={inProgress} />
          <ChartStat label="Chưa thực hiện" tone="warning" value={notStarted} />
        </div>
      </div>
    </section>
  );
};

export const DailyCompletionChart = ({
  rows
}: {
  readonly rows: readonly HistoryRow[];
}): React.ReactElement => {
  const chartRows = [...rows].reverse();
  const maxCompleted = Math.max(0, ...chartRows.map((row) => row.completed));
  const option: EChartsOption = {
    animationDuration: 450,
    aria: { enabled: true },
    grid: { bottom: 16, containLabel: true, left: 8, right: 12, top: 30 },
    series: [
      {
        barMaxWidth: 42,
        data: chartRows.map((row) => row.completed),
        itemStyle: {
          borderRadius: [4, 4, 0, 0],
          color: "var(--chart-done-strong)"
        },
        label: {
          color: "var(--foreground)",
          fontFamily: "var(--font-sans)",
          fontSize: 13,
          fontWeight: 700,
          position: "top",
          show: true
        },
        name: "Hoàn thành",
        type: "bar"
      }
    ],
    tooltip: {
      ...workerChartTooltip("hạng mục"),
      trigger: "axis"
    },
    xAxis: {
      axisLabel: {
        ...workerChartTextStyle,
        color: "var(--text-muted)",
        interval: 0
      },
      axisLine: { lineStyle: { color: "var(--chart-grid)" } },
      axisTick: { alignWithLabel: true, lineStyle: { color: "var(--chart-grid)" } },
      data: chartRows.map((row) => formatWorkerChartDate(row.date)),
      type: "category"
    },
    yAxis: {
      axisLabel: {
        ...workerChartTextStyle,
        color: "var(--text-muted)"
      },
      axisLine: { lineStyle: { color: "var(--chart-grid)" } },
      axisTick: { show: false },
      min: 0,
      minInterval: 1,
      splitLine: { lineStyle: { color: "var(--chart-grid)", type: "solid" } },
      type: "value"
    }
  };

  return (
    <section className="glass-card mobile-chart-card rounded-[var(--radius-card)] p-4 sm:p-5">
      <WorkerChartTitle
        subtitle="Số hạng mục đạt 100% trong từng ngày báo cáo."
        title="Hoàn thành theo ngày"
      />

      {maxCompleted === 0 ? (
        <Alert className="mt-3" tone="warning">
          Chưa có hạng mục hoàn thành trong các ngày báo cáo gần nhất.
        </Alert>
      ) : (
        <ExcelLikeChart
          ariaLabel="Biểu đồ cột số hạng mục hoàn thành theo ngày"
          className="mt-3 min-h-[260px]"
          height={260}
          option={option}
        />
      )}
    </section>
  );
};

export const HistoryUpdateList = ({
  updates
}: {
  readonly updates: readonly HistoryTaskUpdate[];
}): React.ReactElement => {
  if (updates.length === 0) {
    return (
      <div className="border-t border-[var(--border)] px-5 pb-5 pt-1">
        <div className="rounded-[var(--radius-card)] bg-[var(--primary-pale)] p-4 text-sm font-medium text-[var(--text-muted)]">
          Không có cập nhật trong ngày này.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2 border-t border-[var(--border)] px-4 pb-4 pt-2">
      {updates.map(({ task, record }) => (
        <div
          className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface-muted)] p-3"
          key={`${record.reportDate}-${task.id}`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="break-words font-mono text-base font-semibold text-[var(--info-strong)]">{task.tagname}</p>
              <p className="mt-1 line-clamp-2 text-sm leading-5 text-[var(--text-muted)]">
                {task.taskName}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-semibold">
                <Badge solid tone="danger">
                  P{task.priority}
                </Badge>
                <Badge solid tone="info">
                  {task.donVi || "N/A"}
                </Badge>
                <Badge solid tone="neutral">
                  WO {task.wo || "N/A"}
                </Badge>
              </div>
            </div>
            <span className="shrink-0 rounded-[var(--radius-field)] bg-[var(--primary-strong)] px-3 py-2 text-sm font-semibold text-[var(--primary-contrast)] tabular-nums">
              {record.percent}%
            </span>
          </div>
          {record.note ? (
            <p className="mt-3 rounded-[var(--radius-field)] bg-[var(--primary-pale)] px-3 py-2 text-sm text-[var(--foreground)]">
              {record.note}
            </p>
          ) : null}
        </div>
      ))}
    </div>
  );
};

const ChartStat = ({
  label,
  tone,
  value
}: {
  readonly label: string;
  readonly tone: "success" | "info" | "warning";
  readonly value: number;
}): React.ReactElement => {
  const toneClass =
    tone === "success"
      ? "text-[var(--success-strong)]"
      : tone === "info"
        ? "text-[var(--info-strong)]"
        : "text-[var(--warning-strong)]";
  return (
    <div className={`min-w-0 border-l-2 border-current px-3 py-1 text-left ${toneClass}`}>
      <p className="break-words text-[11px] font-semibold uppercase leading-4 text-current opacity-80">{label}</p>
      <p className="mt-1 text-lg font-semibold tabular-nums text-current">{value}</p>
    </div>
  );
};

const workerChartTextStyle = {
  color: "var(--foreground)",
  fontFamily: "var(--font-sans)",
  fontSize: 14,
  fontWeight: 600
} as const;

const workerChartTooltip = (
  valueLabel: "%" | "hạng mục"
): NonNullable<EChartsOption["tooltip"]> => ({
  appendToBody: true,
  backgroundColor: "var(--surface)",
  borderColor: "var(--border-strong)",
  borderWidth: 1,
  confine: true,
  extraCssText: "box-shadow: var(--shadow-floating); border-radius: var(--radius-field);",
  textStyle: workerChartTextStyle,
  trigger: "item",
  valueFormatter: (value) =>
    valueLabel === "%"
      ? formatPercent(Number(value))
      : `${Number(value).toLocaleString("vi-VN")} ${valueLabel}`
});

const formatWorkerChartDate = (dateText: string): string => {
  const [, month, day] = dateText.split("-");
  return month && day ? `${day}/${month}` : dateText;
};

const WorkerChartTitle = ({
  subtitle,
  title
}: {
  readonly subtitle: string;
  readonly title: string;
}): React.ReactElement => (
  <div className="flex min-w-0 items-start gap-3">
    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-field)] bg-[var(--primary-pale)] text-[var(--primary-strong)] ring-1 ring-[var(--primary-soft)]">
      <Icon name="chart" />
    </span>
    <div className="min-w-0">
      <h2 className="text-balance text-[15px] font-semibold leading-5 sm:text-base">{title}</h2>
      <p className="mt-1 text-sm font-medium leading-5 text-[var(--text-muted)] [overflow-wrap:anywhere]">
        {subtitle}
      </p>
    </div>
  </div>
);
