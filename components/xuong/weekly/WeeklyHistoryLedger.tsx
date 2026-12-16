"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, Icon } from "@/components/ui";
import { fetchJson } from "@/components/xuong/leave/shared";
import { exportHistoryLedgerXlsx } from "@/lib/xuong/weekly/export";
import type { WeeklyTaskKind, WeeklyTaskRecord } from "@/lib/xuong/weekly/types";
import type { WeeklyLedgerResponse } from "@/lib/xuong/weekly/view";
import { Box, fmtDate, Loading } from "./parts";
import s from "./weekly.module.css";

const KIND_LABELS: Readonly<Record<WeeklyTaskKind, string>> = {
  bddk_ton: "Tồn đọng BDĐK",
  scdx: "SCĐX",
  phat_sinh: "Phát sinh",
  khac: "Việc khác",
  khmt: "KHMT",
  du_an: "Dự án / Cải tiến",
  chuyen_nganh: "Chuyên ngành",
  tuan_toi: "Tuần tới"
};

/** Sổ lịch sử công việc đã hoàn thành trong năm (thay sheet SCĐX 210 dòng của TBĐL). */
export const WeeklyHistoryLedger = ({
  unitId,
  teamName,
  initialYear
}: {
  readonly unitId: string;
  readonly teamName: string;
  readonly initialYear: number;
}): React.ReactElement => {
  const [year, setYear] = useState(initialYear);
  const [kind, setKind] = useState<string>("scdx");
  const [q, setQ] = useState("");
  const [state, setState] = useState<
    { status: "loading" } | { status: "error"; error: string } | { status: "ready"; items: readonly WeeklyTaskRecord[] }
  >({ status: "loading" });

  const load = useCallback(async () => {
    const params = new URLSearchParams({ donVi: unitId, year: String(year) });
    if (kind) params.set("kind", kind);
    if (q.trim()) params.set("q", q.trim());
    const r = await fetchJson<WeeklyLedgerResponse>(`/api/xuong/bao-cao-tuan/cong-viec?${params.toString()}`);
    setState(r.ok ? { status: "ready", items: r.data.items } : { status: "error", error: r.error });
  }, [unitId, year, kind, q]);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 150);
    return () => window.clearTimeout(id);
  }, [load]);

  const items = state.status === "ready" ? state.items : [];

  return (
    <Box
      aside={
        <Button
          disabled={!items.length}
          onClick={() => exportHistoryLedgerXlsx(teamName, year, items)}
          size="sm"
          variant="secondary"
        >
          Xuất Excel ({items.length})
        </Button>
      }
      title={`Sổ lịch sử công việc hoàn thành năm ${year}`}
    >
      <div className="v10-toolbar mb-3">
        <select
          aria-label="Năm"
          className="v10-select min-h-9 px-3 text-[0.8125rem]"
          onChange={(e) => setYear(Number(e.target.value))}
          value={year}
        >
          {[initialYear - 1, initialYear, initialYear + 1].map((y) => (
            <option key={y} value={y}>
              Năm {y}
            </option>
          ))}
        </select>
        <select
          aria-label="Loại công việc"
          className="v10-select min-h-9 px-3 text-[0.8125rem]"
          onChange={(e) => setKind(e.target.value)}
          value={kind}
        >
          <option value="">Tất cả loại</option>
          <option value="scdx">Sửa chữa đột xuất (SCĐX)</option>
          <option value="bddk_ton">Tồn đọng BDĐK</option>
          <option value="phat_sinh">Công việc phát sinh</option>
          <option value="du_an">Dự án / Cải tiến</option>
          <option value="chuyen_nganh">Hệ thống chuyên ngành</option>
        </select>
        <label className="v10-input v10-input-group flex min-h-9 min-w-52 flex-1 items-center gap-2 px-3">
          <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--text-soft)]" name="search" strokeWidth={1.9} />
          <input
            className="min-w-0 flex-1 border-0 bg-transparent text-[0.8125rem] font-medium placeholder:text-[var(--text-soft)] focus:outline-none"
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm theo tag thiết bị, WO, nội dung, người phụ trách…"
            value={q}
          />
        </label>
      </div>

      {state.status === "loading" ? (
        <Loading text="Đang tải sổ lịch sử…" />
      ) : state.status === "error" ? (
        <Alert tone="danger">{state.error}</Alert>
      ) : !items.length ? (
        <p className={`${s.mut} ${s.sm}`}>Chưa có công việc hoàn thành nào khớp bộ lọc.</p>
      ) : (
        <div className={s.scroll}>
          <table className={s.t}>
            <thead>
              <tr>
                <th>Loại</th>
                <th>Hạng mục / Tiêu đề</th>
                <th>Nội dung xử lý</th>
                <th>Phụ trách</th>
                <th>Hoàn thành</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td className={s.nw}>
                    <Badge tone="neutral">{KIND_LABELS[item.kind] ?? item.kind}</Badge>
                  </td>
                  <td>
                    <b>{item.title}</b>
                    {item.detail.area ? <div className={`${s.mut} ${s.sm}`}>{item.detail.area}</div> : null}
                  </td>
                  <td className={s.pre}>{item.statusText}</td>
                  <td>{item.assigneeText || item.assigneeId || "—"}</td>
                  <td className={s.nw}>{fmtDate(item.doneAt?.slice(0, 10) ?? null)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Box>
  );
};
