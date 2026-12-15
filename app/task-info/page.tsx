"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AccountMenu } from "@/components/AccountMenu";
import { GlobalNotifications } from "@/components/GlobalNotifications";
import { MobileAppHeader } from "@/components/MobileAppChrome";
import { ModeSwitch } from "@/components/ModeSwitch";
import { TaskInformationView } from "@/components/task-info/TaskInformationView";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AppLoadingState, PageHeader } from "@/components/ui";
import { V10TopBar } from "@/components/v10/V10Visuals";
import { useXuongWorkspace } from "@/components/xuong/XuongWorkspace";
import { useAppData } from "@/hooks/useAppData";
import { isReadOnlyBdttAccount, isZoneViewerAccount } from "@/lib/permissions";

const TaskInfoPage = (): React.ReactElement => {
  const router = useRouter();
  const { hasNavigation } = useXuongWorkspace();
  const { currentAccount, data, logout } = useAppData();

  useEffect(() => {
    if (!data) return;
    if (!currentAccount) router.replace("/login");
    if (currentAccount?.mustChangePassword) router.replace("/change-password");
  }, [currentAccount, data, router]);

  if (!data || !currentAccount || currentAccount.mustChangePassword) {
    return <AppLoadingState title="Đang tải lịch BDTT" />;
  }

  const campaign = data.selectedCampaign ?? data.activeCampaign;
  if (!campaign) {
    return <AppLoadingState title="Chưa có đợt BDTT để hiển thị" />;
  }

  const readOnlyZoneViewer = isZoneViewerAccount(currentAccount);
  const readOnlyAccount = isReadOnlyBdttAccount(currentAccount);
  const showSupervision = currentAccount.role === "admin" || readOnlyAccount;
  const supervisionHref = readOnlyZoneViewer ? "/admin/tasks" : "/admin";

  return (
    <main className="mobile-native-page min-h-dvh w-full max-w-[100vw] overflow-x-hidden px-2 pb-2 pt-2 sm:px-3 sm:pt-3 lg:p-3 2xl:p-4">
      <div className="app-shell v10-shell mobile-native-shell mx-auto min-h-[calc(100dvh-1rem)] w-full max-w-none overflow-hidden rounded-[var(--radius-panel)] lg:min-h-[calc(100dvh-1.5rem)] 2xl:min-h-[calc(100dvh-2rem)]">
        <MobileAppHeader
          account={currentAccount}
          accountStatusLabel="Thông tin"
          activeModule="bdtt"
          bdttHref="/task-info"
          contextAction={
            <ModeSwitch
              activeMode="taskInfo"
              className="w-full max-w-none text-[11px]"
              showSupervision={showSupervision}
              showWorkspace={!readOnlyAccount}
              supervisionHref={supervisionHref}
              supervisionLabel={readOnlyZoneViewer ? "WorkOrder" : "Giám sát"}
            />
          }
          onLogout={logout}
          showInstallButton
          title={`Thông tin ${campaign.code}`}
        />

        <div className="hidden lg:block">
          <V10TopBar
            contextPill={hasNavigation ? `Xưởng Điều khiển · Lịch ${campaign.code}` : `Thông tin · ${campaign.code}`}
            rightSlot={
              <>
                <GlobalNotifications />
                {!hasNavigation ? <ThemeToggle className="!h-9 !w-9 !min-h-9 !min-w-9 !rounded-full" /> : null}
                <ModeSwitch
                  activeMode="taskInfo"
                  showSupervision={showSupervision}
                  showWorkspace={!readOnlyAccount}
                  supervisionHref={supervisionHref}
                  supervisionLabel={readOnlyZoneViewer ? "WorkOrder" : "Giám sát"}
                />
                <AccountMenu
                  account={currentAccount}
                  onLogout={logout}
                  showInstallButton
                  statusLabel="Thông tin"
                />
              </>
            }
          />
          <header className="px-6 pt-5 pb-3">
            <PageHeader
              className="min-w-0"
              description="Lịch dừng và khởi động Nhà máy"
              title="Thông tin kế hoạch"
            />
          </header>
        </div>

        <section className="min-w-0 bg-transparent p-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-3 lg:p-5">
          <TaskInformationView
            campaign={campaign}
            campaignEvents={data.campaignScheduleEvents ?? []}
          />
        </section>
      </div>
    </main>
  );
};

export default TaskInfoPage;
