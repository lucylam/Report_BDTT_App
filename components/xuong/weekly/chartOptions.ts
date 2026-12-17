import type { EChartsOption, BarSeriesOption, LineSeriesOption } from "echarts";
import { pctOf, type XuongWeekView } from "@/lib/xuong/weekly/compute";
import { shiftWeek, weekMonth, weekNumber } from "@/lib/xuong/weekly/week";

const formatter = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
export const numberText = (n?: number | null) => n == null ? "—" : formatter.format(n);
export const percentText = (n?: number | null) => n == null ? "—" : numberText(n) + "%";

export type Point = { label: string; a?: number; cum?: number; b?: number; pct?: number | null };
export type Series = "bddkMonth" | "bddkYear" | "scdxMonth" | "scdxYear";

/** Use the reporting month determined by Friday, even across ISO year boundaries. */
export type ChartView = Pick<XuongWeekView, "week" | "month" | "year" | "weeksInMonth" | "scdxTrend" | "scdxYear">;

export function teamRepairPoints(view: ChartView): Point[] {
  return plottedPoints(Array.from({ length: 6 }, (_, i) => {
    const week = shiftWeek(view.week, i - 5);
    const p = view.scdxTrend.find(item => item.week === week);
    return { label: "T" + weekNumber(week), a: p?.total, b: p?.dat, pct: p?.total ? pctOf(p.dat, p.total) : null };
  }));
}

export function chartPoints(v: ChartView, series: Series): Point[] {
  if (series === "bddkYear" || series === "scdxYear") {
    return Array.from({ length: 12 }, (_, i) => {
      const label = "T" + (i + 1);
      const month = v.month.slice(0, 5) + String(i + 1).padStart(2, "0");
      if (series === "bddkYear") {
        const point = v.year.months.find(m => m.thang === month);
        return { label, a: point?.kh, b: point?.th, pct: point?.kh ? point.pct : null };
      }
      const point = v.scdxYear?.months.find(m => m.thang === month);
      return { label, a: point?.total, b: point?.dat, pct: point?.pct };
    });
  }
  return Array.from({ length: 9 }, (_, i) => shiftWeek(v.week, i - 4))
    .filter(w => weekMonth(w) === v.month)
    .map(w => {
      const label = "Tuần " + weekNumber(w);
      if (series === "bddkMonth") {
        const point = v.weeksInMonth.find(d => d.week === w);
        return { label, a: point?.done, cum: point?.cum };
      }
      const point = v.scdxTrend.find(d => d.week === w);
      return { label, a: point?.total, b: point?.dat, pct: point?.total ? pctOf(point.dat, point.total) : null };
    });
}

export const chartTitles = {
  bddkMonth: "BDĐK thực hiện theo tuần",
  bddkYear: "BDĐK lũy kế theo tháng",
  scdxMonth: "SCĐX theo tuần",
  scdxYear: "SCĐX lũy kế theo tháng"
};

export const legendFor = (series: Series) => series === "bddkMonth" ? ["Thực hiện"] :
  series === "bddkYear" ? ["Kế hoạch", "Thực hiện", "Hoàn thành"] : ["Hạng mục", "Đạt", "Tỷ lệ đạt"];

// Trim unused ends only. Keep holes between submitted reports so lines never suggest a continuous trend.
export function plottedPoints(points: Point[]): Point[] {
  const start = points.findIndex(p => p.a != null);
  if (start === -1) return [];
  let end = points.length;
  while (points[end - 1].a == null) end--;
  return points.slice(start, end);
}

export const printTheme = {
  blue: "#0284c7", green: "#149e6f", orange: "#d97706", red: "#dc2626", ink: "#10291f",
  muted: "#465950", line: "#dce6e1", paper: "#ffffff", accent: "#934508", font: "Arial, sans-serif"
};
const webTheme = {
  blue: "var(--chart-info)", green: "var(--chart-primary)", orange: "var(--chart-accent)", red: "var(--chart-danger)",
  ink: "var(--foreground)", muted: "var(--text-muted)", line: "var(--chart-grid)", paper: "var(--surface)",
  accent: "var(--warning-strong)", font: "var(--font-sans)"
};

