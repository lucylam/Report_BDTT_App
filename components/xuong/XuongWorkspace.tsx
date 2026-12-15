"use client";

import { motion, MotionConfig } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, Suspense, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Toaster } from "sonner";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button, Icon } from "@/components/ui";
import { V10SidebarProfile } from "@/components/v10/V10Visuals";
import { ensureTestFetchInterceptor, isTestFeatureEnabled, XuongTestBar } from "@/components/xuong/XuongTestBar";
import { usePortalModules } from "@/hooks/usePortalModules";
import { useXuongMe, type XuongMe } from "@/hooks/useXuongMe";
import type { AccessiblePortalModule } from "@/lib/portalModules";
import { cn } from "@/lib/ui";
import {
  getActiveNavKey,
  getXuongNavigation,
  isXuongRoute,
  isXuongWorkspaceRoute,
  type XuongNavGroup,
  type XuongNavItem
} from "@/lib/xuong/navigation";

interface XuongWorkspaceState {
  readonly state: ReturnType<typeof useXuongMe>;
  readonly modules: readonly AccessiblePortalModule[];
  readonly hasNavigation: boolean;
}

const XuongWorkspaceContext = createContext<XuongWorkspaceState>({
  state: { status: "loading", reload: () => undefined },
  modules: [],
  hasNavigation: false
});

export const useXuongWorkspace = (): XuongWorkspaceState => useContext(XuongWorkspaceContext);

const logoutXuong = async (): Promise<void> => {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  window.location.assign("/");
};

const PRIMARY_MOBILE_KEY_ORDER = ["home", "weekly", "leave", "module-bdtt"] as const;

const pickMobilePrimaryItems = (groups: readonly XuongNavGroup[]): readonly XuongNavItem[] => {
  const available = groups.flatMap((group) => group.items).filter((item): item is XuongNavItem & { href: string } => Boolean(item.href));
  const byKey = new Map(available.map((item) => [item.key, item]));
  const picked: XuongNavItem[] = [];
  const usedKeys = new Set<string>();
  for (const key of PRIMARY_MOBILE_KEY_ORDER) {
    const match = byKey.get(key);
    if (match) {
      picked.push(match);
      usedKeys.add(match.key);
    }
  }
  for (const item of available) {
    if (picked.length >= 4) break;
    if (!usedKeys.has(item.key)) {
      picked.push(item);
      usedKeys.add(item.key);
    }
  }
  return picked;
};

const initialsOf = (fullName: string): string => {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
  return fullName.slice(0, 2).toUpperCase() || "NV";
};

