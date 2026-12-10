"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AccountMenu } from "@/components/AccountMenu";
import { CompanyBrand } from "@/components/CompanyBrand";
import { DeveloperMark } from "@/components/DeveloperMark";
import { GlobalNotifications } from "@/components/GlobalNotifications";
import {
  MobileAppHeader,
  MobileBottomNavigation
} from "@/components/MobileAppChrome";
import { ModeSwitch } from "@/components/ModeSwitch";
import { ModuleSwitcher } from "@/components/ModuleSwitcher";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Alert, Icon, PageHeader, Select } from "@/components/ui";
import { useXuongWorkspace } from "@/components/xuong/XuongWorkspace";
import { campaignStatusLabels } from "@/lib/campaigns";
import {
  canViewPersonnelOrg,
  isDataAdminAccount,
  isReadOnlyBdttAccount,
  isZoneViewerAccount
} from "@/lib/permissions";
import { cn } from "@/lib/ui";
import type { AuthAccount, CampaignSummary } from "@/types/domain";

interface AdminShellProps {
  readonly account: AuthAccount;
  readonly title: string;
  readonly subtitle: string;
  readonly children: ReactNode;
  readonly onLogout: () => void;
  readonly campaigns?: readonly CampaignSummary[];
  readonly selectedCampaign?: CampaignSummary | null;
  readonly onCampaignChange?: (campaignId: string) => Promise<void>;
}

const links = [
  { href: "/admin", label: "Tổng quan", shortLabel: "Tổng quan", icon: "dashboard" },
  { href: "/admin/tasks", label: "WorkOrder", shortLabel: "WorkOrder", icon: "workorder" },
  { href: "/admin/personnel", label: "Sơ đồ nhân sự", shortLabel: "Nhân sự", icon: "people", personnelAdminOnly: true },
  { href: "/admin/upload", label: "Dữ liệu", shortLabel: "Dữ liệu", icon: "database", dataAdminOnly: true }
] as const;