export function columnOptions(points: Point[], series: Series, print = false): EChartsOption {
  const c = print ? printTheme : webTheme;
  const single = series === "bddkMonth";
  const labels = legendFor(series);
  const sparse = points.length === 1;
  const peak = Math.max(1, ...points.map(p => Math.max(p.a ?? 0, p.b ?? 0)));
  const interval = Math.pow(10, Math.max(0, Math.floor(Math.log10(peak)) - 1));
  const max = Math.ceil(peak * 1.12 / (4 * interval)) * 4 * interval;
  const rates = points.flatMap(p => p.pct == null ? [] : [p.pct]);
  const top = Math.max(100, Math.ceil(Math.max(0, ...rates) / 10) * 10);
  const bottom = rates.length < 2 ? 0 : Math.max(0, Math.floor((Math.min(...rates) - 3) / 10) * 10);
  const fontSize = print ? 15 : 12;
  const dense = points.length > 6;
  const axisLabel = { color: c.muted, fontSize, margin: 9, hideOverlap: true };
  const bar = (key: "a" | "b", i: number): BarSeriesOption => ({
    type: "bar", name: labels[i], data: points.map(p => p[key] ?? null),
    barMaxWidth: single ? 100 : sparse ? 128 : 56,
    barCategoryGap: single ? "44%" : "28%", barGap: "14%",
    itemStyle: { color: i ? c.green : c.blue, borderRadius: [4, 4, 0, 0] },
    label: {
      show: single || (!dense && !print), position: "top", distance: 5, color: c.ink, fontSize, fontWeight: 700,
      formatter: p => p.value == null ? "" : numberText(Number(p.value))
    },
    labelLayout: { hideOverlap: true },
    emphasis: { focus: "series" }
  });
  const line: LineSeriesOption = {
    type: "line", name: labels[2], data: points.map(p => p.pct ?? null),
    yAxisIndex: 1, connectNulls: false, symbol: "circle", symbolSize: sparse ? 11 : 8,
    lineStyle: { color: c.orange, width: 2.5 }, itemStyle: { color: c.orange, borderWidth: 1.6, borderColor: c.paper },
    label: {
      show: !print, position: "top", distance: 4, color: c.accent, fontSize, fontWeight: 700,
      backgroundColor: c.paper, borderRadius: 3, padding: [2, 3],
      formatter: p => p.value == null ? "" : percentText(Number(p.value))
    },
    labelLayout: { hideOverlap: true }, z: 5,
    tooltip: { valueFormatter: value => percentText(Number(value)) }
  };
  return {
    animation: false,
    textStyle: { fontFamily: c.font, fontSize, color: c.ink },
    grid: print ? {
      left: 56, right: single ? 14 : 52, top: 18, bottom: 34, outerBoundsMode: "none"
    } : {
      left: 4, right: 5, top: single ? 16 : 30, bottom: 2,
      outerBoundsMode: "same", outerBoundsContain: "axisLabel"
    },
    tooltip: {
      show: !print, trigger: "axis", confine: true,
      axisPointer: { type: "shadow", shadowStyle: { color: c.line } },
      backgroundColor: c.paper, borderColor: c.line, textStyle: { color: c.ink, fontSize: 13 },
      valueFormatter: value => numberText(Number(value))
    },
    xAxis: {
      type: "category", data: points.map(p => p.label), axisTick: { show: false },
      axisLabel: { ...axisLabel, fontWeight: 600, interval: 0 }, axisLine: { lineStyle: { color: c.line } }
    },
    yAxis: [
      {
        type: "value", min: 0, max, interval: max / 4,
        axisLabel: { ...axisLabel, formatter: (n: number) => numberText(n) },
        splitLine: { lineStyle: { color: c.line, type: "dashed" } }
      },
      {
        type: "value", show: !single && rates.length > 0, min: bottom, max: top, interval: (top - bottom) / 2,
        axisLabel: { ...axisLabel, formatter: "{value}%" }, splitLine: { show: false }
      }
    ],
    series: single ? [bar("a", 0)] : [bar("a", 0), bar("b", 1), line],
    media: print ? [] : [{
      query: { maxWidth: 500 },
      option: {
        xAxis: { axisLabel: { fontSize: 11, interval: dense ? "auto" : 0, showMinLabel: true, showMaxLabel: true } },
        yAxis: [{ axisLabel: { fontSize: 11, margin: 5 } }, { axisLabel: { fontSize: 11, margin: 5 } }],
        series: single ? [] : [
          { type: "bar", label: { show: points.length <= 3 } },
          { type: "bar", label: { show: points.length <= 3 } },
          { type: "line", symbolSize: sparse ? 10 : 7, label: { show: !dense, fontSize: 11 } }
        ]
      }
    }]
  };
}

export type Repairs = XuongWeekView["scdx"];
export function repairSlices(sc: Repairs): { name: string; value: number; color: "green" | "red" | "orange" | "muted" }[] {
  const other = Math.max(0, sc.total - sc.dat - sc.chuaDat - sc.theoDoi);
  return [
    { name: "Đạt", value: sc.dat, color: "green" },
    { name: "Chưa đạt", value: sc.chuaDat, color: "red" },
    { name: "Theo dõi", value: sc.theoDoi, color: "orange" },
    ...(other ? [{ name: "Chưa phân loại", value: other, color: "muted" as const }] : [])
  ];
}

export function pieOptions(sc: Repairs, print = false): EChartsOption {
  const c = print ? printTheme : webTheme;
  return {
    animation: false,
    textStyle: { fontFamily: c.font },
    tooltip: { show: !print, trigger: "item", confine: true, formatter: "{b} · {c} ({d}%)" },
    series: [{
      type: "pie", radius: "91%", stillShowZeroSum: false, percentPrecision: 1,
      emphasis: { scaleSize: 3 }, labelLine: { show: false },
      label: {
        show: true, position: "inside", fontSize: print ? 16 : 13, color: "#fff", fontWeight: 700,
        formatter: p => (p.percent ?? 0) > 8 ? numberText(Number(p.value)) : ""
      },
      itemStyle: { borderWidth: 2, borderColor: c.paper },
      data: repairSlices(sc).filter(d => d.value > 0).map(({ name, value, color }) => ({
        name, value, itemStyle: { color: c[color] }
      }))
    }]
  };
}
