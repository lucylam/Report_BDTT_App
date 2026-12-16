"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, Input, Widget, WidgetHeader } from "@/components/ui";
import { fetchJson, Toast, useToast } from "@/components/xuong/leave/shared";
import type { WeeklySourcesResponse } from "@/lib/xuong/weekly/view";
import { fmtDateTime, Loading, ToneBadge } from "./parts";
import s from "./weekly.module.css";

/** Nguồn dữ liệu: Google Sheet theo mẫu chung của từng đội (docs/06 mục 6). Quản trị sửa; người khác xem trạng thái. */
export const WeeklySourcesTab = (): React.ReactElement => {
  const [state, setState] = useState<{ status: "loading" } | { status: "error"; error: string } | { status: "ready"; data: WeeklySourcesResponse }>({ status: "loading" });
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();

  const load = useCallback(async () => {
    const r = await fetchJson<WeeklySourcesResponse>("/api/xuong/bao-cao-tuan/nguon");
    setState(r.ok ? { status: "ready", data: r.data } : { status: "error", error: r.error });
    if (r.ok) setDraft(Object.fromEntries(r.data.sources.map((x) => [x.unitId, x.sheetId ?? ""])));
  }, []);
  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  if (state.status === "loading") return <Loading text="Đang tải nguồn dữ liệu…" />;
  if (state.status === "error") return <Alert tone="danger">{state.error}</Alert>;
  const d = state.data;

  const save = async (unitId: string, enabled: boolean): Promise<void> => {
    setBusy(unitId);
    const r = await fetchJson<{ ok: true }>("/api/xuong/bao-cao-tuan/nguon", {
      method: "PUT",
      body: JSON.stringify({ donVi: unitId, sheet: draft[unitId] ?? "", enabled })
    });
    setBusy(null);
    toast.show(r.ok ? "Đã lưu nguồn dữ liệu" : r.error);
    if (r.ok) await load();
  };

  return (
    <div className={s.dash}>
      <Alert tone="info">
        Mỗi đội một Google Sheet theo mẫu chung (<code className="rounded-md bg-[var(--v10-emerald-soft)] px-1.5 py-0.5 font-mono text-[0.75rem]">docs/cong-quan-ly-xuong/reference/mau-bao-cao-tuan-doi.xlsx</code>). Chia sẻ quyền <b>Xem</b> cho
        tài khoản dịch vụ{" "}
        {d.serviceAccountEmail ? <code className="break-all rounded-md bg-[var(--v10-emerald-soft)] px-1.5 py-0.5 font-mono text-[0.75rem]">{d.serviceAccountEmail}</code> : <span>(chưa cấu hình trên máy chủ)</span>}. Web chỉ đọc, không ghi vào sheet.
      </Alert>
      <Widget>
        <WidgetHeader
          icon="spreadsheet"
          subtitle="Mỗi đội một sheet nguồn dự phòng; ưu tiên nhập trực tiếp trên Sổ công việc sống."
          title="Danh sách nguồn Google Sheet"
        />
        <div className="v10-table-wrap">
          <table className="v10-table">
            <thead>
              <tr>
                <th>Đội</th>
                <th>Google Sheet (link hoặc mã)</th>
                <th>Lần đồng bộ gần nhất</th>
                {d.canEdit ? <th /> : null}
              </tr>
            </thead>
            <tbody>
              {d.sources.map((x) => (
                <tr key={x.unitId}>
                  <td className={s.nw}>
                    <div className="font-semibold">{x.unitName}</div>
                    <div className="mt-1">{x.sheetId ? x.enabled ? <Badge tone="success">Đang dùng</Badge> : <Badge tone="neutral">Đang tắt</Badge> : <Badge tone="warning">Chưa gắn</Badge>}</div>
                  </td>
                  <td style={{ minWidth: 260 }}>
                    {d.canEdit ? (
                      <Input
                        aria-label={`Google Sheet của ${x.unitName}`}
                        className="min-h-9 text-[0.8125rem]"
                        onChange={(e) => setDraft((p) => ({ ...p, [x.unitId]: e.target.value }))}
                        placeholder="https://docs.google.com/spreadsheets/d/…"
                        value={draft[x.unitId] ?? ""}
                      />
                    ) : (
                      <code className="break-all rounded-md bg-[var(--v10-emerald-soft)] px-1.5 py-0.5 font-mono text-[0.75rem]">{x.sheetId ?? "—"}</code>
                    )}
                  </td>
                  <td>
                    {x.lastSyncAt ? (
                      <div className="flex flex-wrap items-center gap-1.5 text-[0.7812rem]">
                        <span>{fmtDateTime(x.lastSyncAt)}</span>
                        {x.lastStatus === "ok" ? <ToneBadge tone="good">Không lỗi</ToneBadge> : <ToneBadge tone="crit">{`${x.lastErrorCount} lỗi`}</ToneBadge>}
                      </div>
                    ) : (
                      <span className={s.mut}>Chưa đồng bộ</span>
                    )}
                  </td>
                  {d.canEdit ? (
                    <td className={s.nw}>
                      <div className="flex flex-wrap gap-1.5">
                        <Button disabled={busy === x.unitId} onClick={() => void save(x.unitId, true)} size="sm">
                          Lưu
                        </Button>
                        {x.sheetId ? (
                          <Button disabled={busy === x.unitId} onClick={() => void save(x.unitId, !x.enabled)} size="sm" variant="secondary">
                            {x.enabled ? "Tắt" : "Bật"}
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Widget>
      <p className={`${s.mut} ${s.sm}`}>
        Đồng bộ: Đội trưởng bấm <b>Đồng bộ</b> ở tab Báo cáo đội. Sheet chưa chia sẻ được thì tải file .xlsx cùng mẫu (Tệp → Tải xuống → Microsoft Excel). Tự đồng bộ T6 14:00: chưa bật (cần anh Vinh duyệt lịch chạy).
      </p>
      <Toast message={toast.message} />
    </div>
  );
};
