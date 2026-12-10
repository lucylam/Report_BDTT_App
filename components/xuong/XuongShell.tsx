"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useSyncExternalStore } from "react";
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
  readonly eyebrow?: string;
  readonly title: string;
  readonly description?: string;
  readonly actions?: ReactNode;
  /** Thu menu trái thành dải biểu tượng (vd Bảng tháng nghỉ phép cần đủ chỗ cho 31 ngày). Người dùng mở rộng lại được, nhớ trên trình duyệt. */
  readonly compactNav?: boolean;
  /** modules: công tác của cổng chung người dùng được cấp (BDTT, AM...), trừ chính Cổng Xưởng. */
  readonly children: (me: XuongMe, modules: readonly AccessiblePortalModule[]) => ReactNode;
}

const NAV_EXPANDED_KEY = "xuong-nav-expanded";
const NAV_EXPANDED_EVENT = "xuong-nav-expanded-change";

// Lựa chọn mở rộng/thu gọn menu lưu ở localStorage; đọc qua useSyncExternalStore để máy chủ và lần vẽ đầu luôn là "thu gọn".
const subscribeNavExpanded = (onChange: () => void): (() => void) => {
  window.addEventListener("storage", onChange);
  window.addEventListener(NAV_EXPANDED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(NAV_EXPANDED_EVENT, onChange);
  };
};
const readNavExpanded = (): boolean => {
  try {
    return window.localStorage.getItem(NAV_EXPANDED_KEY) === "1";
  } catch {
    return false;
  }
};
const readNavExpandedOnServer = (): boolean => false;

const logout = async (): Promise<void> => {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  // Trang chủ cổng tự xóa trạng thái đăng nhập cục bộ khi phiên không còn.
  window.location.assign("/");
};

const XuongAccountMenu = ({ name }: { readonly name: string }): React.ReactElement => {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  return (
    <>
      <Button
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
        variant="secondary"
      >
        <Icon name="account" /> Tài khoản
      </Button>
      <dialog
        aria-labelledby={titleId}
        className="m-auto w-[calc(100%_-_2rem)] max-w-sm rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface)] p-5 text-[var(--foreground)] backdrop:bg-black/50"
        ref={dialog}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold" id={titleId}>{name}</h2>
          <Button onClick={() => dialog.current?.close()} variant="ghost">Đóng</Button>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 border-y border-[var(--line)] py-2">
          <span className="text-sm font-semibold">Giao diện</span>
          <ThemeToggle />
        </div>
        <Button className="mt-4" full onClick={() => void logout()} variant="secondary">
          <Icon name="logout" /> Đăng xuất
        </Button>
      </dialog>
    </>
  );
};

const NavLink = ({ item, active }: { readonly item: XuongNavItem; readonly active: boolean }): React.ReactElement | null => {
  if (!item.href) return null;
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

const RailLink = ({ item, active }: { readonly item: XuongNavItem; readonly active: boolean }): React.ReactElement | null => {
  if (!item.href) return null;
  return (
    <Link
      aria-current={active ? "page" : undefined}
      aria-label={item.label}
      className={cn(
        "focus-ring grid h-11 w-11 place-items-center rounded-xl no-underline transition-colors",
        active
          ? "bg-[var(--primary-soft)] text-[var(--primary-strong)]"
          : "text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
      )}
      href={item.href}
      title={item.label}
    >
      <Icon name={item.icon} />
    </Link>
  );
};

export const XuongShell = ({
  state,
  eyebrow,
  title,
  description,
  actions,
  compactNav = false,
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
  const navExpanded = useSyncExternalStore(subscribeNavExpanded, readNavExpanded, readNavExpandedOnServer);
  const toggleNav = useCallback((): void => {
    try {
      window.localStorage.setItem(NAV_EXPANDED_KEY, readNavExpanded() ? "0" : "1");
    } catch {
      // Trình duyệt chặn localStorage: không đổi được, menu giữ như cũ.
    }
    window.dispatchEvent(new Event(NAV_EXPANDED_EVENT));
  }, []);
  const rail = compactNav && !navExpanded;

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
      <div
        className={cn(
          "app-shell desktop-shell-grid mx-auto min-h-[calc(100dvh-1rem)] w-full overflow-hidden rounded-[var(--radius-panel)] lg:grid",
          rail && "desktop-shell-grid-rail"
        )}
      >
        {rail ? (
          <aside className="hidden border-r border-[var(--line)] bg-[var(--surface)] px-2 py-4 lg:flex lg:flex-col lg:items-center lg:gap-1">
            <Link aria-label="Tổng quan Cổng Xưởng" className="focus-ring rounded-xl p-1" href="/xuong">
              <CompanyBrand variant="compact" />
            </Link>
            <Button aria-label="Mở rộng menu" className="mt-2 h-11 w-11 !px-0" onClick={toggleNav} size="sm" title="Mở rộng menu" variant="ghost">
              <Icon name="panel" />
            </Button>
            <nav aria-label="Điều hướng Cổng Xưởng" className="mt-2 flex flex-col items-center gap-1 border-t border-[var(--line)] pt-3">
              {availableItems.map((item) => <RailLink active={item.key === activeKey} item={item} key={item.key} />)}
            </nav>
          </aside>
        ) : (
        <aside className="hidden border-r border-[var(--line)] bg-[var(--surface)] p-4 lg:flex lg:flex-col">
          <Link className="focus-ring flex items-center gap-2 p-1 font-semibold no-underline" href="/xuong">
            <CompanyBrand variant="compact" />
            <span>Xưởng Điều khiển</span>
          </Link>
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
            {groups.filter((group) => group.items.some((item) => item.href)).map((group) => (
              <div key={group.label}>
                <p className="px-3 text-xs font-semibold text-[var(--text-soft)]">{group.label}</p>
                <div className="mt-1 space-y-1">
                  {group.items.map((item) => <NavLink active={item.key === activeKey} item={item} key={item.key} />)}
                </div>
              </div>
            ))}
          </nav>
          {compactNav ? (
            <Button className="mt-4 self-start" onClick={toggleNav} size="sm" variant="ghost">
              <Icon name="panel" /> Thu gọn menu
            </Button>
          ) : null}
        </aside>
        )}

        <section className="min-w-0">
          <header className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] px-4 py-3 lg:hidden">
            <Link className="focus-ring" href="/xuong"><CompanyBrand variant="compact" /></Link>
            <div className="ml-auto">
              <XuongAccountMenu name={readyMe.actor.fullName} />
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
              <div className="ml-auto hidden lg:block">
                <XuongAccountMenu name={readyMe.actor.fullName} />
              </div>
            </div>
            {readyMe.scopeLabel || actions ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {readyMe.scopeLabel ? <Badge tone="info">{readyMe.scopeLabel}</Badge> : null}
                {actions}
              </div>
            ) : null}
            <div className="mt-4 flex min-w-0 flex-col gap-4">{children(readyMe, modules)}</div>
          </div>
        </section>
      </div>
    </main>
  );
};
