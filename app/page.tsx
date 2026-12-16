"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AccountMenu } from "@/components/AccountMenu";
import { LoginScreen } from "@/components/auth/LoginScreen";
import { CompanyBrand } from "@/components/CompanyBrand";
import { GlobalNotifications } from "@/components/GlobalNotifications";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Alert, AppLoadingState, Badge, Icon, type IconName } from "@/components/ui";
import { getVietnameseGreeting, V10GreetingHeader, V10TopBar } from "@/components/v10/V10Visuals";
import { isTestAccountSession } from "@/components/xuong/XuongTestBar";
import { isSessionOnlyAppData, useAppData } from "@/hooks/useAppData";
import { usePortalModules } from "@/hooks/usePortalModules";
import { formatViDate, getOperationalReportDate } from "@/lib/date";
import { calculateMetrics } from "@/lib/progress";
import { isReadOnlyBdttAccount, isZoneViewerAccount } from "@/lib/permissions";
import { cn } from "@/lib/ui";
import { getXuongPortalRedirect } from "@/lib/xuong/navigation";
import { readUiPrefs, resolveStartPage } from "@/lib/uiPrefs";

interface CockpitResponse {
  readonly ok?: boolean;
  readonly error?: string;
  readonly unreadNotifications?: number;
  readonly am?: {
    readonly active: number;
    readonly waitingReview: number;
    readonly needsRevision: number;
    readonly overdue: number;
  };
}

