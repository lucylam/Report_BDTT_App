"use client";

import { useMemo, useState } from "react";
import {
  Badge,
  CompactMetricStrip,
  Icon,
  Input,
  Select,
  Widget,
  WidgetHeader
} from "@/components/ui";
import { formatViDate, getAvailableReportDates, getPlanReportDates } from "@/lib/date";
import { canReportBdttTask } from "@/lib/permissions";
import { formatPercent, getTaskPercent, roundPercentToOneDecimal } from "@/lib/progress";
import { getProgressForTask, getProgressForUserDate } from "@/lib/progressIndex";
import { formatSubgroupLabel, getOrgTaskSubgroup } from "@/lib/organization";
import {
  getReportablePersonnel,
  getTaskReporterId,
  hasSubmittedReportForDate,
  isReportablePersonnel
} from "@/lib/reportingPersonnel";
import type {
  AppData,
  Profile,
  ProgressPercent,
  ProgressRecord,
  Task
} from "@/types/domain";

interface WorkerDayStatus {
  readonly date: string;
  readonly submitted: boolean;
  readonly updatedTasks: number;
  readonly percent: number;
}

interface WorkerTaskStatus {
  readonly task: Task;
  readonly percent: ProgressPercent;
  readonly latestRecord: ProgressRecord | null;
}

interface WorkerRow {
  readonly profile: Profile;
  readonly assigned: number;
  readonly done: number;
  readonly cancelled: number;
  readonly percent: number;
  readonly submitted: boolean;
  readonly submittedDays: number;
  readonly totalDays: number;
  readonly updatedTasks: number;
  readonly dayStatuses: readonly WorkerDayStatus[];
  readonly taskStatuses: readonly WorkerTaskStatus[];
  readonly reportingRequired: boolean;
  readonly reportingSubmitted: boolean;
}

type SubmittedFilter = "all" | "submitted" | "missing";
type DateFilter = "all-days" | string;
type DetailTab = "summary" | "days" | "tasks";

const getProfileOrgLabel = (
  profile: Profile,
  profiles: readonly Profile[]
): string => {
  const subgroup = getOrgTaskSubgroup(profile.username, profile.subgroup);
  const subgroupText = subgroup
    ? formatSubgroupLabel(profile.orgGroup, subgroup, profiles)
    : "Chưa phân nhóm";
  return profile.orgGroup ? `${profile.orgGroup} · ${subgroupText}` : subgroupText;
};

const detailTabs: readonly {
  readonly key: DetailTab;
  readonly label: string;
  readonly icon: "chart" | "calendar" | "workorder";
}[] = [
  { key: "summary", label: "Tổng quan", icon: "chart" },
  { key: "days", label: "Lịch báo cáo", icon: "calendar" },
  { key: "tasks", label: "Hạng mục giao", icon: "workorder" }
];

const getTaskPercentForFilter = (
  progress: readonly ProgressRecord[],
  taskId: string,
  dateFilter: DateFilter,
  reportDates: readonly string[]
): ProgressPercent => {
  if (dateFilter !== "all-days") {
    return getTaskPercent(progress, taskId, dateFilter);
  }
  return reportDates.reduce<ProgressPercent>((max, date) => {
    const percent = getTaskPercent(progress, taskId, date);
    return percent > max ? percent : max;
  }, 0);
};

const getLatestTaskRecord = (
  progress: readonly ProgressRecord[],
  taskId: string,
  dateFilter: DateFilter,
  reportDates: readonly string[]
): ProgressRecord | null => {
  const records = getProgressForTask(progress, taskId)
    .filter((record) => {
      return dateFilter === "all-days"
        ? reportDates.includes(record.reportDate)
        : record.reportDate === dateFilter;
    })
    .sort((left, right) => right.reportDate.localeCompare(left.reportDate));
  return records[0] ?? null;
};

