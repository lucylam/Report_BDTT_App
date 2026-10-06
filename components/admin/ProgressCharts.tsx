"use client";

import { useState } from "react";
import type { EChartsOption } from "echarts";
import { DashboardExportButton } from "@/components/admin/DashboardExportButton";
import { ExcelLikeChart } from "@/components/admin/ExcelLikeChart";
import { Icon, Select, type IconName } from "@/components/ui";
import type {
  CompletionRow,
  CompletionBreakdownGroup,
  ExcelDashboardData,
  LeadStatusRow,
  MilestoneProgressRow,
  PlanActualProgressGroup,
  PlanActualScopeKey,
  ResourceGroupDashboard,
  ScopeChangeByGroupRow,
  UnitLeadRow,
  UnitSectionLeadRow
} from "@/lib/dashboard";
import { formatPercent, roundPercentToOneDecimal } from "@/lib/progress";
import { cn } from "@/lib/ui";

const statusColors = {
  completed: "var(--chart-done-strong)",
  inProgress: "var(--chart-info)",
  notStarted: "var(--chart-warning)"
} as const;
const doneFill = "var(--chart-done-strong)";
const doneText = "var(--chart-done-text)";
const pnGroupDefinitions = [
  { key: "htdk", name: "HT Điều khiển" },
  { key: "tb-do", name: "TB Đo lường" },
  { key: "tbch", name: "TB Chấp hành" },
  { key: "thao-lap", name: "Tháo/Lắp TBĐK" }
] as const;
type PnGroupKey = (typeof pnGroupDefinitions)[number]["key"];
const normalizeChartLabel = (value: unknown): string =>
  String(value ?? "")
    .replace(/_+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const formatReportCutoffDate = (dateText: string): string => {
  const [year, month, day] = dateText.split("-");
  return year && month && day ? `${day}/${month}/${year}` : dateText;
};

const formatChartDate = (dateText: string): string => {
  const [, month, day] = dateText.split("-");
  return month && day ? `${day}-${month}` : dateText;
};

const chartTextStyle = {
  color: "var(--foreground)",
  fontFamily: "var(--font-sans)",
  fontSize: 14,
  fontWeight: 600
} as const;

const excelTooltip = (valueLabel = "Giá trị"): NonNullable<EChartsOption["tooltip"]> => ({
  appendToBody: true,
  backgroundColor: "var(--surface)",
  borderColor: "var(--border-strong)",
  borderWidth: 1,
  confine: true,
  extraCssText: "box-shadow: var(--shadow-floating); border-radius: var(--radius-field);",
  textStyle: chartTextStyle,
  trigger: "item",
  valueFormatter: (value) => valueLabel === "%"
    ? formatPercent(Number(value))
    : `${formatNumber(Number(value))} ${valueLabel}`
});

const percentAxis = {
  axisLabel: {
    ...chartTextStyle,
    color: "var(--text-muted)",
    formatter: "{value}%"
  },
  axisLine: { lineStyle: { color: "var(--chart-grid)" } },
  axisTick: { show: false },
  max: 100,
  min: 0,
  splitLine: { lineStyle: { color: "var(--chart-grid)", type: "solid" as const } },
  type: "value" as const
};

const categoryAxis = (data: readonly string[], rotate = 0) => ({
  axisLabel: {
    ...chartTextStyle,
    color: "var(--foreground)",
    formatter: (value: string) => wrapChartLabel(value, rotate ? 16 : 22),
    interval: 0,
    lineHeight: 18,
    rotate
  },
  axisLine: { lineStyle: { color: "var(--chart-grid)" } },
  axisTick: { alignWithLabel: true, lineStyle: { color: "var(--chart-grid)" } },
  data: [...data],
  type: "category" as const
});

const leadCategoryAxis = (data: readonly string[]) => ({
  ...categoryAxis(data),
  axisLabel: {
    ...categoryAxis(data).axisLabel,
    fontSize: 12,
    formatter: (value: string) => wrapChartLabel(value, 12),
    lineHeight: 16
  }
});

const wrapChartLabel = (value: string, maximumLineLength: number): string => {
  const words = normalizeChartLabel(value).split(" ");
  const lines: string[] = [];
  words.forEach((word) => {
    const current = lines.at(-1) ?? "";
    if (!current || `${current} ${word}`.length > maximumLineLength) {
      lines.push(word);
      return;
    }
    lines[lines.length - 1] = `${current} ${word}`;
  });
  return lines.join("\n");
};

type MetricTone = "attention" | "done" | "neutral" | "progress" | "remaining" | "worker";

const metricToneClasses: Record<MetricTone, string> = {
  attention: "text-[var(--warning-strong)]",
  done: "text-[var(--success-strong)]",
  neutral: "text-[var(--foreground)]",
  progress: "text-[var(--primary-strong)]",
  remaining: "text-[var(--warning-strong)]",
  worker: "text-[var(--info-strong)]"
};

const miniStatToneClasses = {
  danger: "border-[var(--danger)] text-[var(--danger-strong)]",
  gold: "border-[var(--yellow)] text-[var(--yellow-strong)]",
  info: "border-[var(--info)] text-[var(--info-strong)]",
  success: "border-[var(--success)] text-[var(--success-strong)]",
  warning: "border-[var(--warning)] text-[var(--warning-strong)]"
} as const;

const metricIcons: Record<MetricTone, IconName> = {
  attention: "bell",
  done: "check",
  neutral: "workorder",
  progress: "chart",
  remaining: "list",
  worker: "people"
} as const;

export const ProgressCharts = ({
  availableReportDates,
  canExport = true,
  dashboard,
  onReportCutoffChange,
  reportCutoff,
  reportYear
}: {
  readonly availableReportDates: readonly string[];
  readonly canExport?: boolean;
  readonly dashboard: ExcelDashboardData;
  readonly onReportCutoffChange: (value: string) => void;
  readonly reportCutoff: string;
  readonly reportYear: string;
}): React.ReactElement => {
  const cutoffLabel = reportCutoff === "current"
    ? "Dữ liệu lũy kế đến hiện tại"
    : `Dữ liệu lũy kế đến 14:00 ngày ${formatReportCutoffDate(reportCutoff)}`;
  return (
    <section
      className="mx-auto grid w-full max-w-[1680px] min-w-0 gap-3"
      data-dashboard-export-root
    >
      <header className="glass-card overflow-hidden rounded-[var(--radius-card)] p-0">
        <div className="grid gap-3 border-b border-[var(--line)] bg-[var(--surface-muted)] px-4 py-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:px-5">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--primary-strong)]">
              Báo cáo Excel
            </p>
            <h2 className="mt-1.5 text-balance text-xl font-semibold leading-tight sm:text-2xl">
              Báo cáo ngắn tiến độ BDTT {reportYear} · Tổ TB ĐL&ĐK
            </h2>
            <p className="mt-1 text-xs font-medium text-[var(--text-muted)] [overflow-wrap:anywhere] lg:text-sm">
              {cutoffLabel} · Mức cập nhật mới nhất của từng hạng mục.
            </p>
          </div>
          <div className="flex min-w-0 flex-col items-stretch gap-2 sm:flex-row sm:flex-wrap sm:items-end lg:justify-end">
            <label className="min-w-0 sm:min-w-64" data-export-hidden="true">
              <span className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
                Mốc dữ liệu
              </span>
              <Select
                className="min-h-10 text-sm"
                onChange={(event) => onReportCutoffChange(event.target.value)}
                value={reportCutoff}
              >
                <option value="current">Lũy kế đến hiện tại</option>
                {availableReportDates.map((date) => (
                  <option key={date} value={date}>
                    Lũy kế đến 14:00 ngày {formatReportCutoffDate(date)}
                  </option>
                ))}
              </Select>
            </label>
            {canExport ? (
              <DashboardExportButton
                className="min-h-10 justify-self-start px-3 py-2 text-xs"
              />
            ) : null}
          </div>
        </div>
        <ExecutiveBoard dashboard={dashboard} />
      </header>

      <section className="grid min-w-0 items-stretch gap-3 xl:grid-cols-[minmax(520px,1.15fr)_minmax(0,0.85fr)]">
        <OverallPie
          chartNumber={1}
          executive={dashboard.executive}
          reportYear={reportYear}
          row={dashboard.nominalOverall}
        />
        <OwnerUnitProgressChart chartNumber={2} data={dashboard.byOwnerUnit} />
      </section>

      <section className="grid min-w-0 items-stretch gap-3 xl:grid-cols-[minmax(360px,0.9fr)_minmax(0,1.1fr)]">
        <LeadStatusColumns chartNumber={3} data={dashboard.leadStatus} />
        <UnitSectionLeadChart
          chartNumber={4}
          leadNames={dashboard.leadNames}
          sectionRows={dashboard.byUnitSectionAndLead}
          unitRows={dashboard.byOwnerUnitAndLead}
        />
      </section>

      <SubgroupProgressChart chartNumber={5} groups={dashboard.subgroupsByLead} />

      <section className="glass-card min-w-0 rounded-[var(--radius-card)] p-4 sm:p-5">
        <SectionTitle
          subtitle="Hạng mục quy đổi theo % hoàn thành."
          title="Tiến độ theo Nhóm và Phân nhóm chuyên môn"
        />
        <div className="mt-4 grid min-w-0 gap-3 xl:grid-cols-2">
          {dashboard.operationalGroups.map((group, index) => (
            <div className="h-full min-w-0" key={group.key}>
              <OperationalGroupChart chartNumber={index + 6} group={group} />
            </div>
          ))}
        </div>
      </section>

      <ValveMilestoneChart chartNumber={13} rows={dashboard.valveMilestones} />

      <PlanActualProgressChart chartNumber={14} groups={dashboard.planActualGroups} />

      <ScopeChangesByGroupChart chartNumber={15} rows={dashboard.scopeChangesByGroup} />

    </section>
  );
};