const HomePage = (): React.ReactElement => {
  const router = useRouter();
  // Trang chủ chỉ cần biết ai đang đăng nhập; riêng admin cần đủ dữ liệu để tính chỉ số BDTT.
  const { currentAccount, data, login, logout, refreshRemoteData } = useAppData({ sessionOnly: true });
  // Gọi danh sách công tác ngay khi mở trang, song song với kiểm tra phiên (không chờ nhau).
  const { modules, loading, error } = usePortalModules(Boolean(currentAccount));
  const [cockpit, setCockpit] = useState<CockpitResponse | null>(null);
  const [isCongChung, setIsCongChung] = useState<boolean>(false);
  const reportDate = getOperationalReportDate();
  const readOnlyZoneViewer = isZoneViewerAccount(currentAccount);
  const readOnlyAccount = isReadOnlyBdttAccount(currentAccount);
  const isExecutive = Boolean(
    currentAccount?.role === "admin" ||
      modules.some((module) => ["leader", "workshop_manager", "web_admin"].includes(module.role ?? ""))
  );
  const needsFullData = currentAccount?.role === "admin" && isSessionOnlyAppData(data);
  const bdttMetrics = useMemo(
    () =>
      data && currentAccount?.role === "admin" && !isSessionOnlyAppData(data)
        ? calculateMetrics(data, reportDate)
        : null,
    [currentAccount?.role, data, reportDate]
  );

  useEffect(() => {
    if (!needsFullData) return;
    void refreshRemoteData().catch((error: unknown) => {
      console.warn("[HomePage.refreshRemoteData]", error);
    });
  }, [needsFullData, refreshRemoteData]);

  useEffect(() => {
    if (isTestAccountSession()) router.replace("/xuong");
  }, [router]);

  useEffect(() => {
    if (currentAccount?.mustChangePassword) router.replace("/change-password");
  }, [currentAccount, router]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setIsCongChung(new URLSearchParams(window.location.search).get("cong") === "chung");
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  // Người Xưởng (được cấp công tác "xuong") mặc định vào Cổng Xưởng; "/?cong=chung" giữ trang này.
  // Tài khoản ngoài Xưởng chỉ có 1 công tác được chuyển thẳng vào công tác đó.
  useEffect(() => {
    if (!currentAccount || currentAccount.mustChangePassword || loading) return;
    const target = getXuongPortalRedirect(modules, window.location.search);
    if (target) {
      // Trang mở đầu chọn trong Cài đặt giao diện (lưu trên máy); không đủ quyền thì về Tổng quan.
      router.replace(resolveStartPage(target, readUiPrefs(), modules.map((module) => module.key)));
      return;
    }
    if (!isCongChung && modules.length === 1 && modules[0]?.href) {
      router.replace(modules[0].href);
    }
  }, [currentAccount, isCongChung, loading, modules, router]);

  useEffect(() => {
    if (!currentAccount) return;
    // Gọi cockpit ngay khi đã đăng nhập, song song với danh sách công tác.
    // Máy chủ tự kiểm quyền (403 nếu không phải lãnh đạo); chỉ hiển thị khi isExecutive.
    let cancelled = false;
    void fetch("/api/cockpit", { cache: "no-store" })
      .then(async (response) => (await response.json().catch(() => ({ ok: false }))) as CockpitResponse)
      .then((payload) => {
        if (!cancelled) setCockpit(payload);
      })
      .catch(() => {
        if (!cancelled) setCockpit({ ok: false, error: "Không kết nối được dữ liệu điều hành." });
      });
    return () => { cancelled = true; };
  }, [currentAccount]);

  if (!data) {
    return (
      <AppLoadingState
        description="Đang kiểm tra phiên đăng nhập..."
        icon="dashboard"
        title="Xưởng Điều khiển"
      />
    );
  }

  if (!currentAccount) {
    return <LoginScreen onLogin={login} />;
  }

  const willAutoRedirect =
    currentAccount.mustChangePassword ||
    (!isCongChung && (loading || modules.some((m) => m.key === "xuong" && m.href.startsWith("/xuong")) || modules.length === 1));

  if (willAutoRedirect) {
    return (
      <AppLoadingState
        description="Đang mở không gian làm việc..."
        icon="dashboard"
        title="Xưởng Điều khiển"
      />
    );
  }

  return (
    <main className="mobile-native-page min-h-dvh w-full max-w-[100vw] overflow-x-hidden px-2 py-2 sm:px-3 sm:py-3 lg:p-4">
      <section className="app-shell v10-shell mobile-native-shell mx-auto flex min-h-[calc(100dvh-1rem)] w-full max-w-none flex-col overflow-hidden rounded-[var(--radius-panel)] sm:min-h-[calc(100dvh-1.5rem)] lg:min-h-[calc(100dvh-2rem)]">
        <header className="v10-sidebar border-b border-[var(--v10-sidebar-border)] px-4 py-3.5 md:px-6">
          <div className="flex min-w-0 flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CompanyBrand className="w-full sm:flex-1 [&_*]:!text-white" variant="sidebar" />
            <div className="flex shrink-0 items-center justify-end gap-2">
              {currentAccount ? <GlobalNotifications darkSurface /> : null}
              <ThemeToggle className="shrink-0 !border-white/15 !bg-white/10 !text-white hover:!bg-white/20" />
              {currentAccount ? (
                <AccountMenu
                  account={currentAccount}
                  darkSurface
                  onLogout={logout}
                  showInstallButton
                  statusLabel="Phiên nội bộ"
                />
              ) : null}
            </div>
          </div>
        </header>

        <V10TopBar
          contextPill="Cổng vận hành nội bộ"
          primaryAction={
            currentAccount ? (
              <Link
                className="v10-cta-pill focus-ring"
                href={currentAccount.role === "admin" || readOnlyAccount ? (readOnlyZoneViewer ? "/admin/tasks" : "/admin") : "/worker"}
              >
                <Icon className="h-4 w-4" name="list" strokeWidth={1.85} />
                <span>{currentAccount.role === "admin" || readOnlyAccount ? "Mở giám sát" : "Nhập liệu hôm nay"}</span>
              </Link>
            ) : null
          }
        />

        <div className="min-w-0 flex-1 bg-transparent p-4 md:p-6">
          <V10GreetingHeader
            greeting={currentAccount ? getVietnameseGreeting(currentAccount.fullName) : "Xưởng Điều khiển"}
            subtitle="Truy cập công tác theo quyền và theo dõi các điểm cần xử lý trong ngày."
          />

          {isExecutive ? (
            <div className="mt-4">
              <ExecutiveCockpit bdtt={bdttMetrics} cockpit={cockpit} reportDate={reportDate} />
            </div>
          ) : null}

          <div className="mt-4 grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
            <section className="v10-card min-w-0 overflow-hidden">
              <header className="border-b border-[var(--v10-card-outer-ring)] px-4 py-3">
                <h2 className="text-[15px] font-semibold text-[var(--foreground)]">
                  {currentAccount ? "Công tác được cấp" : "Đăng nhập hệ thống"}
                </h2>
                <p className="mt-0.5 text-sm text-[var(--text-muted)]">
                  {currentAccount
                    ? "Mỗi công tác có workflow và vai trò nghiệp vụ riêng."
                    : "Đăng nhập một lần để nhận đúng công việc và thông báo theo tài khoản."}
                </p>
              </header>

              {currentAccount && error ? <Alert className="m-3">{error}</Alert> : null}

              {currentAccount ? (
                <div className="grid min-w-0 gap-4 p-4 sm:grid-cols-2">
                  {modules.map((module) => (
                    <ModuleCard
                      description={module.description}
                      href={module.href}
                      icon={module.icon}
                      key={module.key}
                      shortLabel={module.shortLabel}
                      title={module.label}
                    />
                  ))}
                  {loading ? <ModuleCardSkeleton /> : null}
                  {!loading && modules.length === 0 && !error ? (
                    <div className="v10-subcard rounded-xl border-dashed p-4 text-[13.5px] font-medium leading-6 text-[var(--text-muted)] sm:col-span-2">
                      Tài khoản chưa được cấp công tác nào. Liên hệ quản trị viên để kiểm tra phân quyền.
                    </div>
                  ) : null}
                </div>
              ) : data ? (
                <div className="p-4">
                  <Link
                    className="v10-cta-pill focus-ring"
                    href="/login"
                  >
                    <Icon name="account" />
                    Đăng nhập vào hệ thống
                  </Link>
                </div>
              ) : (
                <div className="inline-flex min-h-16 items-center gap-2 p-3 text-sm font-medium text-[var(--text-muted)]">
                  <Icon className="animate-spin" name="loading" />
                  Đang kiểm tra phiên đăng nhập...
                </div>
              )}
            </section>

            <aside className="v10-card overflow-hidden">
              <header className="border-b border-[var(--v10-card-outer-ring)] px-4 py-3">
                <h2 className="text-[15px] font-semibold">Phiên làm việc</h2>
                <p className="mt-0.5 text-sm text-[var(--text-muted)]">Thông tin truy cập hiện tại</p>
              </header>
              <dl className="divide-y divide-[var(--line-soft)] px-4">
                <StatusTile
                  label="Tài khoản"
                  value={currentAccount ? currentAccount.username : data ? "Chưa đăng nhập" : "Đang kiểm tra"}
                />
                <StatusTile
                  label="Công tác"
                  value={currentAccount ? (loading ? "Đang tải" : `${modules.length} được cấp`) : "N/A"}
                />
                <StatusTile label="Ngày báo cáo" value={formatViDate(reportDate)} />
              </dl>
            </aside>
          </div>
        </div>
      </section>
    </main>
  );
};

const StatusTile = ({
  label,
  value
}: {
  readonly label: string;
  readonly value: string;
}): React.ReactElement => (
  <div className="flex items-center justify-between gap-3 py-2.5">
    <dt className="text-xs font-medium uppercase tracking-[0.08em] text-[var(--text-soft)]">{label}</dt>
    <dd className="min-w-0 break-words text-right text-sm font-semibold text-[var(--foreground)]">{value}</dd>
  </div>
);

const ModuleCard = ({
  description,
  href,
  icon,
  shortLabel,
  title
}: {
  readonly description: string;
  readonly href: string;
  readonly icon: IconName;
  readonly shortLabel: string;
  readonly title: string;
}): React.ReactElement => (
  <Link
    className="v10-card v10-card-interactive mobile-module-card focus-ring group grid min-h-20 min-w-0 grid-cols-[2.75rem_minmax(0,1fr)_auto] items-start gap-3 p-4 text-[var(--foreground)] no-underline"
    href={href}
  >
      <span className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-field)] bg-[var(--primary-soft)] text-[var(--primary-strong)]">
        <Icon name={icon} />
      </span>
    <span className="block min-w-0">
      <span className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="min-w-0 break-words text-base font-semibold">{title}</span>
        <Badge tone="neutral">{shortLabel}</Badge>
      </span>
      <span className="mt-0.5 block break-words text-sm font-normal leading-5 text-[var(--text-muted)]">
        {description}
      </span>
    </span>
    <span className="inline-flex h-9 w-9 items-center justify-center text-[var(--primary-strong)]">
      <Icon className="h-4 w-4 -rotate-90" name="chevronDown" />
    </span>
  </Link>
);

