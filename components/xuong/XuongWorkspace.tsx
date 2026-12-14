"use client";

import { motion, MotionConfig } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, Suspense, useContext, useMemo, useState, type ReactNode } from "react";
import { Toaster } from "sonner";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Icon } from "@/components/ui";
import { V10SidebarProfile } from "@/components/v10/V10Visuals";
import { ensureTestFetchInterceptor, isTestFeatureEnabled, XuongTestBar } from "@/components/xuong/XuongTestBar";
import { usePortalModules } from "@/hooks/usePortalModules";
import { useXuongMe, type XuongMe } from "@/hooks/useXuongMe";
import type { AccessiblePortalModule } from "@/lib/portalModules";
import { cn } from "@/lib/ui";
import {
  countUnavailable,
  getActiveNavKey,
  getXuongNavigation,
  isXuongRoute,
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
  const unavailableCount = countUnavailable(groups);
  const q = navQuery.trim().toLowerCase();

  return (
    <aside className="xuong-workspace-sidebar v10-sidebar">
      <div className="xuong-workspace-sidebar-inner">
        <div className="flex items-center justify-between gap-2">
          <Link className="focus-ring flex min-w-0 items-center gap-2.5 p-1 font-semibold text-white no-underline" href="/xuong">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/95 p-1 shadow-sm">
              <Image alt="PVCFC" className="h-full w-full object-contain" height={36} src="/brand/pvcfc-logo.png" width={36} />
            </span>
            <span className="min-w-0">
              <span className="block text-[13px] font-bold leading-tight text-white">Xưởng Điều khiển</span>
              <span className="block text-[11px] font-medium text-[var(--v10-sidebar-muted)]">Cổng vận hành V10</span>
            </span>
          </Link>
          <div className="flex items-center gap-1 lg:hidden">
            <ThemeToggle className="!h-9 !w-9 !min-h-9 !min-w-9 !border-white/15 !bg-white/10 !text-white hover:!bg-white/20" />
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

        <nav aria-label="Điều hướng Cổng Xưởng" className="mt-2.5 flex flex-wrap gap-1.5 lg:mt-4 lg:block lg:flex-1 lg:space-y-4 lg:overflow-y-auto lg:pr-0.5">
          {groups.map((group) => {
            const links = group.items.flatMap((item) => {
              if (!item.href) return [];
              if (q && !item.label.toLowerCase().includes(q) && !item.shortLabel.toLowerCase().includes(q)) return [];
              const active = item.key === activeKey;
              return (
                <Link
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "v10-nav-item focus-ring",
                    "lg:w-full"
                  )}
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
                  <span className="lg:hidden">{item.shortLabel}</span>
                  <span className="hidden min-w-0 flex-1 lg:block">{item.label}</span>
                </Link>
              );
            });
            if (links.length === 0) return null;
            return (
              <div className="contents lg:block" key={group.label}>
                <p className="v10-nav-group-label hidden px-2.5 pb-1 lg:block">{group.label}</p>
                <div className="contents lg:block lg:space-y-1">{links}</div>
              </div>
            );
          })}
        </nav>

        {unavailableCount > 0 ? (
          <p className="mt-1.5 text-[11px] font-medium text-[var(--v10-sidebar-muted)] lg:hidden">+ {unavailableCount} chức năng sắp mở</p>
        ) : null}

        <div className="mt-3 hidden space-y-2.5 border-t border-[var(--v10-sidebar-border)] pt-3 lg:block">
          {isTestFeatureEnabled() ? (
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