const createDayStatuses = (
  data: AppData,
  profile: Profile,
  activeTasks: readonly Task[],
  reportDates: readonly string[]
): WorkerDayStatus[] => {
  const activeTaskIds = new Set(activeTasks.map((task) => task.id));
  return reportDates.map((date) => {
    const records = getProgressForUserDate(data.progress, profile.id, date).filter(
      (record) => activeTaskIds.has(record.taskId)
    );
    const percentSum = activeTasks.reduce<number>(
      (sum, task) => sum + getTaskPercent(data.progress, task.id, date),
      0
    );
    return {
      date,
      submitted: hasSubmittedReportForDate({
        activeTasks,
        progress: data.progress,
        profileId: profile.id,
        reportDate: date
      }),
      updatedTasks: new Set(records.map((record) => record.taskId)).size,
      percent:
        activeTasks.length === 0
          ? 100
          : roundPercentToOneDecimal(percentSum / activeTasks.length)
    };
  });
};

const buildRows = (
  data: AppData,
  dateFilter: DateFilter,
  reportDates: readonly string[],
  scope: "participant" | "reporter"
): WorkerRow[] => {
  const profiles = scope === "reporter"
    ? getReportablePersonnel(data.profiles, data.tasks)
    : data.profiles.filter(
        (profile) =>
          isReportablePersonnel(profile) &&
          data.tasks.some(
            (task) =>
              !task.isCancelled && canReportBdttTask(profile, task, data.profiles)
          )
      );

  return profiles
    .map((profile) => {
      const tasks = data.tasks.filter((task) =>
        scope === "reporter"
          ? getTaskReporterId(task) === profile.id
          : canReportBdttTask(profile, task, data.profiles)
      );
      const activeTasks = tasks.filter((task) => !task.isCancelled);
      const cancelled = tasks.length - activeTasks.length;
      const dayStatuses = createDayStatuses(data, profile, activeTasks, reportDates);
      const submittedDays = dayStatuses.filter((day) => day.submitted).length;
      const taskStatuses = activeTasks.map((task) => ({
        task,
        percent: getTaskPercentForFilter(data.progress, task.id, dateFilter, reportDates),
        latestRecord: getLatestTaskRecord(data.progress, task.id, dateFilter, reportDates)
      }));
      const done = taskStatuses.filter((item) => item.percent === 100).length;
      const updatedTasks = taskStatuses.filter((item) => item.latestRecord).length;
      const percentSum = taskStatuses.reduce<number>(
        (sum, item) => sum + item.percent,
        0
      );
      const submitted =
        dateFilter === "all-days"
          ? submittedDays === reportDates.length
          : dayStatuses.some((day) => day.date === dateFilter && day.submitted);

      return {
        profile,
        assigned: activeTasks.length,
        done,
        cancelled,
        percent:
          activeTasks.length === 0
            ? 100
            : roundPercentToOneDecimal(percentSum / activeTasks.length),
        submitted,
        submittedDays,
        totalDays: reportDates.length,
        updatedTasks,
        dayStatuses,
        reportingRequired: scope === "reporter",
        reportingSubmitted: submitted,
        taskStatuses: taskStatuses.sort((left, right) => {
          if (right.percent !== left.percent) return right.percent - left.percent;
          return left.task.tagname.localeCompare(right.task.tagname);
        })
      };
    });
};

const getDateLabel = (dateFilter: DateFilter): string => {
  return dateFilter === "all-days" ? "Tổng các ngày" : formatViDate(dateFilter);
};

const getSubmissionTone = (row: WorkerRow): "success" | "warning" | "danger" | "info" => {
  if (!row.reportingRequired) return "info";
  if (row.reportingSubmitted) return "success";
  if (row.submittedDays > 0) return "warning";
  return "danger";
};

const getSubmissionLabel = (row: WorkerRow, compact = false): string => {
  if (!row.reportingRequired) return compact ? "Thực hiện" : "Có quyền báo cáo";
  if (row.reportingSubmitted) return compact ? "Đủ" : "Đã gửi";
  return compact ? "Thiếu" : "Còn thiếu";
};

