"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { CompanyBrand } from "@/components/CompanyBrand";
import { GlobalNotifications } from "@/components/GlobalNotifications";
import { Alert, AppLoadingState, Button, PageHeader } from "@/components/ui";
import { V10PageMotion, V10TopBar } from "@/components/v10/V10Visuals";
import { useXuongWorkspace } from "@/components/xuong/XuongWorkspace";
import type { XuongMe } from "@/hooks/useXuongMe";
import type { AccessiblePortalModule } from "@/lib/portalModules";
import { PORTAL_HOME_HREF } from "@/lib/xuong/navigation";
import { getXuongToday } from "@/lib/xuong/permissions";
import { isoWeekOf, weekNumber } from "@/lib/xuong/weekly/week";

interface XuongShellProps {
  readonly eyebrow?: string;
  readonly title: string;
  readonly description?: string;
  readonly actions?: ReactNode;
  readonly primaryAction?: ReactNode;
  readonly hideDefaultHeader?: boolean;
  readonly hideMobileTopBar?: boolean;
  readonly children: (me: XuongMe, modules: readonly AccessiblePortalModule[]) => ReactNode;
}

/** Người đang được ủy quyền: dải báo "Đang thay ..." trên mọi trang Xưởng. */
const DelegationBanner = ({ me }: { readonly me: XuongMe }): React.ReactElement | null => {
  const acting = me.actor.roles.filter((role) => role.role === "unit_head" && role.delegatedBy);
  if (!acting.length) return null;
  const fmt = (iso: string | null): string => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");
  return (
    <Alert tone="info">
      {acting.map((role) => (
        <span className="block" key={`${role.scopeUnitId}-${role.delegatedBy}`}>
          Bạn đang được ủy quyền {role.label} thay {role.delegatedByName ?? role.delegatedBy}
          {role.validTo ? ` đến hết ${fmt(role.validTo)}` : ""}. Mọi thao tác được ghi nhật ký.
        </span>
      ))}
    </Alert>
  );
};

export const XuongShell = ({
  eyebrow,
  title,
  description,
  actions,
  primaryAction,
  hideDefaultHeader = false,
  hideMobileTopBar = false,
  children
}: XuongShellProps): React.ReactElement => {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const { modules, state } = useXuongWorkspace();

  useEffect(() => {
    if (state.status === "unauthorized") router.replace("/login");
  }, [router, state.status]);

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

  if (state.status !== "ready") {
    return <AppLoadingState description="Đang kiểm tra tài khoản và phạm vi." title="Đang mở Cổng Xưởng" />;
  }

  const { me } = state;
  const currentWeek = weekNumber(isoWeekOf(getXuongToday()));

  const hasMobileTopControls = !hideMobileTopBar && Boolean(actions || primaryAction);

  return (
    <div className="flex min-w-0 flex-col">
      <V10TopBar
        className={hasMobileTopControls ? undefined : "hidden lg:block"}
        contextPill={`Tuần ${currentWeek}${me.scopeLabel ? ` · ${me.scopeLabel}` : ""}`}
        primaryAction={primaryAction}
        rightSlot={
          <>
            {actions}
            <span className="hidden lg:inline-flex">
              <GlobalNotifications />
            </span>
          </>
        }
      />
      <main className="min-w-0 px-3 py-3.5 sm:px-4 sm:py-5 lg:px-6 lg:py-6">
        <V10PageMotion key={pathname}>
          {!hideDefaultHeader ? (
            <PageHeader className="min-w-0" description={description} eyebrow={eyebrow} title={title} />
          ) : null}
          <div className={hideDefaultHeader ? "flex min-w-0 flex-col gap-4 lg:gap-5" : "mt-3.5 flex min-w-0 flex-col gap-4 lg:mt-5 lg:gap-5"}>
            <DelegationBanner me={me} />
            {children(me, modules)}
          </div>
        </V10PageMotion>
      </main>
    </div>
  );
};
