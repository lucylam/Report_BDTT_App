"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useMemo } from "react";
import { CompanyBrand } from "@/components/CompanyBrand";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Alert, AppLoadingState, Badge, Button, Icon, PageHeader } from "@/components/ui";
import type { useXuongMe, XuongMe } from "@/hooks/useXuongMe";
import { cn } from "@/lib/ui";
import { usePortalModules } from "@/hooks/usePortalModules";
import type { AccessiblePortalModule } from "@/lib/portalModules";
import {
  countUnavailable,
  getActiveNavKey,
  getXuongNavigation,
  PORTAL_HOME_HREF,
  type XuongNavItem
} from "@/lib/xuong/navigation";
import type { XuongActor } from "@/lib/xuong/types";

interface XuongShellProps {
  readonly state: ReturnType<typeof useXuongMe>;
  readonly eyebrow: string;
  readonly title: string;
  readonly description?: string;
  readonly actions?: ReactNode;
  /** modules: công tác của cổng chung người dùng được cấp (BDTT, AM...), trừ chính Cổng Xưởng. */
  readonly children: (me: XuongMe, modules: readonly AccessiblePortalModule[]) => ReactNode;
}

const logout = async (): Promise<void> => {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  // Trang chủ cổng tự xóa trạng thái đăng nhập cục bộ khi phiên không còn.
  window.location.assign("/");
};

const NavLink = ({ item, active }: { readonly item: XuongNavItem; readonly active: boolean }): React.ReactElement => {
  if (!item.href) {
    return (
      <span
        aria-disabled="true"
        className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[var(--text-soft)] opacity-70"
        title={item.phase ? `Chưa có · ${item.phase}` : "Chưa có"}
      >
        <Icon name={item.icon} />
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        <span className="rounded-full border border-[var(--line)] px-2 py-0.5 text-[11px] font-semibold">Chưa có</span>
      </span>
    );
  }
  return (
    <Link
      aria-current={active ? "page" : undefined}
      className={cn(
        "focus-ring flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold no-underline transition-colors",
        active
          ? "bg-[var(--primary-soft)] text-[var(--foreground)]"
          : "text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
      )}
      href={item.href}
    >
      <Icon className={active ? "text-[var(--primary-strong)]" : ""} name={item.icon} />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
    </Link>
  );
};