const XuongNavigation = ({
  me,
  modules,
  pathname
}: {
  readonly me: XuongMe;
  readonly modules: readonly AccessiblePortalModule[];
  readonly pathname: string;
}): React.ReactElement => {
  const search = useSearchParams().toString();
  const routeKey = `${pathname}?${search}`;
  const [navQuery, setNavQuery] = useState("");
  const [drawerRoute, setDrawerRoute] = useState<string | null>(null);
  const drawerOpen = drawerRoute === routeKey;
  const { actor } = me;
  const groups = useMemo(
    () =>
      getXuongNavigation(
        {
          ...actor,
          profileId: "",
          workMode: "office",
          roles: actor.roles.map((role) => ({ ...role, validFrom: "0000-01-01" }))
        },
        modules
      ),
    [actor, modules]
  );
  const activeKey = getActiveNavKey(groups, pathname, search);
  const q = navQuery.trim().toLowerCase();
  const mobilePrimaryItems = useMemo(() => pickMobilePrimaryItems(groups), [groups]);
  const mobilePrimaryActive = mobilePrimaryItems.some((item) => item.key === activeKey);
  const testModeAvailable = isTestFeatureEnabled();

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setDrawerRoute(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  return (
    <>
      <aside className="xuong-workspace-sidebar v10-sidebar">
        <div className="xuong-workspace-sidebar-inner">
          <div className="flex items-center justify-between gap-2">
            <Link className="focus-ring flex min-w-0 items-center gap-2 p-0.5 font-semibold text-white no-underline lg:gap-2.5 lg:p-1" href="/xuong">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/95 p-1 shadow-sm lg:h-9 lg:w-9">
                <Image alt="PVCFC" className="h-full w-full object-contain" height={36} src="/brand/pvcfc-logo.png" width={36} />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-bold leading-tight text-white">Xưởng Điều khiển</span>
                <span className="hidden text-[11px] font-medium text-[var(--v10-sidebar-muted)] lg:block">Cổng vận hành V10</span>
              </span>
            </Link>
            <div className="flex items-center gap-1.5 lg:hidden">
              <ThemeToggle className="!h-9 !w-9 !min-h-9 !min-w-9 !rounded-full !border-white/15 !bg-white/10 !text-white hover:!bg-white/20" />
              <button
                aria-expanded={drawerOpen}
                aria-label="Mở thực đơn điều hướng"
                className="focus-ring inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/20"
                onClick={() => setDrawerRoute((prev) => (prev === routeKey ? null : routeKey))}
                type="button"
              >
                <Icon className="h-4.5 w-4.5" name={drawerOpen ? "close" : "menu"} strokeWidth={1.9} />
              </button>
            </div>
          </div>

          <div className="relative mt-3 hidden lg:block">
            <Icon className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--v10-sidebar-muted)]" name="search" strokeWidth={1.8} />
            <input
              aria-label="Tìm chức năng trong Cổng Xưởng"
              className="v10-sidebar-input h-9 w-full rounded-xl pl-8 pr-3 text-xs"
              onChange={(e) => setNavQuery(e.target.value)}
              placeholder="Tìm nhanh mục..."
              type="search"
              value={navQuery}
            />
          </div>

          <nav aria-label="Điều hướng Cổng Xưởng" className="mt-4 hidden lg:block lg:flex-1 lg:space-y-4 lg:overflow-y-auto lg:pr-0.5">
            {groups.map((group) => {
              const links = group.items.flatMap((item) => {
                if (!item.href) return [];
                if (q && !item.label.toLowerCase().includes(q) && !item.shortLabel.toLowerCase().includes(q)) return [];
                const active = item.key === activeKey;
                return (
                  <Link
                    aria-current={active ? "page" : undefined}
                    className="v10-nav-item focus-ring w-full"
                    data-active={active ? "true" : undefined}
                    href={item.href}
                    key={item.key}
                  >
                    {active ? (
                      <motion.span
                        className="v10-nav-active-glass"
                        layoutId="xuong-sidebar-active"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      />
                    ) : null}
                    <Icon className="h-4 w-4 shrink-0" name={item.icon} strokeWidth={1.85} />
                    <span className="min-w-0 flex-1">{item.label}</span>
                  </Link>
                );
              });
              if (links.length === 0) return null;
              return (
                <div key={group.label}>
                  <p className="v10-nav-group-label px-2.5 pb-1">{group.label}</p>
                  <div className="space-y-1">{links}</div>
                </div>
              );
            })}
          </nav>

          <div className="mt-3 hidden space-y-2.5 border-t border-[var(--v10-sidebar-border)] pt-3 lg:block">
            {testModeAvailable ? (
              <Link
                className="v10-nav-item focus-ring border border-dashed border-white/15 text-xs"
                href="/xuong/test"
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-amber-300" name="demo" strokeWidth={1.8} />
                <span>Chế độ Test (đóng vai)</span>
              </Link>
            ) : null}

            <V10SidebarProfile
              extraActions={
                <ThemeToggle className="!h-8 !w-8 !min-h-8 !min-w-8 !flex-none !rounded-lg !border-white/15 !bg-white/10 !text-white hover:!bg-white/20" />
              }
              fullName={actor.fullName}
              onLogout={() => void logoutXuong()}
              subtitle={`${actor.employeeId} · ${actor.unitName ?? actor.title}`}
            />
          </div>
        </div>
      </aside>

      <nav aria-label="Điều hướng nhanh Cổng Xưởng" className="xuong-mobile-bottom-nav fixed inset-x-0 bottom-0 z-40 lg:hidden print:hidden">
        <div
          className="grid items-stretch gap-1 px-1.5 pt-1"
          style={{ gridTemplateColumns: `repeat(${mobilePrimaryItems.length + 1}, minmax(0, 1fr))` }}
        >
          {mobilePrimaryItems.map((item) => {
            const active = item.key === activeKey && !drawerOpen;
            return (
              <Link
                aria-current={active ? "page" : undefined}
                className={cn(
                  "xuong-mobile-bottom-item focus-ring",
                  active && "xuong-mobile-bottom-item-active"
                )}
                href={item.href ?? "/xuong"}
                key={item.key}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" name={item.icon} strokeWidth={active ? 2.15 : 1.8} />
                <span className="v10-nowrap">{item.shortLabel}</span>
              </Link>
            );
          })}
          <button
            aria-expanded={drawerOpen}
            className={cn(
              "xuong-mobile-bottom-item focus-ring",
              (drawerOpen || !mobilePrimaryActive) && "xuong-mobile-bottom-item-active"
            )}
            onClick={() => setDrawerRoute((prev) => (prev === routeKey ? null : routeKey))}
            type="button"
          >
            <Icon className="h-[18px] w-[18px] shrink-0" name={drawerOpen ? "close" : "menu"} strokeWidth={1.9} />
            <span>Thêm</span>
          </button>
        </div>
      </nav>

      {drawerOpen ? (
        <div
          aria-modal="true"
          className="fixed inset-0 z-50 flex flex-col justify-end lg:hidden print:hidden"
          role="dialog"
        >
          <button
            aria-label="Đóng thực đơn"
            className="absolute inset-0 bg-[#091811]/55 backdrop-blur-sm"
            onClick={() => setDrawerRoute(null)}
            type="button"
          />
          <div className="bottom-sheet relative z-10 flex max-h-[84dvh] flex-col overflow-hidden px-4 pb-[max(1rem,var(--safe-bottom))] pt-3.5 text-[var(--foreground)]">
            <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-[var(--text-soft)]/35" />
            <div className="flex items-center justify-between gap-2 pb-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--text-soft)]">Cổng vận hành V10</p>
                <h2 className="text-[15.5px] font-bold">Điều hướng Cổng Xưởng</h2>
              </div>
              <Button onClick={() => setDrawerRoute(null)} size="sm" variant="ghost">
                Đóng
              </Button>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-0.5">
              {groups.map((group) => {
                const links = group.items.filter((item): item is XuongNavItem & { href: string } => Boolean(item.href));
                if (links.length === 0) return null;
                return (
                  <div key={group.label}>
                    <p className="px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--text-soft)]">
                      {group.label}
                    </p>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {links.map((item) => {
                        const active = item.key === activeKey;
                        return (
                          <Link
                            aria-current={active ? "page" : undefined}
                            className={cn(
                              "v10-subcard focus-ring flex min-h-11 items-center gap-2.5 px-3 py-2 text-[13.5px] font-medium no-underline",
                              active
                                ? "!border-[var(--v10-emerald)] !bg-[var(--v10-emerald-soft)] font-semibold text-[var(--v10-emerald-strong)]"
                                : "text-[var(--foreground)]"
                            )}
                            href={item.href}
                            key={item.key}
                            onClick={() => setDrawerRoute(null)}
                          >
                            <Icon className="h-4 w-4 shrink-0 text-[var(--v10-emerald)]" name={item.icon} strokeWidth={1.9} />
                            <span className="min-w-0 flex-1">{item.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {testModeAvailable ? (
                <Link
                  className="v10-subcard focus-ring flex min-h-11 items-center gap-2.5 border-dashed px-3 py-2 text-[13.5px] font-semibold text-amber-700 no-underline dark:text-amber-300"
                  href="/xuong/test"
                  onClick={() => setDrawerRoute(null)}
                >
                  <Icon className="h-4 w-4 shrink-0" name="demo" strokeWidth={1.9} />
                  <span>Chế độ Test (đóng vai)</span>
                </Link>
              ) : null}

              <div className="v10-subcard p-3.5">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--v10-emerald-soft)] text-xs font-bold text-[var(--v10-emerald-strong)]">
                    {initialsOf(actor.fullName)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] font-semibold leading-snug text-[var(--foreground)]">{actor.fullName}</p>
                    <p className="text-[12px] text-[var(--text-muted)]">
                      {actor.employeeId} · {actor.unitName ?? actor.title}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-2 border-t border-[var(--v10-card-outer-ring)] pt-3">
                  <ThemeToggle />
                  <Button className="flex-1" onClick={() => void logoutXuong()} size="sm" variant="secondary">
                    <Icon name="logout" /> Đăng xuất
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
};

const WorkspaceContent = ({
  children,
  pathname
}: {
  readonly children: ReactNode;
  readonly pathname: string;
}): React.ReactElement => {
  if (isTestFeatureEnabled()) {
    ensureTestFetchInterceptor();
  }
  const { modules: portalModules } = usePortalModules();
  const canOpenXuong = isXuongRoute(pathname) || portalModules.some((module) => module.key === "xuong");
  const state = useXuongMe(canOpenXuong);
  const me = canOpenXuong && state.status === "ready" ? state.me : null;
  const modules = portalModules.filter((module) => module.key !== "xuong" && !isXuongRoute(module.href));
  return (
    <XuongWorkspaceContext.Provider value={{ hasNavigation: Boolean(me), modules, state }}>
      {isTestFeatureEnabled() ? <XuongTestBar /> : null}
      <div className={me ? "xuong-workspace v10-shell" : undefined}>
        <Suspense fallback={null}>
          {me ? <XuongNavigation me={me} modules={modules} pathname={pathname} /> : null}
        </Suspense>
        <div className={me ? "xuong-workspace-content" : undefined} id="main-content" tabIndex={-1}>{children}</div>
      </div>
    </XuongWorkspaceContext.Provider>
  );
};

export const XuongWorkspace = ({ children }: { readonly children: ReactNode }): React.ReactElement => {
  const pathname = usePathname();
  return (
    <MotionConfig reducedMotion="user">
      <Toaster position="bottom-right" toastOptions={{ className: "v10-glass-toast" }} />
      {pathname && isXuongWorkspaceRoute(pathname)
        ? <WorkspaceContent pathname={pathname}>{children}</WorkspaceContent>
        : <div id="main-content" tabIndex={-1}>{children}</div>}
    </MotionConfig>
  );
};
