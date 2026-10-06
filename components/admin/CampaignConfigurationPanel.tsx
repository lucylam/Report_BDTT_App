"use client";

import { useState } from "react";
import { Alert, Button, Field, Textarea, Widget, WidgetHeader } from "@/components/ui";
import type { CampaignPlanPoint, CampaignScheduleEvent, CampaignSummary } from "@/types/domain";

interface Props {
  readonly campaign: CampaignSummary | null;
  readonly planPoints: readonly CampaignPlanPoint[];
  readonly scheduleEvents: readonly CampaignScheduleEvent[];
  readonly onSaved: () => Promise<void>;
}

const readError = async (response: Response): Promise<string> => {
  const payload = (await response.json().catch(() => ({}))) as { readonly error?: string };
  return payload.error || `Yêu cầu thất bại (HTTP ${response.status}).`;
};

export const CampaignConfigurationPanel = ({
  campaign,
  planPoints,
  scheduleEvents,
  onSaved
}: Props): React.ReactElement => {
  const [expanded, setExpanded] = useState(false);
  const [planText, setPlanText] = useState(() =>
    planPoints.map((point) => `${point.date}\t${point.plannedPercent}`).join("\n")
  );
  const [scheduleText, setScheduleText] = useState(() => scheduleEvents.map((event) => [
    event.code,
    event.phase,
    event.area,
    event.component,
    event.startAt,
    event.finishAt ?? "",
    event.title,
    event.note
  ].join("\t")).join("\n"));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const editable = campaign ? ["draft", "correction"].includes(campaign.status) : false;

  const save = async (): Promise<void> => {
    if (!campaign) return;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const parsedPlan = planText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line, index) => {
        const [date, percent] = line.split(/\t|\s*\|\s*/);
        if (!date || percent === undefined || !Number.isFinite(Number(percent))) {
          throw new Error(`Dòng kế hoạch ${index + 1} không hợp lệ.`);
        }
        return { date, plannedPercent: Number(percent) };
      });
      const parsedSchedule = scheduleText.split(/\r?\n/).filter((line) => line.trim()).map((line, index) => {
        const fields = line.split("\t");
        if (fields.length < 7) {
          throw new Error(`Dòng lịch ${index + 1} phải có ít nhất 7 cột, ngăn bằng phím Tab.`);
        }
        const [code, phase, area, component, startAt, finishAt, title, note = ""] = fields;
        return { code, phase, area, component, startAt, finishAt, title, note, sortOrder: index };
      });
      const response = await fetch(`/api/campaigns/${campaign.id}/configuration`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          expectedVersion: campaign.version,
          planPoints: parsedPlan,
          scheduleEvents: parsedSchedule
        })
      });
      if (!response.ok) throw new Error(await readError(response));
      setMessage("Đã lưu đường kế hoạch và lịch BDTT của campaign.");
      await onSaved();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không lưu được cấu hình campaign.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Widget>
      <WidgetHeader
        action={<Button onClick={() => setExpanded((value) => !value)} size="sm" variant="secondary">{expanded ? "Thu gọn" : "Cấu hình"}</Button>}
        icon="calendar"
        subtitle="Đường kế hoạch và các mốc dừng máy, PSSR, khởi động được lưu riêng theo campaign."
        title={`Kế hoạch & lịch · ${campaign?.code ?? "Chưa chọn"}`}
      />
      {!editable ? <Alert className="mt-3" tone="warning">Campaign hiện tại chỉ xem; cấu hình chỉ sửa trong draft hoặc correction.</Alert> : null}
      {message ? <Alert className="mt-3" tone="success">{message}</Alert> : null}
      {error ? <Alert className="mt-3" tone="danger">{error}</Alert> : null}
      {expanded ? (
        <div className="mt-3 grid gap-3 border-t border-[var(--line)] pt-3 xl:grid-cols-2">
          <Field hint="Mỗi dòng: YYYY-MM-DD [Tab hoặc |] phần trăm. Tối thiểu 2 mốc, phần trăm tăng dần." label="Đường kế hoạch">
            <Textarea className="min-h-48 font-mono text-sm" onChange={(event) => setPlanText(event.target.value)} value={planText} />
          </Field>
          <Field hint="Mỗi dòng, ngăn bằng Tab: mã · giai đoạn · khu vực · thiết bị · bắt đầu ISO · kết thúc ISO · nội dung · ghi chú." label="Lịch BDTT">
            <Textarea className="min-h-48 font-mono text-sm" onChange={(event) => setScheduleText(event.target.value)} value={scheduleText} />
          </Field>
          <div className="xl:col-span-2">
            <Button disabled={!editable || busy} onClick={() => void save()}>{busy ? "Đang lưu..." : "Lưu cấu hình"}</Button>
          </div>
        </div>
      ) : null}
    </Widget>
  );
};
