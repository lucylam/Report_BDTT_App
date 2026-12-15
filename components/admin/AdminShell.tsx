"use client";

import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { AccountMenu } from "@/components/AccountMenu";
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
import { V10PageMotion, V10SidebarProfile, V10TopBar } from "@/components/v10/V10Visuals";
import { useXuongWorkspace } from "@/components/xuong/XuongWorkspace";
import { campaignStatusLabels } from "@/lib/campaigns";
import {
  canViewPersonnelOrg,
  isDataAdminAccount,
  isReadOnlyBdttAccount,
  isZoneViewerAccount
} from "@/lib/permissions";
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
      className={hasNavigation ? "v10-pill-tabs" : "mt-4 min-h-0 flex-1 space-y-1 overflow-y-auto pr-0.5"}
    >
      {!hasNavigation ? (
        <p className="v10-nav-group-label px-2.5 pb-1">Chức năng BDTT</p>
      ) : null}
      {visibleLinks.map((link) => {
        const active = activeLink(link.href);
        return (
          <Link
            aria-current={active ? "page" : undefined}
            className={
              hasNavigation
                ? "v10-pill-tab focus-ring inline-flex items-center gap-1.5 no-underline"
                : "v10-nav-item focus-ring w-full"
            }
            data-active={active ? "true" : undefined}
            href={link.href}
            key={link.href}
          >
            {active ? (
              <motion.span
                className={hasNavigation ? "v10-pill-tab-bg" : "v10-nav-active-glass"}
                layoutId="bdtt-admin-nav-active"
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
              />
            ) : null}
            <Icon className="h-4 w-4 shrink-0" name={link.icon} strokeWidth={1.85} />
            <span>{link.label}</span>
          </Link>
        );
      })}
      {!hasNavigation ? (
        <Link className="v10-nav-item focus-ring w-full" data-active={pathname === "/help" ? "true" : undefined} href="/help">
          <Icon className="h-4 w-4 shrink-0" name="help" strokeWidth={1.85} />
          <span>Trợ giúp</span>
        </Link>
      ) : null}
    </nav>
  );

  return (
    <main className="mobile-native-page admin-mobile-page min-h-dvh w-full max-w-[100vw] overflow-x-clip px-2 pb-[calc(var(--mobile-bottom-nav-height)+var(--safe-bottom)+0.75rem)] pt-2 sm:px-3 sm:pt-3 lg:p-3 2xl:p-4">
      <div className="app-shell v10-shell mobile-native-shell desktop-shell-grid mx-auto min-h-[calc(100dvh-1rem)] w-full max-w-none overflow-clip rounded-[var(--radius-panel)] lg:grid lg:min-h-[calc(100dvh-1.5rem)] 2xl:min-h-[calc(100dvh-2rem)]">
        {!hasNavigation ? (
          <aside className="v10-sidebar desktop-sidebar-safe hidden border-r p-4 lg:sticky lg:top-3 lg:flex lg:h-[calc(100dvh-1.5rem)] lg:flex-col lg:self-start 2xl:top-4 2xl:h-[calc(100dvh-2rem)]">
            <Link className="focus-ring flex items-center gap-2.5 p-1 text-white no-underline" href="/">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/95 p-1 shadow-sm">
                <Image alt="PVCFC" className="h-full w-full object-contain" height={36} src="/brand/pvcfc-logo.png" width={36} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-bold leading-tight text-white">Xưởng Điều khiển</span>
                <span className="block truncate text-[11px] font-medium text-[var(--v10-sidebar-muted)]">Giám sát BDTT {campaignYear}</span>
              </span>
            </Link>
            <ModuleSwitcher activeModule="bdtt" bdttHref={supervisionHref} className="mt-4" compact darkSurface />
            {sectionLinks}
            <div className="mt-3 space-y-2 border-t border-[var(--v10-sidebar-border)] pt-3">
              <V10SidebarProfile
                extraActions={
                  <ThemeToggle className="!h-8 !w-8 !min-h-8 !min-w-8 !flex-none !rounded-lg !border-white/15 !bg-white/10 !text-white hover:!bg-white/20" />
                }
                fullName={account.fullName}
                onLogout={onLogout}
                subtitle={account.orgTitle}
              />
              <DeveloperMark className="!text-[var(--v10-sidebar-muted)] opacity-80" compact />
            </div>
          </aside>
        ) : null}

        <section className="min-w-0 bg-transparent">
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
          <div className="hidden lg:block">
            <V10TopBar
              contextPill={hasNavigation ? `Xưởng Điều khiển · BDTT ${campaignYear}` : `Giám sát · BDTT ${campaignYear}`}
              rightSlot={
                <>
                  {campaignSelect}
                  <Link aria-label="Mở trợ giúp" className="focus-ring pressable icon-button !h-9 !w-9 !min-h-9 !min-w-9 !rounded-full" href="/help"><Icon className="h-4 w-4" name="help" /></Link>
                  <GlobalNotifications />
                  <ModeSwitch
                    activeMode="supervision"
                    showSupervision
                    showWorkspace={!readOnlyAccount}
                    supervisionHref={supervisionHref}
                    supervisionLabel={readOnlyZoneViewer ? "WorkOrder" : "Giám sát"}
                  />
                  <AccountMenu account={account} onLogout={onLogout} statusLabel={readOnlyAccount ? "Chỉ xem" : "Phiên giám sát"} />
                </>
              }
            />
            <header className="px-6 pt-5 pb-3">
              <PageHeader className="min-w-0" description={subtitle} title={title} />
              {hasNavigation ? <div className="mt-3">{sectionLinks}</div> : null}
            </header>
          </div>
          <div className="min-w-0 px-4 py-4 lg:px-5 lg:pb-6 lg:pt-0">
            <div className="mx-auto flex w-full max-w-none min-w-0 flex-col gap-4 lg:gap-5">
              {campaignSelect ? <div className="lg:hidden [&>label]:w-full">{campaignSelect}</div> : null}
              {selectedCampaign && selectedCampaign.status !== "active" ? (
                <Alert tone={selectedCampaign.status === "correction" ? "warning" : "info"}>
                  {selectedCampaign.code} · {campaignStatusLabels[selectedCampaign.status]}. {selectedCampaign.status === "correction" ? "Chỉ DATA admin được hiệu chỉnh." : "Dữ liệu đang ở chế độ chỉ xem."}
                </Alert>
              ) : null}
              <V10PageMotion className="flex min-w-0 flex-col gap-4 lg:gap-5" key={pathname}>{children}</V10PageMotion>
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
