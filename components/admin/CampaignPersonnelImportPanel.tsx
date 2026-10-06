"use client";

import { useState } from "react";
import { Alert, Badge, Button, Widget, WidgetHeader } from "@/components/ui";
import type { CampaignSummary } from "@/types/domain";

interface PersonnelPreview {
  readonly checksum: string;
  readonly sheetName: string;
  readonly campaign: { readonly version: number };
  readonly errors: readonly string[];
  readonly summary: {
    readonly total: number;
    readonly added: number;
    readonly updated: number;
    readonly deactivated: number;
    readonly unlinked: number;
    readonly affectedWorkOrders: number;
  };
}

interface Props {
  readonly campaign: CampaignSummary | null;
  readonly onApplied: () => Promise<void>;
}

const readPayload = async (response: Response): Promise<{ preview?: PersonnelPreview; error?: string }> =>
  (await response.json().catch(() => ({}))) as { preview?: PersonnelPreview; error?: string };

export const CampaignPersonnelImportPanel = ({ campaign, onApplied }: Props): React.ReactElement => {
  const [preview, setPreview] = useState<PersonnelPreview | null>(null);
  const [busy, setBusy] = useState<"preview" | "apply" | "">("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const editable = campaign ? ["draft", "correction"].includes(campaign.status) : false;

  const loadPreview = async (): Promise<void> => {
    if (!campaign) return;
    setBusy("preview");
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/campaigns/${campaign.id}/personnel-import`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}"
      });
      const payload = await readPayload(response);
      if (!response.ok || !payload.preview) throw new Error(payload.error || "Không tạo được preview nhân sự.");
      setPreview(payload.preview);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không đọc được tab NHAN_SU.");
    } finally {
      setBusy("");
    }
  };

  const apply = async (): Promise<void> => {
    if (!campaign || !preview) return;
    setBusy("apply");
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/campaigns/${campaign.id}/personnel-import`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          checksum: preview.checksum,
          expectedVersion: preview.campaign.version
        })
      });
      const payload = await readPayload(response);
      if (!response.ok) throw new Error(payload.error || "Không apply được nhân sự.");
      setPreview(null);
      setMessage("Đã cập nhật snapshot nhân sự của đợt BDTT.");
      await onApplied();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không apply được nhân sự.");
    } finally {
      setBusy("");
    }
  };

  return (
    <Widget>
      <WidgetHeader
        action={
          <div className="flex flex-wrap gap-2">
            <Button disabled={!editable || busy !== ""} onClick={() => void loadPreview()} size="sm" variant="secondary">
              {busy === "preview" ? "Đang đọc..." : "Xem trước"}
            </Button>
            <Button
              disabled={!editable || !preview || preview.errors.length > 0 || busy !== ""}
              onClick={() => void apply()}
              size="sm"
            >
              {busy === "apply" ? "Đang apply..." : "Apply nhân sự"}
            </Button>
          </div>
        }
        icon="people"
        subtitle="Liên kết tài khoản theo username chính xác; không tạo tài khoản và không đối chiếu bằng họ tên."
        title={`Nhân sự campaign · ${campaign?.code ?? "Chưa chọn"}`}
      />
      {!editable ? (
        <Alert className="mt-3" tone="warning">Chỉ được import tab NHAN_SU khi campaign ở trạng thái draft hoặc correction.</Alert>
      ) : null}
      {message ? <Alert className="mt-3" tone="success">{message}</Alert> : null}
      {error ? <Alert className="mt-3" tone="danger">{error}</Alert> : null}
      {preview ? (
        <div className="mt-3 border-t border-[var(--line)] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={preview.errors.length ? "danger" : "success"}>
              {preview.errors.length ? `${preview.errors.length} lỗi cần sửa` : "Sẵn sàng apply"}
            </Badge>
            <span className="text-sm text-[var(--text-muted)]">Nguồn: {preview.sheetName}</span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
            {[
              ["Tổng", preview.summary.total],
              ["Thêm mới", preview.summary.added],
              ["Cập nhật", preview.summary.updated],
              ["Ngừng dùng", preview.summary.deactivated],
              ["Chưa liên kết", preview.summary.unlinked],
              ["WO bị ảnh hưởng", preview.summary.affectedWorkOrders]
            ].map(([label, value]) => (
              <div className="rounded-[var(--radius-field)] border border-[var(--line)] bg-[var(--surface-muted)] p-3" key={String(label)}>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">{label}</p>
                <p className="mt-1 text-xl font-semibold">{value}</p>
              </div>
            ))}
          </div>
          {preview.errors.length ? (
            <ul className="mt-3 space-y-1 text-sm leading-6 text-[var(--danger-strong)]">
              {preview.errors.map((item) => <li className="break-words" key={item}>• {item}</li>)}
            </ul>
          ) : null}
        </div>
      ) : null}
    </Widget>
  );
};
