"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { CompanyBrand } from "@/components/CompanyBrand";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Alert, AppLoadingState, Badge, Button, Icon, PageHeader } from "@/components/ui";
import { useXuongWorkspace } from "@/components/xuong/XuongWorkspace";
import type { XuongMe } from "@/hooks/useXuongMe";
import type { AccessiblePortalModule } from "@/lib/portalModules";
import { PORTAL_HOME_HREF } from "@/lib/xuong/navigation";

interface XuongShellProps {
  readonly eyebrow?: string;
  readonly title: string;
  readonly description?: string;
  readonly actions?: ReactNode;
  readonly children: (me: XuongMe, modules: readonly AccessiblePortalModule[]) => ReactNode;
}

const logout = async (): Promise<void> => {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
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

export const XuongShell = ({
  eyebrow,
  title,
  description,
  actions,
  children
}: XuongShellProps): React.ReactElement => {
  const router = useRouter();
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
  return (
    <main className="min-w-0 px-4 py-4 lg:px-6 lg:py-5">
      <div className="flex min-w-0 flex-wrap items-start gap-3">
        <PageHeader className="min-w-0 flex-[1_1_22rem]" description={description} eyebrow={eyebrow} title={title} />
        <XuongAccountMenu name={me.actor.fullName} />
      </div>
      {me.scopeLabel || actions ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {me.scopeLabel ? <Badge tone="info">{me.scopeLabel}</Badge> : null}
          {actions}
        </div>
      ) : null}
      <div className="mt-4 flex min-w-0 flex-col gap-4">{children(me, modules)}</div>
    </main>
  );
};
