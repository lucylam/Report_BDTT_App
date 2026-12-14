"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { ProgressCharts } from "@/components/admin/ProgressCharts";
import { AppLoadingState, Badge, Icon, Widget, WidgetHeader, type IconName } from "@/components/ui";
import { V10KpiCard, V10RoundedBarChart, V10SemiGaugeCard } from "@/components/v10/V10Visuals";
import { buildExcelDashboard, type FunctionalGroupCompletionRow } from "@/lib/dashboard";
import { formatViDate, getOperationalReportDate, getPlanReportDate } from "@/lib/date";
import {
  getOrgScopeLabel,
  getScopedAppData,
  hasFullOrgScope,
  isDataAdminAccount,
  isGlobalReadOnlyAccount
} from "@/lib/permissions";
import {
  calculateCumulativeMetrics,
  formatPercent,
  getTaskCumulativePercent,
  roundPercentToOneDecimal
} from "@/lib/progress";
import {
  getActiveTasksByReporter,
  getReportablePersonnel,
  hasSubmittedAnyReport
} from "@/lib/reportingPersonnel";
import { formatSubgroupLabel } from "@/lib/organization";
import { useAppData } from "@/hooks/useAppData";
import type { AppData, DashboardMetrics, Task } from "@/types/domain";

const PLAN_TARGET_PERCENT = 50;

type OrgUnitLevel = "group" | "subgroup";
type Tone = "info" | "success" | "warning" | "danger";
type DashboardView = "excel" | "overview";

interface RecentUpdateRow {
  readonly key: string;
  readonly workerName: string;
  readonly taskTag: string;
  readonly taskName: string;
  readonly reportDate: string;
  readonly reportDateLabel: string;
  readonly submittedAtLabel: string;
  readonly percent: number;
  readonly hasPhoto: boolean;
}

interface RecentUpdateGroup {
  readonly reportDate: string;
  readonly reportDateLabel: string;
  readonly rows: readonly RecentUpdateRow[];
}

interface OrgUnitRow {
  readonly key: string;
  readonly name: string;
  readonly shortName: string;
  readonly context: string;
  readonly members: number;
  readonly submitted: number;
  readonly tasks: number;
  readonly completed: number;
  readonly inProgress: number;
  readonly notStarted: number;
  readonly overdue: number;
  readonly cancelled: number;
  readonly percent: number;
}

const AdminPage = (): React.ReactElement => {
  const router = useRouter();
  const { currentAccount, data, logout, selectCampaign } = useAppData();

  useEffect(() => {
    if (!data) return;
    if (!currentAccount) router.replace("/login");
    if (currentAccount?.mustChangePassword) router.replace("/change-password");
  }, [currentAccount, data, router]);

  if (!data || !currentAccount || currentAccount.mustChangePassword) {
    return (
      <AppLoadingState
        description="Đang tổng hợp tiến độ, nhân sự và các cảnh báo trong ngày."
        title="Đang tải dashboard"
      />
    );
  }

  const globalReadOnlyAccount = isGlobalReadOnlyAccount(currentAccount);

  if (currentAccount.role !== "admin" && !globalReadOnlyAccount) {
    return (
      <main className="min-h-dvh px-4 py-8">
        <section className="glass-card mx-auto max-w-md rounded-[var(--radius-card)] p-6">
          <h1 className="text-xl font-semibold">Không có quyền giám sát</h1>
          <p className="mt-2 text-sm font-medium text-[var(--text-muted)]">
            Tài khoản worker chỉ được vào màn hình Việc của tôi.
          </p>
          <Link
            className="focus-ring pressable mt-4 inline-flex min-h-12 items-center justify-center rounded-[var(--radius-field)] bg-[var(--primary-strong)] px-5 text-sm font-semibold text-[var(--primary-contrast)] shadow-[var(--shadow-soft-sm)] hover:bg-[var(--primary)]"
            href="/worker"
          >
            Về công việc
          </Link>
        </section>
      </main>
    );
  }

  const scopedData = getScopedAppData(data, currentAccount);
  const scopeLabel = getOrgScopeLabel(currentAccount);
  const isFullScope = hasFullOrgScope(currentAccount);
  const overdueDate = getOperationalReportDate();
  const reportYear = getPlanReportDate(scopedData.tasks).slice(0, 4);
  const metrics = calculateCumulativeMetrics(scopedData, overdueDate);

  return (
    <AdminShell
      account={currentAccount}
      campaigns={data.campaigns}
      onLogout={logout}
      onCampaignChange={selectCampaign}
      selectedCampaign={data.selectedCampaign}
      subtitle={`Tổ Thiết bị Đo lường & Điều khiển · ${scopeLabel} · Dữ liệu lũy kế toàn bộ kỳ`}
      title={isFullScope ? "Dashboard giám sát" : "Dashboard nhóm"}
    >
      <ManagementDashboard
        canExport
        canReviewUpdateHistory={isDataAdminAccount(currentAccount) || globalReadOnlyAccount}
        data={scopedData}
        isFullScope={isFullScope}
        metrics={metrics}
        overdueDate={overdueDate}
        reportYear={reportYear}
      />
    </AdminShell>
  );
};

