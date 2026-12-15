"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Alert, Button, Dialog, Icon, Input } from "@/components/ui";
import { getOperationalReportDate } from "@/lib/date";
import { loadAppData } from "@/lib/storage";

// Tạm: kiểm tra chế độ Demo mỗi 2 phút (trước là 30 giây). Vẫn kiểm ngay khi quay lại tab.
const DEMO_STATUS_POLL_MS = 120_000;

interface TrialRunStatus {
  readonly id: string;
  readonly name: string;
  readonly startedAt: string;
}

interface DemoPreview {
  readonly tasks: number;
  readonly taskChanges: number;
  readonly progress: number;
  readonly generatedProgress: number;
  readonly dataIssues: number;
  readonly abnormalities: number;
  readonly notifications: number;
  readonly photos: number;
}

interface DemoStatusResponse {
  readonly ok?: boolean;
  readonly mode?: "trial" | "live";
  readonly run?: TrialRunStatus | null;
  readonly canManage?: boolean;
  readonly canGenerateProgress?: boolean;
  readonly preview?: DemoPreview;
  readonly resetConfirmation?: string;
  readonly created?: number;
  readonly cleared?: number;
  readonly totalDemo?: number;
  readonly reportDate?: string;
  readonly error?: string;
}

const previewItems: readonly [keyof DemoPreview, string][] = [
  ["progress", "Tổng báo cáo dùng thử"],
  ["generatedProgress", "Báo cáo mẫu đã tạo"],
  ["tasks", "Task phát sinh"],
  ["taskChanges", "Task kế hoạch đã sửa"],
  ["dataIssues", "Báo sai dữ liệu"],
  ["abnormalities", "Báo bất thường"],
  ["photos", "Ảnh dùng thử"],
  ["notifications", "Thông báo"]
];

const readResponse = async (response: Response): Promise<DemoStatusResponse> =>
  (await response.json().catch(() => ({}))) as DemoStatusResponse;

