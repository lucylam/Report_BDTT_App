"use client";

import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui";
import { echarts } from "@/lib/echartsCore";
import { cn } from "@/lib/ui";

/** Lời chào tiếng Việt theo giờ địa phương Việt Nam. */
export const getVietnameseGreeting = (fullName: string, now = new Date()): string => {
  const hourStr = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    hour12: false
  }).format(now);
  const hour = Number(hourStr);
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const shortName = parts.length > 0 ? parts[parts.length - 1] : "bạn";
  const prefix = hour < 12 ? "Chào buổi sáng" : hour < 18 ? "Chào buổi chiều" : "Chào buổi tối";
  return `${prefix}, ${shortName}`;
};

/** Ngày tiếng Việt gọn trên Top Bar: "Thứ 2, 14/12/2026". */
export const formatVietnameseTopDate = (now = new Date()): string => {
  const weekday = new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    weekday: "short"
  }).format(now);
  const date = new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(now);
  return `${weekday}, ${date}`;
};

const useIsDarkTheme = (): boolean => {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const check = (): void => setDark(document.documentElement.classList.contains("dark"));
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  return dark;
};

/** Top Utility Bar cố định của phong cách V10. */
export const V10TopBar = ({
  dateLabel,
  contextPill,
  leftSlot,
  rightSlot,
  primaryAction,
  className
}: {
  readonly dateLabel?: string;
  readonly contextPill?: string | null;
  readonly leftSlot?: ReactNode;
  readonly rightSlot?: ReactNode;
  readonly primaryAction?: ReactNode;
  readonly className?: string;
}): React.ReactElement => {
  const displayDate = dateLabel ?? formatVietnameseTopDate();
  return (
    <div className={cn("v10-topbar px-4 py-2.5 lg:px-6", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--v10-card-border)] bg-[var(--v10-card)] px-3 py-1 text-xs font-semibold text-[var(--text-muted)]">
            <Icon className="h-3.5 w-3.5 text-[var(--v10-emerald)]" name="calendar" strokeWidth={1.8} />
            <span>{displayDate}</span>
          </span>
          {contextPill ? (
            <span className="inline-flex items-center rounded-full bg-[var(--primary-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--primary-strong)]">
              {contextPill}
            </span>
          ) : null}
          {leftSlot}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {rightSlot}
          {primaryAction}
        </div>
      </div>
    </div>
  );
};

/** Phần đầu màn Tổng quan với lời chào lớn tối giản kiểu V10. */
export const V10GreetingHeader = ({
  greeting,
  subtitle,
  rightSlot,
  className
}: {
  readonly greeting: string;
  readonly subtitle?: string;
  readonly rightSlot?: ReactNode;
  readonly className?: string;
}): React.ReactElement => (
  <div className={cn("flex flex-wrap items-end justify-between gap-3", className)}>
    <div className="min-w-0">
      <h1 className="text-2xl font-bold tracking-[-0.015em] text-[var(--foreground)] sm:text-[1.75rem] sm:leading-tight">
        {greeting}
      </h1>
      {subtitle ? (
        <p className="mt-1 text-sm text-[var(--text-muted)]">{subtitle}</p>
      ) : null}
    </div>
    {rightSlot ? <div className="flex flex-wrap items-center gap-2">{rightSlot}</div> : null}
  </div>
);

export type V10DeltaTone = "positive" | "warning" | "danger" | "neutral";

const DELTA_PILL_CLASS: Readonly<Record<V10DeltaTone, string>> = {
  positive: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  warning: "bg-amber-500/14 text-amber-800 dark:text-amber-300",
  danger: "bg-rose-500/12 text-rose-700 dark:text-rose-300",
  neutral: "bg-[var(--surface-muted)] text-[var(--text-muted)]"
};

const SPARK_COLOR: Readonly<Record<V10DeltaTone, string>> = {
  positive: "#10b981",
  warning: "#f59e0b",
  danger: "#ef4444",
  neutral: "#64748b"
};

const buildSmoothSvgPath = (values: readonly number[], width = 88, height = 30): { line: string; area: string } => {
  const safe = values.length >= 2 ? values : [0, ...(values.length ? values : [0])];
  const min = Math.min(...safe);
  const max = Math.max(...safe);
  const span = max - min || 1;
  const padY = 4;
  const usableH = height - padY * 2;
  const pts = safe.map((v, i) => ({
    x: (i / (safe.length - 1)) * width,
    y: padY + usableH - ((v - min) / span) * usableH
  }));

  let line = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    line += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  const area = `${line} L ${width} ${height} L 0 ${height} Z`;
  return { line, area };
};

