"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, Suspense, useContext, type ReactNode } from "react";
import { CompanyBrand } from "@/components/CompanyBrand";
import { Badge, Icon } from "@/components/ui";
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
  const { actor } = me;
  const groups = getXuongNavigation({
    ...actor,
    profileId: "",
    workMode: "office",
    roles: actor.roles.map((role) => ({ ...role, validFrom: "0000-01-01" }))
  }, modules);
  const activeKey = getActiveNavKey(groups, pathname, search);
  const unavailableCount = countUnavailable(groups);

  return (
    <aside className="xuong-workspace-sidebar">
      <div className="xuong-workspace-sidebar-inner">
        <Link className="focus-ring hidden items-center gap-2 p-1 font-semibold no-underline lg:flex" href="/xuong">
          <CompanyBrand variant="compact" />
          <span>Xưởng Điều khiển</span>
        </Link>
        <div className="mt-4 hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface-muted)] p-3 lg:block">
          <p className="break-words text-sm font-semibold text-[var(--foreground)]">{actor.fullName}</p>
          <p className="mt-0.5 text-xs font-semibold text-[var(--text-muted)]">{actor.employeeId} · {actor.title}</p>
          <div className="mt-2 flex flex-wrap gap-1">
            {actor.roles.map((role) => (
              <Badge key={`${role.role}-${role.scopeUnitId ?? "all"}`} tone="primary">{role.label}</Badge>
            ))}
            {actor.unitName ? <Badge tone="neutral">{actor.unitName}</Badge> : null}
          </div>
        </div>
        <nav aria-label="Điều hướng Cổng Xưởng" className="flex flex-wrap gap-1.5 lg:mt-4 lg:block lg:space-y-4">
          {groups.map((group) => {
            const links = group.items.flatMap((item) => {
              if (!item.href) return [];
              const active = item.key === activeKey;
              return (
                <Link
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "focus-ring flex min-h-11 items-center gap-1.5 rounded-xl border px-2.5 text-sm font-semibold no-underline transition-colors lg:gap-2 lg:border-0 lg:px-3",
                    active
                      ? "border-[var(--primary)] bg-[var(--primary-soft)] text-[var(--foreground)]"
                      : "border-[var(--line)] text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
                  )}
                  href={item.href}
                  key={item.key}
                >
                  <Icon className={active ? "text-[var(--primary-strong)]" : ""} name={item.icon} />
                  <span className="lg:hidden">{item.shortLabel}</span>
                  <span className="hidden min-w-0 flex-1 lg:block">{item.label}</span>
                </Link>
              );
            });
            if (links.length === 0) return null;
            return (
              <div className="contents lg:block" key={group.label}>
                <p className="hidden px-3 text-xs font-semibold text-[var(--text-soft)] lg:block">{group.label}</p>
                <div className="contents lg:mt-1 lg:block lg:space-y-1">{links}</div>
              </div>
            );
          })}
        </nav>
        {unavailableCount > 0 ? (
          <p className="mt-1 text-xs font-semibold text-[var(--text-muted)] lg:hidden">+ {unavailableCount} chức năng sắp có</p>
        ) : null}
        {isTestFeatureEnabled() ? (
          <div className="mt-4 hidden border-t border-[var(--line)] pt-3 lg:block">
            <Link
              className="focus-ring flex min-h-10 items-center gap-2 rounded-xl border border-dashed border-[var(--line)] px-3 text-xs font-semibold text-[var(--text-muted)] no-underline transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
              href="/xuong/test"
            >
              <Icon name="demo" />
              <span>Chế độ Test (đóng vai)</span>
            </Link>
          </div>
        ) : null}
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
      <div className={me ? "xuong-workspace" : undefined}>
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
  return pathname && isXuongWorkspaceRoute(pathname)
    ? <WorkspaceContent pathname={pathname}>{children}</WorkspaceContent>
    : <div id="main-content" tabIndex={-1}>{children}</div>;
};