const ManagementDashboard = ({
  canExport,
  canReviewUpdateHistory,
  data,
  isFullScope,
  metrics,
  overdueDate,
  reportYear
}: {
  readonly canExport: boolean;
  readonly canReviewUpdateHistory: boolean;
  readonly data: AppData;
  readonly isFullScope: boolean;
  readonly metrics: DashboardMetrics;
  readonly overdueDate: string;
  readonly reportYear: string;
}): React.ReactElement => {
  const [dashboardView, setDashboardView] = useState<DashboardView>("excel");
  const [excelReportCutoff, setExcelReportCutoff] = useState<string>("current");
  const reportCutoffDates = useMemo(
    () => [...new Set(
      data.progress
        .map((record) => record.reportDate)
        .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date) && date < overdueDate)
    )].sort().reverse(),
    [data.progress, overdueDate]
  );
  const selectedReportDate = excelReportCutoff === "current"
    ? overdueDate
    : excelReportCutoff;
  const excelDashboard = useMemo(
    () => buildExcelDashboard(data, { throughReportDate: selectedReportDate }),
    [data, selectedReportDate]
  );
  const updateHistoryRows = useMemo(
    () => (canReviewUpdateHistory ? buildRecentUpdateRows(data) : []),
    [canReviewUpdateHistory, data]
  );
  const level: OrgUnitLevel = isFullScope ? "group" : "subgroup";
  const rows = buildOrgUnitRows(data, level, overdueDate);
  const onTrackRows = rows
    .filter((row) => row.percent >= PLAN_TARGET_PERCENT && row.overdue === 0)
    .sort((left, right) => right.percent - left.percent);
  const onTrackKeys = new Set(onTrackRows.map((row) => row.key));
  const attentionRows = rows
    .filter((row) => !onTrackKeys.has(row.key))
    .sort((left, right) => {
      if (right.overdue !== left.overdue) return right.overdue - left.overdue;
      return left.percent - right.percent;
    });

  return (
    <section className="grid min-w-0 gap-3">
      <DashboardViewTabs onChange={setDashboardView} value={dashboardView} />

      {dashboardView === "excel" ? (
        <ProgressCharts
          availableReportDates={reportCutoffDates}
          canExport={canExport}
          dashboard={excelDashboard}
          onReportCutoffChange={setExcelReportCutoff}
          reportCutoff={excelReportCutoff}
          reportYear={reportYear}
        />
      ) : (
        <>
      <ManagementKpiStrip
        attentionCount={attentionRows.length}
        metrics={metrics}
        onTrackCount={onTrackRows.length}
        rows={rows}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <V10RoundedBarChart
          className="xl:col-span-8"
          points={excelDashboard.byFunctionalGroup.map((g) => ({
            label: g.shortName,
            primary: Math.round(g.percent),
            secondary: PLAN_TARGET_PERCENT
          }))}
          primaryLabel="Hoàn thành (%)"
          secondaryLabel={`Mốc đạt (${PLAN_TARGET_PERCENT}%)`}
          subtitle="So sánh tỷ lệ hoàn thành lũy kế theo từng nhóm chuyên môn"
          title="Tiến độ các nhóm chuyên môn"
        />
        <V10SemiGaugeCard
          centerLabel="Hoàn thành chung"
          className="xl:col-span-4"
          percent={metrics.overallPercent}
          rows={[
            { label: "Hạng mục hoàn thành", value: `${formatNumber(metrics.completed)}/${formatNumber(metrics.totalTasks)}`, highlight: true },
            { label: "Đang triển khai", value: formatNumber(metrics.inProgress) },
            { label: "WorkOrder trễ hạn", value: formatNumber(metrics.overdue) }
          ]}
          subtitle={`Mốc kế hoạch ${formatPercent(PLAN_TARGET_PERCENT)}`}
          title="Tỷ lệ hoàn thành BDTT"
          tone={metrics.overdue > 0 ? "warning" : "positive"}
        />
      </div>

      <FunctionalGroupProgressTable rows={excelDashboard.byFunctionalGroup} />

      <section className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.75fr)]">
        <ProgressOverview rows={rows} />
        <ReportCoverage metrics={metrics} rows={rows} />
      </section>

      <section className="grid min-w-0 items-start gap-3 2xl:grid-cols-2">
        <ManagementTable
          emptyText="Chưa có đơn vị nào đạt mốc kế hoạch trong phạm vi hiện tại."
          rows={onTrackRows}
          subtitle={`${onTrackRows.length} đơn vị`}
          title="Đáp ứng kế hoạch"
          tone="success"
        />
        <ManagementTable
          emptyText="Không có đơn vị cần tăng cường trong dữ liệu lũy kế hiện tại."
          rows={attentionRows}
          subtitle={`${attentionRows.length} đơn vị`}
          title="Cần tăng cường triển khai"
          tone="warning"
        />
      </section>

      <StatusLegend />
        </>
      )}

      {canReviewUpdateHistory ? <RecentUpdateList rows={updateHistoryRows} /> : null}
    </section>
  );
};