export const DemoModeBanner = (): React.ReactElement | null => {
  const pathname = usePathname();
  const [status, setStatus] = useState<DemoStatusResponse | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState("Dùng thử trước vận hành");
  const [confirmation, setConfirmation] = useState("");
  const [demoReportDate, setDemoReportDate] = useState(getOperationalReportDate());
  const [mutationMessage, setMutationMessage] = useState("");
  const [dataChanged, setDataChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const previousModeKey = useRef<string | null>(null);

  const getCampaignContext = (): { readonly campaignId?: string; readonly campaignVersion?: number } => {
    const campaign = loadAppData().selectedCampaign;
    return {
      campaignId: campaign?.id,
      campaignVersion: campaign?.version
    };
  };

  const loadStatus = useCallback(async (details = false): Promise<void> => {
    if (pathname.startsWith("/am")) return;
    const campaignId = loadAppData().selectedCampaign?.id;
    const query = new URLSearchParams();
    if (details) query.set("details", "1");
    if (campaignId) query.set("campaignId", campaignId);
    const response = await fetch(`/api/demo-mode${query.size ? `?${query}` : ""}`, {
      cache: "no-store",
      // Kiểm tra nền định kỳ: nhường băng thông cho dữ liệu trang đang cần.
      priority: "low"
    });
    if (response.status === 401) {
      setStatus(null);
      return;
    }
    const result = await readResponse(response);
    if (!response.ok) return;
    const nextKey = result.run?.id ?? "live";
    if (previousModeKey.current && previousModeKey.current !== nextKey) {
      window.location.reload();
      return;
    }
    previousModeKey.current = nextKey;
    setStatus(result);
  }, [pathname]);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => void loadStatus(), 0);
    const timer = window.setInterval(() => void loadStatus(), DEMO_STATUS_POLL_MS);
    const onVisible = (): void => {
      if (document.visibilityState === "visible") void loadStatus();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadStatus]);

  if (
    pathname.startsWith("/am") ||
    !status ||
    (status.mode === "live" && !status.canManage)
  ) return null;

  const openDialog = (): void => {
    setError("");
    setConfirmation("");
    setMutationMessage("");
    setDataChanged(false);
    setDialogOpen(true);
    if (status.mode === "trial") void loadStatus(true);
  };

  const closeDialog = (): void => {
    if (busy) return;
    setDialogOpen(false);
    if (dataChanged) window.location.reload();
  };

  const startTrial = async (): Promise<void> => {
    setBusy(true);
    setError("");
    const response = await fetch("/api/demo-mode", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, ...getCampaignContext() })
    });
    const result = await readResponse(response);
    if (!response.ok) {
      setError(result.error || "Không bật được Demo Mode.");
      setBusy(false);
      return;
    }
    window.location.reload();
  };

  const resetTrial = async (): Promise<void> => {
    setBusy(true);
    setError("");
    const response = await fetch("/api/demo-mode", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ confirmation, ...getCampaignContext() })
    });
    const result = await readResponse(response);
    if (!response.ok) {
      setError(result.error || "Không xóa được dữ liệu dùng thử.");
      setBusy(false);
      return;
    }
    window.location.reload();
  };

  const createDemoProgress = async (): Promise<void> => {
    setBusy(true);
    setError("");
    setMutationMessage("");
    const response = await fetch("/api/demo-mode", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reportDate: demoReportDate, ...getCampaignContext() })
    });
    const result = await readResponse(response);
    if (!response.ok) {
      setError(result.error || "Không tạo được báo cáo demo.");
      setBusy(false);
      return;
    }
    setMutationMessage(
      result.created
        ? `Đã tạo ${result.created} báo cáo demo ngày ${result.reportDate}. Tổng hiện có: ${result.totalDemo}.`
        : "Không còn task phù hợp để tạo thêm trong ngày đã chọn."
    );
    setDataChanged((current) => Boolean(result.created) || current);
    await loadStatus(true);
    setBusy(false);
  };

  const clearDemoProgress = async (): Promise<void> => {
    setBusy(true);
    setError("");
    setMutationMessage("");
    const response = await fetch("/api/demo-mode", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(getCampaignContext())
    });
    const result = await readResponse(response);
    if (!response.ok) {
      setError(result.error || "Không xóa được báo cáo demo.");
      setBusy(false);
      return;
    }
    setMutationMessage(`Đã xóa ${result.cleared ?? 0} báo cáo mẫu. Dữ liệu thật và báo cáo thử nhập tay được giữ nguyên.`);
    setDataChanged((current) => (result.cleared ?? 0) > 0 || current);
    await loadStatus(true);
    setBusy(false);
  };

  const isTrial = status.mode === "trial" && Boolean(status.run);

  return (
    <>
      <div
        className={
          isTrial
            ? "border-b border-amber-500/35 bg-amber-100/85 px-3 py-1.5 text-amber-950 backdrop-blur-md dark:border-amber-400/25 dark:bg-amber-950/75 dark:text-amber-100"
            : "border-b border-[var(--v10-topbar-border)] bg-[var(--v10-topbar-bg)] px-3 py-1.5 text-[var(--foreground)] backdrop-blur-md"
        }
      >
        <div className={isTrial
          ? "mx-auto flex min-h-10 max-w-[1920px] flex-wrap items-center justify-between gap-3"
          : "mx-auto flex max-w-[1920px] justify-end"}>
          {isTrial ? (
            <div className="flex min-w-0 items-center gap-2 text-sm font-bold">
              <Icon name="demo" />
              <span className="truncate">CHẾ ĐỘ DÙNG THỬ · {status.run?.name}</span>
            </div>
          ) : null}
          {status.canManage || (isTrial && status.canGenerateProgress) ? (
            <Button
              className={isTrial ? "!border-amber-600/35 !bg-white/75 !text-amber-950 hover:!bg-white dark:!border-amber-400/30 dark:!bg-amber-900/50 dark:!text-amber-50 dark:hover:!bg-amber-900/80" : ""}
              onClick={openDialog}
              size="sm"
              variant="secondary"
            >
              {isTrial ? "Tạo / xóa demo" : "Bật dùng thử"}
            </Button>
          ) : (
            <span className="text-xs font-bold [overflow-wrap:anywhere]">Dữ liệu sẽ được xóa trước khi dùng thật</span>
          )}
        </div>
      </div>

      {dialogOpen ? (
        <Dialog
          description={
            isTrial
              ? "Tạo báo cáo mẫu trên WorkOrder sẵn có hoặc xóa riêng các báo cáo mẫu mà không ảnh hưởng dữ liệu thật."
              : "Sau khi bật, mọi thao tác BDTT phát sinh sẽ tự động được đánh dấu là dữ liệu thử."
          }
          eyebrow={isTrial ? "Đang dùng thử" : "Quản trị dữ liệu"}
          eyebrowTone={isTrial ? "danger" : "primary"}
          onClose={closeDialog}
          title={isTrial ? "Quản lý dữ liệu dùng thử" : "Bật Demo Mode"}
        >
          {isTrial ? (
            <div className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {previewItems.map(([key, label]) => (
                  <div className="v10-subcard p-3" key={key}>
                    <p className="text-[22px] font-bold leading-tight text-[var(--foreground)] tabular-nums">{status.preview?.[key] ?? "–"}</p>
                    <p className="mt-1 text-[12px] font-medium leading-4 text-[var(--text-muted)]">{label}</p>
                  </div>
                ))}
              </div>
              {status.canGenerateProgress ? (
                <section className="rounded-2xl border border-[var(--v10-card-hover-border)] bg-[var(--primary-pale)] p-4">
                  <div className="flex items-start gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[var(--radius-field)] bg-[var(--surface)] text-[var(--primary-strong)] ring-1 ring-[var(--primary-soft)]">
                      <Icon name="chart" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[var(--foreground)]">Báo cáo mẫu để test chart</h3>
                      <p className="mt-1 text-xs font-medium leading-5 text-[var(--text-muted)]">
                        Mỗi lần tạo tối đa 36 record trên task đang có, phân bổ giữa các đơn vị và nhóm trưởng. Không tạo task hoặc WorkOrder mới.
                      </p>
                    </div>
                  </div>
                  <label className="mt-4 block text-sm font-semibold">
                    Ngày báo cáo demo
                    <Input
                      className="mt-2 bg-[var(--surface)]"
                      disabled={busy}
                      onChange={(event) => setDemoReportDate(event.target.value)}
                      type="date"
                      value={demoReportDate}
                    />
                  </label>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <Button
                      disabled={busy || !demoReportDate}
                      onClick={() => void createDemoProgress()}
                    >
                      <Icon name="demo" />
                      {busy ? "Đang xử lý…" : "Tạo thêm báo cáo demo"}
                    </Button>
                    <Button
                      disabled={busy || !status.preview?.generatedProgress}
                      onClick={() => void clearDemoProgress()}
                      variant="secondary"
                    >
                      <Icon name="database" />
                      Xóa báo cáo mẫu
                    </Button>
                  </div>
                  {mutationMessage ? <Alert className="mt-3" tone="success">{mutationMessage}</Alert> : null}
                </section>
              ) : null}
              {error ? <Alert tone="danger">{error}</Alert> : null}
              {status.canManage ? (
                <>
                  <Alert tone="warning">
                    Xóa dữ liệu thử sẽ phục hồi các task kế hoạch đã đổi người hoặc đã hủy. Thao tác này không thể hoàn tác.
                  </Alert>
                  <label className="block text-sm font-semibold">
                    Nhập <span className="font-bold text-[var(--danger)]">{status.resetConfirmation}</span> để xác nhận
                    <Input
                      autoComplete="off"
                      className="mt-2"
                      onChange={(event) => setConfirmation(event.target.value)}
                      value={confirmation}
                    />
                  </label>
                  <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <Button disabled={busy} onClick={closeDialog} variant="ghost">Đóng</Button>
                    <Button
                      disabled={busy || confirmation.trim().toUpperCase() !== status.resetConfirmation}
                      onClick={() => void resetTrial()}
                      variant="danger"
                    >
                      {busy ? "Đang xóa…" : "Xóa dữ liệu thử và dùng thật"}
                    </Button>
                  </div>
                </>
              ) : (
                <div className="flex justify-end">
                  <Button disabled={busy} onClick={closeDialog} variant="ghost">Đóng</Button>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              <label className="block text-sm font-semibold">
                Tên đợt dùng thử
                <Input className="mt-2" maxLength={120} onChange={(event) => setName(event.target.value)} value={name} />
              </label>
              <Alert tone="info">Google Sheet chỉ đồng bộ khi DATA admin chủ động xem trước và xác nhận. Snapshot có thể bao gồm dữ liệu dùng thử.</Alert>
              {error ? <Alert tone="danger">{error}</Alert> : null}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button disabled={busy} onClick={closeDialog} variant="ghost">Đóng</Button>
                <Button disabled={busy || name.trim().length < 3} onClick={() => void startTrial()}>
                  {busy ? "Đang bật…" : "Bật Demo Mode"}
                </Button>
              </div>
            </div>
          )}
        </Dialog>
      ) : null}
    </>
  );
};
