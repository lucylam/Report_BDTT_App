"use client";

import Link from "next/link";
import { Icon } from "@/components/ui";
import { usePortalModules } from "@/hooks/usePortalModules";
import {
  getPortalModule,
  type AccessiblePortalModule,
  type PortalModuleKey
} from "@/lib/portalModules";
import { cn } from "@/lib/ui";

interface ModuleSwitcherProps {
  readonly activeModule: PortalModuleKey;
  readonly bdttHref: string;
  readonly className?: string;
  readonly compact?: boolean;
  readonly darkSurface?: boolean;
  readonly variant?: "menu" | "toggle";
}

export const ModuleSwitcher = ({
  activeModule,
  bdttHref,
  className,
  compact = false,
  darkSurface = false,
  variant = "menu"
}: ModuleSwitcherProps): React.ReactElement => {
  const { modules, loading } = usePortalModules();
  const activeDefinition = getPortalModule(activeModule);
  const fallbackModules: AccessiblePortalModule[] = activeDefinition
    ? [
        {
          ...activeDefinition,
          href: activeModule === "bdtt" ? bdttHref : "/am"
        }
      ]
    : [];
  const visibleModules = modules.length > 0 ? modules : fallbackModules;
  const active =
    visibleModules.find((module) => module.key === activeModule) ??
    fallbackModules[0];
  const alternateKey: PortalModuleKey = activeModule === "bdtt" ? "am" : "bdtt";
  const alternate = visibleModules.find((module) => module.key === alternateKey);

  if (variant === "toggle") {
    if (!alternate) {
      return (
        <span
          aria-live={loading ? "polite" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface-muted)] px-3 text-xs font-semibold text-[var(--text-muted)]",
            className
          )}
        >
          {activeModule.toUpperCase()}
        </span>
      );
    }

    const isBdtt = activeModule === "bdtt";
    return (
      <Link
        aria-label={`Chuyển từ ${activeModule.toUpperCase()} sang ${alternate.key.toUpperCase()}`}
        className={cn(
          "v10-pill-tabs focus-ring pressable !inline-grid w-auto min-w-[7.25rem] max-w-full shrink-0 grid-cols-2 items-center text-[12px] font-semibold no-underline",
          className
        )}
        href={alternate.href}
      >
        <span
          className={cn(
            "v10-pill-tab v10-nowrap relative inline-flex !min-h-7 items-center justify-center px-2.5",
            isBdtt ? "text-[var(--foreground)]" : "text-[var(--text-muted)]"
          )}
          data-active={isBdtt ? "true" : undefined}
        >
          {isBdtt ? <span aria-hidden="true" className="v10-pill-tab-bg" /> : null}
          <span>BDTT</span>
        </span>
        <span
          className={cn(
            "v10-pill-tab v10-nowrap relative inline-flex !min-h-7 items-center justify-center px-2.5",
            !isBdtt ? "text-[var(--foreground)]" : "text-[var(--text-muted)]"
          )}
          data-active={!isBdtt ? "true" : undefined}
        >
          {!isBdtt ? <span aria-hidden="true" className="v10-pill-tab-bg" /> : null}
          <span>AM</span>
        </span>
      </Link>
    );
  }

  return (
    <details className={cn("group relative min-w-0", className)}>
      <summary
        aria-label="Đổi công tác"
        className={cn(
          "focus-ring pressable flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-[var(--radius-field)] border px-2.5 [&::-webkit-details-marker]:hidden",
          darkSurface
            ? "border-[var(--v10-sidebar-border)] bg-[var(--v10-sidebar-surface)] text-white hover:bg-[var(--v10-sidebar-hover)]"
            : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-muted)]",
          compact ? "text-xs" : "text-sm"
        )}
      >
        <span
          className={cn(
            "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-field)]",
            darkSurface
              ? "bg-emerald-400/20 text-emerald-300"
              : "bg-[var(--primary-soft)] text-[var(--primary-strong)]"
          )}
        >
          <Icon className="h-4 w-4" name={active?.icon ?? "workorder"} />
        </span>
        <span className="min-w-0 flex-1 text-left">
          <span
            className={cn(
              "block text-[10px] font-medium uppercase tracking-[0.08em]",
              darkSurface ? "text-[var(--v10-sidebar-muted)]" : "text-[var(--text-soft)]"
            )}
          >
            Công tác
          </span>
          <span className="block break-words font-medium leading-5">
            {active?.label ?? "Chọn công tác"}
          </span>
        </span>
        <Icon
          className={cn(
            "h-4 w-4 transition-transform group-open:rotate-180",
            darkSurface ? "text-[var(--v10-sidebar-muted)]" : "text-[var(--text-muted)]"
          )}
          name="chevronDown"
        />
      </summary>

      <div className="v10-dialog absolute left-0 top-[calc(100%+0.375rem)] z-50 w-[min(22rem,calc(100vw-2rem))] rounded-2xl p-1.5">
        <Link
          className="focus-ring pressable flex min-h-10 items-center gap-3 rounded-[var(--radius-field)] px-2.5 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
          href="/"
        >
          <Icon name="dashboard" />
          <span className="min-w-0 flex-1">Tất cả công tác</span>
        </Link>
        <div className="my-1.5 border-t border-[var(--line)]" />
        <div aria-label="Danh sách công tác" className="divide-y divide-[var(--line-soft)]">
          {visibleModules.map((module) => {
            const isActive = module.key === activeModule;
            return (
              <Link
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "focus-ring pressable flex min-h-12 items-center gap-3 rounded-[var(--radius-field)] px-2.5 text-sm",
                  isActive
                    ? "bg-[var(--primary-soft)] text-[var(--primary-strong)]"
                    : "text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                )}
                href={module.href}
                key={module.key}
              >
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center text-[var(--primary-strong)]">
                  <Icon className="h-4 w-4" name={module.icon} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-medium leading-5">{module.label}</span>
                  <span className="mt-0.5 block break-words text-xs font-normal leading-5 text-[var(--text-muted)]">
                    {module.shortLabel}
                  </span>
                </span>
                {isActive ? <Icon className="h-4 w-4" name="check" /> : null}
              </Link>
            );
          })}
          {loading && visibleModules.length === 0 ? (
            <p className="px-3 py-4 text-sm font-normal text-[var(--text-muted)]">
              Đang tải công tác...
            </p>
          ) : null}
        </div>
      </div>
    </details>
  );
};