export const WorkerStatusTable = ({
  data
}: {
  readonly data: AppData;
}): React.ReactElement => {
  const [query, setQuery] = useState<string>("");
  const [status, setStatus] = useState<SubmittedFilter>("all");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all-days");
  const [selectedWorkerId, setSelectedWorkerId] = useState<string | null>(null);
  const [mobileDetailTab, setMobileDetailTab] = useState<DetailTab>("days");
  const reportDates = useMemo(() => {
    const planDates = getPlanReportDates(data.tasks);
    return planDates.length > 0
      ? planDates
      : getAvailableReportDates(data.progress.map((record) => record.reportDate));
  }, [data.progress, data.tasks]);

  const { reportingRows, rows } = useMemo(() => {
    const nextReportingRows = buildRows(data, dateFilter, reportDates, "reporter");
    const reportingByProfileId = new Map(
      nextReportingRows.map((row) => [row.profile.id, row])
    );
    const nextRows = buildRows(data, dateFilter, reportDates, "participant").map(
      (row) => {
        const reportingRow = reportingByProfileId.get(row.profile.id);
        return {
          ...row,
          reportingRequired: Boolean(reportingRow),
          reportingSubmitted: reportingRow?.submitted ?? false
        };
      }
    );
    return { reportingRows: nextReportingRows, rows: nextRows };
  }, [data, dateFilter, reportDates]);
  const matchesQuery = (row: WorkerRow): boolean => {
    const text =
      `${row.profile.fullName} ${row.profile.nhom} ${row.profile.orgGroup} ${row.profile.subgroup} ${row.profile.username}`.toLowerCase();
    return text.includes(query.trim().toLowerCase());
  };
  const filteredRows = rows.filter((row) => {
    const matchesStatus =
      status === "all" ||
      (status === "submitted" && row.reportingRequired && row.reportingSubmitted) ||
      (status === "missing" && row.reportingRequired && !row.reportingSubmitted);
    return matchesQuery(row) && matchesStatus;
  });
  const filteredReportingRows = reportingRows.filter((row) => {
    const matchesStatus =
      status === "all" ||
      (status === "submitted" && row.submitted) ||
      (status === "missing" && !row.submitted);
    return matchesQuery(row) && matchesStatus;
  });
  const selectedRow =
    filteredRows.find((row) => row.profile.id === selectedWorkerId) ??
    filteredRows[0] ??
    null;
  const mobileSelectedRow = selectedWorkerId
    ? filteredRows.find((row) => row.profile.id === selectedWorkerId) ?? null
    : null;
  const submittedCount = filteredReportingRows.filter((row) => row.submitted).length;
  const missingCount = filteredReportingRows.length - submittedCount;
  const averagePercent =
    filteredReportingRows.length === 0
      ? 0
      : roundPercentToOneDecimal(
          filteredReportingRows.reduce<number>((total, row) => total + row.percent, 0) /
            filteredReportingRows.length
        );

  return (
    <section className="grid min-w-0 gap-4">
      <CompactMetricStrip
        ariaLabel="Tổng hợp báo cáo nhân sự"
        className="lg:hidden"
        columns={4}
        items={[
          { icon: "people", key: "personnel", label: "Nhân sự báo cáo", tone: "info", value: filteredReportingRows.length },
          { icon: "check", key: "submitted", label: "Đã gửi", tone: "success", value: submittedCount },
          { icon: "bell", key: "missing", label: "Còn thiếu", shortLabel: "Thiếu", tone: "danger", value: missingCount },
          { icon: "chart", key: "average", label: "Tiến độ trung bình", shortLabel: "TB", tone: "warning", value: formatPercent(averagePercent) }
        ]}
      />

      <section className="hidden grid-cols-2 gap-3 lg:grid xl:grid-cols-4">
        <PersonnelMetric icon="people" label="Nhân sự báo cáo" tone="info" value={filteredReportingRows.length} />
        <PersonnelMetric icon="check" label="Đã gửi" tone="success" value={submittedCount} />
        <PersonnelMetric icon="bell" label="Còn thiếu" tone="danger" value={missingCount} />
        <PersonnelMetric icon="chart" label="Tiến độ TB" tone="warning" value={formatPercent(averagePercent)} />
      </section>

      <Widget className="p-4">
        <WidgetHeader
          icon="people"
          tone="info"
          subtitle={`${filteredRows.length}/${rows.length} nhân sự thực hiện hoặc báo cáo · KPI tính trên ${filteredReportingRows.length} người báo cáo · ${getDateLabel(dateFilter)}`}
          title="Theo dõi báo cáo nhân sự"
        />

        <div className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-[minmax(280px,1.5fr)_minmax(180px,0.7fr)_minmax(180px,0.7fr)]">
          <label className="min-w-0 md:col-span-2 xl:col-span-1">
            <span className="mb-2 block text-xs font-semibold uppercase text-[var(--primary-strong)]">
              Tìm nhân sự
            </span>
            <Input
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tên, nhóm hoặc username"
              type="search"
              value={query}
            />
          </label>

          <label className="min-w-0">
            <span className="mb-2 block text-xs font-semibold uppercase text-[var(--text-soft)]">
              Trạng thái
            </span>
            <Select
              className="text-sm"
              onChange={(event) => setStatus(event.target.value as SubmittedFilter)}
              value={status}
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="submitted">Đã gửi đủ</option>
              <option value="missing">Còn thiếu</option>
            </Select>
          </label>

          <label className="min-w-0">
            <span className="mb-2 block text-xs font-semibold uppercase text-[var(--text-soft)]">
              Ngày báo cáo
            </span>
            <Select
              aria-label="Chọn ngày báo cáo"
              className="text-sm"
              onChange={(event) => setDateFilter(event.target.value as DateFilter)}
              value={dateFilter}
            >
              <option value="all-days">Tổng các ngày</option>
              {reportDates.map((date) => (
                <option key={date} value={date}>
                  {formatViDate(date)}
                </option>
              ))}
            </Select>
          </label>
        </div>
      </Widget>

      <div className="grid min-w-0 items-start gap-4 2xl:grid-cols-[minmax(0,1.5fr)_minmax(340px,0.7fr)]">
        <Widget className="min-w-0 overflow-hidden p-0">
          <div className="grid min-w-0">
            <div className="hidden border-b border-[var(--line)] bg-[var(--surface-muted)] px-4 py-2 text-xs font-medium uppercase text-[var(--text-soft)] lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.75fr)_minmax(0,1.8fr)_minmax(0,1fr)] lg:gap-3">
              <span className="truncate">Nhân sự</span>
              <span className="truncate">Nhóm</span>
              <span className="truncate">Số liệu</span>
              <span className="truncate">Tiến độ / trạng thái</span>
            </div>
            {filteredRows.map((row) => (
              <WorkerStatusRow
                active={selectedRow?.profile.id === row.profile.id}
                key={row.profile.id}
                onSelect={() => {
                  setSelectedWorkerId(row.profile.id);
                  setMobileDetailTab("days");
                }}
                profiles={data.profiles}
                row={row}
              />
            ))}
          </div>
        </Widget>

        <div className="hidden 2xl:block">
          <WorkerDetailPanel profiles={data.profiles} row={selectedRow} />
        </div>
      </div>

      {mobileSelectedRow ? (
        <WorkerMobileDetailSheet
          activeTab={mobileDetailTab}
          onClose={() => setSelectedWorkerId(null)}
          onTabChange={setMobileDetailTab}
          profiles={data.profiles}
          row={mobileSelectedRow}
        />
      ) : null}
    </section>
  );
};

