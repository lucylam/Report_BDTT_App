"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { TasksTable } from "@/components/admin/TasksTable";
import { WorkerStatusTable } from "@/components/admin/WorkerStatusTable";
import { AbnormalityBoard } from "@/components/admin/workorder/AbnormalityBoard";
import { DataIssueQueue } from "@/components/admin/workorder/DataIssueQueue";
import { WorkOrderTabs, type WorkOrderTab } from "@/components/admin/workorder/WorkOrderTabs";
import { AppLoadingState, Icon } from "@/components/ui";
import { useAppData } from "@/hooks/useAppData";
import {
  canManageBdttTasks,
  canOpenBdttWorkOrders,
  getOrgScopeLabel,
  getScopedAppData,
  isDataAdminAccount,
  isGlobalReadOnlyAccount,
  isReadOnlyBdttAccount,
  isZoneViewerAccount
} from "@/lib/permissions";

const validTabs: readonly WorkOrderTab[] = ["tasks", "adHoc", "personnel", "abnormalities", "issues"];

const AdminTasksContent = (): React.ReactElement => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentAccount, data, logout, refreshRemoteData } = useAppData();
  const requestedTab = searchParams.get("tab") as WorkOrderTab | null;
  const initialQuery = searchParams.get("query") ?? "";
  const refreshInFlight = useRef(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const refreshWorkOrders = useCallback(async (): Promise<void> => {
    if (refreshInFlight.current) return;

    refreshInFlight.current = true;
    setIsRefreshing(true);
    try {
      await refreshRemoteData();
    } catch (error) {
      console.warn("[AdminTasks.refreshWorkOrders]", error);
    } finally {
      refreshInFlight.current = false;
      setIsRefreshing(false);
    }
  }, [refreshRemoteData]);

  useEffect(() => {
    const refreshWhenVisible = (): void => {
      if (document.visibilityState === "visible") {
        void refreshWorkOrders();
      }
    };
    const intervalId = window.setInterval(refreshWhenVisible, 30_000);

    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshWhenVisible);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [refreshWorkOrders]);

  useEffect(() => {
    if (!data) return;
    if (!currentAccount) router.replace("/login");
    if (currentAccount?.mustChangePassword) router.replace("/change-password");
  }, [currentAccount, data, router]);

  if (!currentAccount || currentAccount.mustChangePassword) {
    return (
      <AppLoadingState
        description="Đang kiểm tra phiên đăng nhập và phạm vi công việc của bạn."
        icon="workorder"
        title="Đang mở WorkOrder"
      />
    );
  }
  if (!canOpenBdttWorkOrders(currentAccount)) {
    return <main className="min-h-dvh p-6"><Link className="focus-ring text-sm font-semibold text-[var(--primary)]" href="/worker">Về trang công việc</Link></main>;
  }

  const readOnlyZoneViewer = isZoneViewerAccount(currentAccount);
  const globalReadOnlyAccount = isGlobalReadOnlyAccount(currentAccount);
  const readOnlyAccount = isReadOnlyBdttAccount(currentAccount);
  const activeTab = readOnlyZoneViewer
    ? "tasks"
    : requestedTab && validTabs.includes(requestedTab)
      ? requestedTab
      : "tasks";
  const scopedData = data ? getScopedAppData(data, currentAccount) : null;
  const canManage = canManageBdttTasks(currentAccount);
  const canDelete = isDataAdminAccount(currentAccount);

  return (
    <AdminShell
      account={currentAccount}
      onLogout={logout}
      subtitle={`Tổ Thiết bị Đo lường & Điều khiển · ${getOrgScopeLabel(currentAccount)}`}
      title="WorkOrder"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        {readOnlyZoneViewer ? (
          <p className="rounded-full bg-[var(--primary-soft)] px-3 py-2 text-sm font-semibold text-[var(--primary-strong)] ring-1 ring-[var(--border-strong)]">
            Chế độ chỉ xem · không thể nhập hoặc sửa dữ liệu
          </p>
        ) : (
          <WorkOrderTabs active={activeTab} />
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            className="focus-ring pressable inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-field)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--foreground)] shadow-[var(--shadow-soft-sm)] hover:bg-[var(--surface-muted)] disabled:cursor-wait disabled:opacity-70"
            disabled={isRefreshing}
            onClick={() => void refreshWorkOrders()}
            type="button"
          >
            <Icon className={isRefreshing ? "animate-spin" : undefined} name={isRefreshing ? "loading" : "history"} />
            {isRefreshing ? "Đang làm mới" : "Làm mới dữ liệu"}
          </button>
          {!globalReadOnlyAccount ? (
            <a
              className="focus-ring pressable inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-field)] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-semibold text-[var(--foreground)] no-underline shadow-[var(--shadow-soft-sm)] hover:bg-[var(--surface-muted)]"
              href="/api/exports/tasks"
            >
              <Icon name="download" /> Xuất Excel theo phạm vi
            </a>
          ) : null}
        </div>
      </div>
      {globalReadOnlyAccount ? (
        <p className="rounded-[var(--radius-field)] bg-[var(--primary-soft)] px-3 py-2 text-sm font-semibold text-[var(--primary-strong)] ring-1 ring-[var(--border-strong)]">
          Tài khoản guest chỉ được xem toàn bộ dữ liệu; các thao tác chỉnh sửa và xuất dữ liệu đã bị khóa.
        </p>
      ) : null}
      {!scopedData ? (
        <p className="text-sm text-[var(--text-muted)]">Đang tải dữ liệu...</p>
      ) : activeTab === "personnel" ? (
        <WorkerStatusTable data={scopedData} />
      ) : activeTab === "abnormalities" ? (
        <AbnormalityBoard canManage={canManage} data={scopedData} readOnly={readOnlyAccount} />
      ) : activeTab === "issues" ? (
        canManage || globalReadOnlyAccount ? (
          <DataIssueQueue canManage={canManage} data={scopedData} />
        ) : (
          <p className="text-sm text-[var(--text-muted)]">Bạn không có quyền xử lý báo sai dữ liệu.</p>
        )
      ) : activeTab === "adHoc" ? (
        <TasksTable
          canDelete={canDelete}
          canDownloadPhotos={!globalReadOnlyAccount}
          canManage={canManage}
          data={scopedData}
          initialQuery={initialQuery}
          limit={100}
          listTitle="Danh sách WO phát sinh"
          onDataChanged={refreshRemoteData}
          taskSource="ad_hoc"
        />
      ) : (
        <TasksTable
          canDelete={canDelete}
          canDownloadPhotos={!globalReadOnlyAccount}
          canManage={canManage}
          data={scopedData}
          initialQuery={initialQuery}
          limit={100}
          onDataChanged={refreshRemoteData}
        />
      )}
    </AdminShell>
  );
};

const AdminTasksPage = (): React.ReactElement => (
  <Suspense
    fallback={(
      <AppLoadingState
        description="Đang chuẩn bị danh sách hạng mục và bộ lọc."
        icon="workorder"
        title="Đang tải WorkOrder"
      />
    )}
  >
    <AdminTasksContent />
  </Suspense>
);

export default AdminTasksPage;