/** Thẻ KPI kèm số lớn tabular-nums, pill xu hướng và mini-sparkline SVG mượt. */
export const V10KpiCard = ({
  label,
  value,
  subValue,
  deltaLabel,
  deltaTone = "positive",
  icon,
  sparkline = [36, 44, 41, 52, 58, 63, 72],
  href,
  onClick,
  className
}: {
  readonly label: string;
  readonly value: string;
  readonly subValue?: string;
  readonly deltaLabel?: string;
  readonly deltaTone?: V10DeltaTone;
  readonly icon: IconName;
  readonly sparkline?: readonly number[];
  readonly href?: string;
  readonly onClick?: () => void;
  readonly className?: string;
}): React.ReactElement => {
  const gradId = useId().replace(/:/g, "");
  const sparkColor = SPARK_COLOR[deltaTone];
  const paths = useMemo(() => buildSmoothSvgPath(sparkline), [sparkline]);

  const inner = (
    <div className="flex h-full flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--text-muted)]">{label}</span>
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-pale)] text-[var(--primary-strong)]">
          <Icon className="h-4 w-4" name={icon} strokeWidth={1.85} />
        </span>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="tabular-nums text-[1.65rem] font-bold leading-none text-[var(--foreground)]">{value}</span>
        <svg aria-hidden="true" className="h-[26px] w-[68px] shrink-0 overflow-visible" viewBox="0 0 88 30">
          <defs>
            <linearGradient id={`v10spark-${gradId}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={sparkColor} stopOpacity="0.28" />
              <stop offset="100%" stopColor={sparkColor} stopOpacity="0.01" />
            </linearGradient>
          </defs>
          <path d={paths.area} fill={`url(#v10spark-${gradId})`} />
          <path d={paths.line} fill="none" stroke={sparkColor} strokeLinecap="round" strokeWidth="2" />
        </svg>
      </div>

      {(deltaLabel || subValue) ? (
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          {deltaLabel ? (
            <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold leading-snug", DELTA_PILL_CLASS[deltaTone])}>
              {deltaLabel}
            </span>
          ) : (
            <span />
          )}
          {subValue ? <span className="tabular-nums text-xs font-medium text-[var(--text-soft)]">{subValue}</span> : null}
        </div>
      ) : null}
    </div>
  );

  const cardClass = cn("v10-card v10-card-interactive p-4 text-left", className);
  if (href) {
    return (
      <Link className={cn(cardClass, "focus-ring block no-underline")} href={href}>
        {inner}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button className={cn(cardClass, "focus-ring w-full")} onClick={onClick} type="button">
        {inner}
      </button>
    );
  }
  return <article className={cardClass}>{inner}</article>;
};

export interface V10AreaPoint {
  readonly label: string;
  readonly actual: number;
  readonly target?: number | null;
}