const PersonnelMetric = ({
  icon,
  label,
  suffix = "",
  tone,
  value
}: {
  readonly icon: "bell" | "chart" | "check" | "people";
  readonly label: string;
  readonly suffix?: string;
  readonly tone: "danger" | "info" | "success" | "warning";
  readonly value: number | string;
}): React.ReactElement => (
  <article className={`metric-card min-h-24 rounded-[var(--radius-card)] p-4 ${toneText(tone)}`}>
    <div className="flex min-w-0 items-center gap-2 pr-6">
      <Icon name={icon} />
      <p className="min-w-0 break-words text-xs font-semibold uppercase leading-5 text-current opacity-80">
        {label}
      </p>
    </div>
    <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight">
      {value}
      {suffix}
    </p>
  </article>
);

const WorkerStatusRow = ({
  active,
  onSelect,
  profiles,
  row
}: {
  readonly active: boolean;
  readonly onSelect: () => void;
  readonly profiles: readonly Profile[];
  readonly row: WorkerRow;
}): React.ReactElement => (
  <button
    aria-haspopup="dialog"
    aria-label={`${row.profile.fullName}, ${row.submittedDays}/${row.totalDays} ngày có báo cáo, tiến độ ${formatPercent(row.percent)}, ${getSubmissionLabel(row)}. Bấm để xem chi tiết.`}
    className={`focus-ring pressable flex min-h-14 min-w-0 flex-wrap items-center gap-2 border-x-0 border-t-0 border-b px-3 py-2 text-left lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.75fr)_minmax(0,1.8fr)_minmax(0,1fr)] lg:gap-3 lg:px-4 lg:py-2.5 ${
      active
        ? "border-l-2 border-b-[var(--line)] border-l-[var(--primary)] bg-[var(--primary-soft)]"
        : "border-b-[var(--line)] bg-[var(--surface)] hover:bg-[var(--line-soft)]"
    }`}
    onClick={onSelect}
    type="button"
  >
    <div className="min-w-0 basis-full lg:block">
      <p className="truncate font-semibold">{row.profile.fullName}</p>
      <p className="mt-1 truncate text-xs text-[var(--text-muted)]">@{row.profile.username}</p>
    </div>

    <div className="hidden min-w-0 lg:block">
      <p className="line-clamp-2 text-sm font-semibold leading-5 text-[var(--foreground)]">
        {getProfileOrgLabel(row.profile, profiles)}
      </p>
      <p className="mt-1 text-xs font-medium text-[var(--text-soft)]">
        {row.submittedDays}/{row.totalDays} ngày có báo cáo
      </p>
    </div>

    <div className="hidden min-w-0 grid-cols-4 gap-0 divide-x divide-[var(--line)] lg:grid">
      <InfoMini label="Hạng mục" value={row.assigned} />
      <InfoMini label="Cập nhật" value={row.updatedTasks} />
      <InfoMini label="Xong" value={row.done} />
      <InfoMini label="Cancel" value={row.cancelled} />
    </div>

    <div className="hidden min-w-0 items-center gap-2 lg:flex">
      <div className="min-w-0 flex-1">
        <ProgressInline percent={row.percent} />
      </div>
      <div className="shrink-0">
        <Badge solid tone={getSubmissionTone(row)}>{getSubmissionLabel(row)}</Badge>
      </div>
    </div>

    <span className="shrink-0 text-xs font-semibold tabular-nums text-[var(--text-muted)] lg:hidden">
      {row.submittedDays}/{row.totalDays}
    </span>
    <span className="shrink-0 text-sm font-semibold tabular-nums text-[var(--foreground)] lg:hidden">
      {formatPercent(row.percent)}
    </span>
    <span className="shrink-0 lg:hidden">
      <Badge solid tone={getSubmissionTone(row)}>{getSubmissionLabel(row, true)}</Badge>
    </span>
    <Icon className="h-4 w-4 shrink-0 -rotate-90 text-[var(--text-soft)] lg:hidden" name="chevronDown" />
  </button>
);