const RecentUpdateList = ({
  rows
}: {
  readonly rows: readonly RecentUpdateRow[];
}): React.ReactElement => {
  const groups = buildRecentUpdateGroups(rows);

  return (
    <details className="glass-card min-w-0 overflow-hidden rounded-[var(--radius-card)] border-dashed shadow-none">
      <summary className="focus-ring flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-3 py-2 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 items-center gap-2">
          <Icon className="h-4 w-4 text-[var(--text-soft)]" name="history" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-[var(--foreground)]">
              Lịch sử cập nhật worker
            </span>
            <span className="block truncate text-[11px] font-medium text-[var(--text-soft)]">
              Chỉ hiển thị với vinhlpp · tất cả ngày báo cáo
            </span>
          </span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-2">
          <span className="rounded-[var(--radius-field)] bg-[var(--line-soft)] px-2 py-1 text-[11px] font-medium text-[var(--text-muted)]">
            {rows.length} bản ghi
          </span>
          <Icon className="h-4 w-4 text-[var(--text-soft)]" name="chevronDown" />
        </span>
      </summary>

      {rows.length === 0 ? (
        <p className="border-t border-[var(--line-soft)] px-3 py-2 text-xs font-medium text-[var(--text-muted)]">
          Chưa có worker gửi báo cáo hoặc chỉnh sửa tiến độ.
        </p>
      ) : (
        <div className="max-h-[24rem] overflow-y-auto border-t border-[var(--line-soft)]">
          {groups.map((group) => (
            <section className="min-w-0" key={group.reportDate}>
              <h3 className="bg-[var(--surface-muted)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                BC {group.reportDateLabel} · {group.rows.length} cập nhật
              </h3>
              <ol className="divide-y divide-[var(--line-soft)]">
                {group.rows.map((row) => (
                  <li
                    className="grid min-w-0 gap-1.5 px-3 py-2 text-xs sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-3"
                    key={row.key}
                  >
                    <div className="min-w-0">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="max-w-full truncate font-semibold text-[var(--foreground)]">
                          {row.workerName}
                        </span>
                        <span className={`rounded-full border border-current px-2 py-0.5 text-[11px] font-semibold tabular-nums ${recentPercentPillClass(row.percent)}`}>
                          {formatPercent(row.percent)}
                        </span>
                        {row.hasPhoto ? (
                          <span className="rounded-full border border-[var(--info)] bg-[var(--info-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--info-strong)]">
                            Có ảnh
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] font-medium text-[var(--text-muted)]">
                        <span className="font-mono text-[var(--foreground)]">{row.taskTag}</span>
                        <span> · {row.taskName}</span>
                      </p>
                    </div>

                    <div className="flex min-w-0 items-center gap-2 text-[11px] font-medium text-[var(--text-soft)] sm:justify-end">
                      <span>{row.submittedAtLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>Gửi/chỉnh sửa</span>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </details>
  );
};

const DashboardViewTabs = ({
  onChange,
  value
}: {
  readonly onChange: (value: DashboardView) => void;
  readonly value: DashboardView;
}): React.ReactElement => {
  const tabs: Array<{ readonly label: string; readonly value: DashboardView }> = [
    { label: "Báo cáo Excel", value: "excel" },
    { label: "Tổng quan", value: "overview" }
  ];

  return (
    <div className="v10-pill-tabs">
      {tabs.map((tab) => {
        const active = value === tab.value;
        return (
          <button
            aria-pressed={active}
            className="v10-pill-tab focus-ring"
            data-active={active ? "true" : undefined}
            key={tab.value}
            onClick={() => onChange(tab.value)}
            type="button"
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
};

const ManagementKpiStrip = ({
  attentionCount,
  metrics,
  onTrackCount,
  rows
}: {
  readonly attentionCount: number;
  readonly metrics: DashboardMetrics;
  readonly onTrackCount: number;
  readonly rows: readonly OrgUnitRow[];
}): React.ReactElement => {
  const fullyReported = rows.filter(
    (row) => row.members > 0 && row.submitted >= row.members
  ).length;
  const overdueUnits = rows.filter((row) => row.overdue > 0).length;
  const cards: Array<{
    readonly icon: IconName;
    readonly label: string;
    readonly value: string;
    readonly helper: string;
    readonly tone: Tone;
  }> = [
    {
      icon: "people",
      label: "Đơn vị báo cáo",
      value: formatNumber(rows.length),
      helper: `${fullyReported}/${rows.length} đơn vị đủ báo cáo`,
      tone: "info"
    },
    {
      icon: "check",
      label: "Đáp ứng kế hoạch",
      value: formatNumber(onTrackCount),
      helper: `Mốc đạt ${formatPercent(PLAN_TARGET_PERCENT)}`,
      tone: "success"
    },
    {
      icon: "chart",
      label: "Cần tăng cường",
      value: formatNumber(attentionCount),
      helper: "Cần theo dõi trong ca",
      tone: "warning"
    },
    {
      icon: "workorder",
      label: "WorkOrder trễ",
      value: formatNumber(metrics.overdue),
      helper: `${overdueUnits} đơn vị có WO trễ`,
      tone: "danger"
    },
    {
      icon: "chart",
      label: "Tỷ lệ đạt TB",
      value: formatPercent(metrics.overallPercent),
      helper: `${metrics.completed}/${metrics.totalTasks} hạng mục hoàn thành`,
      tone: metrics.overallPercent >= PLAN_TARGET_PERCENT ? "success" : "warning"
    }
  ];

  return (
    <section className="v10-stagger grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 2xl:grid-cols-5">
      {cards.map((card) => (
        <V10KpiCard
          deltaLabel={card.helper}
          deltaTone={card.tone === "success" ? "positive" : card.tone === "warning" ? "warning" : card.tone === "danger" ? "danger" : "neutral"}
          icon={card.icon}
          key={card.label}
          label={card.label}
          sparkline={card.tone === "danger" ? [4, 3, 2, 2, metrics.overdue] : [35, 42, 48, 56, 65]}
          value={card.value}
        />
      ))}
    </section>
  );
};

const DashboardMetricCard = ({
  className,
  helper,
  icon,
  label,
  tone,
  value
}: {
  readonly className?: string;
  readonly helper?: string;
  readonly icon: IconName;
  readonly label: string;
  readonly tone: Tone;
  readonly value: string;
}): React.ReactElement => (
  <article className={`metric-card min-w-0 rounded-[var(--radius-card)] p-4 ${toneText(tone)} ${className ?? ""}`}>
    <div className="flex min-w-0 items-center gap-2 pr-6">
      <Icon name={icon} />
      <p className="min-w-0 text-xs font-semibold uppercase leading-5 text-current opacity-80 [overflow-wrap:anywhere]">
        {label}
      </p>
    </div>
    <p className="mt-2 text-2xl font-semibold leading-none tabular-nums sm:text-3xl">{value}</p>
    {helper ? (
      <p className="mt-2 text-xs font-medium leading-5 text-[var(--text-muted)] [overflow-wrap:anywhere]">
        {helper}
      </p>
    ) : null}
  </article>
);

const FunctionalGroupProgressTable = ({
  rows
}: {
  readonly rows: readonly FunctionalGroupCompletionRow[];
}): React.ReactElement => (
  <Widget>
    <WidgetHeader
      icon="chart"
      tone="success"
      subtitle="Tiến độ lũy kế trên toàn bộ WO, gồm cả hạng mục đã hủy"
      title="Tiến độ theo nhóm"
    />
    <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {rows.map((row) => {
        const tone: Tone = row.percent >= PLAN_TARGET_PERCENT ? "success" : "warning";
        return (
          <article
            className="metric-card min-w-0 rounded-[var(--radius-card)] p-4"
            key={row.key}
          >
            <div className="flex min-w-0 items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--primary-strong)]">
                  {row.shortName}
                </p>
                <p className="mt-1 break-words text-sm font-semibold leading-5 text-[var(--foreground)]">
                  {row.name}
                </p>
              </div>
              <span className={`shrink-0 text-2xl font-semibold leading-none tabular-nums ${toneText(tone)}`}>
                {formatPercent(row.percent)}
              </span>
            </div>
            <p className="mt-3 text-sm font-medium tabular-nums text-[var(--text-muted)]">
              {formatNumber(row.done)}/{formatNumber(row.total)} WO quy đổi
            </p>
            <div
              aria-label={`${row.name}: ${formatPercent(row.percent)} hoàn thành`}
              className="progress-track mt-3"
              role="img"
            >
              <div
                className={`progress-fill progress-stripe-${tone}`}
                style={{ width: `${Math.min(row.percent, 100)}%` }}
              />
            </div>
          </article>
        );
      })}
    </div>
  </Widget>
);

const ProgressOverview = ({ rows }: { readonly rows: readonly OrgUnitRow[] }): React.ReactElement => {
  const chartRows = [...rows].sort((left, right) => right.tasks - left.tasks).slice(0, 10);

  return (
    <Widget>
      <WidgetHeader
        action={
          <Badge tone="primary">Top {chartRows.length}</Badge>
        }
        icon="chart"
        tone="info"
        subtitle="Theo % hoàn thành trung bình và số WorkOrder trễ"
        title="Tổng quan tiến độ theo đơn vị"
      />
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        {chartRows.map((row) => {
          const tone = row.overdue > 0 ? "danger" : row.percent >= PLAN_TARGET_PERCENT ? "success" : "warning";
          return (
            <article className="min-w-0 rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface)] p-3 shadow-[var(--shadow-soft-sm)]" key={row.key}>
              <div className="flex min-w-0 items-start gap-3">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-[var(--radius-field)] bg-[var(--surface-muted)] ring-1 ring-[var(--border)] ${groupIconTone(row)}`}>
                  <Icon className="h-5 w-5" name={groupIconName(row)} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-semibold text-[var(--foreground)]">{row.shortName}</p>
                  <p className="mt-0.5 break-words text-xs font-medium leading-5 text-[var(--text-muted)]">
                    {row.context} · {row.tasks} WorkOrder
                  </p>
                </div>
                <span className={`shrink-0 text-sm font-semibold tabular-nums ${toneText(tone)}`}>
                  {formatPercent(row.percent)}
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <div
                  aria-label={`${row.shortName}: ${formatPercent(row.percent)} hoàn thành`}
                  className="progress-track min-w-24 flex-1"
                  role="img"
                >
                  <div
                    className={`progress-fill progress-stripe-${tone}`}
                    style={{ width: `${Math.min(row.percent, 100)}%` }}
                  />
                </div>
                {row.percent === 0 ? <Badge tone="warning">Chưa cập nhật</Badge> : null}
              </div>
            </article>
          );
        })}
      </div>
    </Widget>
  );
};

const ReportCoverage = ({
  metrics,
  rows
}: {
  readonly metrics: DashboardMetrics;
  readonly rows: readonly OrgUnitRow[];
}): React.ReactElement => {
  const members = rows.reduce((total, row) => total + row.members, 0);
  const submitted = rows.reduce((total, row) => total + row.submitted, 0);
  const coveragePercent = members === 0
    ? 0
    : roundPercentToOneDecimal((submitted / members) * 100);

  return (
    <Widget>
      <WidgetHeader
        icon="people"
        tone="info"
        subtitle="Toàn bộ kỳ báo cáo"
        title="Bao phủ báo cáo nhân sự"
      />
      <div className="grid grid-cols-2 gap-3">
        <DashboardMetricCard
          className="col-span-2"
          helper={`${submitted}/${members} nhân sự đã từng gửi báo cáo`}
          icon="people"
          label="Tỷ lệ đã gửi báo cáo"
          tone="info"
          value={formatPercent(coveragePercent)}
        />
        <DashboardMetricCard icon="check" label="Hoàn thành" tone="success" value={formatNumber(metrics.completed)} />
        <DashboardMetricCard icon="chart" label="Đang làm" tone="info" value={formatNumber(metrics.inProgress)} />
        <DashboardMetricCard icon="list" label="Chưa làm" tone="warning" value={formatNumber(metrics.notStarted)} />
        <DashboardMetricCard icon="logout" label="Đã hủy" tone="danger" value={formatNumber(metrics.cancelled)} />
      </div>
    </Widget>
  );
};

const ManagementTable = ({
  emptyText,
  rows,
  subtitle,
  title,
  tone
}: {
  readonly emptyText: string;
  readonly rows: readonly OrgUnitRow[];
  readonly subtitle: string;
  readonly title: string;
  readonly tone: "success" | "warning";
}): React.ReactElement => {
  const isSuccess = tone === "success";

  return (
    <Widget className="min-w-0 p-0">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3">
        <WidgetHeader
          className="mb-0"
          icon={isSuccess ? "check" : "bell"}
          tone={isSuccess ? "success" : "warning"}
          subtitle={isSuccess ? "Đơn vị đang đi đúng nhịp" : "Ưu tiên kiểm tra hiện tại"}
          title={title}
        />
        <Badge tone={isSuccess ? "success" : "warning"}>{subtitle}</Badge>
      </header>

      {rows.length === 0 ? (
        <div className="p-4 text-sm font-medium text-[var(--text-muted)]">{emptyText}</div>
      ) : (
        <div className="grid gap-2 p-3">
          {rows.slice(0, 8).map((row) => (
            <ManagementRow isSuccess={isSuccess} key={row.key} row={row} />
          ))}
        </div>
      )}
    </Widget>
  );
};

const ManagementRow = ({
  isSuccess,
  row
}: {
  readonly isSuccess: boolean;
  readonly row: OrgUnitRow;
}): React.ReactElement => {
  const tone = row.overdue > 0 ? "danger" : isSuccess ? "success" : "warning";

  return (
    <article className="grid gap-3 rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface)] p-3 shadow-[var(--shadow-soft-sm)] sm:grid-cols-[minmax(0,1fr)_220px] sm:items-center">
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-[var(--radius-field)] bg-[var(--surface-muted)] ring-1 ring-[var(--border)] ${groupIconTone(row)}`}
          >
            <Icon className="h-5 w-5" name={groupIconName(row)} />
          </div>
          <div className="min-w-0">
            <p className="break-words text-base font-semibold text-[var(--foreground)]">
              {row.shortName}
            </p>
            <p className="break-words text-xs font-medium leading-5 text-[var(--text-muted)]">
              {row.context}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Badge tone="success">HT {row.completed}</Badge>
          <Badge tone="info">ĐTH {row.inProgress}</Badge>
          <Badge tone="danger">Trễ {row.overdue}</Badge>
          <Badge>Tổng {row.tasks}</Badge>
        </div>
      </div>

      <div className="min-w-0">
        <div className="flex items-center gap-3">
          <div className="progress-track min-w-0 flex-1">
            <div
              className={`progress-fill progress-stripe-${tone}`}
              style={{ width: `${Math.min(row.percent, 100)}%` }}
            />
          </div>
          <span className={`w-12 text-right text-sm font-semibold tabular-nums ${toneText(tone)}`}>
            {formatPercent(row.percent)}
          </span>
        </div>
        <p className="mt-2 text-xs font-medium text-[var(--text-muted)]">
          {row.submitted}/{row.members} thành viên đã từng báo cáo · {row.notStarted} chưa triển khai
        </p>
      </div>
    </article>
  );
};

const StatusLegend = (): React.ReactElement => (
  <Widget className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 px-4 py-3 text-sm">
    <LegendDot className="bg-[var(--success)]" label="Hoàn thành" />
    <LegendDot className="bg-[var(--info)]" label="Đang thực hiện" />
    <LegendDot className="bg-[var(--danger)]" label="Trễ tiến độ" />
    <LegendDot className="bg-[var(--warning)]" label="Chưa triển khai" />
  </Widget>
);

const LegendDot = ({
  className,
  label
}: {
  readonly className: string;
  readonly label: string;
}): React.ReactElement => (
  <span className="inline-flex items-center gap-2 font-medium text-[var(--text-muted)]">
    <span className={`h-2.5 w-2.5 rounded-full ${className}`} />
    {label}
  </span>
);

const buildRecentUpdateRows = (
  data: AppData,
  limit?: number
): RecentUpdateRow[] => {
  const profilesById = new Map(data.profiles.map((profile) => [profile.id, profile]));
  const tasksById = new Map(data.tasks.map((task) => [task.id, task]));

  const rows = [...data.progress]
    .filter((record) => tasksById.has(record.taskId))
    .sort((left, right) => getProgressTimestamp(right) - getProgressTimestamp(left))
    .map((record, index) => {
      const task = tasksById.get(record.taskId);
      const profile = profilesById.get(record.userId);
      const workerName =
        profile?.fullName || profile?.resourceName || task?.resourceName || record.userId;

      return {
        key: `${record.taskId}-${record.userId}-${record.reportDate}-${record.submittedAt ?? index}`,
        workerName,
        taskTag: task?.tagname || task?.wo || record.taskId,
        taskName: task?.taskName || "Hạng mục không còn trong DATA hiện tại",
        reportDate: record.reportDate,
        reportDateLabel: formatViDate(record.reportDate),
        submittedAtLabel: formatProgressSubmittedAt(record),
        percent: record.percent,
        hasPhoto: Boolean(record.photoPaths?.length || record.photoPath)
      };
    });

  return typeof limit === "number" ? rows.slice(0, limit) : rows;
};

const buildRecentUpdateGroups = (
  rows: readonly RecentUpdateRow[]
): RecentUpdateGroup[] => {
  const groups = new Map<string, RecentUpdateRow[]>();

  rows.forEach((row) => {
    const current = groups.get(row.reportDate) ?? [];
    current.push(row);
    groups.set(row.reportDate, current);
  });

  return Array.from(groups.entries()).map(([reportDate, groupRows]) => ({
    reportDate,
    reportDateLabel: groupRows[0]?.reportDateLabel ?? formatViDate(reportDate),
    rows: groupRows
  }));
};

const getProgressTimestamp = (record: {
  readonly reportDate: string;
  readonly submittedAt?: string;
}): number => {
  const submittedTime = Date.parse(record.submittedAt ?? "");
  if (Number.isFinite(submittedTime)) return submittedTime;

  const reportTime = Date.parse(`${record.reportDate}T00:00:00+07:00`);
  return Number.isFinite(reportTime) ? reportTime : 0;
};

const formatProgressSubmittedAt = (record: {
  readonly reportDate: string;
  readonly submittedAt?: string;
}): string => {
  const submittedTime = Date.parse(record.submittedAt ?? "");
  if (!Number.isFinite(submittedTime)) return formatViDate(record.reportDate);

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
    minute: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh"
  }).format(new Date(submittedTime));
};

const recentPercentPillClass = (percent: number): string => {
  if (percent >= 100) return "bg-[var(--success-soft)] text-[var(--success)]";
  if (percent > 0) return "bg-[var(--info-soft)] text-[var(--info-strong)]";
  return "bg-[var(--warning-soft)] text-[var(--warning-strong)]";
};

const buildOrgUnitRows = (
  data: AppData,
  level: OrgUnitLevel,
  overdueDate: string
): OrgUnitRow[] => {
  const activeTasksByReporter = getActiveTasksByReporter(data.tasks);
  const units = new Map<
    string,
    {
      groupName: string;
      subgroupName: string;
      profiles: Set<string>;
      submitted: Set<string>;
      tasks: Task[];
    }
  >();

  getReportablePersonnel(data.profiles, data.tasks)
    .forEach((profile) => {
      const groupName = profile.orgGroup || profile.nhom || "Chưa phân nhóm";
      const subgroupName = profile.subgroup || profile.nhom || groupName;
      const key = level === "group" ? groupName : `${groupName}::${subgroupName}`;
      const current =
        units.get(key) ??
        {
          groupName,
          subgroupName,
          profiles: new Set<string>(),
          submitted: new Set<string>(),
          tasks: []
      };
      current.profiles.add(profile.id);
      if (hasSubmittedAnyReport({
        activeTasks: activeTasksByReporter.get(profile.id) ?? [],
        progress: data.progress,
        profileId: profile.id
      })) {
        current.submitted.add(profile.id);
      }
      units.set(key, current);
    });

  data.tasks.forEach((task) => {
    const profile = data.profiles.find((item) => item.id === task.assignedTo);
    if (!profile) return;
    const groupName = profile.orgGroup || task.nhom || "Chưa phân nhóm";
    const subgroupName = profile.subgroup || task.nhom || groupName;
    const key = level === "group" ? groupName : `${groupName}::${subgroupName}`;
    const current =
      units.get(key) ??
      {
        groupName,
        subgroupName,
        profiles: new Set<string>(),
        submitted: new Set<string>(),
        tasks: []
      };
    current.tasks.push(task);
    units.set(key, current);
  });

  return Array.from(units.entries())
    .map(([key, unit]) => {
      const activeTasks = unit.tasks.filter((task) => !task.isCancelled);
      const percents = activeTasks.map((task) =>
        getTaskCumulativePercent(data.progress, task.id)
      );
      const totalPercent = percents.reduce<number>((sum, percent) => sum + percent, 0);
      const completed = percents.filter((percent) => percent === 100).length;
      const inProgress = percents.filter((percent) => percent > 0 && percent < 100).length;
      const notStarted = percents.filter((percent) => percent === 0).length;
      const overdue = activeTasks.filter((task) => {
        const percent = getTaskCumulativePercent(data.progress, task.id);
        return task.finishDate < overdueDate && percent < 100;
      }).length;
      const name = level === "group"
        ? unit.groupName
        : formatSubgroupLabel(unit.groupName, unit.subgroupName, data.profiles);

      return {
        key,
        name,
        shortName: shortenName(name),
        context: level === "group" ? "Nhóm chức năng" : unit.groupName,
        members: unit.profiles.size,
        submitted: unit.submitted.size,
        tasks: activeTasks.length,
        completed,
        inProgress,
        notStarted,
        overdue,
        cancelled: unit.tasks.length - activeTasks.length,
        percent: activeTasks.length === 0
          ? 0
          : roundPercentToOneDecimal(totalPercent / activeTasks.length)
      };
    })
    .sort((left, right) => {
      if (right.tasks !== left.tasks) return right.tasks - left.tasks;
      return left.shortName.localeCompare(right.shortName);
    });
};

const shortenName = (name: string): string =>
  name
    .replace(/^Nhóm\s+/i, "")
    .replace("Thiết bị", "TB")
    .replace("Điều khiển", "ĐK")
    .replace("Đo lường", "Đo lường")
    .trim();

const groupIconName = (row: OrgUnitRow): IconName => {
  const value = `${row.name} ${row.shortName}`.toLowerCase();
  if (value.includes("chấp")) return "workorder";
  if (value.includes("đo") || value.includes("áp") || value.includes("mức") || value.includes("lưu")) return "chart";
  if (value.includes("ht") || value.includes("hệ thống") || value.includes("điều khiển")) return "shield";
  if (value.includes("tháo") || value.includes("lắp")) return "settings";
  return "people";
};

const groupIconTone = (row: OrgUnitRow): string => {
  const value = `${row.name} ${row.shortName}`.toLowerCase();
  if (value.includes("chấp")) return "text-[var(--info)]";
  if (value.includes("đo") || value.includes("áp") || value.includes("mức") || value.includes("lưu")) return "text-[var(--accent-strong)]";
  if (value.includes("ht") || value.includes("hệ thống") || value.includes("điều khiển")) return "text-[var(--primary-strong)]";
  if (value.includes("tháo") || value.includes("lắp")) return "text-[var(--success)]";
  return "text-[var(--text-muted)]";
};

const formatNumber = (value: number): string =>
  new Intl.NumberFormat("vi-VN").format(value);

const toneText = (tone: Tone): string => {
  if (tone === "success") return "text-[var(--success-strong)]";
  if (tone === "warning") return "text-[var(--warning-strong)]";
  if (tone === "danger") return "text-[var(--danger-strong)]";
  return "text-[var(--info-strong)]";
};

export default AdminPage;
