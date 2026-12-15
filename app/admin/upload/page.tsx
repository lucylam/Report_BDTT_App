"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { ThaoLapImportPanel } from "@/components/admin/ThaoLapImportPanel";
import { CampaignManagementPanel } from "@/components/admin/CampaignManagementPanel";
import { CampaignPersonnelImportPanel } from "@/components/admin/CampaignPersonnelImportPanel";
import { CampaignConfigurationPanel } from "@/components/admin/CampaignConfigurationPanel";
import { Alert, AppLoadingState, Badge, Button, Icon, Widget, WidgetHeader } from "@/components/ui";
import { isDataAdminAccount } from "@/lib/permissions";
import { useAppData } from "@/hooks/useAppData";

interface BootstrapPreview {
  readonly initialized: boolean;
  readonly taskCount?: number;
  readonly progressCount?: number;
  readonly canReinitialize?: boolean;
  readonly checksum?: string;
  readonly rowCount: number;
  readonly duplicateKeys?: string[];
  readonly unmappedResourceNames?: string[];
  readonly missingColumns?: string[];
  readonly incompleteRows?: number[];
  readonly issues?: readonly {
    readonly type: "missing_column" | "duplicate_key" | "unmapped_resource" | "incomplete_row" | "empty_sheet";
    readonly rows: readonly number[];
    readonly cells: readonly string[];
    readonly message: string;
  }[];
  readonly progressModeHeaderMissing?: boolean;
  readonly hasBlockingErrors?: boolean;
  readonly sample?: readonly {
    readonly tagname: string;
    readonly wo: string;
    readonly taskName: string;
    readonly resourceName: string;
    readonly progressMode: string;
  }[];
  readonly message?: string;
}

interface SyncPreview {
  readonly checksum: string;
  readonly status: "never" | "synced" | "pending" | "failed";
  readonly lastSyncedAt?: string;
  readonly lastError?: string;
  readonly range: string;
  readonly abnormalityRange: string;
  readonly abnormalitySheetName: string;
  readonly trialRunId?: string | null;
  readonly trialRunName?: string | null;
  readonly stats: {
    readonly totalTasks: number;
    readonly newTasks: number;
    readonly changedTasks: number;
    readonly changedAssignments: number;
    readonly changedReports: number;
    readonly cancelledTasks: number;
    readonly adHocTasks: number;
    readonly abnormalities: {
      readonly total: number;
      readonly added: number;
      readonly changed: number;
      readonly removed: number;
    };
  };
}

const requestJson = async <T,>(url: string, body: unknown): Promise<T> => {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  const payload = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || `Yêu cầu thất bại (HTTP ${response.status}).`);
  return payload;
};

const formatTimestamp = (value: string | undefined): string =>
  value ? new Date(value).toLocaleString("vi-VN") : "Chưa có";

