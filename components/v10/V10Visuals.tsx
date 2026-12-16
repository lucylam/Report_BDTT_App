"use client";

import { motion } from "motion/react";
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

/** Hiệu ứng chuyển trang / chuyển tab mượt kiểu V10 (fade + slide nhẹ, không giữ filter để tránh khóa position:fixed). */
export const V10PageMotion = ({
  children,
  className
}: {
  readonly children: ReactNode;
  readonly className?: string;
}): React.ReactElement => (
  <motion.div
    animate={{ opacity: 1, y: 0 }}
    className={className}
    initial={{ opacity: 0, y: 8 }}
    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
  >
    {children}
  </motion.div>
);

export interface V10PillTabItem<T extends string = string> {
  readonly key: T;
  readonly label: string;
  readonly icon?: IconName;
}

/** Thanh Pill Tabs có miếng kính trắng trượt mượt bằng Framer Motion layoutId. */
export const V10PillTabs = <T extends string>({
  items,
  activeKey,
  onChange,
  ariaLabel,
  size = "md",
  className
}: {
  readonly items: readonly V10PillTabItem<T>[];
  readonly activeKey: T;
  readonly onChange: (key: T) => void;
  readonly ariaLabel: string;
  readonly size?: "sm" | "md";
  readonly className?: string;
}): React.ReactElement => {
  const groupId = useId();

  return (
    <div aria-label={ariaLabel} className={cn("v10-pill-tabs", className)} role="group">
      {items.map((item) => {
        const active = item.key === activeKey;
        return (
          <button
            aria-pressed={active}
            className={cn(
              "v10-pill-tab focus-ring inline-flex items-center gap-1.5",
              size === "sm" ? "!min-h-7 !px-2.5 !py-1 !text-[0.75rem]" : ""
            )}
            data-active={active ? "true" : undefined}
            key={item.key}
            onClick={() => onChange(item.key)}
            type="button"
          >
            {active ? (
              <motion.span
                className="v10-pill-tab-bg"
                layoutId={`v10-pill-${groupId}`}
                transition={{ type: "spring", stiffness: 430, damping: 34 }}
              />
            ) : null}
            {item.icon ? (
              <span className="inline-flex">
                <Icon className="h-3.5 w-3.5" name={item.icon} strokeWidth={1.85} />
              </span>
            ) : null}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
};

/** Top Utility Bar kính mờ cố định của phong cách V10. */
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
    <div className={cn("v10-topbar px-3 py-2 sm:px-4 sm:py-2.5 lg:px-6", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="hidden items-center gap-1.5 rounded-full border border-[var(--v10-card-border)] bg-[var(--v10-card)] px-3 py-1 text-xs font-medium text-[var(--text-muted)] shadow-xs backdrop-blur-md sm:inline-flex">
            <Icon className="h-3.5 w-3.5 text-[var(--v10-emerald)]" name="calendar" strokeWidth={1.8} />
            <span>{displayDate}</span>
          </span>
          {contextPill ? (
            <span className="inline-flex items-center rounded-full bg-[var(--v10-emerald-soft)] px-2.5 py-0.5 text-[0.7188rem] font-semibold text-[var(--v10-emerald-strong)] sm:py-1 sm:text-xs">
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
      <h1 className="text-[1.5rem] font-semibold tracking-[-0.02em] text-[var(--foreground)] sm:text-[1.75rem] sm:leading-tight">
        {greeting}
      </h1>
      {subtitle ? <p className="mt-1 text-sm text-[var(--text-muted)]">{subtitle}</p> : null}
    </div>
    {rightSlot ? <div className="flex flex-wrap items-center gap-2">{rightSlot}</div> : null}
  </div>
);

export type V10DeltaTone = "positive" | "warning" | "danger" | "neutral";

const DELTA_TEXT_CLASS: Readonly<Record<V10DeltaTone, string>> = {
  positive: "text-emerald-700 dark:text-emerald-300",
  warning: "text-amber-700 dark:text-amber-300",
  danger: "text-rose-700 dark:text-rose-300",
  neutral: "text-[var(--text-muted)]"
};

const DELTA_GLYPH: Readonly<Record<V10DeltaTone, string>> = {
  positive: "↗",
  warning: "↘",
  danger: "↘",
  neutral: "•"
};

const SPARK_COLOR: Readonly<Record<V10DeltaTone, string>> = {
  positive: "#149e6f",
  warning: "#d97706",
  danger: "#dc2626",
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

/** Thẻ KPI frosted-glass với spring hover whileHover={{ y: -5 }} và sparkline tự vẽ mượt. */
export const V10KpiCard = ({
  label,
  value,
  subValue,
  deltaLabel,
  deltaTone = "positive",
  icon,
  sparkline = [36, 44, 41, 52, 58, 63, 72],
  index = 0,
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
  readonly index?: number;
  readonly href?: string;
  readonly onClick?: () => void;
  readonly className?: string;
}): React.ReactElement => {
  const gradId = useId().replace(/:/g, "");
  const sparkColor = SPARK_COLOR[deltaTone];
  const paths = useMemo(() => buildSmoothSvgPath(sparkline), [sparkline]);

  const inner = (
    <div className="flex h-full flex-col justify-between gap-2.5">
      <div className="flex items-start justify-between gap-2">
        <span className="v10-kpi-label">{label}</span>
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--v10-card-border)] bg-[var(--v10-emerald-soft)] text-[var(--v10-emerald-strong)]">
          <Icon className="h-4 w-4" name={icon} strokeWidth={1.75} />
        </span>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="v10-kpi-value">{value}</span>
        <svg aria-hidden="true" className="h-[28px] w-[72px] shrink-0 overflow-visible" viewBox="0 0 88 30">
          <defs>
            <linearGradient id={`v10spark-${gradId}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={sparkColor} stopOpacity="0.24" />
              <stop offset="100%" stopColor={sparkColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>
          <path d={paths.area} fill={`url(#v10spark-${gradId})`} />
          <motion.path
            animate={{ pathLength: 1, opacity: 1 }}
            d={paths.line}
            fill="none"
            initial={{ pathLength: 0, opacity: 0.35 }}
            stroke={sparkColor}
            strokeLinecap="round"
            strokeWidth="2"
            transition={{ duration: 0.85, delay: 0.1 + index * 0.05, ease: "easeOut" }}
          />
        </svg>
      </div>

      {(deltaLabel || subValue) ? (
        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
          {deltaLabel ? (
            <span className={cn("v10-kpi-delta inline-flex items-center gap-1", DELTA_TEXT_CLASS[deltaTone])}>
              <span aria-hidden="true">{DELTA_GLYPH[deltaTone]}</span>
              <span>{deltaLabel}</span>
            </span>
          ) : (
            <span />
          )}
          {subValue ? <span className="v10-kpi-sub">{subValue}</span> : null}
        </div>
      ) : null}
    </div>
  );

  const cardClass = cn("v10-card v10-card-interactive p-4 text-left", className);

  return (
    <motion.div
      animate={{ opacity: 1, y: 0 }}
      className="h-full"
      initial={{ opacity: 0, y: 12 }}
      transition={{ duration: 0.34, delay: index * 0.055, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -5, transition: { type: "spring", stiffness: 360, damping: 24 } }}
    >
      {href ? (
        <Link className={cn(cardClass, "focus-ring block h-full no-underline")} href={href}>
          {inner}
        </Link>
      ) : onClick ? (
        <button className={cn(cardClass, "focus-ring h-full w-full")} onClick={onClick} type="button">
          {inner}
        </button>
      ) : (
        <article className={cn(cardClass, "h-full")}>{inner}</article>
      )}
    </motion.div>
  );
};

export interface V10AreaPoint {
  readonly label: string;
  readonly actual: number;
  readonly target?: number | null;
}

/** Biểu đồ vùng + đường kế hoạch nét đứt (không rối chấm tròn, chỉ hiện khi hover giống clip V10). */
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

    const gridColor = dark ? "rgba(255,255,255,0.07)" : "rgba(15,45,33,0.06)";
    const axisColor = dark ? "#9fb0a7" : "#64748b";
    const lineColor = dark ? "#34d399" : "#149e6f";
    const targetColor = dark ? "#64748b" : "#94a3b8";
    const hasTarget = points.some((p) => p.target !== null && p.target !== undefined);

    chart.setOption({
      animationDuration: 750,
      animationEasing: "cubicOut",
      tooltip: {
        trigger: "axis",
        backgroundColor: dark ? "#123127" : "#174032",
        borderWidth: 0,
        textStyle: { color: "#f8fafc", fontSize: 12 },
        valueFormatter: (v: unknown) => `${v ?? 0}${unit}`
      },
      grid: { top: 22, right: 14, bottom: 26, left: 40 },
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
                smooth: 0.42,
                showSymbol: false,
                data: points.map((p) => p.target ?? null),
                lineStyle: { width: 1.8, type: "dashed" as const, color: targetColor },
                itemStyle: { color: targetColor }
              }
            ]
          : []),
        {
          name: actualLabel,
          type: "line" as const,
          smooth: 0.42,
          symbol: "circle",
          symbolSize: 7,
          showSymbol: false,
          data: points.map((p) => p.actual),
          lineStyle: { width: 2.5, color: lineColor },
          itemStyle: { color: lineColor, borderColor: "#ffffff", borderWidth: 2 },
          areaStyle: {
            color: {
              type: "linear" as const,
              x: 0,
              y: 0,
              x2: 0,
              y2: 1,
              colorStops: [
                { offset: 0, color: dark ? "rgba(52,211,153,0.26)" : "rgba(20,158,111,0.22)" },
                { offset: 1, color: dark ? "rgba(52,211,153,0.0)" : "rgba(20,158,111,0.0)" }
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
    <motion.section
      animate={{ opacity: 1, y: 0 }}
      className={cn("v10-card p-5", className)}
      initial={{ opacity: 0, y: 12 }}
      transition={{ duration: 0.36, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[0.9375rem] font-semibold text-[var(--foreground)]">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)]">
            <span className="h-2 w-2 rounded-full bg-[#149e6f] dark:bg-emerald-400" />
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
    </motion.section>
  );
};

/** Đồng hồ bán nguyệt 180° gradient xanh ngọc tự vẽ mượt từ 0 (giống Quarter Forecast trong clip V10). */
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
  const gradId = useId().replace(/:/g, "");
  const clamped = percent === null ? 0 : Math.max(0, Math.min(100, percent));
  const r = 74;
  const len = Math.PI * r;
  const offset = len * (1 - clamped / 100);

  const gradColors =
    tone === "danger"
      ? ["#fb7185", "#ef4444", "#dc2626"]
      : tone === "warning"
        ? ["#fbbf24", "#f59e0b", "#d97706"]
        : ["#6ee7b7", "#149e6f", "#0d7a55"];

  return (
    <motion.section
      animate={{ opacity: 1, y: 0 }}
      className={cn("v10-card flex flex-col justify-between p-5", className)}
      initial={{ opacity: 0, y: 12 }}
      transition={{ duration: 0.36, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
    >
      <div>
        <h2 className="text-[0.9375rem] font-semibold text-[var(--foreground)]">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p> : null}
      </div>

      <div className="relative mx-auto my-3 flex w-full max-w-[220px] flex-col items-center">
        <svg
          aria-label={`${title}: ${percent ?? 0}%`}
          className="w-full overflow-visible"
          style={{ filter: "drop-shadow(0 4px 10px rgba(20, 158, 111, 0.2))" }}
          viewBox="0 0 180 105"
        >
          <defs>
            <linearGradient id={`v10gauge-${gradId}`} x1="0%" x2="100%" y1="0%" y2="0%">
              <stop offset="0%" stopColor={gradColors[0]} />
              <stop offset="55%" stopColor={gradColors[1]} />
              <stop offset="100%" stopColor={gradColors[2]} />
            </linearGradient>
          </defs>
          <path
            d="M 16 90 A 74 74 0 0 1 164 90"
            fill="none"
            stroke="rgba(148, 163, 184, 0.22)"
            strokeLinecap="round"
            strokeWidth="14"
          />
          <motion.path
            animate={{ strokeDashoffset: offset }}
            d="M 16 90 A 74 74 0 0 1 164 90"
            fill="none"
            initial={{ strokeDashoffset: len }}
            stroke={`url(#v10gauge-${gradId})`}
            strokeDasharray={`${len.toFixed(2)} ${len.toFixed(2)}`}
            strokeLinecap="round"
            strokeWidth="14"
            transition={{ duration: 0.9, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>
        <div className="pointer-events-none -mt-12 text-center">
          <p className="tabular-nums text-[2rem] font-bold leading-none tracking-[-0.02em] text-[var(--foreground)]">
            {percent === null ? "—" : `${Math.round(percent)}%`}
          </p>
          <p className="mt-1 text-xs font-medium text-[var(--text-muted)]">{centerLabel}</p>
        </div>
      </div>

      <dl className="mt-2 space-y-2 border-t border-[var(--v10-card-outer-ring)] pt-3">
        {rows.map((row) => (
          <div className="flex items-center justify-between gap-2 text-xs" key={row.label}>
            <dt className="text-[var(--text-muted)]">{row.label}</dt>
            <dd
              className={cn(
                "tabular-nums font-semibold",
                row.highlight ? "text-[var(--v10-emerald-strong)]" : "text-[var(--foreground)]"
              )}
            >
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
    </motion.section>
  );
};

export interface V10BarPoint {
  readonly label: string;
  readonly primary: number;
  readonly secondary?: number;
}

/** Biểu đồ cột mảnh bo góc trên (KH vs TH) theo phong cách màn Reports trong clip V10. */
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
    const gridColor = dark ? "rgba(255,255,255,0.07)" : "rgba(15,45,33,0.06)";
    const hasSecondary = points.some((p) => p.secondary !== undefined);

    chart.setOption({
      animationDuration: 550,
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        backgroundColor: dark ? "#123127" : "#174032",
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
                barMaxWidth: 13,
                barGap: "24%",
                data: points.map((p) => p.secondary ?? 0),
                itemStyle: {
                  color: dark ? "rgba(52,211,153,0.28)" : "#b7ebd6",
                  borderRadius: [6, 6, 0, 0]
                }
              }
            ]
          : []),
        {
          name: primaryLabel,
          type: "bar" as const,
          barMaxWidth: 13,
          data: points.map((p) => p.primary),
          itemStyle: {
            color: dark ? "#34d399" : "#169c6d",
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
    <motion.section
      animate={{ opacity: 1, y: 0 }}
      className={cn("v10-card p-5", className)}
      initial={{ opacity: 0, y: 12 }}
      transition={{ duration: 0.34, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[0.9375rem] font-semibold text-[var(--foreground)]">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-xs text-[var(--text-muted)]">{subtitle}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#169c6d] dark:bg-emerald-400" />
            {primaryLabel}
          </span>
          {points.some((p) => p.secondary !== undefined) ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#b7ebd6] dark:bg-emerald-400/30" />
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
    </motion.section>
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
        backgroundColor: dark ? "#123127" : "#174032",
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
    <motion.section
      animate={{ opacity: 1, y: 0 }}
      className={cn("v10-card p-5", className)}
      initial={{ opacity: 0, y: 12 }}
      transition={{ duration: 0.34, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="mb-3">
        <h2 className="text-[0.9375rem] font-semibold text-[var(--foreground)]">{title}</h2>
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
            <span className="text-[0.6875rem] font-medium text-[var(--text-muted)]">{totalLabel}</span>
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
    </motion.section>
  );
};

/** Thẻ hồ sơ người dùng ghim đáy Sidebar V10 (Avatar monogram + Tên + Chức danh + Đăng xuất). */
export const V10SidebarProfile = ({
  fullName,
  subtitle,
  unitLine,
  onLogout,
  extraActions
}: {
  readonly fullName: string;
  readonly subtitle: string;
  readonly unitLine?: string;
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
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-400/20 text-xs font-bold text-emerald-100 ring-1 ring-emerald-200/35">
          {initials || "NV"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[0.8125rem] font-semibold leading-snug text-white">{fullName}</p>
          <p className="mt-0.5 text-[0.7188rem] leading-snug text-[var(--v10-sidebar-muted)]">{subtitle}</p>
          {unitLine ? (
            <p className="mt-0.5 text-[0.6875rem] font-medium leading-snug text-emerald-200/80">{unitLine}</p>
          ) : null}
        </div>
      </div>
      {(extraActions || onLogout) ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--v10-sidebar-border)] pt-2.5">
          {extraActions}
          {onLogout ? (
            <button
              className="focus-ring inline-flex min-h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/12 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/22"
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

export type V10WorkflowStepState = "done" | "current" | "upcoming" | "danger";

export interface V10WorkflowStep {
  readonly key: string;
  readonly label: string;
  readonly meta?: string;
  readonly state: V10WorkflowStepState;
}

/** Thanh trạng thái quy trình thực tế (tự xanh khi hoàn thành, nổi ở bước hiện tại). */
export const V10WorkflowStepper = ({
  steps,
  className,
  label = "Tiến độ quy trình"
}: {
  readonly steps: readonly V10WorkflowStep[];
  readonly className?: string;
  readonly label?: string;
}): React.ReactElement => {
  const doneCount = steps.filter((s) => s.state === "done").length;
  const currentIdx = steps.findIndex((s) => s.state === "danger" || s.state === "current");
  const focusIdx = currentIdx >= 0 ? currentIdx : Math.max(0, steps.length - 1);
  const focusStep = steps[focusIdx];
  const progressPct = steps.length > 0 ? Math.round((doneCount / steps.length) * 100) : 0;

  return (
    <>
      <details className={cn("v10-stepper-mobile sm:hidden print:hidden", className)}>
        <summary className="list-none cursor-pointer focus-ring rounded-xl">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className={cn(
                  "v10-step-dot",
                  focusStep?.state === "done"
                    ? "bg-[var(--v10-emerald)] text-white"
                    : focusStep?.state === "danger"
                      ? "bg-[#ef4444] text-white"
                      : "bg-[var(--v10-emerald-soft)] text-[var(--v10-emerald-strong)]"
                )}
              >
                {focusStep?.state === "done" ? (
                  <Icon className="h-3 w-3" name="check" strokeWidth={2.75} />
                ) : focusStep?.state === "danger" ? (
                  "!"
                ) : (
                  focusIdx + 1
                )}
              </span>
              <span className="text-[0.7812rem] font-semibold text-[var(--foreground)]">
                Bước {focusIdx + 1}/{steps.length}: {focusStep?.label ?? ""}
              </span>
              {focusStep?.meta ? <span className="v10-step-meta">{focusStep.meta}</span> : null}
            </div>
            <Icon className="h-4 w-4 shrink-0 text-[var(--text-muted)]" name="chevronDown" strokeWidth={2} />
          </div>
          <div aria-hidden="true" className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[var(--v10-card-outer-ring)]">
            <div
              className="h-full rounded-full bg-[var(--v10-emerald)] transition-[width] duration-300"
              style={{ width: `${Math.max(progressPct, focusStep?.state === "current" ? Math.round(((focusIdx + 0.35) / Math.max(steps.length, 1)) * 100) : progressPct)}%` }}
            />
          </div>
        </summary>
        <ol aria-label={label} className="relative mt-2.5 space-y-2 border-t border-[var(--v10-card-outer-ring)] pt-3 pl-5">
          <span aria-hidden="true" className="absolute bottom-4 left-[13px] top-5 w-0.5 bg-[var(--v10-card-outer-ring)]" />
          {steps.map((step, index) => (
            <li
              aria-current={step.state === "current" ? "step" : undefined}
              className="relative flex items-center justify-between gap-2 text-[0.7812rem]"
              key={step.key}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "v10-step-dot absolute -left-5",
                  step.state === "done"
                    ? "bg-[var(--v10-emerald)] text-white"
                    : step.state === "danger"
                      ? "bg-[#ef4444] text-white"
                      : step.state === "current"
                        ? "border-2 border-[var(--v10-emerald)] bg-[var(--v10-card-solid)] text-[var(--v10-emerald)]"
                        : "bg-[var(--v10-card-solid)] text-[var(--text-soft)] ring-1 ring-[var(--v10-card-outer-ring)]"
                )}
              >
                {step.state === "done" ? (
                  <Icon className="h-3 w-3" name="check" strokeWidth={2.75} />
                ) : step.state === "danger" ? (
                  "!"
                ) : step.state === "current" ? (
                  <span className="h-2 w-2 rounded-full bg-[var(--v10-emerald)]" />
                ) : (
                  index + 1
                )}
              </span>
              <span className={cn(step.state === "upcoming" ? "font-medium text-[var(--text-muted)]" : "font-semibold text-[var(--foreground)]")}>
                {step.label}
              </span>
              {step.meta ? <span className="v10-step-meta shrink-0">{step.meta}</span> : null}
            </li>
          ))}
        </ol>
      </details>

      <div className="hidden sm:block print:hidden">
        <nav aria-label={label} className={cn("v10-stepper", className)}>
          {steps.map((step, index) => (
            <div className="inline-flex items-center gap-1.5" key={step.key}>
              {index > 0 ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "v10-step-line hidden sm:inline-block",
                    steps[index - 1]?.state === "done" && "v10-step-line-done"
                  )}
                />
              ) : null}
              <span
                aria-current={step.state === "current" ? "step" : undefined}
                className={cn(
                  "v10-step",
                  step.state === "done"
                    ? "v10-step-done"
                    : step.state === "danger"
                      ? "v10-step-danger"
                      : step.state === "current"
                        ? "v10-step-current"
                        : "v10-step-upcoming"
                )}
              >
                <span aria-hidden="true" className="v10-step-dot">
                  {step.state === "done" ? (
                    <Icon className="h-3 w-3" name="check" strokeWidth={2.75} />
                  ) : step.state === "danger" ? (
                    "!"
                  ) : step.state === "current" ? (
                    <span className="h-2 w-2 rounded-full bg-[var(--v10-emerald)]" />
                  ) : (
                    index + 1
                  )}
                </span>
                <span>{step.label}</span>
                {step.meta ? <span className="v10-step-meta">{step.meta}</span> : null}
              </span>
            </div>
          ))}
        </nav>
      </div>
    </>
  );
};