const ExecutiveBoard = ({
  dashboard
}: {
  readonly dashboard: ExcelDashboardData;
}): React.ReactElement => {
  const { executive, nominalOverall } = dashboard;
  return (
    <div className="grid gap-3 px-4 py-3 lg:px-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Tiến độ tổng"
          note={`${formatNumber(nominalOverall.done)}/${formatNumber(executive.totalTasks)} WO quy đổi`}
          tone="progress"
          value={formatPercent(executive.overallPercent)}
        />
        <Metric
          label="Đã nhập tiến độ"
          note={`${formatNumber(executive.updatedTasks)}/${formatNumber(executive.activeTasks)} hạng mục có record`}
          tone="done"
          value={executive.updatedTasks}
        />
        <Metric
          label="Nhân sự báo cáo"
          note={`${formatNumber(executive.submittedWorkers)}/${formatNumber(executive.totalWorkers)} người đã từng báo cáo`}
          tone="worker"
          value={`${executive.submittedWorkers}/${executive.totalWorkers}`}
        />
        <Metric
          label="Chưa xong"
          note={`${formatNumber(executive.inProgressTasks)} đang làm · ${formatNumber(executive.notStartedTasks)} chưa bắt đầu`}
          tone="attention"
          value={executive.unfinishedTasks}
        />
      </div>

    </div>
  );
};

const Metric = ({
  label,
  note,
  tone,
  value
}: {
  readonly label: string;
  readonly note: string;
  readonly tone: MetricTone;
  readonly value: number | string;
}): React.ReactElement => (
  <div className={cn("metric-card min-w-0 rounded-[var(--radius-card)] p-4", metricToneClasses[tone])}>
    <div className="flex min-w-0 items-center gap-2 pr-6">
      <Icon name={metricIcons[tone]} />
      <p className="min-w-0 text-xs font-semibold uppercase leading-5 text-current opacity-80 [overflow-wrap:anywhere]" data-export-nowrap>
        {label}
      </p>
    </div>
    <p className="mt-2 text-2xl font-semibold leading-none tabular-nums">{value}</p>
    <p className="mt-2 text-xs font-medium leading-5 text-[var(--text-muted)] [overflow-wrap:anywhere]">
      {note}
    </p>
  </div>
);

const ExecutiveInsight = ({
  executive,
  overall
}: {
  readonly executive: ExcelDashboardData["executive"];
  readonly overall: CompletionRow;
}): React.ReactElement => {
  const hasUpdates = executive.updatedTasks > 0;
  const message = hasUpdates
    ? `${formatNumber(executive.updatedTasks)} WO đã cập nhật · Hoàn thành danh nghĩa ${formatPercent(overall.percent)}.`
    : `${formatNumber(executive.totalTasks)} WO chưa có cập nhật tiến độ.`;

  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2">
        <span className="text-[var(--primary-strong)]">
          <Icon name={hasUpdates ? "shield" : "bell"} />
        </span>
        <h3 className="text-sm font-semibold" data-export-nowrap>Tình hình điều hành</h3>
      </div>
      <p className="mt-1 text-sm font-medium leading-5 text-[var(--text-muted)] [overflow-wrap:anywhere]">{message}</p>
      <div className="mt-3 grid grid-cols-2 gap-x-2 gap-y-4 text-xs sm:grid-cols-3">
        <MiniStat label="Tổng WO" tone="info" value={executive.totalTasks} />
        <MiniStat label="Hoàn thành" tone="success" value={executive.completedTasks} />
        <MiniStat label="Đang thực hiện" tone="gold" value={executive.inProgressTasks} />
        <MiniStat label="Còn lại" tone="warning" value={executive.notStartedTasks} />
        <MiniStat label="Hủy" tone="danger" value={executive.cancelledTasks} />
      </div>
    </div>
  );
};

