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
  readonly cmCarry: string;
  readonly comment: string;
  readonly proposal: string;
  readonly proposalToWorkshop: boolean;
}

const numInputCls =
  "v10-input min-h-9 w-20 px-2 text-right text-[0.8438rem] font-semibold tabular-nums";
const textInputCls =
  "v10-input min-h-9 w-full px-2.5 text-[0.8438rem]";

/**
 * Số tổng Đội trưởng nhập mỗi tuần, tách theo mục để trang Nhập tuần đi đúng thứ tự 1 → 10 (góp ý 17/12):
 * `bddk` = mục 1, `year` = mục 2, `scdx` = khối số liệu đầu mục 4 (nằm chung thẻ với danh sách SCĐX).
 */
export type WeeklyNumbersPart = "bddk" | "year" | "scdx";

export const WeeklyNumbersCard = ({
  part,
  monthNumber,
  draft,
  yearMonths,
  onChange,
  onCountFromScdx,
  onSaveMonthRow
}: {
  readonly part: WeeklyNumbersPart;
  readonly monthNumber: number;
  readonly draft: WeeklyNumbersDraft;
  readonly yearMonths: readonly WeeklyMonthRow[];
  readonly onChange: (patch: Partial<WeeklyNumbersDraft>) => void;
  readonly onCountFromScdx: () => void;
  readonly onSaveMonthRow: (row: { readonly month: string; readonly planned: number; readonly done: number }) => void;
}): React.ReactElement => {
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

  if (part === "bddk") {
    return (
      <Box
        aside={
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-[0.7812rem] font-medium">
              <span>Ngày chốt</span>
              <input
                className="v10-input min-h-9 px-2.5 text-[0.7812rem]"
                onChange={(e) => onChange({ cutoffDate: e.target.value })}
                type="date"
                value={draft.cutoffDate}
              />
            </label>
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
              <tr className="bg-[var(--v10-emerald-soft)] font-semibold">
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

      </Box>
    );
  }

  if (part === "year") {
    return (
      <Box aside="Tháng hiện tại lấy từ mục 1" no={2} title="Lũy kế năm BDĐK">
          <div>
            <div className="mb-2 text-[0.8125rem] font-semibold">Chỉnh / bổ sung số chốt các tháng trước (bấm một tháng bên dưới để sửa)</div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-[0.75rem] font-medium text-[var(--text-muted)]">
                Tháng (yyyy-mm)
                <input
                  className="v10-input mt-1 block min-h-9 w-28 px-2.5 text-[0.8125rem]"
                  onChange={(e) => setMMonth(e.target.value)}
                  placeholder="2026-11"
                  value={mMonth}
                />
              </label>
              <label className="text-[0.75rem] font-medium text-[var(--text-muted)]">
                KH tháng
                <input
                  className="v10-input mt-1 block min-h-9 w-24 px-2.5 text-right text-[0.8125rem]"
                  min={0}
                  onChange={(e) => setMKh(e.target.value)}
                  type="number"
                  value={mKh}
                />
              </label>
              <label className="text-[0.75rem] font-medium text-[var(--text-muted)]">
                TH tháng
                <input
                  className="v10-input mt-1 block min-h-9 w-24 px-2.5 text-right text-[0.8125rem]"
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
              <div className="mt-2.5 flex flex-wrap gap-1.5 text-[0.75rem]">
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
      </Box>
    );
  }

  return (
    <div className="v10-subcard p-3.5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[0.875rem] font-bold">Số liệu SCĐX trong tuần</span>
        <Button onClick={onCountFromScdx} size="sm" variant="secondary">
          Đếm từ danh sách SCĐX
        </Button>
      </div>
        <div className="flex flex-wrap items-end gap-3">
          {(
            [
              ["cmTotal", "Tổng tuần"],
              ["cmPassed", "Đạt"],
              ["cmFailed", "Chưa đạt"],
              ["cmMonitoring", "Theo dõi / đang xử lý"],
              ["cmCarry", "Theo dõi từ kỳ trước"]
            ] as const
          ).map(([key, label]) => (
            <label className="text-[0.7812rem] font-medium text-[var(--text-muted)]" key={key}>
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
          <p className="w-full text-[0.8125rem] text-[var(--text-muted)]">
            Tổng tuần chỉ gồm việc phát sinh tuần này. Nhập riêng số việc từ kỳ trước còn theo dõi, tránh tính trùng.
            {" "}Còn xử lý: <b>{Number(draft.cmFailed) + Number(draft.cmMonitoring) + Number(draft.cmCarry)}</b> mục.
          </p>
          {scdxMismatch ? <Badge tone="danger">Đạt + Chưa đạt + Theo dõi ≠ Tổng</Badge> : null}
        </div>
    </div>
  );
};
