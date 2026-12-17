"use client";

import type { ReactNode } from "react";
import { Badge, SectionSkeleton, type BadgeTone } from "@/components/ui";
import type { Tone } from "@/lib/xuong/weekly/compute";
import { WEEKLY_STATUS_LABELS, type WeeklyStatus } from "@/lib/xuong/weekly/types";
import { formatDmy, weekNumber } from "@/lib/xuong/weekly/week";
import s from "./weekly.module.css";

export const vn = (value: number | null | undefined, digits = 1): string =>
  value === null || value === undefined ? "—" : value.toLocaleString("vi-VN", { maximumFractionDigits: digits });

export const fmtDateTime = (iso: string | null | undefined): string => {
  if (!iso) return "";
  const parts = new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(new Date(iso));
  const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")}/${get("month")} ${get("hour")}:${get("minute")}`;
};

export const fmtDate = formatDmy;
export const weekShort = (week: string): string => `T${weekNumber(week)}`;

/** Chữ đỏ đậm trên nền đỏ nhạt để đạt tương phản ≥ 4,5:1 (đỏ thường chỉ ~3,8:1). */
const DANGER_TEXT = "text-[var(--danger-strong)]!";

const TONE_BADGE: Readonly<Record<Tone, BadgeTone>> = { good: "success", warn: "warning", crit: "danger", info: "info" };
const TONE_ICON: Readonly<Record<Tone, string>> = { good: "✓", warn: "!", crit: "✕", info: "i" };

/** Nhãn có biểu tượng + chữ (không chỉ màu, docs/09 mục 2). */
export const ToneBadge = ({ tone, children }: { readonly tone: Tone; readonly children: ReactNode }): React.ReactElement => (
  <Badge className={tone === "crit" ? DANGER_TEXT : undefined} tone={TONE_BADGE[tone]}>
    <span aria-hidden="true" className="mr-1">
      {TONE_ICON[tone]}
    </span>
    {children}
  </Badge>
);

const STATUS_TONE: Readonly<Record<WeeklyStatus, BadgeTone>> = { draft: "neutral", pending: "info", approved: "success", returned: "danger" };
const STATUS_ICON: Readonly<Record<WeeklyStatus, string>> = { draft: "✎", pending: "⏳", approved: "✓", returned: "↩" };

export const WeeklyStatusBadge = ({ status }: { readonly status: WeeklyStatus | null }): React.ReactElement =>
  status ? (
    <Badge className={status === "returned" ? DANGER_TEXT : undefined} tone={STATUS_TONE[status]}>
      <span aria-hidden="true" className="mr-1">
        {STATUS_ICON[status]}
      </span>
      {WEEKLY_STATUS_LABELS[status]}
    </Badge>
  ) : (
    <Badge tone="neutral">Chưa có báo cáo</Badge>
  );

export const Meter = ({
  pct,
  marker,
  big,
  label
}: {
  readonly pct: number;
  readonly marker?: number | null;
  readonly big?: boolean;
  readonly label: string;
}): React.ReactElement => (
  <div
    aria-label={label}
    aria-valuemax={100}
    aria-valuemin={0}
    aria-valuenow={Math.round(pct)}
    className={`${s.meter} ${big ? s.meterBig : ""}`}
    role="meter"
    title={label}
  >
    <i style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    {marker !== null && marker !== undefined ? <b style={{ left: `${Math.min(100, marker)}%` }} /> : null}
  </div>
);

export const HBars = ({ rows, unit }: { readonly rows: readonly (readonly [string, number])[]; readonly unit: string }): React.ReactElement => {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return (
    <div>
      {rows.map(([name, value]) => (
        <div className={s.hrow} key={name}>
          <span>{name}</span>
          <div className={s.htrack}>
            <div className={s.hbar} style={{ width: `${(value / max) * 100}%` }} title={`${value} ${unit} · ${name}`} />
            <span className={s.hv}>{value}</span>
          </div>
        </div>
      ))}
    </div>
  );
};

export interface ColumnItem {
  readonly key: string;
  readonly label: string;
  readonly value: number;
  readonly current?: boolean;
  readonly title: string;
}

export const Columns = ({ items, label }: { readonly items: readonly ColumnItem[]; readonly label: string }): React.ReactElement => {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div aria-label={label} role="group">
      <div className={s.cols}>
        {items.map((item) => (
          <div className={s.col} key={item.key} title={item.title}>
            <span className={s.colVal}>{item.value}</span>
            <div className={`${s.colBar} ${item.current ? s.colCur : ""}`} style={{ height: `${(item.value / max) * 85}%` }} />
          </div>
        ))}
      </div>
      <div className={s.colX}>
        {items.map((item) => (
          <span key={item.key}>{item.label}</span>
        ))}
      </div>
    </div>
  );
};

