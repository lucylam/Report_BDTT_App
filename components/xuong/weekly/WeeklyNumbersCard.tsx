"use client";

import { useState } from "react";
import { Badge, Button } from "@/components/ui";
import { pctOf } from "@/lib/xuong/weekly/compute";
import type { WeeklyMonthRow } from "@/lib/xuong/weekly/types";
import { Box, vn } from "./parts";
import s from "./weekly.module.css";

export interface WeeklyNumbersDraft {
  readonly cutoffDate: string;
  readonly pmPlanned: string;
  readonly pmWeekDone: string;
  readonly pmDone: string;
  readonly pmNote: string;
  readonly cmTotal: string;
  readonly cmPassed: string;
  readonly cmFailed: string;
  readonly cmMonitoring: string;
  readonly comment: string;
  readonly proposal: string;
  readonly proposalToWorkshop: boolean;
}

const numInputCls =
  "v10-input min-h-9 w-20 px-2 text-right text-[13.5px] font-semibold tabular-nums";
const textInputCls =
  "v10-input min-h-9 w-full px-2.5 text-[13.5px]";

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

  const kh = Number(draft.pmPlanned);
  const th = Number(draft.pmDone);
  const totalPct = pctOf(th, kh);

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
            <label className="flex items-center gap-1.5 text-[12.5px] font-medium">
              <span>Ngày chốt</span>
              <input
                className="v10-input min-h-9 px-2.5 text-[12.5px]"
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
        title={`BDĐK tháng ${monthNumber} — Tổng đội`}
      >
        <div className={s.scroll}>
          <table className={s.t}>
            <thead>
              <tr>
                <th>Đội</th>
                <th className={s.r}>KH tháng</th>
                <th className={s.r}>TH tuần này</th>
                <th className={s.r}>TH lũy kế tháng</th>
                <th className={s.r}>% HT</th>
                <th className={s.r}>Còn lại</th>
                <th>Lý do / Ghi chú</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-[var(--v10-emerald-soft)] font-semibold">
                <td>Tổng đội</td>
                {([["pmPlanned", "KH tháng"], ["pmWeekDone", "TH tuần này"], ["pmDone", "TH lũy kế tháng"]] as const).map(([key, label]) => (
                  <td className={s.r} key={key}>
                    <input aria-label={label} className={numInputCls} min={0} step={1} type="number"
                      value={draft[key]} onChange={(e) => onChange({ [key]: e.target.value })} />
                  </td>
                ))}
                <td className={s.r}>{draft.pmDone !== "" && kh > 0 ? `${vn(totalPct)}%` : "—"}</td>
                <td className={s.r}>{draft.pmPlanned !== "" && draft.pmDone !== "" ? Math.max(0, kh - th) : "—"}</td>
                <td style={{ minWidth: 180 }}>
                  <input aria-label="Ghi chú BDĐK" className={textInputCls} value={draft.pmNote}
                    placeholder="Lý do chưa hoàn thành / ghi chú" onChange={(e) => onChange({ pmNote: e.target.value })} />
                  {th > kh ? <Badge tone="danger">TH đang lớn hơn KH</Badge> : null}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {showYear ? (
          <div className="v10-subcard mt-3 p-3.5">
            <div className="mb-2 text-[12.5px] font-semibold">Chỉnh / bổ sung số chốt các tháng trước (lũy kế năm)</div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-[12px] font-medium text-[var(--text-muted)]">
                Tháng (yyyy-mm)
                <input
                  className="v10-input mt-1 block min-h-9 w-28 px-2.5 text-[13px]"
                  onChange={(e) => setMMonth(e.target.value)}
                  placeholder="2026-11"
                  value={mMonth}
                />
              </label>
              <label className="text-[12px] font-medium text-[var(--text-muted)]">
                KH tháng
                <input
                  className="v10-input mt-1 block min-h-9 w-24 px-2.5 text-right text-[13px]"
                  min={0}
                  onChange={(e) => setMKh(e.target.value)}
                  type="number"
                  value={mKh}
                />
              </label>
              <label className="text-[12px] font-medium text-[var(--text-muted)]">
                TH tháng
                <input
                  className="v10-input mt-1 block min-h-9 w-24 px-2.5 text-right text-[13px]"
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
              <div className="mt-2.5 flex flex-wrap gap-1.5 text-[12px]">
                {yearMonths.map((m) => (
                  <button
                    className="v10-subcard v10-subcard-interactive focus-ring px-2.5 py-1 font-medium tabular-nums"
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
            <label className="text-[12.5px] font-medium text-[var(--text-muted)]" key={key}>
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