/** Biểu đồ vùng + đường kế hoạch nét đứt (giống Revenue vs Target trong clip V10). */
export const V10AreaTargetChart = ({
  title,
  subtitle,
  points,
  actualLabel = "Thực hiện",
  targetLabel = "Kế hoạch",
  unit = "",
  height = 248,
  rightSlot,
  className
}: {
  readonly title: string;
  readonly subtitle?: string;
  readonly points: readonly V10AreaPoint[];
  readonly actualLabel?: string;
  readonly targetLabel?: string;
  readonly unit?: string;
  readonly height?: number;
  readonly rightSlot?: ReactNode;
  readonly className?: string;
}): React.ReactElement => {
  const hostRef = useRef<HTMLDivElement>(null);
  const dark = useIsDarkTheme();

  useEffect(() => {
    const el = hostRef.current;
    if (!el || !points.length) return;
    const chart = echarts.init(el, undefined, { renderer: "svg" });

    const gridColor = dark ? "rgba(255,255,255,0.08)" : "#edf2ef";
    const axisColor = dark ? "#9fb0a7" : "#64748b";
    const lineColor = dark ? "#34d399" : "#10b981";
    const targetColor = dark ? "#64748b" : "#94a3b8";
    const hasTarget = points.some((p) => p.target !== null && p.target !== undefined);

    chart.setOption({
      animationDuration: 550,
      tooltip: {
        trigger: "axis",
        backgroundColor: dark ? "#0f241a" : "#101814",
        borderWidth: 0,
        textStyle: { color: "#f8fafc", fontSize: 12 },
        valueFormatter: (v: unknown) => `${v ?? 0}${unit}`
      },
      grid: { top: 24, right: 14, bottom: 26, left: 40 },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: points.map((p) => p.label),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: axisColor, fontSize: 11 }
      },
      yAxis: {
        type: "value",
        splitNumber: 4,
        axisLabel: { color: axisColor, fontSize: 11, formatter: (v: number) => `${v}${unit}` },
        splitLine: { lineStyle: { color: gridColor, type: "dashed" } }
      },
      series: [
        ...(hasTarget
          ? [
              {
                name: targetLabel,
                type: "line" as const,
                smooth: true,
                showSymbol: false,
                data: points.map((p) => p.target ?? null),
                lineStyle: { width: 2, type: "dashed" as const, color: targetColor },
                itemStyle: { color: targetColor }
              }
            ]
          : []),
        {
          name: actualLabel,
          type: "line" as const,
          smooth: 0.36,
          symbol: "circle",
          symbolSize: 6,
          showSymbol: points.length <= 12,
          data: points.map((p) => p.actual),
          lineStyle: { width: 2.75, color: lineColor },
          itemStyle: { color: lineColor },
          areaStyle: {
            color: {
              type: "linear" as const,
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: dark ? "rgba(52,211,153,0.28)" : "rgba(16,185,129,0.22)" },
                { offset: 1, color: dark ? "rgba(52,211,153,0.01)" : "rgba(16,185,129,0.01)" }
              ]
            }
          }
        }
      ]
    });

    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(el);
    return () => {
      ro.disconnect();
      chart.dispose();
    };
  }, [actualLabel, dark, points, targetLabel, unit]);

  return (
    <section className={cn("v10-card p-5", className)}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[var(--foreground)]">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            {actualLabel}
          </span>
          {points.some((p) => p.target !== null && p.target !== undefined) ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
              <span className="h-0.5 w-3 border-t-2 border-dashed border-slate-400" />
              {targetLabel}
            </span>
          ) : null}
          {rightSlot}
        </div>
      </div>
      {points.length ? (
        <div className="w-full" ref={hostRef} style={{ height }} />
      ) : (
        <div className="flex items-center justify-center text-sm text-[var(--text-muted)]" style={{ height }}>
          Chưa có dữ liệu biểu đồ
        </div>
      )}
    </section>
  );
};

