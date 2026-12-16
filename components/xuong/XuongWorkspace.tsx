"use client";

import { motion, MotionConfig } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, Suspense, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Toaster } from "sonner";
import { ThemeToggle } from "@/components/ThemeToggle";
import { GlobalNotifications } from "@/components/GlobalNotifications";
import { Icon } from "@/components/ui";
import { V10SidebarProfile } from "@/components/v10/V10Visuals";
import {
  canUseTestRuntime,
  clearTestSessionKeys,
  ensureTestFetchInterceptor,
  useTestRuntimeAvailable,
  XuongTestBar
} from "@/components/xuong/XuongTestBar";
import { usePortalModules } from "@/hooks/usePortalModules";
import { useUiPrefs } from "@/hooks/useUiPrefs";
import { useXuongMe, type XuongMe } from "@/hooks/useXuongMe";
import type { AccessiblePortalModule } from "@/lib/portalModules";
import { cn } from "@/lib/ui";
import { applyUiPrefsToDocument, isUiPrefsRoute } from "@/lib/uiPrefs";
import {
  formatXuongUnitLabel,
  getActiveNavKey,
  getXuongNavigation,
  isXuongRoute,
  isXuongToolModule,
  isXuongWorkspaceRoute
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
  clearTestSessionKeys();
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  window.location.assign("/");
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
  const [navQuery, setNavQuery] = useState("");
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
  const testModeAvailable = useTestRuntimeAvailable();
  const [uiPrefs, updateUiPrefs] = useUiPrefs();
  const sidebarCollapsed = uiPrefs.sidebar === "collapsed";
  const isRootTab = pathname === "/xuong" || pathname === "/xuong/cong-cu";
  const currentItem = groups.flatMap((g) => g.items).find((i) => i.key === activeKey);
  const mobileTitle =
    pathname === "/xuong/cong-cu"
      ? "Công cụ Xưởng"
      : pathname === "/xuong/test"
        ? "Chế độ Test"
        : pathname === "/xuong/cai-dat"
          ? "Cài đặt giao diện"
        : currentItem?.shortLabel ?? "Xưởng Điều khiển";

  return (
    <>
      <aside className="xuong-workspace-sidebar v10-sidebar">
        <div className="xuong-workspace-sidebar-inner">
          <div className="flex items-center justify-between gap-2">
            <Link
              className={cn(
                "focus-ring min-w-0 items-center gap-2 p-0.5 font-semibold text-[var(--foreground)] no-underline lg:gap-2.5 lg:p-1 lg:text-white",
                isRootTab ? "flex" : "hidden lg:flex"
              )}
              href="/xuong"
            >
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/95 p-1 shadow-xs lg:h-9 lg:w-9">
                <Image alt="PVCFC" className="h-full w-full object-contain" height={36} src="/brand/pvcfc-logo.png" width={36} />
              </span>
              <span className="xuong-nav-label min-w-0">
                <span className="block text-[0.875rem] font-bold leading-tight text-[var(--foreground)] lg:text-[0.8125rem] lg:text-white">
                  Xưởng Điều khiển
                </span>
                <span className="hidden text-[0.6875rem] font-medium text-[var(--v10-sidebar-muted)] lg:block">Cổng vận hành V10</span>
              </span>
            </Link>

            <button
              aria-label={sidebarCollapsed ? "Mở rộng menu" : "Thu gọn menu"}
              aria-pressed={sidebarCollapsed}
              className="xuong-sidebar-toggle focus-ring hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--v10-sidebar-muted)] transition-colors hover:bg-white/10 hover:text-white lg:inline-flex"
              onClick={() => updateUiPrefs({ sidebar: sidebarCollapsed ? "expanded" : "collapsed" })}
              title={sidebarCollapsed ? "Mở rộng menu" : "Thu gọn menu"}
              type="button"
            >
              <Icon className="h-4 w-4" name="panel" strokeWidth={2} />
            </button>

            {!isRootTab ? (
              <div className="flex min-w-0 items-center gap-2 lg:hidden">
                <Link
                  aria-label="Quay về Công cụ"
                  className="focus-ring inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--v10-card-border)] bg-[var(--v10-card)] text-[var(--foreground)] shadow-xs"
                  href="/xuong/cong-cu"
                >
                  <Icon className="h-4.5 w-4.5" name="chevronLeft" strokeWidth={2.1} />
                </Link>
                <span className="truncate text-[0.9062rem] font-bold text-[var(--foreground)]">{mobileTitle}</span>
              </div>
            ) : null}

            <div className="xuong-mobile-header-actions flex items-center gap-2 lg:hidden">
              {isXuongRoute(pathname) ? <GlobalNotifications /> : null}
              <ThemeToggle className="!rounded-full" />
            </div>
          </div>

          <div className="xuong-nav-label relative mt-3 hidden lg:block">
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
                if (!item.href && !item.disabled) return [];
                if (q && !item.label.toLowerCase().includes(q) && !item.shortLabel.toLowerCase().includes(q)) return [];
                if (item.disabled) {
                  return (
                    <span
                      aria-disabled="true"
                      className="v10-nav-item cursor-not-allowed select-none opacity-45 hover:bg-transparent hover:text-[var(--v10-sidebar-text)]"
                      key={item.key}
                      title={`${item.label}: tính năng đang hoàn thiện`}
                    >
                      <Icon className="h-4 w-4 shrink-0" name={item.icon} strokeWidth={1.85} />
                      <span className="xuong-nav-label min-w-0 flex-1">{item.label}</span>
                      <span className="xuong-nav-label rounded-full bg-white/10 px-1.5 py-0.5 text-[0.625rem] font-semibold text-[var(--v10-sidebar-muted)]">
                        Sắp mở
                      </span>
                    </span>
                  );
                }
                if (!item.href) return [];
                const active = item.key === activeKey;
                return (
                  <Link
                    aria-current={active ? "page" : undefined}
                    className="v10-nav-item focus-ring w-full"
                    data-active={active ? "true" : undefined}
                    href={item.href}
                    key={item.key}
                    title={sidebarCollapsed ? item.label : undefined}
                  >
                    {active ? (
                      <motion.span
                        className="v10-nav-active-glass"
                        layoutId="xuong-sidebar-active"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      />
                    ) : null}
                    <Icon className="h-4 w-4 shrink-0" name={item.icon} strokeWidth={1.85} />
                    <span className="xuong-nav-label min-w-0 flex-1">{item.label}</span>
                  </Link>
                );
              });
              if (links.length === 0) return null;
              return (
                <div key={group.label}>
                  <p className="v10-nav-group-label xuong-nav-label px-2.5 pb-1">{group.label}</p>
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
                title="Chế độ Test (đóng vai)"
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-amber-300" name="demo" strokeWidth={1.8} />
                <span className="xuong-nav-label">Chế độ Test (đóng vai)</span>
              </Link>
            ) : null}

            <Link
              aria-current={pathname === "/xuong/cai-dat" ? "page" : undefined}
              className="v10-nav-item focus-ring text-xs"
              data-active={pathname === "/xuong/cai-dat" ? "true" : undefined}
              href="/xuong/cai-dat"
              title="Cài đặt giao diện"
            >
              <Icon className="h-3.5 w-3.5 shrink-0" name="settings" strokeWidth={1.8} />
              <span className="xuong-nav-label">Cài đặt giao diện</span>
            </Link>

            <div className="xuong-sidebar-compact-actions hidden flex-col items-center gap-1.5">
              <ThemeToggle className="!h-8 !w-8 !min-h-8 !min-w-8 !flex-none !rounded-lg !border-white/15 !bg-white/10 !text-white hover:!bg-white/20" />
              <button
                aria-label="Đăng xuất"
                className="focus-ring inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/12 text-white transition-colors hover:bg-white/22"
                onClick={() => void logoutXuong()}
                title="Đăng xuất"
                type="button"
              >
                <Icon className="h-4 w-4" name="logout" strokeWidth={1.85} />
              </button>
            </div>

            <div className="xuong-nav-label">
            <V10SidebarProfile
              extraActions={
                <ThemeToggle className="!h-8 !w-8 !min-h-8 !min-w-8 !flex-none !rounded-lg !border-white/15 !bg-white/10 !text-white hover:!bg-white/20" />
              }
              fullName={actor.fullName}
              onLogout={() => void logoutXuong()}
              subtitle={`${actor.employeeId} · ${actor.title}`}
              unitLine={formatXuongUnitLabel(actor.unitId, actor.unitName)}
            />
            </div>
          </div>
        </div>
      </aside>

      <nav aria-label="Điều hướng nhanh Cổng Xưởng" className="xuong-mobile-pill-nav fixed inset-x-4 bottom-[max(0.75rem,var(--safe-bottom))] z-40 mx-auto max-w-sm lg:hidden print:hidden">
        <div className="grid grid-cols-3 items-stretch gap-1 p-1.5">
          <Link
            aria-current={pathname === "/xuong" ? "page" : undefined}
            className={cn("xuong-mobile-pill-item focus-ring", pathname === "/xuong" && "xuong-mobile-pill-item-active")}
            href="/xuong"
          >
            <Icon className="h-[18px] w-[18px] shrink-0" name="dashboard" strokeWidth={pathname === "/xuong" ? 2.2 : 1.85} />
            <span className="v10-nowrap">Tổng quan</span>
          </Link>

          <span
            aria-disabled="true"
            className="xuong-mobile-pill-item cursor-not-allowed select-none opacity-45"
            title="Tính năng Việc của tôi đang hoàn thiện"
          >
            <Icon className="h-[18px] w-[18px] shrink-0" name="check" strokeWidth={1.85} />
            <span className="v10-nowrap">Việc của tôi</span>
          </span>

          <Link
            aria-current={pathname !== "/xuong" ? "page" : undefined}
            className={cn("xuong-mobile-pill-item focus-ring", pathname !== "/xuong" && "xuong-mobile-pill-item-active")}
            href="/xuong/cong-cu"
          >
            <Icon className="h-[18px] w-[18px] shrink-0" name="grid" strokeWidth={pathname !== "/xuong" ? 2.2 : 1.85} />
            <span className="v10-nowrap">Công cụ</span>
          </Link>
        </div>
      </nav>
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
  if (canUseTestRuntime()) {
    ensureTestFetchInterceptor();
  }
  const { modules: portalModules } = usePortalModules();
  const canOpenXuong = isXuongRoute(pathname) || portalModules.some((module) => module.key === "xuong");
  const state = useXuongMe(canOpenXuong);
  const me = canOpenXuong && state.status === "ready" ? state.me : null;
  const modules = portalModules.filter(isXuongToolModule);
  return (
    <XuongWorkspaceContext.Provider value={{ hasNavigation: Boolean(me), modules, state }}>
      <XuongTestBar />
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
  const [uiPrefs] = useUiPrefs();
  // Cài đặt giao diện (cỡ chữ, chuyển động, menu thu gọn) chỉ áp cho trang Xưởng; BDTT giữ nguyên.
  useEffect(() => {
    applyUiPrefsToDocument(uiPrefs, pathname ?? "/");
  }, [pathname, uiPrefs]);
  const reduceMotion = uiPrefs.motion === "reduce" && Boolean(pathname && isUiPrefsRoute(pathname));
  return (
    <MotionConfig reducedMotion={reduceMotion ? "always" : "user"}>
      <Toaster position="bottom-right" toastOptions={{ className: "v10-glass-toast" }} />
      {pathname && isXuongWorkspaceRoute(pathname)
        ? <WorkspaceContent pathname={pathname}>{children}</WorkspaceContent>
        : <div id="main-content" tabIndex={-1}>{children}</div>}
    </MotionConfig>
  );
};
