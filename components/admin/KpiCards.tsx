import { Icon, type IconName } from "@/components/ui";
import { formatPercent } from "@/lib/progress";
import type { DashboardMetrics } from "@/types/domain";

interface KpiCardsProps {
  readonly metrics: DashboardMetrics;
}

export const KpiCards = ({ metrics }: KpiCardsProps): React.ReactElement => {
  const cards = [
    {
      label: "Tổng tiến độ",
      value: formatPercent(metrics.overallPercent),
      helper: `${metrics.completed}/${metrics.totalTasks} hoàn thành`,
      icon: "chart" as IconName,
      emphasis: "primary"
    },
    {
      label: "Chưa báo cáo",
      value: String(metrics.unsubmittedWorkers),
      helper: "Thành viên cần nhắc",
      icon: "people" as IconName,
      emphasis: metrics.unsubmittedWorkers > 0 ? "danger" : "success"
    },
    {
      label: "P1 chưa xong",
      value: String(metrics.priorityOpen),
      helper: "Ưu tiên cao",
      icon: "bell" as IconName,
      emphasis: metrics.priorityOpen > 0 ? "danger" : "success"
    },
    {
      label: "Cancel",
      value: String(metrics.cancelled),
      helper: "WorkOrder đã báo hủy",
      icon: "logout" as IconName,
      emphasis: metrics.cancelled > 0 ? "danger" : "neutral"
    },
    {
      label: "Quá hạn",
      value: String(metrics.overdue),
      helper: "Finish date đã qua",
      icon: "calendar" as IconName,
      emphasis: metrics.overdue > 0 ? "danger" : "success"
    },
    {
      label: "Đang làm",
      value: String(metrics.inProgress),
      helper: "0 < % < 100",
      icon: "list" as IconName,
      emphasis: "info"
    }
  ];

  return (
    <section className="mobile-adaptive-grid grid grid-cols-2 gap-3 xl:grid-cols-6">
      {cards.map((card) => (
        <div
          className={`v10-card v10-card-interactive min-h-28 p-4 ${toneClass(card.emphasis)}`}
          key={card.label}
        >
          <div className="flex min-w-0 items-center gap-2">
            <Icon className="h-4 w-4 shrink-0" name={card.icon} strokeWidth={1.85} />
            <p className="v10-kpi-label min-w-0 text-current [overflow-wrap:anywhere]">{card.label}</p>
          </div>
          <p className="v10-kpi-value mt-2">{card.value}</p>
          <p className="v10-kpi-sub mt-1.5 [overflow-wrap:anywhere]">{card.helper}</p>
        </div>
      ))}
    </section>
  );
};

const toneClass = (emphasis: string): string => {
  if (emphasis === "primary") {
    return "text-[var(--primary-strong)]";
  }
  if (emphasis === "danger") {
    return "text-[var(--danger-strong)]";
  }
  if (emphasis === "warning") {
    return "text-[var(--warning-strong)]";
  }
  if (emphasis === "accent") {
    return "text-[var(--accent-strong)]";
  }
  if (emphasis === "info") {
    return "text-[var(--info-strong)]";
  }
  if (emphasis === "success") {
    return "text-[var(--success-strong)]";
  }
  return "text-[var(--foreground)]";
};