/** Đồng hồ bán nguyệt 180° bo tròn 2 đầu + breakdown 3 dòng (giống Quarter Forecast 69% trong clip V10). */
export const V10SemiGaugeCard = ({
  title,
  subtitle,
  percent,
  centerLabel = "Đạt kế hoạch",
  rows,
  tone = "positive",
  className
}: {
  readonly title: string;
  readonly subtitle?: string;
  readonly percent: number | null;
  readonly centerLabel?: string;
  readonly rows: readonly { readonly label: string; readonly value: string; readonly highlight?: boolean }[];
  readonly tone?: V10DeltaTone;
  readonly className?: string;
}): React.ReactElement => {
  const clamped = percent === null ? 0 : Math.max(0, Math.min(100, percent));
  const r = 74;
  const len = Math.PI * r;
  const offset = len * (1 - clamped / 100);
  const strokeColor =
    tone === "danger" ? "#ef4444" : tone === "warning" ? "#f59e0b" : "var(--v10-emerald)";

  return (
    <section className={cn("v10-card flex flex-col justify-between p-5", className)}>
      <div>
        <h2 className="text-base font-semibold text-[var(--foreground)]">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p> : null}
      </div>

      <div className="relative mx-auto my-3 flex w-full max-w-[220px] flex-col items-center">
        <svg aria-label={`${title}: ${percent ?? 0}%`} className="w-full overflow-visible" viewBox="0 0 180 105">
          <path
            d="M 16 90 A 74 74 0 0 1 164 90"
            fill="none"
            stroke="var(--v10-card-border)"
            strokeLinecap="round"
            strokeWidth="14"
          />
          <path
            d="M 16 90 A 74 74 0 0 1 164 90"
            fill="none"
            stroke={strokeColor}
            strokeDasharray={`${len.toFixed(2)} ${len.toFixed(2)}`}
            strokeDashoffset={offset.toFixed(2)}
            strokeLinecap="round"
            strokeWidth="14"
            style={{ transition: "stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)" }}
          />
        </svg>
        <div className="pointer-events-none -mt-12 text-center">
          <p className="tabular-nums text-[2rem] font-bold leading-none text-[var(--foreground)]">
            {percent === null ? "—" : `${Math.round(percent)}%`}
          </p>
          <p className="mt-1 text-xs font-medium text-[var(--text-muted)]">{centerLabel}</p>
        </div>
      </div>

      <dl className="mt-2 space-y-2 border-t border-[var(--v10-card-border)] pt-3">
        {rows.map((row) => (
          <div className="flex items-center justify-between gap-2 text-xs" key={row.label}>
            <dt className="text-[var(--text-muted)]">{row.label}</dt>
            <dd
              className={cn(
                "tabular-nums font-semibold",
                row.highlight ? "text-[var(--primary-strong)]" : "text-[var(--foreground)]"
              )}
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
};

export interface V10BarPoint {
  readonly label: string;
  readonly primary: number;
  readonly secondary?: number;
}

/** Biểu đồ cột bo góc trên (KH vs TH) theo phong cách màn Reports trong clip V10. */
export const V10RoundedBarChart = ({
  title,
  subtitle,
  points,
  primaryLabel = "Thực hiện",
  secondaryLabel = "Kế hoạch",
  height = 225,
  className
}: {
  readonly title: string;
  readonly subtitle?: string;
  readonly points: readonly V10BarPoint[];
  readonly primaryLabel?: string;
  readonly secondaryLabel?: string;
  readonly height?: number;
  readonly className?: string;
}): React.ReactElement => {
  const hostRef = useRef<HTMLDivElement>(null);
  const dark = useIsDarkTheme();

  useEffect(() => {
    const el = hostRef.current;
    if (!el || !points.length) return;
    const chart = echarts.init(el, undefined, { renderer: "svg" });
    const axisColor = dark ? "#9fb0a7" : "#64748b";
    const gridColor = dark ? "rgba(255,255,255,0.08)" : "#edf2ef";
    const hasSecondary = points.some((p) => p.secondary !== undefined);

    chart.setOption({
      animationDuration: 450,
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: dark ? "#0f241a" : "#101814",
        borderWidth: 0,
        textStyle: { color: "#f8fafc", fontSize: 12 }
      },
      grid: { top: 20, right: 12, bottom: 26, left: 38 },
      xAxis: {
        type: "category",
        data: points.map((p) => p.label),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: axisColor, fontSize: 11 }
      },
      yAxis: {
        type: "value",
        splitNumber: 4,
        axisLabel: { color: axisColor, fontSize: 11 },
        splitLine: { lineStyle: { color: gridColor, type: "dashed" } }
      },
      series: [
        ...(hasSecondary
          ? [
              {
                name: secondaryLabel,
                type: "bar" as const,
                barMaxWidth: 16,
                data: points.map((p) => p.secondary ?? 0),
                itemStyle: {
                  color: dark ? "rgba(52,211,153,0.26)" : "#ccebd9",
                  borderRadius: [6, 6, 0, 0]
                }
              }
            ]
          : []),
        {
          name: primaryLabel,
          type: "bar" as const,
          barMaxWidth: 16,
          data: points.map((p) => p.primary),
          itemStyle: {
            color: dark ? "#34d399" : "#0b7a3c",
            borderRadius: [6, 6, 0, 0]
          }
        }
      ]
    });

    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(el);
    return () => {
      ro.disconnect();
      chart.dispose();
    };
  }, [dark, points, primaryLabel, secondaryLabel]);

  return (
    <section className={cn("v10-card p-5", className)}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[var(--foreground)]">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#0b7a3c] dark:bg-emerald-400" />
            {primaryLabel}
          </span>
          {points.some((p) => p.secondary !== undefined) ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#ccebd9] dark:bg-emerald-400/30" />
              {secondaryLabel}
            </span>
          ) : null}
        </div>
      </div>
      {points.length ? (
        <div className="w-full" ref={hostRef} style={{ height }} />
      ) : (
        <div className="flex items-center justify-center text-sm text-[var(--text-muted)]" style={{ height }}>
          Chưa có dữ liệu cột
        </div>
      )}
    </section>
  );
};

