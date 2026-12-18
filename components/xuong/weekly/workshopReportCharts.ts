import { BarChart, LineChart, PieChart } from "echarts/charts";
import { GraphicComponent, GridComponent, LegendComponent } from "echarts/components";
import { init, use as registerCharts, type ComposeOption } from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import type { BarSeriesOption, LineSeriesOption, PieSeriesOption } from "echarts/charts";
import type { GraphicComponentOption, GridComponentOption, LegendComponentOption } from "echarts/components";
import type { ReportChart } from "@/lib/xuong/weekly/emailReport";

registerCharts([CanvasRenderer, GridComponent, LegendComponent, GraphicComponent, BarChart, LineChart, PieChart]);

type ChartOption = ComposeOption<BarSeriesOption | LineSeriesOption | PieSeriesOption | GridComponentOption | LegendComponentOption | GraphicComponentOption>;
type GraphicElements = NonNullable<Extract<GraphicComponentOption, { elements?: unknown }>["elements"]>;

const plan = "#81b6e8";
const actual = "#00877d";
const prior = "#57b9ad";
const rate = "#bc5211";
const ink = "#17354d";
const muted = "#4c687d";
const grid = "#dce7ef";
const typeface = '"Segoe UI", Arial, sans-serif';
const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const display = (value: number | null | undefined) => value == null ? "—" : number.format(value);

function columns(chart: ReportChart, width: number, height: number): ChartOption {
  const annual = Boolean(chart.showValues);
  const compact = width < 260;
  const combined = Boolean(chart.percentLine);
  const top = annual ? 43 : combined ? 37 : 15;
  const left = annual ? 67 : compact ? 28 : 40;
  const right = combined ? compact ? 34 : 41 : 11;
  const bottom = annual ? 57 : compact ? 32 : 23;
  const group = (width - left - right) / Math.max(1, chart.labels.length);
  const focus = chart.focus ?? -1;
  const rateMax = Math.max(100, Math.ceil(Math.max(0, ...(chart.percentLine?.values ?? []).map(value => value ?? 0)) / 25) * 25);
  const maxCount = Math.max(1, ...chart.series.flatMap(item => item.values.map(value => value ?? 0)));
  const series: (BarSeriesOption | LineSeriesOption)[] = chart.series.map((item, index) => {
    const color = combined && index === 0 ? plan : actual;
    return {
      type: "bar", name: item.label, barMaxWidth: combined ? 19 : 45, barGap: "14%",
      itemStyle: { color, borderRadius: [2.5, 2.5, 0, 0] },
      data: item.values.map((value, i) => ({
        value, itemStyle: { color: !combined && i !== focus ? prior : color },
        label: combined && compact && value != null && value >= maxCount / 4
          ? { position: "insideTop", color: index === 0 ? ink : "#fff", distance: 3 } : undefined,
      })),
      label: { show: !annual, position: "top", distance: 3, fontWeight: 700, fontSize: compact ? 9 : 12, color,
        formatter: p => typeof p.value === "number" ? display(p.value) : "" },
    };
  });
  if (chart.percentLine) {
    series.push({
      type: "line", name: chart.percentLine.label, yAxisIndex: 1, data: chart.percentLine.values,
      smooth: 0.35, smoothMonotone: "x", connectNulls: false, z: 5,
      showSymbol: true, symbol: "emptyCircle", symbolSize: compact ? 6 : 7,
      lineStyle: { color: rate, width: 2.25 }, itemStyle: { color: rate },
      label: { show: true, position: "top", distance: 4, fontWeight: 700, fontSize: compact ? 9 : 11,
        color: rate, backgroundColor: "rgba(255,255,255,.94)", padding: [1, 2], borderRadius: 2,
        formatter: p => typeof p.value === "number" ? `${display(p.value)}%` : "" },
      labelLayout: { hideOverlap: true },
    });
  }
  const graphic: GraphicElements = [];
  if (annual && focus >= 0) {
    graphic.push({ type: "rect", z: -2, silent: true, shape: { x: left + group * focus + 1, y: 1, width: group - 2, height: height - 4, r: 6 }, style: { fill: "#e7f5f2" } });
  }
  if (annual) {
    graphic.push({ type: "text", x: 3, y: 10, style: { text: "Hạng mục", fill: muted, font: `600 11px ${typeface}` } });
    chart.series.forEach((item, i) => {
      const y = height - bottom + 21 + i * 14;
      graphic.push({ type: "rect", shape: { x: 3, y: y + 1, width: 7, height: 7, r: 2 }, style: { fill: i === 0 ? plan : actual } });
      graphic.push({ type: "text", x: 14, y, style: { text: item.label, fill: muted, font: `600 10px ${typeface}` } });
    });
  }
  if (!chart.series.some(item => item.values.some(value => value != null))) {
    graphic.push({ type: "text", x: (left + width - right) / 2, y: (top + height - bottom) / 2,
      style: { text: "Chưa có số liệu", align: "center", verticalAlign: "middle", fill: muted, font: `600 11px ${typeface}` } });
  }
  const intervalCount = compact ? 2 : 4;
  return {
    animation: false,
    textStyle: { fontFamily: typeface },
    graphic: { elements: graphic },
    legend: combined ? { left: annual ? left : 0, top: 4, itemWidth: compact ? 11 : 15, itemHeight: 8,
      itemGap: compact ? 10 : 20, selectedMode: false, textStyle: { fontSize: compact ? 10 : 12, color: muted } } : undefined,
    grid: { left, right, top, bottom, outerBoundsMode: "none" },
    xAxis: {
      type: "category", data: chart.labels, axisTick: { show: false }, axisLine: { lineStyle: { color: grid } },
      axisLabel: { interval: 0, margin: 7, fontSize: compact ? 9 : 11, color: ink,
        formatter: (label, i) => {
          const style = i === focus ? "focus" : "period";
          const period = compact ? label.split(" ").map(part => `{${style}|${part}}`).join("\n") : `{${style}|${label}}`;
          return annual ? [period, ...chart.series.map((item, j) => `{${item.values[i] == null ? "missing" : j === 0 ? "plan" : "actual"}|${display(item.values[i])}}`)].join("\n") : period;
        },
        rich: { period: { color: ink, lineHeight: compact ? 11 : 15, fontWeight: annual ? 700 : 500 }, focus: { color: actual, fontWeight: 750, lineHeight: compact ? 11 : 15 },
          plan: { color: "#2968a2", fontWeight: 600, lineHeight: 14 }, actual: { color: actual, fontWeight: 700, lineHeight: 14 },
          missing: { color: "#6c8496", lineHeight: 14 } } },
    },
    yAxis: [
      { type: "value", min: 0, minInterval: 1, splitNumber: intervalCount, axisLabel: { fontSize: compact ? 9 : 11, color: muted, formatter: (v: number) => display(v) }, splitLine: { lineStyle: { color: grid } } },
      ...(combined ? [{ type: "value" as const, min: 0, max: rateMax, interval: rateMax / intervalCount,
        axisLabel: { fontSize: compact ? 9 : 11, color: muted, formatter: (v: number) => `${display(v)}%` }, splitLine: { show: false } }] : []),
    ],
    series,
  };
}