const WorkerDetailPanel = ({ profiles, row }: {
  readonly profiles: readonly Profile[];
  readonly row: WorkerRow | null;
}): React.ReactElement => {
  if (!row) {
    return (
      <Widget>
        <WidgetHeader
          icon="account"
          tone="info"
          subtitle="Chọn một nhân sự để xem lịch gửi báo cáo và danh sách hạng mục."
          title="Chi tiết nhân sự"
        />
      </Widget>
    );
  }

  return (
    <Widget>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xl font-semibold">{row.profile.fullName}</p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            @{row.profile.username} · {getProfileOrgLabel(row.profile, profiles)}
          </p>
        </div>
        <Badge solid tone={getSubmissionTone(row)}>{getSubmissionLabel(row)}</Badge>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <InfoTile label="Hạng mục" value={row.assigned} />
        <InfoTile label="Hoàn thành" value={row.done} />
        <InfoTile label="Cancel" value={row.cancelled} />
      </div>

      <div className="mt-5">
        <WidgetHeader
          className="mb-2"
          icon="calendar"
          subtitle={`${row.submittedDays}/${row.totalDays} ngày có cập nhật`}
          title="Lịch gửi báo cáo"
        />
        <div className="grid gap-2">
          {row.dayStatuses.map((day) => (
            <div
              className="grid grid-cols-[110px_minmax(0,1fr)_70px] items-center gap-3 rounded-[var(--radius-field)] bg-[var(--surface-muted)] p-3 ring-1 ring-[var(--border)]"
              key={day.date}
            >
              <p className="text-xs font-medium text-[var(--text-muted)]">{formatViDate(day.date)}</p>
              <ProgressInline percent={day.percent} />
              <Badge solid tone={day.submitted ? "success" : row.reportingRequired ? "danger" : "info"}>
                {day.submitted ? day.updatedTasks : row.reportingRequired ? "Thiếu" : "Chưa gửi"}
              </Badge>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-5">
        <WidgetHeader
          className="mb-2"
          icon="list"
          tone="info"
          subtitle="Sắp xếp theo tiến độ cao đến thấp"
          title="Hạng mục thực hiện hoặc báo cáo"
        />
        <div className="grid max-h-[420px] gap-2 overflow-auto pr-1">
          {row.taskStatuses.slice(0, 18).map((item) => (
            <div
              className="rounded-[var(--radius-field)] bg-[var(--surface-muted)] p-3 ring-1 ring-[var(--border)]"
              key={item.task.id}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-mono text-sm font-semibold">{item.task.tagname}</p>
                  <p className="mt-1 line-clamp-2 text-xs leading-5 text-[var(--text-muted)]">
                    {item.task.taskName || "N/A"}
                  </p>
                </div>
                <span className="text-sm font-semibold tabular-nums">{formatPercent(item.percent)}</span>
              </div>
              <div className="mt-2">
                <ProgressInline percent={item.percent} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Widget>
  );
};

const WorkerMobileDetailSheet = ({
  activeTab,
  onClose,
  onTabChange,
  profiles,
  row
}: {
  readonly activeTab: DetailTab;
  readonly onClose: () => void;
  readonly onTabChange: (tab: DetailTab) => void;
  readonly profiles: readonly Profile[];
  readonly row: WorkerRow;
}): React.ReactElement => {
  const [taskQuery, setTaskQuery] = useState<string>("");
  const normalizedQuery = taskQuery.trim().toLowerCase();
  const visibleTasks = normalizedQuery
    ? row.taskStatuses.filter((item) =>
        `${item.task.tagname} ${item.task.wo} ${item.task.taskName} ${item.task.donVi} ${item.task.section}`
          .toLowerCase()
          .includes(normalizedQuery)
      )
    : row.taskStatuses;

  return (
    <div className="fixed inset-0 z-50 2xl:hidden" role="dialog" aria-modal="true">
      <button
        aria-label="Đóng chi tiết nhân sự"
        className="absolute inset-0 h-full w-full bg-black/45"
        onClick={onClose}
        type="button"
      />

      <section className="absolute inset-x-2 bottom-2 flex max-h-[calc(100dvh-1rem)] flex-col overflow-hidden rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow-floating)]">
        <header className="shrink-0 border-b border-[var(--line)] bg-[var(--surface)] p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold text-[var(--foreground)]">
                {row.profile.fullName}
              </p>
              <p className="mt-1 break-words text-sm font-medium text-[var(--text-muted)] [overflow-wrap:anywhere]">
                @{row.profile.username} · {getProfileOrgLabel(row.profile, profiles)}
              </p>
            </div>
            <button
              aria-label="Đóng"
              className="focus-ring icon-button shrink-0"
              onClick={onClose}
              type="button"
            >
              <Icon name="close" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-4 gap-1.5 sm:gap-2">
            <InfoMini label="Mục" value={row.assigned} />
            <InfoMini label="Cập nhật" value={row.updatedTasks} />
            <InfoMini label="Xong" value={row.done} />
            <InfoMini label="Cancel" value={row.cancelled} />
          </div>

          <div className="mt-3 flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <ProgressInline percent={row.percent} />
            </div>
            <Badge solid tone={getSubmissionTone(row)}>{getSubmissionLabel(row)}</Badge>
          </div>

          <div className="mt-4 grid grid-cols-3 rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface-muted)] p-1">
            {detailTabs.map((tab) => {
              const active = tab.key === activeTab;
              return (
                <button
                  className={`focus-ring pressable mobile-compact-tab flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-[calc(var(--radius-field)-0.2rem)] px-1 font-semibold sm:flex-row sm:gap-1 sm:px-2 ${
                    active
                      ? "bg-[var(--primary-strong)] text-[var(--primary-contrast)] shadow-[var(--shadow-soft-sm)]"
                      : "text-[var(--text-muted)] hover:bg-[var(--surface)] hover:text-[var(--foreground)]"
                  }`}
                  key={tab.key}
                  onClick={() => onTabChange(tab.key)}
                  type="button"
                >
                  <Icon className="h-4 w-4 shrink-0" name={tab.icon} />
                  <span className="block min-w-0 max-w-full truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-[calc(var(--safe-bottom)+1rem)]">
          {activeTab === "summary" ? (
            <MobileWorkerSummary row={row} />
          ) : null}

          {activeTab === "days" ? (
            <MobileWorkerDayList row={row} />
          ) : null}

          {activeTab === "tasks" ? (
            <MobileWorkerTaskList
              query={taskQuery}
              row={row}
              tasks={visibleTasks}
              onQueryChange={setTaskQuery}
            />
          ) : null}
        </div>
      </section>
    </div>
  );
};

const MobileWorkerSummary = ({ row }: { readonly row: WorkerRow }): React.ReactElement => (
  <div className="grid gap-3">
    <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface-muted)] p-4">
      <p className="text-sm font-semibold text-[var(--foreground)]">Tóm tắt báo cáo</p>
      <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">
        {row.profile.fullName} có {row.assigned} hạng mục active, đã cập nhật {row.updatedTasks} hạng mục và có báo cáo {row.submittedDays}/{row.totalDays} ngày.
      </p>
      <div className="mt-4">
        <ProgressInline percent={row.percent} />
      </div>
    </div>

    <div className="grid grid-cols-2 gap-3">
      <InfoTile label="Ngày đã báo cáo" value={row.submittedDays} />
      <InfoTile
        label={row.reportingRequired ? "Ngày còn thiếu" : "Ngày chưa cập nhật"}
        value={row.totalDays - row.submittedDays}
      />
      <InfoTile label="Hoàn thành" value={row.done} />
      <InfoTile label="Đã cancel" value={row.cancelled} />
    </div>
  </div>
);

const MobileWorkerDayList = ({ row }: { readonly row: WorkerRow }): React.ReactElement => (
  <div className="grid gap-3">
    <div>
      <p className="font-semibold text-[var(--foreground)]">Lịch gửi báo cáo</p>
      <p className="mt-1 text-sm font-medium text-[var(--text-muted)]">
        {row.submittedDays}/{row.totalDays} ngày có cập nhật
      </p>
    </div>

    {row.dayStatuses.map((day) => (
      <div
        className="mobile-worker-day-row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface-muted)] p-3"
        key={day.date}
      >
        <p className="min-w-0 text-sm font-medium leading-5 text-[var(--text-muted)]">
          {formatViDate(day.date)}
        </p>
        <ProgressInline percent={day.percent} />
        <Badge solid tone={day.submitted ? "success" : row.reportingRequired ? "danger" : "info"}>
          {day.submitted ? day.updatedTasks : row.reportingRequired ? "Thiếu" : "Chưa gửi"}
        </Badge>
      </div>
    ))}
  </div>
);

const MobileWorkerTaskList = ({
  onQueryChange,
  query,
  row,
  tasks
}: {
  readonly onQueryChange: (query: string) => void;
  readonly query: string;
  readonly row: WorkerRow;
  readonly tasks: readonly WorkerTaskStatus[];
}): React.ReactElement => (
  <div className="grid gap-3">
    <div>
      <p className="font-semibold text-[var(--foreground)]">Hạng mục thực hiện hoặc báo cáo</p>
      <p className="mt-1 text-sm font-medium text-[var(--text-muted)]">
        {tasks.length}/{row.taskStatuses.length} hạng mục phù hợp
      </p>
    </div>

    <label>
      <span className="sr-only">Tìm hạng mục thực hiện hoặc báo cáo</span>
      <Input
        onChange={(event) => onQueryChange(event.target.value)}
        placeholder="Tìm tag, WO, section..."
        value={query}
      />
    </label>

    {tasks.length === 0 ? (
      <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface-muted)] p-4 text-sm font-medium text-[var(--text-muted)]">
        Không có hạng mục phù hợp với bộ lọc hiện tại.
      </div>
    ) : null}

    {tasks.map((item) => (
      <div
        className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface-muted)] p-3"
        key={item.task.id}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-mono text-sm font-semibold text-[var(--foreground)]">
              {item.task.tagname}
            </p>
            <p className="mt-1 text-xs font-semibold text-[var(--primary-strong)]">
              WO {item.task.wo}
            </p>
            <p className="mt-1 line-clamp-2 text-sm leading-5 text-[var(--text-muted)]">
              {item.task.taskName || "N/A"}
            </p>
          </div>
          <span className="rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface)] px-3 py-1 text-sm font-semibold tabular-nums">
            {formatPercent(item.percent)}
          </span>
        </div>
        <div className="mt-3">
          <ProgressInline percent={item.percent} />
        </div>
        {item.latestRecord?.note ? (
          <p className="mt-3 rounded-[var(--radius-field)] bg-[var(--surface)] p-3 text-sm leading-5 text-[var(--text-muted)] ring-1 ring-[var(--border)]">
            {item.latestRecord.note}
          </p>
        ) : null}
      </div>
    ))}
  </div>
);

const ProgressInline = ({ percent }: { readonly percent: number }): React.ReactElement => {
  const tone =
    percent === 100 ? "success" : percent > 0 ? "info" : "warning";
  return (
    <div className="flex items-center gap-2">
      <div className="progress-track min-w-0 flex-1">
        <div
          className={`progress-fill progress-stripe-${tone}`}
          style={{ width: `${Math.min(percent, 100)}%` }}
        />
      </div>
      <span className="w-12 shrink-0 text-right text-xs font-semibold tabular-nums">{formatPercent(percent)}</span>
    </div>
  );
};

const InfoMini = ({
  label,
  value
}: {
  readonly label: string;
  readonly value: number;
}): React.ReactElement => (
  <span className="min-w-0 rounded-[var(--radius-field)] bg-[var(--surface-muted)] px-2 py-1.5 text-center leading-tight ring-1 ring-[var(--border)] lg:flex lg:items-baseline lg:justify-center lg:gap-1.5 lg:rounded-none lg:bg-transparent lg:px-2 lg:py-1 lg:ring-0">
    <span className="mobile-compact-label block truncate font-medium uppercase text-[var(--text-soft)] lg:text-[10px]">
      {label}
    </span>
    <span className="mt-0.5 block text-sm font-semibold tabular-nums text-[var(--foreground)] lg:mt-0">
      {value}
    </span>
  </span>
);

const InfoTile = ({
  label,
  value
}: {
  readonly label: string;
  readonly value: number;
}): React.ReactElement => (
  <div className="rounded-[var(--radius-field)] bg-[var(--surface-muted)] p-3 ring-1 ring-[var(--border)]">
    <p className="mobile-compact-label font-medium uppercase text-[var(--text-soft)]">{label}</p>
    <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
  </div>
);

const toneText = (tone: "danger" | "info" | "success" | "warning"): string => {
  if (tone === "success") return "text-[var(--success-strong)]";
  if (tone === "warning") return "text-[var(--warning-strong)]";
  if (tone === "danger") return "text-[var(--danger-strong)]";
  return "text-[var(--info-strong)]";
};
