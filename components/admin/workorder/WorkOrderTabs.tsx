import Link from "next/link";
import { cn } from "@/lib/ui";

export type WorkOrderTab = "tasks" | "adHoc" | "personnel" | "abnormalities" | "issues";

const tabs: readonly { readonly key: WorkOrderTab; readonly label: string }[] = [
  { key: "tasks", label: "Công việc" },
  { key: "adHoc", label: "WO phát sinh" },
  { key: "personnel", label: "Nhân sự" },
  { key: "abnormalities", label: "Bất thường" },
  { key: "issues", label: "Báo sai dữ liệu" }
];

export const WorkOrderTabs = ({ active }: { readonly active: WorkOrderTab }): React.ReactElement => (
  <nav
    aria-label="Các chức năng WorkOrder"
    className="v10-pill-tabs max-w-full overflow-x-auto"
  >
    {tabs.map((tab) => {
      const isActive = active === tab.key;
      return (
        <Link
          aria-current={isActive ? "page" : undefined}
          className={cn(
            "v10-pill-tab v10-nowrap focus-ring relative inline-flex shrink-0 items-center no-underline",
            isActive ? "text-[var(--foreground)]" : "text-[var(--text-muted)]"
          )}
          data-active={isActive ? "true" : undefined}
          href={tab.key === "tasks" ? "/admin/tasks" : `/admin/tasks?tab=${tab.key}`}
          key={tab.key}
        >
          {isActive ? <span aria-hidden="true" className="v10-pill-tab-bg" /> : null}
          <span>{tab.label}</span>
        </Link>
      );
    })}
  </nav>
);