function pie(chart: ReportChart, width: number, height: number): ChartOption {
  const values = chart.series.map(item => item.values[0]);
  const data = chart.series.map((item, i) => ({ name: item.label, value: values[i] ?? 0, itemStyle: { color: item.color } }));
  const hasValues = values.some(value => value != null);
  const total = values.reduce<number>((sum, value) => sum + (value ?? 0), 0);
  const cx = Math.round(width * 0.29);
  const cy = Math.round(height * 0.56);
  const radius = Math.min(cx - 4, height / 2 - 12);
  const labelX = Math.round(width * 0.58);
  const graphic: GraphicElements = [];
  data.forEach((item, i) => {
    const y = cy + (i - (data.length - 1) / 2) * 19 - 5;
    graphic.push({ type: "rect", shape: { x: labelX, y: y + 2, width: 8, height: 8, r: 2 }, style: { fill: item.itemStyle.color } });
    graphic.push({ type: "text", x: labelX + 12, y, style: { text: item.name === "Theo dõi / xử lý" ? "Theo dõi" : item.name, fill: muted, font: `11px ${typeface}` } });
    graphic.push({ type: "text", x: width - 8, y: y - 1, style: { text: display(values[i]), align: "right", fill: ink, font: `700 13px ${typeface}` } });
  });
  if (!total) {
    graphic.push({ type: "circle", shape: { cx, cy, r: radius }, style: { fill: "#ebf2f6" } });
    graphic.push({ type: "text", z: 2, x: cx, y: cy, style: { text: hasValues ? "0" : "—", align: "center", verticalAlign: "middle", fill: muted, font: `700 21px ${typeface}` } });
  }
  return {
    animation: false, textStyle: { fontFamily: typeface }, graphic: { elements: graphic },
    series: total ? [{ type: "pie", center: [cx, cy + 6], radius, startAngle: 67, minAngle: 0, silent: true,
      data: data.map(item => ({ ...item, itemStyle: { color: "#116159" } })), label: { show: false } },
    { type: "pie", center: [cx, cy], radius, startAngle: 67, silent: true, z: 3, minShowLabelAngle: 24,
      data, itemStyle: { borderColor: "#fff", borderWidth: 1.3 }, labelLine: { show: false },
      label: { show: true, position: "inside", color: "#fff", fontSize: 13, fontWeight: 750,
        formatter: p => typeof p.value === "number" && p.value > 0 ? display(p.value) : "" } }] : [],
  };
}

export function renderWorkshopChart(chart: ReportChart, width: number, height: number, scale: number): HTMLCanvasElement {
  const instance = init(document.createElement("div"), null, { width, height, devicePixelRatio: scale });
  try {
    instance.setOption(chart.kind === "pie" ? pie(chart, width, height) : columns(chart, width, height));
    return instance.renderToCanvas({ pixelRatio: scale });
  } finally {
    instance.dispose();
  }
}