const AdminUploadPage = (): React.ReactElement => {
  const router = useRouter();
  const { currentAccount, data, logout, refreshRemoteData, selectCampaign } = useAppData();
  const [bootstrap, setBootstrap] = useState<BootstrapPreview | null>(null);
  const [sync, setSync] = useState<SyncPreview | null>(null);
  const [busy, setBusy] = useState<"bootstrap-preview" | "bootstrap-apply" | "sync-preview" | "sync-apply" | "group-import" | "">("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!data) return;
    if (!currentAccount) router.replace("/login");
    if (currentAccount?.mustChangePassword) router.replace("/change-password");
  }, [currentAccount, data, router]);

  if (!data || !currentAccount || currentAccount.mustChangePassword) {
    return (
      <AppLoadingState
        description="Đang kiểm tra quyền truy cập và trạng thái đồng bộ dữ liệu."
        icon="spreadsheet"
        title="Đang chuẩn bị dữ liệu"
      />
    );
  }
  if (currentAccount.role !== "admin" || !isDataAdminAccount(currentAccount)) {
    return (
      <main className="min-h-dvh px-4 py-8">
        <section className="mx-auto max-w-md rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--surface)] p-6 shadow-[var(--shadow-soft-sm)]">
          <h1 className="text-xl font-semibold">Không có quyền quản lý DATA</h1>
          <p className="mt-2 text-sm leading-6 text-[var(--text-muted)]">Chỉ tài khoản DATA admin được khởi tạo và đồng bộ Google Sheet.</p>
          <Link className="focus-ring pressable mt-4 inline-flex min-h-11 items-center rounded-[var(--radius-field)] bg-[var(--primary-strong)] px-4 text-sm font-semibold text-[var(--primary-contrast)] no-underline shadow-[var(--shadow-soft-sm)]" href="/admin">Quay lại</Link>
        </section>
      </main>
    );
  }

  const loadBootstrap = async (): Promise<void> => {
    setBusy("bootstrap-preview");
    setMessage("");
    try {
      setBootstrap(await requestJson<BootstrapPreview>("/api/google-sheets/bootstrap", {
        action: "preview",
        campaignId: data.selectedCampaign?.id,
        campaignVersion: data.selectedCampaign?.version
      }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không đọc được Google Sheet.");
    } finally {
      setBusy("");
    }
  };

  const applyBootstrap = async (): Promise<void> => {
    if (!bootstrap?.checksum) return;
    setBusy("bootstrap-apply");
    try {
      const result = await requestJson<BootstrapPreview>("/api/google-sheets/bootstrap", {
        action: "apply",
        expectedChecksum: bootstrap.checksum,
        campaignId: data.selectedCampaign?.id,
        campaignVersion: data.selectedCampaign?.version
      });
      setBootstrap(result);
      setMessage(`Đã khởi tạo ${result.rowCount} task từ Google Sheet.`);
      await refreshRemoteData();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không khởi tạo được dữ liệu.");
    } finally {
      setBusy("");
    }
  };

  const loadSync = async (): Promise<void> => {
    setBusy("sync-preview");
    setMessage("");
    try {
      setSync(await requestJson<SyncPreview>("/api/google-sheets/sync-data", {
        action: "preview",
        campaignId: data.selectedCampaign?.id,
        campaignVersion: data.selectedCampaign?.version
      }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không tạo được preview đồng bộ.");
    } finally {
      setBusy("");
    }
  };

  const applySync = async (): Promise<void> => {
    if (!sync?.checksum) return;
    setBusy("sync-apply");
    try {
      const result = await requestJson<SyncPreview & { updatedRows?: number }>("/api/google-sheets/sync-data", {
        action: "apply",
        expectedChecksum: sync.checksum,
        expectedTrialRunId: sync.trialRunId ?? null,
        campaignId: data.selectedCampaign?.id,
        campaignVersion: data.selectedCampaign?.version
      });
      setMessage(`Đã đồng bộ ${result.updatedRows ?? result.stats.totalTasks} hạng mục vào tab DATA và ${result.stats.abnormalities.total} báo cáo vào tab “${result.abnormalitySheetName}”.`);
      await loadSync();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Không đồng bộ được Google Sheet.");
    } finally {
      setBusy("");
    }
  };

  return (
    <AdminShell
      account={currentAccount}
      campaigns={data.campaigns}
      onLogout={logout}
      onCampaignChange={selectCampaign}
      selectedCampaign={data.selectedCampaign}
      subtitle="Khởi tạo kế hoạch, import cập nhật riêng nhóm Tháo lắp và đồng bộ dữ liệu từ web sang Google Sheet."
      title="Dữ liệu & Google Sheet"
    >
      {message ? <Alert tone="info">{message}</Alert> : null}
      <CampaignManagementPanel
        campaigns={data.campaigns ?? []}
        key={`campaign-management-${data.selectedCampaign?.id ?? "none"}-${data.selectedCampaign?.version ?? 0}`}
        onChanged={refreshRemoteData}
        onSelect={selectCampaign}
        selectedCampaign={data.selectedCampaign ?? null}
      />
      <CampaignPersonnelImportPanel
        campaign={data.selectedCampaign ?? null}
        onApplied={refreshRemoteData}
      />
      <CampaignConfigurationPanel
        campaign={data.selectedCampaign ?? null}
        key={`campaign-configuration-${data.selectedCampaign?.id ?? "none"}-${data.selectedCampaign?.version ?? 0}`}
        onSaved={refreshRemoteData}
        planPoints={data.campaignPlanPoints ?? []}
        scheduleEvents={data.campaignScheduleEvents ?? []}
      />
      {data.selectedCampaign ? (
        <ThaoLapImportPanel
          busy={busy !== ""}
          campaign={data.selectedCampaign}
          demoMode={Boolean(data.trialRun)}
          onBusyChange={(active) => setBusy(active ? "group-import" : "")}
          onImported={async () => {
            setBootstrap(null);
            setSync(null);
            setMessage("");
            await refreshRemoteData();
          }}
        />
      ) : null}
      <section className="grid items-start gap-3 xl:grid-cols-2">
        <Widget>
          <WidgetHeader icon="upload" subtitle="Có thể khởi tạo hoặc thay thế kế hoạch khi chưa có báo cáo tiến độ" title="1. Khởi tạo từ Google Sheet" />
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Metric label="Task trong database" value={String(data.tasks.length)} />
            <Metric label="Báo cáo tiến độ" value={String(data.progress.length)} />
            <Metric label="Khởi tạo gần nhất" value={formatTimestamp(data.planVersion?.importedAt)} />
          </div>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <Button disabled={busy !== ""} onClick={() => void loadBootstrap()} variant="secondary">
              {busy === "bootstrap-preview" ? "Đang đọc…" : "Đọc và xem trước"}
            </Button>
            <Button disabled={!bootstrap?.checksum || bootstrap.initialized || bootstrap.hasBlockingErrors || busy !== ""} onClick={() => void applyBootstrap()}>
              {busy === "bootstrap-apply"
                ? "Đang khởi tạo…"
                : (bootstrap?.taskCount ?? 0) > 0
                  ? "Xác nhận khởi tạo lại"
                  : "Xác nhận khởi tạo"}
            </Button>
          </div>
          {bootstrap ? <BootstrapPanel preview={bootstrap} /> : null}
        </Widget>

        <Widget>
          <WidgetHeader icon="spreadsheet" tone="info" subtitle="Server tạo snapshot từ database cho tab DATA và Bất thường; không nhận dữ liệu từ trình duyệt" title="2. Đồng bộ đầu ra" />
          {data.trialRun ? (
            <Alert className="mt-3" tone="warning">
              Demo Mode đang hoạt động. Snapshot sẽ gồm dữ liệu dùng thử của đợt “{data.trialRun.name}”. Google Sheet không tự phục hồi khi kết thúc dùng thử; hãy đồng bộ lại sau khi xóa dữ liệu demo.
            </Alert>
          ) : null}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Metric label="Trạng thái" value={sync ? syncStatusLabel(sync.status) : "Chưa kiểm tra"} />
            <Metric label="Lần đồng bộ cuối" value={formatTimestamp(sync?.lastSyncedAt)} />
          </div>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <a className="focus-ring pressable inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] px-4 text-[13.5px] font-semibold text-[var(--foreground)] no-underline backdrop-blur-md hover:border-[var(--v10-card-hover-border)] hover:bg-[var(--v10-card-solid)]" href={`/api/exports/tasks${data.selectedCampaign?.id ? `?campaignId=${encodeURIComponent(data.selectedCampaign.id)}` : ""}`}><Icon className="h-4 w-4" name="download" /> Xuất Excel</a>
            <Button disabled={data.tasks.length === 0 || busy !== ""} onClick={() => void loadSync()} variant="secondary">
              {busy === "sync-preview" ? "Đang so sánh…" : "Xem thay đổi"}
            </Button>
            <Button disabled={!sync?.checksum || sync.status === "synced" || busy !== ""} onClick={() => void applySync()}>
              {busy === "sync-apply" ? "Đang đồng bộ…" : "Xác nhận đồng bộ"}
            </Button>
          </div>
          {sync ? <SyncPanel preview={sync} /> : null}
        </Widget>
      </section>

    </AdminShell>
  );
};

const BootstrapPanel = ({ preview }: { readonly preview: BootstrapPreview }): React.ReactElement => (
  <div className="mt-3 border-t border-[var(--line)] pt-3">
    <div className="flex flex-wrap items-center gap-2">
      <Badge tone={preview.initialized ? "danger" : preview.hasBlockingErrors ? "danger" : preview.canReinitialize ? "warning" : "info"}>
        {preview.initialized
          ? "Đã khóa vì có tiến độ"
          : preview.hasBlockingErrors
            ? "Cần sửa Sheet"
            : preview.canReinitialize
              ? "Có thể khởi tạo lại"
              : "Sẵn sàng"}
      </Badge>
      <span className="text-sm font-semibold">{preview.rowCount} dòng</span>
    </div>
    {preview.message ? <p className="mt-2 text-sm text-[var(--text-muted)]">{preview.message}</p> : null}
    {preview.canReinitialize && !preview.hasBlockingErrors ? (
      <Alert className="mt-3" tone="warning">
        Xác nhận khởi tạo lại sẽ xóa các task kế hoạch hiện có và thay bằng dữ liệu đang đọc từ Google Sheet. Task phát sinh được giữ nguyên.
      </Alert>
    ) : null}
    {!preview.initialized ? (
      <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="WO bị trùng" value={String(preview.duplicateKeys?.length ?? 0)} />
        <Metric label="Resource chưa map" value={String(preview.unmappedResourceNames?.length ?? 0)} />
        <Metric label="Cột thiếu" value={String(preview.missingColumns?.length ?? 0)} />
        <Metric label="Dòng thiếu trường bắt buộc" value={String(preview.incompleteRows?.length ?? 0)} />
        {preview.issues?.length ? (
          <div className="min-w-0 rounded-[var(--radius-field)] border border-[var(--danger)]/30 bg-[var(--danger-soft)] p-3 sm:col-span-2 xl:col-span-4">
            <p className="font-semibold text-[var(--danger-strong)]">
              {preview.issues.length} vị trí cần sửa trong Google Sheet
            </p>
            <ul className="mt-2 space-y-2 text-sm leading-6">
              {preview.issues.map((issue, index) => (
                <li className="min-w-0 break-words" key={`${issue.type}-${issue.cells.join("-")}-${index}`}>
                  <span className="font-semibold text-[var(--danger-strong)]">
                    Dòng {issue.rows.join(", ")} · ô {issue.cells.join(", ")}
                  </span>
                  {` — ${issue.message}`}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {preview.progressModeHeaderMissing ? (
          <p className="text-sm text-[var(--text-muted)] sm:col-span-2 xl:col-span-4">
            Sheet cũ chưa có tiêu đề AG. Hệ thống sẽ mặc định các task là 0-100 và tạo cột AG khi đồng bộ đầu ra.
          </p>
        ) : null}
      </div>
    ) : null}
    {preview.sample?.length ? (
      <div className="mt-3 divide-y divide-[var(--line)] border-y border-[var(--line)]">
        {preview.sample.map((task) => <p className="break-words py-2 text-sm" key={`${task.tagname}|${task.wo}`}><span className="font-mono font-semibold">{task.tagname}</span> · {task.taskName} · {task.progressMode === "binary" ? "0/100" : "0-100"}</p>)}
      </div>
    ) : null}
  </div>
);

const SyncPanel = ({ preview }: { readonly preview: SyncPreview }): React.ReactElement => (
  <div className="mt-3 border-t border-[var(--line)] pt-3">
    <div className="flex flex-wrap items-center gap-2"><Badge tone={preview.status === "synced" ? "success" : preview.status === "failed" ? "danger" : "warning"}>{syncStatusLabel(preview.status)}</Badge><span className="font-mono text-sm">DATA!{preview.range}</span><span className="font-mono text-sm">{preview.abnormalitySheetName}!{preview.abnormalityRange}</span></div>
    {preview.trialRunId ? (
      <p className="mt-2 text-sm font-semibold text-[var(--warning-strong)]">
        Snapshot Demo Mode: {preview.trialRunName || preview.trialRunId}
      </p>
    ) : null}
    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
      <Metric label="Task mới" value={String(preview.stats.newTasks)} />
      <Metric label="Task thay đổi" value={String(preview.stats.changedTasks)} />
      <Metric label="Đổi phân công" value={String(preview.stats.changedAssignments)} />
      <Metric label="Báo cáo thay đổi" value={String(preview.stats.changedReports)} />
      <Metric label="Task phát sinh" value={String(preview.stats.adHocTasks)} />
      <Metric label="Task đã hủy" value={String(preview.stats.cancelledTasks)} />
      <Metric label="Tổng task" value={String(preview.stats.totalTasks)} />
      <Metric label="Tổng bất thường" value={String(preview.stats.abnormalities.total)} />
      <Metric label="Bất thường mới trên Sheet" value={String(preview.stats.abnormalities.added)} />
      <Metric label="Bất thường thay đổi" value={String(preview.stats.abnormalities.changed)} />
      <Metric label="Bất thường sẽ xóa khỏi Sheet" value={String(preview.stats.abnormalities.removed)} />
      <Metric label="Checksum" value={preview.checksum.slice(0, 10)} />
    </div>
    {preview.lastError ? <Alert className="mt-3" tone="danger">{preview.lastError}</Alert> : null}
  </div>
);

const Metric = ({ label, value }: { readonly label: string; readonly value: string }): React.ReactElement => (
  <div className="v10-subcard min-w-0 px-3 py-2.5">
    <p className="text-[12px] font-medium text-[var(--text-muted)]">{label}</p>
    <p className="mt-1 break-words text-[15px] font-semibold tabular-nums">{value}</p>
  </div>
);

const syncStatusLabel = (status: SyncPreview["status"]): string => {
  if (status === "synced") return "Đã đồng bộ";
  if (status === "pending") return "Chưa đồng bộ";
  if (status === "failed") return "Đồng bộ lỗi";
  return "Chưa từng đồng bộ";
};

export default AdminUploadPage;
