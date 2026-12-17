"use client";

import { useMemo, useState } from "react";
import { ChartColumn, Table2 } from "lucide-react";
import { ExcelLikeChart } from "@/components/admin/ExcelLikeChart";
import { pctOf } from "@/lib/xuong/weekly/compute";
import { Box } from "./parts";
import {
  chartPoints, chartTitles, columnOptions, legendFor, numberText, percentText,
  pieOptions, plottedPoints, repairSlices, type ChartView, type Point, type Repairs, type Series
} from "./chartOptions";
import s from "./weekly.module.css";

const panels = {
  bddkMonth: { no: 1, title: "BDĐK theo tuần trong tháng" },
  bddkYear: { no: 2, title: "Lũy kế năm BDĐK" },
  scdxMonth: { no: 4, title: "SCĐX theo tuần" },
  scdxYear: { no: 5, title: "Lũy kế năm SCĐX" }
};

function SwapView({ title, table, toggle }: { title: string; table: boolean; toggle: () => void }) {
  const action = table ? "Xem biểu đồ" : "Xem dạng bảng";
  const Icon = table ? ChartColumn : Table2;
  return (
    <button type="button" className={s.chartSwitch} aria-label={action + " · " + title} onClick={toggle}>
      <Icon aria-hidden size={16} />{action}
    </button>
  );
}

function NumbersTable({ series, points }: { series: Series; points: Point[] }) {
  const monthly = series.endsWith("Year");
  const single = series === "bddkMonth";
  return (
    <div className={s.scroll}>
      <table aria-label={chartTitles[series]} className={s.t}>
        <thead><tr>
          <th>{monthly ? "Tháng" : "Tuần"}</th>
          {legendFor(series).map(label => <th className={s.r} key={label}>{label}</th>)}
          {single && <th className={s.r}>Lũy kế</th>}
        </tr></thead>
        <tbody>{points.map(p => (
          <tr key={p.label}>
            <td>{p.label}</td>
            <td className={s.r}>{numberText(p.a)}</td>
            {single ? <td className={s.r}>{numberText(p.cum)}</td> :
              <><td className={s.r}>{numberText(p.b)}</td><td className={s.r}>{percentText(p.pct)}</td></>}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export function InteractivePlot({ points, series }: { points: Point[]; series: Series }) {
  const option = useMemo(() => columnOptions(points, series), [points, series]);
  return <ExcelLikeChart ariaLabel={chartTitles[series]} option={option} className={s.chartCanvas} />;
}

export function PeriodChart({ view, series, id, closedRatesOnly = false }: {
  view: ChartView;
  series: Series;
  id?: string;
  closedRatesOnly?: boolean;
}) {
  const [table, setTable] = useState(false);
  const { no, title } = panels[series];
  const points = useMemo(() => plottedPoints(chartPoints(view, series)), [view, series]);
  // The team table includes the current month, but its rate is still provisional (docs/06).
  const plot = useMemo(() => closedRatesOnly
    ? points.map(p => p.label === "T" + Number(view.month.slice(5)) ? { ...p, pct: null } : p)
    : points, [points, closedRatesOnly, view.month]);
  const single = series === "bddkMonth";
  const sparse = points.length === 1;
  const year = series.endsWith("Year");
  const sum = (key: "a" | "b") => points.reduce((total, p) => total + (p[key] ?? 0), 0);
  const total = sum("a");
  const done = sum("b");
  const values = [numberText(total), numberText(done), percentText(total ? pctOf(done, total) : null)];
  const note = series === "scdxYear" && view.scdxYear
    ? numberText(view.scdxYear.reportedWeeks) + " tuần có số liệu · Tồn " + numberText(view.scdxYear.outstanding) + "\u00a0lượt"
    : year ? "Năm " + view.month.slice(0, 4) : "Tháng " + Number(view.month.slice(5)) + "/" + view.month.slice(0, 4);
  return (
    <Box className={s.chartCard} title={title} no={no} id={id}
      aside={points.length > 0 && <SwapView table={table} title={title} toggle={() => setTable(!table)} />}>
      {!points.length ? <p className={s.chartEmpty}>{series === "scdxYear" && !view.scdxYear
        ? "Bản chốt này chưa lưu số liệu SCĐX theo tháng." : "Chưa có số liệu trong kỳ."}</p> :
        table ? <NumbersTable series={series} points={points} /> :
        <div className={s.chartBody} data-sparse={sparse}>
          <div className={s.chartSummary}>
            <div className={s.chartKeys}>
              {legendFor(series).map((label, i) => (
                <div key={label}>
                  <span><i data-swatch={["blue", "green", "line"][i]} />{label}</span>
                  <b>{values[i]}{single && " WO"}</b>
                </div>
              ))}
            </div>
            <div className={s.chartNote}>
              {note}{closedRatesOnly && " · Đường tỷ lệ chỉ gồm tháng đã chốt"}
            </div>
          </div>
          <InteractivePlot points={plot} series={series} />
        </div>}
    </Box>
  );
}

export function RepairPie({ scdx, title = "Cơ cấu xử lý SCĐX tuần" }: { scdx: Repairs; title?: string }) {
  const [table, setTable] = useState(false);
  const option = useMemo(() => pieOptions(scdx), [scdx]);
  return (
    <Box className={s.chartCard} title={title} aside={<SwapView title={title} table={table} toggle={() => setTable(!table)} />}>
      <div className={s.pieContent} data-table={table || !scdx.total}>
        {!table && scdx.total > 0 && <ExcelLikeChart ariaLabel={title} option={option} className={s.pieCanvas} />}
        <div>
          <div className={s.pieTotal}>Tổng SCĐX <b>{numberText(scdx.total)}</b></div>
          <table aria-label={title} className={s.pieLegend}>
            <thead className={table ? "" : "sr-only"}><tr><th>Kết quả</th><th>Số mục</th><th>Tỷ lệ</th></tr></thead>
            <tbody>{repairSlices(scdx).map(item => (
              <tr key={item.name}>
                <th scope="row"><i data-swatch={item.color} />{item.name}</th>
                <td>{numberText(item.value)}</td>
                <td>{percentText(scdx.total ? pctOf(item.value, scdx.total) : null)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
    </Box>
  );
}