const ExecutiveCockpit = ({
  bdtt,
  cockpit,
  reportDate
}: {
  readonly bdtt: ReturnType<typeof calculateMetrics> | null;
  readonly cockpit: CockpitResponse | null;
  readonly reportDate: string;
}): React.ReactElement => {
  const cockpitStatus = cockpit === null ? "loading" : cockpit.ok === false ? "error" : "ready";
  const toneClass = {
    danger: "text-[var(--danger)]",
    warning: "text-[var(--warning-strong)]",
    info: "text-[var(--info)]",
    primary: "text-[var(--primary-strong)]"
  } as const;
  const metrics = [
    { label: "BDTT quá hạn", value: bdtt?.overdue ?? "N/A", tone: "danger" },
    { label: "Chưa báo cáo", value: bdtt?.unsubmittedWorkers ?? "N/A", tone: "warning" },
    { label: "AM chờ duyệt", value: cockpit?.am?.waitingReview ?? "N/A", tone: "info" },
    { label: "AM quá hạn", value: cockpit?.am?.overdue ?? "N/A", tone: "danger" },
    { label: "AM cần bổ sung", value: cockpit?.am?.needsRevision ?? "N/A", tone: "warning" },
    { label: "Thông báo mới", value: cockpit?.unreadNotifications ?? "N/A", tone: "primary" }
  ] as const;
  return (
    <section aria-labelledby="executive-cockpit-title" className="v10-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--v10-card-outer-ring)] px-4 py-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--v10-emerald-text)]">Điều hành</p>
          <h2 className="mt-0.5 text-[15px] font-semibold" id="executive-cockpit-title">Tổng hợp cần xử lý</h2>
          <p className="mt-0.5 text-[13px] text-[var(--text-muted)]">Điểm cần quyết định trong ngày · {formatViDate(reportDate)}</p>
        </div>
        <Badge solid tone={cockpitStatus === "loading" ? "neutral" : cockpitStatus === "error" ? "warning" : (bdtt?.overdue ?? 0) + (cockpit?.am?.overdue ?? 0) > 0 ? "danger" : "success"}>
          {cockpitStatus === "loading" ? "Đang tổng hợp" : cockpitStatus === "error" ? "Chưa tải được" : (bdtt?.overdue ?? 0) + (cockpit?.am?.overdue ?? 0) > 0 ? "Cần xử lý" : "Trong kiểm soát"}
        </Badge>
      </div>
      <div className="grid grid-cols-2 gap-2.5 p-3.5 md:grid-cols-3 xl:grid-cols-6">
        {metrics.map((metric) => (
          <div className="v10-subcard px-3.5 py-2.5" key={metric.label}>
            <p className="text-[12px] font-medium text-[var(--text-muted)]">{metric.label}</p>
            <p className={cn("mt-1 text-xl font-semibold tabular-nums", toneClass[metric.tone])}>{metric.value}</p>
          </div>
        ))}
      </div>
    </section>
  );
};

const ModuleCardSkeleton = (): React.ReactElement => (
  <div
    aria-label="Đang tải công tác"
    className="v10-subcard min-h-16 animate-pulse rounded-xl p-3"
  >
    <div className="h-4 w-2/3 rounded-full bg-[var(--line)]" />
    <div className="mt-3 h-3 w-full rounded-full bg-[var(--line)]" />
  </div>
);

export default HomePage;
