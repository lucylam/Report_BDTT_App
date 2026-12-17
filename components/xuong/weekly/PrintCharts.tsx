import { useLayoutEffect, useRef } from "react";
import type { EChartsOption } from "echarts";
import { echarts } from "@/lib/echartsCore";
import type { XuongWeekView } from "@/lib/xuong/weekly/compute";
import {
  chartPoints, chartTitles, columnOptions, legendFor, numberText, percentText, pieOptions,
  plottedPoints, printTheme as c, repairSlices, type Repairs, type Series
} from "./chartOptions";

// Inline vector paths so the same report can be zoomed and exported without canvas screenshots.
function VectorPlot({ option, width, height }: { option: EChartsOption; width: number; height: number }) {
  const group = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    const chart = echarts.init(null, undefined, { renderer: "svg", ssr: true, width, height });
    try {
      chart.setOption(option);
      const doc = new DOMParser().parseFromString(chart.renderToSVGString(), "image/svg+xml");
      if (doc.querySelector("parsererror")) throw new Error("Không thể tạo biểu đồ cho bản gửi.");
      doc.querySelectorAll("style").forEach(el => el.remove());
      group.current?.replaceChildren(doc.documentElement);
    } finally {
      chart.dispose();
    }
  }, [option, width, height]);
  return <g ref={group} />;
}

export function PrintPair({ view, repair = false }: { view: XuongWeekView; repair?: boolean }) {
  const annual = repair ? "scdxYear" : "bddkYear";
  const periods = plottedPoints(chartPoints(view, annual)).length;
  const left = periods <= 6 ? 602 : 416;
  return <>
    <PrintChart view={view} series={repair ? "scdxMonth" : "bddkMonth"} width={left} />
    <g transform={`translate(${left + 12} 0)`}>
      <PrintChart view={view} series={annual} width={1204 - left} />
    </g>
  </>;
}

function PrintChart({ view, series, width }: { view: XuongWeekView; series: Series; width: number }) {
  const points = plottedPoints(chartPoints(view, series));
  const single = series === "bddkMonth";
  const colors = [c.blue, c.green, c.orange];
  const labels = legendFor(series);
  const sparse = !single && points.length === 1;
  const values = sparse ? [numberText(points[0].a), numberText(points[0].b), percentText(points[0].pct)] : [];
  const step = (width - 108) / Math.max(1, points.length);
  return (
    <g role="group" aria-label={chartTitles[series]} fill={c.ink}>
      <rect width={width} height="338" rx="12" fill={c.paper} stroke={c.line} />
      <text x="18" y="30" fontSize="19" fontWeight="700">{chartTitles[series]}</text>
      {points.length ? <>
        {sparse && <rect x="10" y="254" width={width - 20} height="75" rx="7" fill="#f4f8f6" />}
        {labels.map((label, index) => (
          <g key={label} transform={`translate(${18 + index * (sparse ? (width - 28) / 3 : 125)} ${sparse ? 275 : 53})`}>
            {index === 2 ? <>
              <path d="M0 0h20" stroke={c.orange} strokeWidth="3" />
              <circle cx="10" cy="0" r="4" fill={c.orange} />
            </> : <rect y="-6" width="13" height="13" fill={colors[index]} rx="3" />}
            <text x={index === 2 ? 26 : 19} y="5" fontSize="15" fill={c.muted}>{label}</text>
            {sparse && <text y="41" fontSize="24" fontWeight="700">{values[index]}</text>}
          </g>
        ))}
        <g transform={sparse ? "translate(0 43)" : "translate(0 68)"}>
          <VectorPlot width={width} height={single ? 252 : sparse ? 210 : 185} option={columnOptions(points, series, true)} />
        </g>
        {!single && !sparse && <>
          <rect x="10" y="254" width={width - 20} height="75" rx="7" fill="#f4f8f6" />
          {["KH", "TH", "%"].map((label, i) => (
            <text key={label} x="16" y={273 + i * 24} fontSize="14" fontWeight="700" fill={["#00679b", "#117a56", c.accent][i]}>
              {series === "bddkYear" ? label : ["Tổng", "Đạt", "%"][i]}
            </text>
          ))}
          {points.map((p, i) => (
            <g key={p.label} transform={`translate(${56 + step * (i + 0.5)} 0)`} fontSize="15" textAnchor="middle">
              <text y="273" fill="#00679b" fontWeight="700">{numberText(p.a)}</text>
              <text y="297" fill="#117a56" fontWeight="700">{numberText(p.b)}</text>
              <text y="321" fill={c.accent}>{percentText(p.pct)}</text>
            </g>
          ))}
        </>}
      </> : <text x={width / 2} y="172" textAnchor="middle" fill={c.muted}>Chưa có số liệu trong kỳ</text>}
    </g>
  );
}

export function PrintPie({ scdx }: { scdx: Repairs }) {
  const rows = repairSlices(scdx);
  return (
    <g role="group" aria-label="Cơ cấu SCĐX tuần" fill={c.ink}>
      <VectorPlot width={180} height={180} option={pieOptions(scdx, true)} />
      <text x="198" y="33" fontWeight="700">Tổng SCĐX tuần</text>
      <text x="476" y="33" fontSize="24" fontWeight="700" textAnchor="end">{numberText(scdx.total)}</text>
      {rows.map(({ name, value, color }, i) => (
        <g key={name} transform={`translate(0 ${52 + (i + 0.5) * 118 / rows.length})`}>
          <circle cx="206" cy="-5" r="7" fill={c[color]} />
          <text x="227">{name}</text>
          <text x="476" fontSize="20" fontWeight="700" textAnchor="end">{numberText(value)}</text>
        </g>
      ))}
    </g>
  );
}