export interface V10DonutSlice {
  readonly name: string;
  readonly value: number;
  readonly color: string;
}

/** Biểu đồ Donut thanh mảnh có tổng ở giữa tâm. */
export const V10DonutCard = ({
  title,
  subtitle,
  totalLabel,
  totalValue,
  slices,
  height = 200,
  className
}: {
  readonly title: string;
  readonly subtitle?: string;
  readonly totalLabel: string;
  readonly totalValue: string | number;
  readonly slices: readonly V10DonutSlice[];
  readonly height?: number;
  readonly className?: string;
}): React.ReactElement => {
  const hostRef = useRef<HTMLDivElement>(null);
  const dark = useIsDarkTheme();
  const nonEmpty = useMemo(() => slices.filter((s) => s.value > 0), [slices]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || !nonEmpty.length) return;
    const chart = echarts.init(el, undefined, { renderer: "svg" });
    chart.setOption({
      tooltip: {
        trigger: "item",
        backgroundColor: dark ? "#0f241a" : "#101814",
        borderWidth: 0,
        textStyle: { color: "#f8fafc", fontSize: 12 }
      },
      series: [
        {
          type: "pie",
          radius: ["64%", "86%"],
          center: ["50%", "50%"],
          avoidLabelOverlap: false,
          padAngle: 3,
          itemStyle: { borderRadius: 6 },
          label: { show: false },
          data: nonEmpty.map((s) => ({
            name: s.name,
            value: s.value,
            itemStyle: { color: s.color }
          }))
        }
      ]
    });
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(el);
    return () => {
      ro.disconnect();
      chart.dispose();
    };
  }, [dark, nonEmpty]);

  return (
    <section className={cn("v10-card p-5", className)}>
      <div className="mb-3">
        <h2 className="text-base font-semibold text-[var(--foreground)]">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p> : null}
      </div>
      <div className="grid items-center gap-4 sm:grid-cols-[170px_minmax(0,1fr)]">
        <div className="relative mx-auto w-[170px]" style={{ height }}>
          {nonEmpty.length ? (
            <div className="h-full w-full" ref={hostRef} />
          ) : (
            <div className="flex h-full items-center justify-center rounded-full border-8 border-[var(--v10-card-border)]" />
          )}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="tabular-nums text-2xl font-bold text-[var(--foreground)]">{totalValue}</span>
            <span className="text-[11px] font-medium text-[var(--text-muted)]">{totalLabel}</span>
          </div>
        </div>
        <ul className="space-y-2">
          {slices.map((s) => (
            <li className="flex items-center justify-between gap-2 text-xs" key={s.name}>
              <span className="inline-flex items-center gap-2 text-[var(--text-muted)]">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                {s.name}
              </span>
              <span className="tabular-nums font-semibold text-[var(--foreground)]">{s.value}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

/** Thẻ hồ sơ người dùng ghim đáy Sidebar V10 (Avatar monogram + Tên + Chức danh + Đăng xuất). */
export const V10SidebarProfile = ({
  fullName,
  subtitle,
  onLogout,
  extraActions
}: {
  readonly fullName: string;
  readonly subtitle: string;
  readonly onLogout?: () => void;
  readonly extraActions?: ReactNode;
}): React.ReactElement => {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase()
      : fullName.slice(0, 2).toUpperCase();

  return (
    <div className="v10-sidebar-card p-3">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-400/20 text-xs font-bold text-emerald-200 ring-1 ring-emerald-300/30">
          {initials || "NV"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-snug text-white">{fullName}</p>
          <p className="mt-0.5 text-xs leading-snug text-[var(--v10-sidebar-muted)]">{subtitle}</p>
        </div>
      </div>
      {(extraActions || onLogout) ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--v10-sidebar-border)] pt-2.5">
          {extraActions}
          {onLogout ? (
            <button
              className="focus-ring inline-flex min-h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/20"
              onClick={onLogout}
              style={{ whiteSpace: "nowrap" }}
              type="button"
            >
              <Icon className="h-3.5 w-3.5 shrink-0" name="logout" strokeWidth={1.8} />
              <span>Đăng xuất</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};
