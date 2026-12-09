"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, Input } from "@/components/ui";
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
        Mỗi đội một Google Sheet theo mẫu chung (<code>docs/cong-quan-ly-xuong/reference/mau-bao-cao-tuan-doi.xlsx</code>). Chia sẻ quyền <b>Xem</b> cho
        tài khoản dịch vụ{" "}
        {d.serviceAccountEmail ? <code className="break-all">{d.serviceAccountEmail}</code> : <span>(chưa cấu hình trên máy chủ)</span>}. Web chỉ đọc, không ghi vào sheet.
      </Alert>
      <div className={s.scroll}>
        <table className={s.t}>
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
                  <b>{x.unitName}</b>
                  <div>{x.sheetId ? x.enabled ? <Badge tone="success">Đang dùng</Badge> : <Badge tone="neutral">Đang tắt</Badge> : <Badge tone="warning">Chưa gắn</Badge>}</div>
                </td>
                <td style={{ minWidth: 260 }}>
                  {d.canEdit ? (
                    <Input
                      aria-label={`Google Sheet của ${x.unitName}`}
                      onChange={(e) => setDraft((p) => ({ ...p, [x.unitId]: e.target.value }))}
                      placeholder="https://docs.google.com/spreadsheets/d/…"
                      value={draft[x.unitId] ?? ""}
                    />
                  ) : (
                    <code className="break-all">{x.sheetId ?? "—"}</code>
                  )}
                </td>
                <td>
                  {x.lastSyncAt ? (
                    <>
                      {fmtDateTime(x.lastSyncAt)}{" "}
                      {x.lastStatus === "ok" ? <ToneBadge tone="good">Không lỗi</ToneBadge> : <ToneBadge tone="crit">{`${x.lastErrorCount} lỗi`}</ToneBadge>}
                    </>
                  ) : (
                    <span className={s.mut}>Chưa đồng bộ</span>
                  )}
                </td>
                {d.canEdit ? (
                  <td className={s.nw}>
                    <div className="flex flex-wrap gap-1">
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
      <p className={`${s.mut} ${s.sm}`}>
        Đồng bộ: Đội trưởng bấm <b>Đồng bộ</b> ở tab Báo cáo đội. Sheet chưa chia sẻ được thì tải file .xlsx cùng mẫu (Tệp → Tải xuống → Microsoft Excel). Tự đồng bộ T6 14:00: chưa bật (cần anh Vinh duyệt lịch chạy).
      </p>
      <Toast message={toast.message} />
    </div>
  );
};