const MiniStat = ({
  label,
  tone,
  value
}: {
  readonly label: string;
  readonly tone: keyof typeof miniStatToneClasses;
  readonly value: number;
}): React.ReactElement => (
  <div className={cn("min-w-0 border-l-2 px-3 py-1", miniStatToneClasses[tone])}>
    <p className="break-words text-[11px] font-semibold uppercase leading-4 text-current opacity-80">{label}</p>
    <p className="mt-1 text-lg font-semibold tabular-nums">{formatNumber(value)}</p>
  </div>
);

const ChartShell = ({
  chartNumber,
  children,
  subtitle,
  title
}: {
  readonly chartNumber?: number;
  readonly children: React.ReactNode;
  readonly subtitle?: string;
  readonly title: string;
}): React.ReactElement => {
  return (
    <section className="glass-card flex h-full min-w-0 flex-col rounded-[var(--radius-card)] p-4 sm:p-5">
      <div>
        <SectionTitle chartNumber={chartNumber} subtitle={subtitle} title={title} />
      </div>
      {children}
    </section>
  );
};

const SectionTitle = ({
  chartNumber,
  subtitle,
  title
}: {
  readonly chartNumber?: number;
  readonly subtitle?: string;
  readonly title: string;
}): React.ReactElement => (
  <div className="flex min-w-0 items-start gap-3">
    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-field)] bg-[var(--primary-pale)] text-[var(--primary-strong)] ring-1 ring-[var(--primary-soft)]">
      <Icon name="chart" />
    </span>
    <div className="min-w-0">
      {chartNumber ? (
        <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--primary-strong)]">
          Biểu đồ {String(chartNumber).padStart(2, "0")}
        </p>
      ) : null}
      <h2 className="text-balance text-[15px] font-semibold leading-5 sm:text-base">
        {title}
      </h2>
      {subtitle ? (
        <p className="mt-1 text-sm font-medium leading-5 text-[var(--text-muted)] [overflow-wrap:anywhere]">{subtitle}</p>
      ) : null}
    </div>
  </div>
);

interface MobileProgressBarRow {
  readonly key: string;
  readonly label: string;
  readonly note: string;
  readonly percent: number;
}

const MobileCompletionLegend = (): React.ReactElement => (
  <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-[var(--foreground)] lg:hidden">
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-sm bg-[var(--chart-done-strong)]" />
      Đã thực hiện
    </span>
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-sm bg-[var(--chart-remaining-strong)]" />
      Còn lại
    </span>
  </div>
);

const MobileProgressBars = ({
  ariaLabel,
  rows,
  showLegend = true
}: {
  readonly ariaLabel: string;
  readonly rows: readonly MobileProgressBarRow[];
  readonly showLegend?: boolean;
}): React.ReactElement => (
  <div aria-label={ariaLabel} className="mt-4 grid min-w-0 gap-3 lg:hidden" role="group">
    {showLegend ? <MobileCompletionLegend /> : null}
    {rows.map((row) => {
      const percent = clampPercent(row.percent);
      return (
        <div className="min-w-0" key={row.key}>
          <div className="flex min-w-0 items-start justify-between gap-3">
            <p className="min-w-0 break-words text-[13px] font-semibold leading-[18px] text-[var(--foreground)] [overflow-wrap:anywhere]">
              {row.label}
            </p>
            <p className="shrink-0 text-[13px] font-bold tabular-nums text-[var(--primary-strong)]">
              {formatPercent(percent)}
            </p>
          </div>
          <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-[var(--chart-remaining-strong)] ring-1 ring-[var(--chart-grid)]">
            <div
              className="h-full rounded-full bg-[var(--chart-done-strong)]"
              style={{ minWidth: percent > 0 ? 3 : 0, width: `${percent}%` }}
            />
          </div>
          <p className="mt-1 break-words text-xs font-medium leading-4 text-[var(--text-muted)] [overflow-wrap:anywhere]">
            {row.note}
          </p>
        </div>
      );
    })}
  </div>
);