export const AdminShell = ({
  account,
  title,
  subtitle,
  children,
  onLogout,
  campaigns = [],
  selectedCampaign,
  onCampaignChange
}: AdminShellProps): React.ReactElement => {
  const pathname = usePathname();
  const { hasNavigation } = useXuongWorkspace();
  const readOnlyZoneViewer = isZoneViewerAccount(account);
  const readOnlyAccount = isReadOnlyBdttAccount(account);
  const supervisionHref = readOnlyZoneViewer ? "/admin/tasks" : "/admin";
  const visibleLinks = links.filter(
    (link) =>
      (!readOnlyZoneViewer || link.href === "/admin/tasks") &&
      (!("dataAdminOnly" in link) || !link.dataAdminOnly || isDataAdminAccount(account)) &&
      (!("personnelAdminOnly" in link) ||
        !link.personnelAdminOnly ||
        canViewPersonnelOrg(account))
  );
  const campaignYear = selectedCampaign?.year ?? new Date().getFullYear();
  const campaignSelect = campaigns.length > 1 && onCampaignChange ? (
    <label className="block min-w-48">
      <span className="sr-only">Chọn đợt BDTT</span>
      <Select
        aria-label="Chọn đợt BDTT"
        onChange={(event) => void onCampaignChange(event.target.value)}
        value={selectedCampaign?.id ?? ""}
      >
        {campaigns.map((campaign) => (
          <option key={campaign.id} value={campaign.id}>{campaign.code} · {campaignStatusLabels[campaign.status]}</option>
        ))}
      </Select>
    </label>
  ) : null;
  const activeLink = (href: string): boolean => href === "/admin" ? pathname === href : pathname.startsWith(href);
  const sectionLinks = (
    <nav
      aria-label="Điều hướng giám sát"
      className={hasNavigation ? "flex flex-wrap gap-1" : "mt-4 flex-1 space-y-1"}
    >
      {!hasNavigation ? (
        <p className="px-3 text-xs font-medium uppercase tracking-[0.08em] text-[var(--text-soft)]">Chức năng BDTT</p>
      ) : null}
      {visibleLinks.map((link) => {
        const active = activeLink(link.href);
        return (
          <Link
            aria-current={active ? "page" : undefined}
            className={cn(
              "focus-ring flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold no-underline",
              active
                ? "bg-[var(--primary-soft)] text-[var(--foreground)]"
                : "text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
            )}
            href={link.href}
            key={link.href}
          >
            <Icon className={active ? "text-[var(--primary-strong)]" : ""} name={link.icon} />
            <span>{link.label}</span>
          </Link>
        );
      })}
      {!hasNavigation ? (
        <Link className="focus-ring flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-[var(--text-muted)] no-underline hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]" href="/help">
          <Icon name="help" /> Trợ giúp
        </Link>
      ) : null}
    </nav>
  );

  return (
    <main className="mobile-native-page admin-mobile-page min-h-dvh w-full max-w-[100vw] overflow-x-hidden px-2 pb-[calc(var(--mobile-bottom-nav-height)+var(--safe-bottom)+0.75rem)] pt-2 sm:px-3 sm:pt-3 lg:p-3 2xl:p-4">
      <div className="app-shell mobile-native-shell desktop-shell-grid mx-auto min-h-[calc(100dvh-1rem)] w-full max-w-none overflow-hidden rounded-[var(--radius-panel)] lg:grid lg:min-h-[calc(100dvh-1.5rem)] 2xl:min-h-[calc(100dvh-2rem)]">
        {!hasNavigation ? (
          <aside className="desktop-sidebar-safe hidden border-r border-[var(--line)] bg-[var(--surface)] p-4 lg:flex lg:flex-col">
            <Link className="focus-ring p-1" href="/"><CompanyBrand variant="sidebar" /></Link>
            <ModuleSwitcher activeModule="bdtt" bdttHref={supervisionHref} className="mt-4" compact />
            {sectionLinks}
            <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface-muted)] p-3">
              <p className="text-xs font-medium uppercase text-[var(--text-soft)]">Phiên giám sát</p>
              <p className="mt-2 break-words text-sm font-semibold text-[var(--foreground)]">{account.fullName}</p>
              <p className="mt-0.5 break-words text-xs font-semibold text-[var(--text-muted)]">{account.orgTitle}</p>
            </div>
            <DeveloperMark className="mt-3" compact />
          </aside>
        ) : null}

        <section className="min-w-0">
          <MobileAppHeader
            account={account}
            accountStatusLabel={readOnlyAccount ? "Chỉ xem" : "Phiên giám sát"}
            activeModule="bdtt"
            bdttHref={supervisionHref}
            contextAction={
              <ModeSwitch
                activeMode="supervision"
                className="w-full max-w-none text-[11px]"
                showSupervision
                showWorkspace={!readOnlyAccount}
                supervisionHref={supervisionHref}
                supervisionLabel={readOnlyZoneViewer ? "WorkOrder" : "Giám sát"}
              />
            }
            onLogout={onLogout}
            title={`BDTT ${campaignYear}`}
          />
          <header className="hidden px-5 py-5 lg:block">
            <div className="flex min-w-0 flex-wrap items-start gap-3">
              <PageHeader className="min-w-0 flex-[1_1_22rem]" description={subtitle} eyebrow={`Giám sát · BDTT ${campaignYear}`} title={title} />
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                {campaignSelect}
                <Link aria-label="Mở trợ giúp" className="focus-ring pressable icon-button" href="/help"><Icon name="help" /></Link>
                <GlobalNotifications />
                <ThemeToggle />
                <ModeSwitch
                  activeMode="supervision"
                  showSupervision
                  showWorkspace={!readOnlyAccount}
                  supervisionHref={supervisionHref}
                  supervisionLabel={readOnlyZoneViewer ? "WorkOrder" : "Giám sát"}
                />
                <AccountMenu account={account} onLogout={onLogout} statusLabel={readOnlyAccount ? "Chỉ xem" : "Phiên giám sát"} />
              </div>
            </div>
            {hasNavigation ? <div className="mt-3 border-t border-[var(--line)] pt-2">{sectionLinks}</div> : null}
          </header>
          <div className="min-w-0 px-4 py-4 lg:px-5 lg:pb-6 lg:pt-0">
            <div className="mx-auto flex w-full max-w-none min-w-0 flex-col gap-4 lg:gap-5">
              {campaignSelect ? <div className="lg:hidden [&>label]:w-full">{campaignSelect}</div> : null}
              {selectedCampaign && selectedCampaign.status !== "active" ? (
                <Alert tone={selectedCampaign.status === "correction" ? "warning" : "info"}>
                  {selectedCampaign.code} · {campaignStatusLabels[selectedCampaign.status]}. {selectedCampaign.status === "correction" ? "Chỉ DATA admin được hiệu chỉnh." : "Dữ liệu đang ở chế độ chỉ xem."}
                </Alert>
              ) : null}
              {children}
            </div>
          </div>
        </section>
      </div>

      <MobileBottomNavigation
        ariaLabel="Điều hướng giám sát"
        items={visibleLinks.map((link) => ({
          active: activeLink(link.href),
          href: link.href,
          icon: link.icon,
          key: link.href,
          label: link.shortLabel
        }))}
      />
    </main>
  );
};
