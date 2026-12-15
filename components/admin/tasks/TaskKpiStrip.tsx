import type { TaskKpis } from "@/components/admin/tasks/taskTableModel";
import { CompactMetricStrip, Icon, type IconName } from "@/components/ui";
import { formatPercent } from "@/lib/progress";

interface TaskKpiStripProps {
  readonly kpis: TaskKpis;
  readonly onSelect?: (key: keyof TaskKpis) => void;
}

const kpiItems: ReadonlyArray<{
  readonly key: keyof TaskKpis;
  readonly icon: IconName;
  readonly label: string;
  readonly shortLabel: string;
  readonly className: string;
}> = [
  { key: "total", icon: "workorder", label: "Tổng hạng mục", shortLabel: "Tổng", className: "text-[var(--foreground)]" },
  { key: "adHoc", icon: "workorder", label: "Hạng mục phát sinh", shortLabel: "Phát sinh", className: "text-[var(--accent-strong)]" },
  { key: "p1Open", icon: "bell", label: "P1 chưa xong", shortLabel: "P1", className: "text-[var(--danger-strong)]" },
  { key: "notStarted", icon: "list", label: "Chưa thực hiện", shortLabel: "Chưa làm", className: "text-[var(--warning-strong)]" },
  { key: "inProgress", icon: "chart", label: "Đang thực hiện", shortLabel: "Đang làm", className: "text-[var(--info-strong)]" },
  { key: "cancelled", icon: "logout", label: "Cancel", shortLabel: "Cancel", className: "text-[var(--danger-strong)]" },
  { key: "completed", icon: "check", label: "Hoàn thành", shortLabel: "Xong", className: "text-[var(--success-strong)]" }
];

const getKpiPercentage = (kpis: TaskKpis, key: keyof TaskKpis): string | undefined => {
  if (key === "total" || key === "cancelled") return undefined;
  const percentage = kpis.total === 0 ? 0 : (kpis[key] / kpis.total) * 100;
  return formatPercent(percentage);
};

export const TaskKpiStrip = ({ kpis, onSelect }: TaskKpiStripProps): React.ReactElement => {
  return (
    <>
      <CompactMetricStrip
        ariaLabel="Số liệu và bộ lọc nhanh công việc"
        className="lg:hidden"
        items={kpiItems.map((item) => ({
          detail: getKpiPercentage(kpis, item.key),
          icon: item.icon,
          key: item.key,
          label: item.label,
          shortLabel: item.shortLabel,
          tone:
            item.key === "adHoc"
              ? "accent"
              : item.key === "p1Open" || item.key === "cancelled"
                ? "danger"
                : item.key === "notStarted"
                  ? "warning"
                  : item.key === "inProgress"
                    ? "info"
                    : item.key === "completed"
                      ? "success"
                      : "neutral",
          value: kpis[item.key]
        }))}
        onSelect={(key) => onSelect?.(key as keyof TaskKpis)}
      />

      <section className="hidden grid-cols-3 gap-3 lg:grid xl:grid-cols-7">
        {kpiItems.map((item) => {
          const percentage = getKpiPercentage(kpis, item.key);
          return (
            <button
              aria-label={`Lọc theo ${item.label}: ${kpis[item.key]}${percentage ? `, ${percentage}` : ""}`}
              className={`v10-card v10-card-interactive focus-ring pressable min-h-11 px-3 py-3 text-left ${item.className}`}
              key={item.key}
              onClick={() => onSelect?.(item.key)}
              type="button"
            >
              <div className="flex items-center gap-1.5">
                <Icon className="h-4 w-4 shrink-0" name={item.icon} strokeWidth={1.85} />
                <p className="text-[12px] font-semibold leading-tight text-current opacity-85">
                  {item.label}
                </p>
              </div>
              <div className="mt-2 flex min-w-0 flex-wrap items-baseline justify-between gap-x-1.5 gap-y-0.5">
                <span className="block whitespace-nowrap text-[20px] font-bold leading-none tabular-nums tracking-[-0.02em]">
                  {kpis[item.key]}
                </span>
                {percentage ? (
                  <span className="shrink-0 whitespace-nowrap text-[11.5px] font-semibold tabular-nums text-current opacity-80">
                    {percentage}
                  </span>
                ) : null}
              </div>
            </button>
          );
        })}
      </section>
    </>
  );
};