const MobileStatusBars = ({
  rows
}: {
  readonly rows: readonly LeadStatusRow[];
}): React.ReactElement => {
  const statuses = [
    { colorClass: "bg-[var(--chart-done-strong)]", key: "completed" as const, label: "Hoàn thành" },
    { colorClass: "bg-[var(--chart-info)]", key: "inProgress" as const, label: "Đang làm" },
    { colorClass: "bg-[var(--chart-warning)]", key: "notStarted" as const, label: "Chưa làm" }
  ];

  return (
    <div
      aria-label="Trạng thái hạng mục theo bốn Nhóm"
      className="mt-4 grid min-w-0 gap-4 lg:hidden"
      role="group"
    >
      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs font-semibold text-[var(--foreground)]">
        {statuses.map((status) => (
          <span className="inline-flex min-w-0 items-center gap-1.5" key={status.key}>
            <span className={cn("h-2.5 w-2.5 shrink-0 rounded-sm", status.colorClass)} />
            <span className="break-words">{status.label}</span>
          </span>
        ))}
      </div>
      {rows.map((row) => (
        <div className="min-w-0" key={row.name}>
          <div className="flex min-w-0 items-start justify-between gap-3">
            <p className="min-w-0 break-words text-[13px] font-semibold leading-[18px] [overflow-wrap:anywhere]">
              {normalizeChartLabel(row.name)}
            </p>
            <p className="shrink-0 text-xs font-semibold tabular-nums text-[var(--text-muted)]">
              {formatNumber(row.total)} WO
            </p>
          </div>
          <div className="mt-1.5 flex h-3 overflow-hidden rounded-full bg-[var(--surface-muted)] ring-1 ring-[var(--chart-grid)]">
            {statuses.map((status) => {
              const width = row.total > 0 ? (row[status.key] / row.total) * 100 : 0;
              return width > 0 ? (
                <span
                  aria-label={`${status.label}: ${row[status.key]}`}
                  className={status.colorClass}
                  key={status.key}
                  style={{ minWidth: 2, width: `${width}%` }}
                />
              ) : null;
            })}
          </div>
          <div className="mt-1.5 flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-xs font-medium text-[var(--text-muted)]">
            {statuses.map((status) => (
              <span className="inline-flex items-center gap-1 tabular-nums" key={status.key}>
                <span className={cn("h-2 w-2 rounded-full", status.colorClass)} />
                {status.label}: {row[status.key]}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

const OverallPie = ({
  chartNumber,
  executive,
  reportYear,
  row
}: {
  readonly chartNumber: number;
  readonly executive: ExcelDashboardData["executive"];
  readonly reportYear: string;
  readonly row: CompletionRow;
}): React.ReactElement => {
  if (row.total <= 0) {
    return (
      <EmptyChart
        chartNumber={chartNumber}
        subtitle="Chưa có hạng mục để tính tiến độ tổng."
        title={`Tiến độ BDTT ${reportYear} · Tổ TB ĐL&ĐK`}
      />
    );
  }
  const option: EChartsOption = {
    animationDuration: 500,
    aria: { enabled: true },
    color: [doneFill, "var(--chart-remaining-soft)"],
    legend: {
      bottom: 0,
      icon: "square",
      itemHeight: 12,
      itemWidth: 12,
      textStyle: chartTextStyle
    },
    series: [
      {
        avoidLabelOverlap: true,
        center: ["50%", "45%"],
        data: [
          { name: "Đã thực hiện", value: row.done },
          { name: "Chưa thực hiện", value: row.remaining }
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
    tooltip: excelTooltip("WO quy đổi")
  };
  return (
    <ChartShell
      chartNumber={chartNumber}
      title={`Tiến độ BDTT ${reportYear} · Tổ TB ĐL&ĐK`}
    >
      <div className="grid content-center gap-5 pt-3 sm:grid-cols-[minmax(17rem,1fr)_minmax(18rem,1fr)] sm:items-center">
        <div className="relative mx-auto w-full max-w-[390px]">
          <ExcelLikeChart
            ariaLabel={`Hoàn thành danh nghĩa ${formatPercent(row.percent)} trên ${executive.totalTasks} WO`}
            className="min-h-[320px]"
            height={320}
            option={option}
          />
          <div className="pointer-events-none absolute inset-x-0 top-[45%] flex -translate-y-1/2 flex-col items-center justify-center px-2 text-center">
            <p className="text-4xl font-semibold tabular-nums text-[var(--primary-strong)] sm:text-5xl">{formatPercent(row.percent)}</p>
            <p className="mt-1 text-center text-sm font-semibold leading-tight text-[var(--text-muted)] sm:text-base">Hoàn thành</p>
          </div>
        </div>
        <div className="min-w-0">
          <ExecutiveInsight executive={executive} overall={row} />
        </div>
      </div>
    </ChartShell>
  );
};

const OwnerUnitProgressChart = ({
  chartNumber,
  data
}: {
  readonly chartNumber: number;
  readonly data: readonly CompletionRow[];
}): React.ReactElement => {
  const rows = data.filter((row) => row.total > 0);
  if (rows.length === 0) {
    return (
      <EmptyChart
        chartNumber={chartNumber}
        subtitle="Chưa có dữ liệu Đơn vị chủ quản để tổng hợp."
        title="Tiến độ theo Đơn vị chủ quản"
      />
    );
  }

  const option: EChartsOption = {
    animationDuration: 450,
    aria: { enabled: true },
    grid: { bottom: 34, containLabel: true, left: 10, right: 56, top: 44 },
    legend: {
      icon: "square",
      itemHeight: 12,
      itemWidth: 12,
      left: 0,
      textStyle: chartTextStyle,
      top: 0
    },
    series: [
      {
        barMaxWidth: 26,
        data: rows.map((row) => clampPercent(row.percent)),
        itemStyle: { borderRadius: [4, 0, 0, 4], color: doneFill },
        label: {
          color: doneText,
          formatter: (params) => Number(params.value) >= 12 ? formatPercent(Number(params.value)) : "",
          fontFamily: "var(--font-sans)",
          fontSize: 13,
          fontWeight: 700,
          position: "insideRight",
          show: true
        },
        name: "Đã thực hiện",
        stack: "total",
        type: "bar"
      },
      {
        barMaxWidth: 26,
        data: rows.map((row) => 100 - clampPercent(row.percent)),
        itemStyle: { borderRadius: [0, 4, 4, 0], color: "var(--chart-remaining-strong)" },
        label: {
          color: "var(--foreground)",
          formatter: (params) => {
            const row = rows[params.dataIndex];
            return row && row.percent < 12 ? formatPercent(row.percent) : "";
          },
          fontFamily: "var(--font-sans)",
          fontSize: 13,
          fontWeight: 700,
          position: "right",
          show: true
        },
        name: "Còn lại",
        stack: "total",
        type: "bar"
      }
    ],
    tooltip: { ...excelTooltip("%"), trigger: "axis" },
    xAxis: percentAxis,
    yAxis: {
      ...categoryAxis(rows.map((row) => normalizeChartLabel(row.name))),
      axisLabel: {
        ...chartTextStyle,
        color: "var(--foreground)",
        formatter: (value: string) => wrapChartLabel(value, 24),
        lineHeight: 16
      }
    }
  };

  return (
    <ChartShell
      chartNumber={chartNumber}
      title="Tiến độ theo Đơn vị chủ quản"
    >
      <MobileProgressBars
        ariaLabel="Tiến độ theo Đơn vị chủ quản"
        rows={rows.map((row) => ({
          key: row.name,
          label: normalizeChartLabel(row.name),
          note: `${formatNumber(row.done)}/${formatNumber(row.total)} WO quy đổi`,
          percent: row.percent
        }))}
      />
      <ExcelLikeChart
        ariaLabel="Biểu đồ thanh ngang tiến độ theo Đơn vị chủ quản"
        className="mt-4 hidden lg:block"
        height={Math.max(290, rows.length * 42 + 82)}
        option={option}
      />
    </ChartShell>
  );
};

const SubgroupProgressChart = ({
  chartNumber,
  groups
}: {
  readonly chartNumber: number;
  readonly groups: readonly CompletionBreakdownGroup[];
}): React.ReactElement => {
  const [selectedKey, setSelectedKey] = useState<PnGroupKey>(pnGroupDefinitions[0].key);
  const selectedDefinition = pnGroupDefinitions.find((group) => group.key === selectedKey)
    ?? pnGroupDefinitions[0];
  const selectedGroup = groups.find((group) => group.name === selectedDefinition.name);
  const rows = selectedGroup?.rows.filter((row) => row.total > 0) ?? [];
  const rowLabels = rows.map((row) => selectedGroup?.rowLabels?.[row.name] ?? row.name);
  const option: EChartsOption = {
    animationDuration: 450,
    aria: { enabled: true },
    grid: { bottom: 32, containLabel: true, left: 10, right: 150, top: 44 },
    legend: {
      icon: "square",
      itemHeight: 12,
      itemWidth: 12,
      left: 0,
      textStyle: chartTextStyle,
      top: 0
    },
    series: [
      {
        barMaxWidth: 26,
        data: rows.map((row) => clampPercent(row.percent)),
        itemStyle: { borderRadius: [4, 0, 0, 4], color: doneFill },
        label: {
          color: "var(--foreground)",
          formatter: (params) => {
            const row = rows[params.dataIndex];
            return row
              ? `${formatPercent(row.percent)} · ${formatNumber(row.done)}/${formatNumber(row.total)} WO`
              : formatPercent(Number(params.value));
          },
          fontFamily: "var(--font-sans)",
          fontSize: 13,
          fontWeight: 700,
          position: "right",
          show: true
        },
        name: "Đã thực hiện",
        stack: "progress",
        type: "bar"
      },
      {
        barMaxWidth: 26,
        data: rows.map((row) => 100 - clampPercent(row.percent)),
        itemStyle: { borderRadius: [0, 4, 4, 0], color: "var(--chart-remaining-strong)" },
        label: { show: false },
        name: "Còn lại",
        stack: "progress",
        type: "bar"
      }
    ],
    tooltip: { ...excelTooltip("%"), trigger: "axis" },
    xAxis: percentAxis,
    yAxis: {
      ...categoryAxis(rowLabels),
      axisLabel: {
        ...chartTextStyle,
        color: "var(--foreground)",
        formatter: formatSubgroupAxisLabel,
        lineHeight: 18
      },
      inverse: true
    }
  };

  return (
    <ChartShell
      chartNumber={chartNumber}
      subtitle="Chọn Nhóm để xem từng PN."
      title="Tiến độ theo Phân nhóm (PN)"
    >
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Chọn Nhóm để xem tiến độ Phân nhóm">
        {pnGroupDefinitions.map((group) => {
          const active = group.key === selectedDefinition.key;
          return (
            <button
              aria-pressed={active}
              className={cn(
                "inline-flex min-h-11 flex-[1_1_calc(50%-0.5rem)] items-center justify-center rounded-[var(--radius-field)] border px-2.5 py-1.5 text-center text-xs font-semibold leading-4 transition-colors [overflow-wrap:anywhere] sm:flex-none sm:px-3 sm:text-sm sm:leading-5",
                active
                  ? "border-[var(--primary-strong)] bg-[var(--primary-strong)] text-[var(--on-success)]"
                  : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
              )}
              key={group.key}
              onClick={() => setSelectedKey(group.key)}
              type="button"
            >
              {group.name}
            </button>
          );
        })}
      </div>
      {rows.length > 0 ? (
        <>
          <MobileProgressBars
            ariaLabel={`Tiến độ các PN thuộc ${selectedDefinition.name}`}
            rows={rows.map((row, index) => ({
              key: row.name,
              label: normalizeChartLabel(rowLabels[index] ?? row.name),
              note: `${formatNumber(row.done)}/${formatNumber(row.total)} WO quy đổi`,
              percent: row.percent
            }))}
          />
          <ExcelLikeChart
            ariaLabel={`Biểu đồ thanh tiến độ các PN thuộc ${selectedDefinition.name}`}
            className="mt-3 hidden lg:block"
            height={Math.max(260, rows.length * 44 + 88)}
            option={option}
          />
        </>
      ) : (
        <div className="mt-4 flex min-h-52 items-center justify-center rounded-[var(--radius-card)] border border-dashed border-[var(--line)] bg-[var(--surface-muted)] p-4 text-center text-sm font-medium text-[var(--text-muted)]">
          Chưa có dữ liệu PN thuộc Nhóm {selectedDefinition.name}.
        </div>
      )}
    </ChartShell>
  );
};

const LeadStatusColumns = ({
  chartNumber,
  data
}: {
  readonly chartNumber: number;
  readonly data: readonly LeadStatusRow[];
}): React.ReactElement => {
  const rows = data.filter((row) => row.total > 0);
  if (rows.length === 0) {
    return (
      <EmptyChart
        chartNumber={chartNumber}
        subtitle="Chưa có hạng mục được phân vào bốn Nhóm phụ trách."
        title="Thống kê trạng thái theo bốn Nhóm"
      />
    );
  }

  const statusSeries = [
    { color: statusColors.completed, key: "completed" as const, label: "Hoàn thành", text: doneText },
    { color: statusColors.inProgress, key: "inProgress" as const, label: "Đang làm", text: "var(--on-info)" },
    { color: statusColors.notStarted, key: "notStarted" as const, label: "Chưa làm", text: "var(--on-warning)" }
  ];
  const option: EChartsOption = {
    animationDuration: 450,
    aria: { enabled: true },
    grid: { bottom: 74, containLabel: true, left: 38, right: 16, top: 56 },
    legend: {
      icon: "square",
      itemGap: 16,
      itemHeight: 12,
      itemWidth: 12,
      textStyle: chartTextStyle,
      top: 0
    },
    series: statusSeries.map((status) => ({
      barMaxWidth: 64,
      data: rows.map((row) => row.total > 0
        ? roundPercentToOneDecimal((row[status.key] / row.total) * 100)
        : 0),
      itemStyle: { color: status.color },
      label: {
        color: status.text,
        formatter: (params) => Number(params.value) >= 8 ? formatPercent(Number(params.value)) : "",
        fontFamily: "var(--font-sans)",
        fontSize: 13,
        fontWeight: 700,
        position: "inside",
        show: true
      },
      name: status.label,
      stack: "status",
      type: "bar"
    })),
    tooltip: { ...excelTooltip("%"), trigger: "axis" },
    xAxis: leadCategoryAxis(rows.map((row) => normalizeChartLabel(row.name))),
    yAxis: percentAxis
  };

  return (
    <ChartShell
      chartNumber={chartNumber}
      title="Thống kê trạng thái theo bốn Nhóm"
    >
      <MobileStatusBars rows={rows} />
      <ExcelLikeChart
        ariaLabel="Biểu đồ cột chồng 100% trạng thái theo bốn Nhóm"
        className="mt-4 hidden lg:block"
        height={350}
        option={option}
      />
    </ChartShell>
  );
};

const UnitSectionLeadChart = ({
  chartNumber,
  leadNames,
  sectionRows,
  unitRows
}: {
  readonly chartNumber: number;
  readonly leadNames: readonly string[];
  readonly sectionRows: readonly UnitSectionLeadRow[];
  readonly unitRows: readonly UnitLeadRow[];
}): React.ReactElement => {
  const unitNames = unitRows
    .filter((row) => leadNames.some((lead) => (row.totals[lead] ?? 0) > 0))
    .map((row) => row.name);
  const [requestedUnit, setRequestedUnit] = useState(unitNames[0] ?? "");
  const [requestedSection, setRequestedSection] = useState("");
  const selectedUnit = unitNames.includes(requestedUnit) ? requestedUnit : (unitNames[0] ?? "");
  const sectionNames = sectionRows
    .filter((row) => row.unit === selectedUnit)
    .map((row) => row.section)
    .filter((value, index, values) => values.indexOf(value) === index)
    .sort((left, right) => left.localeCompare(right, "vi"));
  const selectedSection = sectionNames.includes(requestedSection) ? requestedSection : "";
  const selectedRow = selectedSection
    ? sectionRows.find((row) => row.unit === selectedUnit && row.section === selectedSection)
    : unitRows.find((row) => row.name === selectedUnit);
  const hasData = Boolean(selectedRow && leadNames.some((lead) => (selectedRow.totals[lead] ?? 0) > 0));

  if (unitNames.length === 0) {
    return (
      <EmptyChart
        chartNumber={chartNumber}
        subtitle="Chưa có phân công đồng thời theo Đơn vị và Nhóm trưởng."
        title="Tiến độ theo Đơn vị và Section"
      />
    );
  }

  const visibleLeads = selectedRow
    ? leadNames.filter((lead) => (selectedRow.totals[lead] ?? 0) > 0)
    : [];
  const option: EChartsOption = {
    animationDuration: 450,
    aria: { enabled: true },
    grid: { bottom: 78, containLabel: true, left: 42, right: 16, top: 24 },
    series: [
      {
        barMaxWidth: 74,
        data: visibleLeads.map((lead) => clampPercent(selectedRow?.values[lead] ?? 0)),
        itemStyle: {
          borderRadius: [5, 5, 0, 0],
          color: doneFill
        },
        label: {
          color: "var(--foreground)",
          formatter: (params) => formatPercent(Number(params.value)),
          fontFamily: "var(--font-sans)",
          fontSize: 14,
          fontWeight: 700,
          position: "top",
          show: true
        },
        name: "%Complete trung bình",
        type: "bar"
      }
    ],
    tooltip: excelTooltip("%"),
    xAxis: leadCategoryAxis(visibleLeads.map(normalizeChartLabel)),
    yAxis: percentAxis
  };

  return (
    <ChartShell
      chartNumber={chartNumber}
      title="Tiến độ theo Đơn vị và Section"
    >
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
          Đơn vị
          <select
            className="min-h-11 min-w-0 rounded-[var(--radius-field)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--foreground)]"
            onChange={(event) => {
              setRequestedUnit(event.target.value);
              setRequestedSection("");
            }}
            value={selectedUnit}
          >
            {unitNames.map((unit) => (
              <option key={unit} value={unit}>{normalizeChartLabel(unit)}</option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
          Section
          <select
            className="min-h-11 min-w-0 rounded-[var(--radius-field)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--foreground)] disabled:opacity-60"
            disabled={sectionNames.length === 0}
            onChange={(event) => setRequestedSection(event.target.value)}
            value={selectedSection}
          >
            <option value="">Tất cả Section</option>
            {sectionNames.map((section) => (
              <option key={section} value={section}>{normalizeChartLabel(section)}</option>
            ))}
          </select>
        </label>
      </div>
      {hasData && selectedRow ? (
        <>
          <MobileProgressBars
            ariaLabel={`Tiến độ ${normalizeChartLabel(selectedUnit)} ${selectedSection || "tất cả Section"}`}
            rows={visibleLeads.map((lead) => ({
              key: lead,
              label: normalizeChartLabel(lead),
              note: `${formatNumber(selectedRow.totals[lead] ?? 0)} WO`,
              percent: selectedRow.values[lead] ?? 0
            }))}
          />
          <ExcelLikeChart
            ariaLabel={`Biểu đồ cột tiến độ ${normalizeChartLabel(selectedUnit)} ${selectedSection || "tất cả Section"}`}
            className="mt-4 hidden lg:block"
            height={330}
            option={option}
          />
        </>
      ) : (
        <div className="mt-4 flex min-h-48 items-center justify-center rounded-[var(--radius-card)] border border-dashed border-[var(--line)] bg-[var(--surface-muted)] p-4 text-center text-sm font-medium text-[var(--text-muted)]">
          Không có WO phù hợp với Đơn vị và Section đã chọn.
        </div>
      )}
    </ChartShell>
  );
};

const OperationalGroupChart = ({
  chartNumber,
  group
}: {
  readonly chartNumber: number;
  readonly group: ResourceGroupDashboard;
}): React.ReactElement => {
  const rows = group.rows.filter((row) => row.total > 0);
  if (rows.length === 0) {
    return (
      <EmptyChart
        chartNumber={chartNumber}
        subtitle="Chưa có hạng mục thuộc nhóm chuyên môn này trong dữ liệu hiện tại."
        title={group.title}
      />
    );
  }
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  const done = rows.reduce((sum, row) => sum + row.done, 0);
  const option: EChartsOption = {
    animationDuration: 450,
    aria: { enabled: true },
    grid: { bottom: rows.length > 5 ? 106 : 76, containLabel: true, left: 42, right: 16, top: 50 },
    legend: {
      icon: "square",
      itemHeight: 12,
      itemWidth: 12,
      textStyle: chartTextStyle,
      top: 0
    },
    series: [
      {
        barMaxWidth: 54,
        data: rows.map((row) => clampPercent(row.percent)),
        itemStyle: { color: doneFill },
        label: {
          color: doneText,
          formatter: (params) => Number(params.value) >= 10 ? formatPercent(Number(params.value)) : "",
          fontFamily: "var(--font-sans)",
          fontSize: 13,
          fontWeight: 700,
          position: "inside",
          show: true
        },
        name: "Đã thực hiện",
        stack: "progress",
        type: "bar"
      },
      {
        barMaxWidth: 54,
        data: rows.map((row) => 100 - clampPercent(row.percent)),
        itemStyle: { color: "var(--chart-remaining-strong)" },
        name: "Còn lại",
        stack: "progress",
        type: "bar"
      }
    ],
    tooltip: { ...excelTooltip("%"), trigger: "axis" },
    xAxis: categoryAxis(
      rows.map((row) => normalizeChartLabel(row.name)),
      rows.length > 5 ? 35 : 0
    ),
    yAxis: percentAxis
  };

  return (
    <ChartShell
      chartNumber={chartNumber}
      subtitle={`${formatNumber(total)} WO · ${formatNumber(done)} đã thực hiện`}
      title={group.title}
    >
      <MobileProgressBars
        ariaLabel={`Tiến độ ${group.title}`}
        rows={rows.map((row) => ({
          key: row.name,
          label: normalizeChartLabel(row.name),
          note: `${formatNumber(row.done)}/${formatNumber(row.total)} WO quy đổi`,
          percent: row.percent
        }))}
      />
      <ExcelLikeChart
        ariaLabel={`Biểu đồ cột chồng 100% ${group.title}`}
        className="mt-4 hidden lg:block"
        height={rows.length > 5 ? 380 : 330}
        option={option}
      />
    </ChartShell>
  );
};

const ValveMilestoneChart = ({
  chartNumber,
  rows
}: {
  readonly chartNumber: number;
  readonly rows: readonly MilestoneProgressRow[];
}): React.ReactElement => {
  const total = rows[0]?.total ?? 0;
  if (total <= 0) {
    return (
      <EmptyChart
        chartNumber={chartNumber}
        subtitle="Chưa có hạng mục của Hữu Văn Cưng để lập pipeline BDSC van."
        title="Phân nhóm BDSC cùng Cơ khí và giám sát Van"
      />
    );
  }

  const option: EChartsOption = {
    animationDuration: 450,
    aria: { enabled: true },
    grid: { bottom: 32, containLabel: true, left: 10, right: 88, top: 20 },
    series: [
      {
        backgroundStyle: { color: "var(--chart-remaining-soft)" },
        barMaxWidth: 30,
        data: rows.map((row) => clampPercent(row.percent)),
        itemStyle: { borderRadius: 4, color: doneFill },
        label: {
          color: "var(--foreground)",
          formatter: (params) => {
            const row = rows[params.dataIndex];
            return row
              ? `${formatPercent(row.percent)} · ${row.count}/${row.total} WO`
              : formatPercent(Number(params.value));
          },
          fontFamily: "var(--font-sans)",
          fontSize: 13,
          fontWeight: 700,
          position: "right",
          show: true
        },
        name: "WO đạt mốc",
        showBackground: true,
        type: "bar"
      }
    ],
    tooltip: excelTooltip("%"),
    xAxis: percentAxis,
    yAxis: {
      ...categoryAxis(rows.map((row, index) => `${index + 1}. ${row.label}`)),
      axisLabel: {
        ...chartTextStyle,
        color: "var(--foreground)",
        formatter: (value: string) => wrapChartLabel(value, 27),
        lineHeight: 16
      },
      inverse: true
    }
  };

  return (
    <ChartShell
      chartNumber={chartNumber}
      subtitle="Các mốc được tính lũy kế."
      title="Phân nhóm BDSC cùng Cơ khí và giám sát Van"
    >
      <MobileProgressBars
        ariaLabel="Tiến độ các mốc BDSC van"
        rows={rows.map((row, index) => ({
          key: `${row.threshold}-${row.label}`,
          label: `${index + 1}. ${row.label}`,
          note: `${row.count}/${row.total} WO đạt mốc`,
          percent: row.percent
        }))}
        showLegend={false}
      />
      <ExcelLikeChart
        ariaLabel="Biểu đồ thanh pipeline lũy kế BDSC van"
        className="mt-4 hidden lg:block"
        height={340}
        option={option}
      />
    </ChartShell>
  );
};

const PlanActualProgressChart = ({
  chartNumber,
  groups
}: {
  readonly chartNumber: number;
  readonly groups: readonly PlanActualProgressGroup[];
}): React.ReactElement => {
  const [selectedKey, setSelectedKey] = useState<PlanActualScopeKey>("all");
  const selectedGroup = groups.find((group) => group.key === selectedKey) ?? groups[0];

  if (!selectedGroup || selectedGroup.rows.length === 0) {
    return (
      <EmptyChart
        chartNumber={chartNumber}
        subtitle="Chưa có ngày Start/Finish hợp lệ để lập tiến độ kế hoạch."
        title="Kế hoạch và thực tế tiến độ"
      />
    );
  }

  const rows = selectedGroup.rows;
  const planRange = `${formatReportCutoffDate(rows[0]?.date ?? "")}–${formatReportCutoffDate(rows.at(-1)?.date ?? "")}`;
  const option: EChartsOption = {
    animationDuration: 450,
    aria: { enabled: true },
    grid: { bottom: 62, containLabel: true, left: 14, right: 18, top: 66 },
    legend: {
      icon: "square",
      itemHeight: 12,
      itemWidth: 12,
      left: "center",
      textStyle: chartTextStyle,
      top: 0
    },
    series: [
      {
        barMaxWidth: 22,
        data: rows.map((row) => row.plannedPercent),
        itemStyle: { borderRadius: [3, 3, 0, 0], color: "var(--chart-done-strong)" },
        label: {
          color: "var(--foreground)",
          formatter: (params) => formatPercent(Number(params.value)),
          fontFamily: "var(--font-sans)",
          fontSize: 10,
          position: "top",
          show: true
        },
        name: "Kế hoạch",
        type: "bar"
      },
      {
        barMaxWidth: 22,
        data: rows.map((row) => row.actualPercent),
        itemStyle: { borderRadius: [3, 3, 0, 0], color: "var(--chart-warning)" },
        label: {
          color: "var(--foreground)",
          formatter: (params) => {
            const row = rows[params.dataIndex];
            return row?.actualPercent === null ? "" : formatPercent(Number(params.value));
          },
          fontFamily: "var(--font-sans)",
          fontSize: 10,
          position: "top",
          show: true
        },
        name: "Thực tế",
        type: "bar"
      }
    ],
    tooltip: { ...excelTooltip("%"), trigger: "axis" },
    xAxis: {
      ...categoryAxis(rows.map((row) => formatChartDate(row.date)), 45),
      axisLabel: {
        ...categoryAxis(rows.map((row) => formatChartDate(row.date)), 45).axisLabel,
        fontSize: 11,
        formatter: (value: string) => value,
        lineHeight: 14
      }
    },
    yAxis: percentAxis
  };
  const mobileChartWidth = Math.min(6400, Math.max(720, rows.length * 62));

  return (
    <ChartShell
      chartNumber={chartNumber}
      subtitle={`Kế hoạch ${planRange} · ${formatNumber(selectedGroup.total)} WO`}
      title="Kế hoạch và thực tế tiến độ"
    >
      <div
        aria-label="Chọn phạm vi cho biểu đồ kế hoạch và thực tế"
        className="mt-4 flex min-w-0 flex-wrap gap-2"
        role="group"
      >
        {groups.map((group) => {
          const active = group.key === selectedGroup.key;
          return (
            <button
              aria-pressed={active}
              className={cn(
                "focus-ring pressable inline-flex min-h-11 flex-[1_1_calc(50%-0.5rem)] items-center justify-center rounded-[var(--radius-field)] border px-3 py-2 text-center text-xs font-semibold leading-4 transition-colors [overflow-wrap:anywhere] sm:flex-none sm:text-sm sm:leading-5",
                active
                  ? "border-[var(--primary-strong)] bg-[var(--primary-strong)] text-[var(--on-success)]"
                  : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
              )}
              key={group.key}
              onClick={() => setSelectedKey(group.key)}
              type="button"
            >
              {group.label}
            </button>
          );
        })}
      </div>
      <div className="mt-3 min-w-0 overflow-x-auto pb-2 lg:hidden">
        <div style={{ width: mobileChartWidth }}>
          <ExcelLikeChart
            ariaLabel={`Kế hoạch và thực tế tiến độ ${selectedGroup.label}`}
            height={350}
            option={option}
          />
        </div>
      </div>
      <ExcelLikeChart
        ariaLabel={`Kế hoạch và thực tế tiến độ ${selectedGroup.label}`}
        className="mt-3 hidden lg:block"
        height={390}
        option={option}
      />
    </ChartShell>
  );
};

const ScopeChangesByGroupChart = ({
  chartNumber,
  rows
}: {
  readonly chartNumber: number;
  readonly rows: readonly ScopeChangeByGroupRow[];
}): React.ReactElement => {
  const totalAdHoc = rows.reduce((sum, row) => sum + row.adHocWorkOrders, 0);
  const totalCancelled = rows.reduce((sum, row) => sum + row.cancelledWorkOrders, 0);

  if (totalAdHoc === 0 && totalCancelled === 0) {
    return (
      <EmptyChart
        chartNumber={chartNumber}
        subtitle="Chưa có WO phát sinh hoặc Cancel trong dữ liệu hiện tại."
        title="WO phát sinh và Cancel theo từng Nhóm"
      />
    );
  }

  const option: EChartsOption = {
    animationDuration: 450,
    aria: { enabled: true },
    grid: { bottom: 62, containLabel: true, left: 18, right: 18, top: 66 },
    legend: {
      icon: "square",
      itemGap: 18,
      itemHeight: 12,
      itemWidth: 12,
      left: "center",
      textStyle: chartTextStyle,
      top: 0
    },
    series: [
      {
        barMaxWidth: 44,
        data: rows.map((row) => row.adHocWorkOrders),
        itemStyle: { borderRadius: [3, 3, 0, 0], color: "var(--chart-info)" },
        label: {
          color: "var(--foreground)",
          formatter: (params) => formatNumber(Number(params.value)),
          fontFamily: "var(--font-sans)",
          fontSize: 12,
          fontWeight: 700,
          position: "top",
          show: true
        },
        name: "WO phát sinh",
        type: "bar"
      },
      {
        barMaxWidth: 44,
        data: rows.map((row) => row.cancelledWorkOrders),
        itemStyle: { borderRadius: [3, 3, 0, 0], color: "var(--chart-danger)" },
        label: {
          color: "var(--foreground)",
          formatter: (params) => formatNumber(Number(params.value)),
          fontFamily: "var(--font-sans)",
          fontSize: 12,
          fontWeight: 700,
          position: "top",
          show: true
        },
        name: "WO Cancel",
        type: "bar"
      }
    ],
    tooltip: { ...excelTooltip("WO"), trigger: "axis" },
    xAxis: categoryAxis(rows.map((row) => row.label)),
    yAxis: {
      axisLabel: { ...chartTextStyle, color: "var(--text-muted)" },
      axisLine: { lineStyle: { color: "var(--chart-grid)" } },
      axisTick: { show: false },
      min: 0,
      minInterval: 1,
      splitLine: { lineStyle: { color: "var(--chart-grid)", type: "solid" } },
      type: "value"
    }
  };

  return (
    <ChartShell
      chartNumber={chartNumber}
      subtitle={`${formatNumber(totalAdHoc)} WO phát sinh · ${formatNumber(totalCancelled)} WO Cancel`}
      title="WO phát sinh và Cancel theo từng Nhóm"
    >
      <ExcelLikeChart
        ariaLabel="Biểu đồ số WO phát sinh và Cancel theo từng Nhóm"
        className="mt-4"
        height={360}
        option={option}
      />
    </ChartShell>
  );
};

const EmptyChart = ({
  chartNumber,
  subtitle,
  title
}: {
  readonly chartNumber?: number;
  readonly subtitle: string;
  readonly title: string;
}): React.ReactElement => (
  <ChartShell chartNumber={chartNumber} subtitle={subtitle} title={title}>
    <div className="mt-3 flex min-h-40 flex-1 items-center justify-center rounded-[var(--radius-card)] border border-dashed border-[var(--line)] bg-[var(--surface-muted)] p-4 text-center text-sm font-medium text-[var(--text-muted)] lg:mt-4 lg:min-h-[260px]">
      Không có dữ liệu đủ ý nghĩa để hiển thị chart.
    </div>
  </ChartShell>
);

const formatNumber = (value: number): string => {
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(value);
};

const clampPercent = (value: number): number => {
  return Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
};

const formatSubgroupAxisLabel = (value: string): string => {
  const [subgroup, leaderName] = normalizeChartLabel(value).split(" · ", 2);
  return leaderName ? `${subgroup}\n${wrapChartLabel(leaderName, 24)}` : subgroup;
};