/** Đường % theo tháng (SVG nhỏ, không thêm thư viện). */
export const LineMini = ({ points, label }: { readonly points: readonly { readonly x: string; readonly y: number }[]; readonly label: string }): React.ReactElement => {
  if (points.length === 0) return <p className={`${s.mut} ${s.sm}`}>Chưa có số tháng.</p>;
  const w = 320;
  const h = 110;
  const min = Math.min(80, ...points.map((p) => p.y));
  const max = Math.max(100, ...points.map((p) => p.y));
  const xOf = (i: number): number => (points.length === 1 ? w / 2 : 14 + (i * (w - 28)) / (points.length - 1));
  const yOf = (v: number): number => 10 + (1 - (v - min) / Math.max(1, max - min)) * (h - 30);
  const path = points.map((p, i) => `${i ? "L" : "M"}${xOf(i).toFixed(1)},${yOf(p.y).toFixed(1)}`).join(" ");
  return (
    <svg aria-label={label} role="img" viewBox={`0 0 ${w} ${h}`} width="100%">
      <line stroke="var(--v10-card-outer-ring)" x1="0" x2={w} y1={yOf(100)} y2={yOf(100)} />
      <path d={path} fill="none" stroke="var(--v10-emerald)" strokeWidth="2.5" />
      {points.map((p, i) => (
        <g key={p.x}>
          <circle cx={xOf(i)} cy={yOf(p.y)} fill="var(--v10-emerald)" r="3.5">
            <title>{`Tháng ${p.x}: ${vn(p.y)}%`}</title>
          </circle>
          <text fill="var(--text-muted)" fontSize="11" textAnchor="middle" x={xOf(i)} y={h - 4}>
            {p.x}
          </text>
        </g>
      ))}
    </svg>
  );
};

export type BoxTone = "crit" | "warn";

/**
 * Thẻ một mục báo cáo. Thanh tiêu đề tô nền nhạt + vạch trái; `tone` đổi dải sang đỏ/vàng khi mục có cảnh báo,
 * luôn kèm `flag` bằng chữ (không chỉ dùng màu, docs/09 mục 2).
 */
export const Box = ({
  title,
  no,
  aside,
  children,
  id,
  tone,
  flag,
  className
}: {
  readonly title: ReactNode;
  readonly no?: string | number;
  readonly aside?: ReactNode;
  readonly children: ReactNode;
  readonly id?: string;
  readonly tone?: BoxTone | null;
  readonly flag?: ReactNode;
  readonly className?: string;
}): React.ReactElement => (
  <section className={`${s.card} ${id ? s.anchor : ""} ${className ?? ""}`} id={id}>
    <div className={`${s.ch} ${tone === "crit" ? s.chCrit : tone === "warn" ? s.chWarn : ""}`}>
      <h3>
        {no !== undefined ? (
          <span className={s.no}>
            {no}
          </span>
        ) : null}
        {title}
      </h3>
      {aside || flag ? (
        <span className="flex flex-wrap items-center gap-2">
          {aside ? <span className={`${s.mut} ${s.sm}`}>{aside}</span> : null}
          {flag ? (
            <span className={`${s.flag} ${tone === "crit" ? s.flagCrit : tone === "warn" ? s.flagWarn : ""}`}>
              <span aria-hidden="true">{tone === "crit" ? "✕" : "!"}</span>
              {flag}
            </span>
          ) : null}
        </span>
      ) : null}
    </div>
    {children}
  </section>
);

/** Dải nhóm mục (Ⅰ–Ⅳ) trên trang Tổng quan. */
export const GroupBand = ({ label, range, id }: { readonly label: string; readonly range: string; readonly id?: string }): React.ReactElement => (
  <h2 className={s.grp} id={id}>
    {label}
    <small>{range}</small>
  </h2>
);

export interface SectionNavItem {
  readonly no: string;
  readonly label: string;
  readonly target: string;
  readonly crit?: boolean;
}

/** Cuộn tới phần tử theo id; tôn trọng "giảm chuyển động" của máy. */
export const scrollToId = (id: string): void => {
  const el = document.getElementById(id);
  if (!el) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ block: "start", behavior: reduced ? "instant" : "smooth" });
};

/** Mục lục 1–10 dính đầu trang; bấm để cuộn tới mục. */
export const SectionNav = ({ items, label }: { readonly items: readonly SectionNavItem[]; readonly label: string }): React.ReactElement => (
  <nav aria-label={label} className={`${s.toc} ${s.noPrint}`}>
    {items.map((it) => (
      <button
        aria-label={`Mục ${it.no}: ${it.label}${it.crit ? " (có cảnh báo)" : ""}`}
        className={it.crit ? s.tocCrit : undefined}
        key={it.no}
        onClick={() => scrollToId(it.target)}
        type="button"
      >
        <b>{it.no}</b>
        {it.label}
        {it.crit ? <span aria-hidden="true">!</span> : null}
      </button>
    ))}
  </nav>
);

export const TableView = ({ children }: { readonly children: ReactNode }): React.ReactElement => (
  <details className={s.details}>
    <summary>Xem dạng bảng</summary>
    <div className={s.scroll}>{children}</div>
  </details>
);

export const Loading = ({ text = "Đang tải báo cáo tuần…" }: { readonly text?: string }): React.ReactElement => (
  <SectionSkeleton label={text} rows={5} />
);