export const XuongShell = ({
  state,
  eyebrow,
  title,
  description,
  actions,
  children
}: XuongShellProps): React.ReactElement => {
  const router = useRouter();
  const pathname = usePathname() ?? "/xuong";
  const search = useSearchParams().toString();

  useEffect(() => {
    if (state.status === "unauthorized") router.replace("/login");
  }, [router, state.status]);

  const me = state.status === "ready" ? state.me : null;
  const navActor: XuongActor | null = useMemo(
    () =>
      me
        ? {
            employeeId: me.actor.employeeId,
            profileId: "",
            fullName: me.actor.fullName,
            title: me.actor.title,
            workMode: "office",
            unitId: me.actor.unitId,
            unitName: me.actor.unitName,
            roles: me.actor.roles.map((item) => ({
              role: item.role,
              scopeUnitId: item.scopeUnitId,
              validFrom: "0000-01-01",
              validTo: item.validTo
            }))
          }
        : null,
    [me]
  );
  const portal = usePortalModules(state.status === "ready");
  const modules = useMemo(
    () => portal.modules.filter((module) => module.key !== "xuong" && !module.href.startsWith("/xuong")),
    [portal.modules]
  );
  const groups = useMemo(() => getXuongNavigation(navActor, modules), [navActor, modules]);
  const availableItems = groups.flatMap((group) => group.items).filter((item) => item.href);
  const activeKey = getActiveNavKey(groups, pathname, search);
  const unavailableCount = countUnavailable(groups);

  if (state.status === "loading" || state.status === "unauthorized") {
    return <AppLoadingState description="Đang kiểm tra tài khoản và phạm vi." title="Đang mở Cổng Xưởng" />;
  }

  if (state.status === "forbidden" || state.status === "error") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 p-4">
        <CompanyBrand variant="compact" />
        <Alert tone={state.status === "forbidden" ? "warning" : "danger"}>{state.message}</Alert>
        <div className="flex flex-wrap gap-2">
          <Link className="focus-ring pressable inline-flex min-h-11 items-center rounded-xl border border-[var(--line)] px-4 font-semibold no-underline" href={PORTAL_HOME_HREF}>
            Về trang chủ
          </Link>
          {state.status === "error" ? (
            <Button onClick={state.reload} variant="secondary">Thử lại</Button>
          ) : null}
        </div>
      </main>
    );
  }

  if (!me) return <AppLoadingState title="Đang mở Cổng Xưởng" />;
  const readyMe = me;

  return (
    <main className="min-h-dvh w-full max-w-[100vw] overflow-x-hidden px-2 pb-6 pt-2 sm:px-3">
      <div className="app-shell desktop-shell-grid mx-auto min-h-[calc(100dvh-1rem)] w-full overflow-hidden rounded-[var(--radius-panel)] lg:grid">
        <aside className="hidden border-r border-[var(--line)] bg-[var(--surface)] p-4 lg:flex lg:flex-col">
          <Link className="focus-ring p-1" href="/xuong"><CompanyBrand variant="sidebar" /></Link>
          <div className="mt-4 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface-muted)] p-3">
            <p className="break-words text-sm font-semibold text-[var(--foreground)]">{readyMe.actor.fullName}</p>
            <p className="mt-0.5 text-xs font-semibold text-[var(--text-muted)]">
              {readyMe.actor.employeeId} · {readyMe.actor.title}
            </p>
            <div className="mt-2 flex flex-wrap gap-1">
              {readyMe.actor.roles.map((item) => (
                <Badge key={`${item.role}-${item.scopeUnitId ?? "all"}`} tone="primary">{item.label}</Badge>
              ))}
              {readyMe.actor.unitName ? <Badge tone="neutral">{readyMe.actor.unitName}</Badge> : null}
            </div>
          </div>
          <nav aria-label="Điều hướng Cổng Xưởng" className="mt-4 flex-1 space-y-4">
            {groups.map((group) => (
              <div key={group.label}>
                <p className="px-3 text-xs font-medium uppercase tracking-[0.08em] text-[var(--text-soft)]">{group.label}</p>
                <div className="mt-1 space-y-1">
                  {group.items.map((item) => <NavLink active={item.key === activeKey} item={item} key={item.key} />)}
                </div>
              </div>
            ))}
          </nav>
        </aside>

        <section className="min-w-0">
          <header className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] px-4 py-3 lg:hidden">
            <Link className="focus-ring" href="/xuong"><CompanyBrand variant="compact" /></Link>
            <div className="ml-auto flex items-center gap-2">
              <ThemeToggle />
              <Button aria-label="Đăng xuất" onClick={() => void logout()} size="sm" variant="ghost">
                <Icon name="logout" />
              </Button>
            </div>
            <nav aria-label="Điều hướng Cổng Xưởng" className="flex w-full flex-wrap gap-2">
              {availableItems.map((item) => {
                const active = item.key === activeKey;
                return (
                  <Link
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "focus-ring flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold no-underline",
                      active
                        ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--foreground)]"
                        : "border-[var(--line)] text-[var(--text-muted)]"
                    )}
                    href={item.href ?? "/xuong"}
                    key={item.key}
                  >
                    <Icon name={item.icon} /> {item.shortLabel}
                  </Link>
                );
              })}
            </nav>
            {unavailableCount > 0 ? (
              <p className="w-full text-xs font-semibold text-[var(--text-muted)]">+ {unavailableCount} chức năng sắp có</p>
            ) : null}
          </header>

          <div className="px-4 py-4 lg:px-6 lg:py-5">
            <div className="flex min-w-0 flex-wrap items-start gap-3">
              <PageHeader className="min-w-0 flex-[1_1_22rem]" description={description} eyebrow={eyebrow} title={title} />
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="info">{readyMe.scopeLabel}</Badge>
                {actions}
                <div className="hidden items-center gap-2 lg:flex">
                  <ThemeToggle />
                  <Button onClick={() => void logout()} size="sm" variant="secondary">
                    <Icon name="logout" /> Đăng xuất
                  </Button>
                </div>
              </div>
            </div>
            <div className="mt-4 flex min-w-0 flex-col gap-4">{children(readyMe, modules)}</div>
          </div>
        </section>
      </div>
    </main>
  );
};
