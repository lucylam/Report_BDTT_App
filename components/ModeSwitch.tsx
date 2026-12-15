import Link from "next/link";
import { Icon, type IconName } from "@/components/ui";
import { cn } from "@/lib/ui";

interface ModeSwitchProps {
  readonly activeMode: "workspace" | "supervision" | "taskInfo";
  readonly className?: string;
  readonly showSupervision?: boolean;
  readonly showWorkspace?: boolean;
  readonly supervisionHref?: string;
  readonly supervisionLabel?: string;
}

interface ModeItem {
  readonly key: ModeSwitchProps["activeMode"];
  readonly href: string;
  readonly icon: IconName;
  readonly label: string;
}

export const ModeSwitch = ({
  activeMode,
  className,
  showSupervision = false,
  showWorkspace = true,
  supervisionHref = "/admin",
  supervisionLabel = "Giám sát"
}: ModeSwitchProps): React.ReactElement => {
  const items: ModeItem[] = [];
  if (showWorkspace) {
    items.push({ key: "workspace", href: "/worker", icon: "list", label: "Workspace" });
  }
  if (showSupervision) {
    items.push({
      key: "supervision",
      href: supervisionHref,
      icon: "dashboard",
      label: supervisionLabel
    });
  }
  items.push({ key: "taskInfo", href: "/task-info", icon: "calendar", label: "Thông tin" });

  return (
    <nav
      aria-label="Chuyển màn hình BDTT"
      className={cn(
        "mobile-mode-switch v10-pill-tabs !inline-grid w-full min-w-0 items-center lg:w-auto",
        className
      )}
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map((item) => {
        const active = activeMode === item.key;
        return (
          <Link
            aria-current={active ? "page" : undefined}
            className={cn(
              "v10-pill-tab focus-ring relative flex !min-h-8 min-w-0 items-center justify-center gap-1.5 text-center leading-tight no-underline max-[360px]:[&>svg]:hidden sm:px-3",
              active ? "text-[var(--foreground)]" : "text-[var(--text-muted)]"
            )}
            data-active={active ? "true" : undefined}
            href={item.href}
            key={item.key}
          >
            {active ? <span aria-hidden="true" className="v10-pill-tab-bg" /> : null}
            <Icon className="h-3.5 w-3.5 shrink-0" name={item.icon} />
            <span className="mobile-button-label v10-nowrap">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
};
