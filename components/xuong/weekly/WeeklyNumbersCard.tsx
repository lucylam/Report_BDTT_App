"use client";

import { useState } from "react";
import { Badge, Button } from "@/components/ui";
import { pctOf } from "@/lib/xuong/weekly/compute";
import { sumBddkGroups } from "@/lib/xuong/weekly/tasks";
import type { WeeklyBddkGroupRow, WeeklyMonthRow } from "@/lib/xuong/weekly/types";
import { Box, vn } from "./parts";
import s from "./weekly.module.css";

export interface WeeklyNumbersDraft {
  readonly cutoffDate: string;
  readonly bddkGroups: readonly WeeklyBddkGroupRow[];
  readonly cmTotal: string;
  readonly cmPassed: string;
  readonly cmFailed: string;
  readonly cmMonitoring: string;
  readonly comment: string;
  readonly proposal: string;
  readonly proposalToWorkshop: boolean;
}

const numInputCls =
  "min-h-10 w-20 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 text-right text-sm font-semibold tabular-nums focus-visible:outline-2 focus-visible:outline-[var(--primary)]";
const textInputCls =
  "min-h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2.5 text-sm focus-visible:outline-2 focus-visible:outline-[var(--primary)]";

export const WeeklyNumbersCard = ({
  monthNumber,
  draft,
  yearMonths,
  onChange,
  onCountFromScdx,
  onSaveMonthRow
}: {
  readonly monthNumber: number;
  readonly draft: WeeklyNumbersDraft;
  readonly yearMonths: readonly WeeklyMonthRow[];
  readonly onChange: (patch: Partial<WeeklyNumbersDraft>) => void;
  readonly onCountFromScdx: () => void;
  readonly onSaveMonthRow: (row: { readonly month: string; readonly planned: number; readonly done: number }) => void;
}): React.ReactElement => {
  const [showYear, setShowYear] = useState(false);
  const [mMonth, setMMonth] = useState("");
  const [mKh, setMKh] = useState("");
  const [mTh, setMTh] = useState("");

  const sums = sumBddkGroups(draft.bddkGroups);
  const totalPct = pctOf(sums.th, sums.kh);

  const updateGroup = (index: number, patch: Partial<WeeklyBddkGroupRow>): void => {
    const next = draft.bddkGroups.map((g, i) => (i === index ? { ...g, ...patch } : g));
    onChange({ bddkGroups: next });
  };

  const scdxMismatch = (() => {
    if (!draft.cmTotal) return false;
    const t = Number(draft.cmTotal);
    const d = Number(draft.cmPassed || 0);
    const cd = Number(draft.cmFailed || 0);
    const td = Number(draft.cmMonitoring || 0);
    return Number.isFinite(t) && d + cd + td !== t;
  })();

  return (
    <div className={s.stack}>
      <Box
        aside={
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold">
              <span>Ngày chốt</span>
              <input
                className="min-h-9 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 text-xs"
                onChange={(e) => onChange({ cutoffDate: e.target.value })}
                type="date"
                value={draft.cutoffDate}
              />
            </label>
            <Button onClick={() => setShowYear((v) => !v)} size="sm" variant="secondary">
              {showYear ? "Ẩn lũy kế năm" : "Lũy kế 12 tháng"}
            </Button>
          </div>
        }
        no={1}
        title={`BDĐK tháng ${monthNumber} theo Tổ chuyên môn`}
      >
        <div className={s.scroll}>
          <table className={s.t}>
            <thead>
              <tr>
                <th>Tổ / Nhóm</th>
                <th className={s.r}>KH tháng</th>
                <th className={s.r}>TH tuần này</th>
                <th className={s.r}>TH lũy kế tháng</th>
                <th className={s.r}>% HT</th>
                <th className={s.r}>Còn lại</th>
                <th>Lý do / Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              {draft.bddkGroups.map((g, i) => {
                const pct = pctOf(g.thThang, g.kh);
                const rem = Math.max(0, g.kh - g.thThang);
                return (
                  <tr key={g.code}>
                    <td className={s.nw}>
                      <b>{g.code}</b>
                      <div className={`${s.mut} ${s.sm}`}>{g.name}</div>
                    </td>
                    <td className={s.r}>
                      <input
                        aria-label={`KH tháng ${g.code}`}
                        className={numInputCls}
                        min={0}
                        onChange={(e) => updateGroup(i, { kh: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
                        type="number"
                        value={g.kh}
                      />
                    </td>
                    <td className={s.r}>
                      <input
                        aria-label={`TH tuần này ${g.code}`}
                        className={numInputCls}
                        min={0}
                        onChange={(e) => {
                          const nextWeek = Math.max(0, Math.round(Number(e.target.value) || 0));
                          const diff = nextWeek - g.thTuan;
                          updateGroup(i, { thTuan: nextWeek, thThang: Math.max(0, g.thThang + diff) });
                        }}
                        type="number"
                        value={g.thTuan}
                      />
                    </td>
                    <td className={s.r}>
                      <input
                        aria-label={`TH lũy kế tháng ${g.code}`}
                        className={numInputCls}
                        min={0}
                        onChange={(e) => updateGroup(i, { thThang: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
                        type="number"
                        value={g.thThang}
                      />
                    </td>
                    <td className={`${s.r} font-semibold`}>{g.kh > 0 ? `${vn(pct)}%` : "—"}</td>
                    <td className={s.r}>{rem}</td>
                    <td style={{ minWidth: 180 }}>
                      <input
                        aria-label={`Ghi chú ${g.code}`}
                        className={textInputCls}
                        onChange={(e) => updateGroup(i, { ghiChu: e.target.value })}
                        placeholder="Lý do chưa hoàn thành / ghi chú"
                        value={g.ghiChu}
                      />
                    </td>
                  </tr>
                );
              })}
              <tr style={{ background: "var(--surface-muted)", fontWeight: 700 }}>
                <td>Tổng đội (tự cộng)</td>
                <td className={s.r}>{sums.kh}</td>
                <td className={s.r}>{sums.thTuan}</td>
                <td className={s.r}>{sums.th}</td>
                <td className={s.r}>{sums.kh > 0 ? `${vn(totalPct)}%` : "—"}</td>
                <td className={s.r}>{Math.max(0, sums.kh - sums.th)}</td>
                <td className={`${s.mut} ${s.sm}`}>
                  {sums.th > sums.kh ? <Badge tone="danger">TH đang lớn hơn KH</Badge> : "Tự động cập nhật lên Báo cáo Xưởng"}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {showYear ? (
          <div className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--surface-muted)] p-3">
            <div className="mb-2 text-xs font-bold">Chỉnh / bổ sung số chốt các tháng trước (lũy kế năm)</div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs">
                Tháng (yyyy-mm)
                <input
                  className="mt-1 block min-h-9 w-28 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 text-sm"
                  onChange={(e) => setMMonth(e.target.value)}
                  placeholder="2026-11"
                  value={mMonth}
                />
              </label>
              <label className="text-xs">
                KH tháng
                <input
                  className="mt-1 block min-h-9 w-24 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 text-right text-sm"
                  min={0}
                  onChange={(e) => setMKh(e.target.value)}
                  type="number"
                  value={mKh}
                />
              </label>
              <label className="text-xs">
                TH tháng
                <input
                  className="mt-1 block min-h-9 w-24 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 text-right text-sm"
                  min={0}
                  onChange={(e) => setMTh(e.target.value)}
                  type="number"
                  value={mTh}
                />
              </label>
              <Button
                disabled={!/^\d{4}-\d{2}$/.test(mMonth)}
                onClick={() => {
                  onSaveMonthRow({ month: mMonth, planned: Number(mKh) || 0, done: Number(mTh) || 0 });
                  setMMonth("");
                  setMKh("");
                  setMTh("");
                }}
                size="sm"
                variant="secondary"
              >
                Lưu tháng
              </Button>
            </div>
            {yearMonths.length ? (
              <div className="mt-2 flex flex-wrap gap-2 text-xs">
                {yearMonths.map((m) => (
                  <button
                    className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 py-1 hover:bg-[var(--surface-muted)]"
                    key={m.month}
                    onClick={() => {
                      setMMonth(m.month);
                      setMKh(String(m.planned ?? 0));
                      setMTh(String(m.done ?? 0));
                    }}
                    type="button"
                  >
                    T{m.month.slice(5)}: {m.done ?? 0}/{m.planned ?? 0}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </Box>

      <Box
        aside={
          <Button onClick={onCountFromScdx} size="sm" variant="secondary">
            Đếm từ danh sách SCĐX
          </Button>
        }
        no={4}
        title="Số liệu SCĐX trong tuần"
      >
        <div className="flex flex-wrap items-end gap-3">
          {(
            [
              ["cmTotal", "Tổng tuần"],
              ["cmPassed", "Đạt"],
              ["cmFailed", "Chưa đạt"],
              ["cmMonitoring", "Theo dõi / đang xử lý"]
            ] as const
          ).map(([key, label]) => (
            <label className="text-xs font-semibold" key={key}>
              {label}
              <input
                aria-label={label}
                className={`mt-1 block ${numInputCls}`}
                min={0}
                onChange={(e) => onChange({ [key]: e.target.value })}
                type="number"
                value={draft[key]}
              />
            </label>
          ))}
          {scdxMismatch ? <Badge tone="danger">Đạt + Chưa đạt + Theo dõi ≠ Tổng</Badge> : null}
        </div>
      </Box>
    </div>
  );
};
