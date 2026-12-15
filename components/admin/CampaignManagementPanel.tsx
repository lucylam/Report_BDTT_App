"use client";

import { useEffect, useState } from "react";
import { campaignStatusLabels } from "@/lib/campaigns";
import { Alert, Badge, Button, Field, Input, Widget, WidgetHeader } from "@/components/ui";
import type { CampaignSummary } from "@/types/domain";

interface ArchiveRevision {
  readonly id: string;
  readonly revision: number;
  readonly checksum: string;
  readonly createdAt: string;
  readonly workbookUrl?: string;
  readonly snapshotUrl?: string;
  readonly manifestUrl?: string;
}

interface Props {
  readonly campaigns: readonly CampaignSummary[];
  readonly selectedCampaign: CampaignSummary | null;
  readonly onSelect: (campaignId: string) => Promise<void>;
  readonly onChanged: () => Promise<void>;
}

const statusTone = (status: CampaignSummary["status"]): "success" | "warning" | "neutral" | "info" => {
  if (status === "active") return "success";
  if (status === "closing" || status === "correction") return "warning";
  if (status === "archived") return "neutral";
  return "info";
};
const readError = async (response: Response): Promise<string> => {
  const payload = (await response.json().catch(() => ({}))) as { readonly error?: string };
  return payload.error || `Yêu cầu thất bại (HTTP ${response.status}).`;
};
export const CampaignManagementPanel = ({
  campaigns,
  selectedCampaign,
  onSelect,
  onChanged
}: Props): React.ReactElement => {
  const nextYear = (Math.max(new Date().getFullYear(), ...campaigns.map((campaign) => campaign.year)) || new Date().getFullYear()) + 1;
  const [showCreate, setShowCreate] = useState(false);
  const [code, setCode] = useState(`BDTT-${nextYear}`);
  const [name, setName] = useState(`Bảo dưỡng tổng thể ${nextYear}`);
  const [year, setYear] = useState(String(nextYear));
  const [startDate, setStartDate] = useState(`${nextYear}-09-01`);
  const [finishDate, setFinishDate] = useState(`${nextYear}-10-31`);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [preflight, setPreflight] = useState<{ readonly blockers: string[]; readonly warnings: string[] } | null>(null);
  const [revisions, setRevisions] = useState<ArchiveRevision[]>([]);

  useEffect(() => {
    if (!selectedCampaign || !["archived", "correction"].includes(selectedCampaign.status)) return;
    void fetch(`/api/campaigns/${selectedCampaign.id}/archives`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error(await readError(response));
        return response.json() as Promise<{ readonly revisions?: ArchiveRevision[] }>;
      })
      .then((payload) => setRevisions(payload.revisions ?? []))
      .catch((caught) => setError(caught instanceof Error ? caught.message : "Không tải được archive."));
  }, [selectedCampaign]);

  const run = async (label: string, action: () => Promise<void>): Promise<void> => {
    setBusy(label);
    setMessage("");
    setError("");
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không thực hiện được thao tác.");
    } finally {
      setBusy("");
    }
  };

  const createCampaign = (): Promise<void> => run("create", async () => {
    const response = await fetch("/api/campaigns", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code, name, year: Number(year), startDate, finishDate })
    });
    if (!response.ok) throw new Error(await readError(response));
    const payload = (await response.json()) as { readonly campaign?: { readonly id?: string } };
    await onChanged();
    if (payload.campaign?.id) await onSelect(payload.campaign.id);
    setShowCreate(false);
    setMessage("Đã tạo đợt BDTT ở trạng thái chuẩn bị.");
  });

  const transition = (action: "activate" | "lock" | "unlock" | "open_correction"): Promise<void> =>
    run(action, async () => {
      if (!selectedCampaign) return;
      const response = await fetch(`/api/campaigns/${selectedCampaign.id}/transition`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, expectedVersion: selectedCampaign.version, reason })
      });
      if (!response.ok) throw new Error(await readError(response));
      await onChanged();
      await onSelect(selectedCampaign.id);
      setMessage(
        action === "activate" ? "Đã kích hoạt đợt BDTT." :
        action === "lock" ? "Đã khóa ghi dữ liệu. Có thể tạo archive." :
        action === "unlock" ? "Đã mở lại đợt BDTT." :
        "Đã mở chế độ hiệu chỉnh dành cho DATA admin."
      );
    });

  const loadPreflight = (): Promise<void> => run("preflight", async () => {
    if (!selectedCampaign) return;
    const response = await fetch(`/api/campaigns/${selectedCampaign.id}/archive-preflight`, { cache: "no-store" });
    if (!response.ok) throw new Error(await readError(response));
    const payload = (await response.json()) as { readonly data?: { readonly blockers?: string[]; readonly warnings?: string[] } };
    setPreflight({ blockers: payload.data?.blockers ?? [], warnings: payload.data?.warnings ?? [] });
  });

  const archiveCampaign = (): Promise<void> => run("archive", async () => {
    if (!selectedCampaign) return;
    const response = await fetch(`/api/campaigns/${selectedCampaign.id}/archive`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedVersion: selectedCampaign.version })
    });
    if (!response.ok) throw new Error(await readError(response));
    await onChanged();
    await onSelect(selectedCampaign.id);
    setMessage("Đã tạo archive và chuyển đợt BDTT sang chỉ xem.");
  });

  return (
    <Widget>
      <WidgetHeader
        action={<Button onClick={() => setShowCreate((value) => !value)} size="sm" variant="secondary">{showCreate ? "Đóng" : "Tạo đợt mới"}</Button>}
        icon="database"
        subtitle="Chuẩn bị năm mới, khóa dữ liệu và lưu archive thủ công. AM không thuộc chức năng này."
        title="Đợt BDTT"
      />
      {message ? <Alert className="mt-3" tone="success">{message}</Alert> : null}
      {error ? <Alert className="mt-3" tone="danger">{error}</Alert> : null}

      {showCreate ? (
        <div className="mt-3 grid gap-3 border-y border-[var(--line)] py-3 sm:grid-cols-2 xl:grid-cols-5">
          <Field label="Mã đợt"><Input onChange={(event) => setCode(event.target.value)} value={code} /></Field>
          <Field className="xl:col-span-2" label="Tên đợt"><Input onChange={(event) => setName(event.target.value)} value={name} /></Field>
          <Field label="Năm"><Input inputMode="numeric" onChange={(event) => setYear(event.target.value)} value={year} /></Field>
          <div className="hidden xl:block" />
          <Field label="Ngày bắt đầu"><Input onChange={(event) => setStartDate(event.target.value)} type="date" value={startDate} /></Field>
          <Field label="Ngày kết thúc"><Input onChange={(event) => setFinishDate(event.target.value)} type="date" value={finishDate} /></Field>
          <div className="flex items-end sm:col-span-2 xl:col-span-3"><Button disabled={busy !== ""} onClick={() => void createCampaign()}>{busy === "create" ? "Đang tạo…" : "Tạo bản nháp"}</Button></div>
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2" aria-label="Danh sách đợt BDTT">
        {campaigns.map((campaign) => (
          <button
            aria-pressed={selectedCampaign?.id === campaign.id}
            className={`v10-subcard v10-subcard-interactive focus-ring min-h-10 px-3.5 py-2 text-left text-[13.5px] ${selectedCampaign?.id === campaign.id ? "!border-[var(--v10-emerald)] !bg-[var(--v10-emerald-soft)] ring-1 ring-[var(--v10-emerald)]/30" : ""}`}
            key={campaign.id}
            onClick={() => void run("select", () => onSelect(campaign.id))}
            type="button"
          >
            <span className="block font-semibold">{campaign.code}</span>
            <span className="mt-1 block text-xs text-[var(--text-muted)]">{campaignStatusLabels[campaign.status]}</span>
          </button>
        ))}
      </div>

      {selectedCampaign ? (
        <div className="v10-subcard mt-3 p-3.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="break-words font-semibold">{selectedCampaign.name}</p>
              <p className="mt-1 text-sm text-[var(--text-muted)]">{selectedCampaign.startDate} → {selectedCampaign.finishDate} · phiên bản {selectedCampaign.version}</p>
            </div>
            <Badge tone={statusTone(selectedCampaign.status)}>{campaignStatusLabels[selectedCampaign.status]}</Badge>
          </div>

          {["closing", "archived"].includes(selectedCampaign.status) ? (
            <Field className="mt-3 max-w-xl" hint="Bắt buộc khi mở khóa hoặc mở hiệu chỉnh." label="Lý do thao tác">
              <Input onChange={(event) => setReason(event.target.value)} value={reason} />
            </Field>
          ) : null}

          <div className="mt-3 flex flex-wrap gap-2">
            {selectedCampaign.status === "draft" ? <Button disabled={busy !== ""} onClick={() => void transition("activate")}>Kích hoạt</Button> : null}
            {selectedCampaign.status === "active" ? <Button disabled={busy !== ""} onClick={() => void loadPreflight()} variant="secondary">Kiểm tra trước archive</Button> : null}
            {selectedCampaign.status === "active" && preflight ? <Button disabled={busy !== "" || preflight.blockers.length > 0} onClick={() => void transition("lock")}>Khóa dữ liệu</Button> : null}
            {selectedCampaign.status === "closing" ? <Button disabled={busy !== ""} onClick={() => void archiveCampaign()}>{busy === "archive" ? "Đang tạo archive…" : "Tạo archive"}</Button> : null}
            {selectedCampaign.status === "closing" ? <Button disabled={busy !== "" || reason.trim().length < 3} onClick={() => void transition("unlock")} variant="secondary">Mở khóa</Button> : null}
            {selectedCampaign.status === "archived" ? <Button disabled={busy !== "" || reason.trim().length < 3} onClick={() => void transition("open_correction")} variant="secondary">Mở hiệu chỉnh</Button> : null}
            {selectedCampaign.status === "correction" ? <Button disabled={busy !== ""} onClick={() => void archiveCampaign()}>{busy === "archive" ? "Đang lưu revision…" : "Đóng hiệu chỉnh & tạo revision"}</Button> : null}
          </div>

          {preflight ? (
            <div className="mt-3 grid gap-2 md:grid-cols-2">
              <Alert tone={preflight.blockers.length ? "danger" : "success"}>{preflight.blockers.length ? preflight.blockers.join(" ") : "Không có lỗi chặn archive."}</Alert>
              {preflight.warnings.length ? <Alert tone="warning">{preflight.warnings.join(" ")}</Alert> : null}
            </div>
          ) : null}

          {revisions.length ? (
            <div className="mt-3 border-t border-[var(--line)] pt-3">
              <p className="text-sm font-semibold">Archive đã lưu</p>
              <div className="mt-2 space-y-2">
                {revisions.map((revision) => (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm" key={revision.id}>
                    <span>Revision {revision.revision} · {new Date(revision.createdAt).toLocaleString("vi-VN")}</span>
                    <div className="flex flex-wrap gap-2">
                      {revision.workbookUrl ? <a className="focus-ring inline-flex min-h-8 items-center rounded-xl border border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] px-3 text-[12.5px] font-semibold text-[var(--foreground)] no-underline hover:border-[var(--v10-card-hover-border)]" href={revision.workbookUrl}>Excel</a> : null}
                      {revision.snapshotUrl ? <a className="focus-ring inline-flex min-h-8 items-center rounded-xl border border-[var(--v10-card-outer-ring)] bg-[var(--v10-card)] px-3 text-[12.5px] font-semibold text-[var(--foreground)] no-underline hover:border-[var(--v10-card-hover-border)]" href={revision.snapshotUrl}>JSON</a> : null}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : <Alert className="mt-3" tone="warning">Chưa có đợt BDTT.</Alert>}
    </Widget>
  );
};
