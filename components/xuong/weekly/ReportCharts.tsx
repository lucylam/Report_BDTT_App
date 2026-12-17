import { pctOf, type XuongWeekView } from "@/lib/xuong/weekly/compute";
import { shiftWeek, weekMonth, weekNumber } from "@/lib/xuong/weekly/week";

const formatter = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
export const numberText = (n?: number | null) => n == null ? "—" : formatter.format(n);
export const percentText = (n?: number | null) => n == null ? "—" : numberText(n) + "%";

const blue = "#1377b5", green = "#078669", orange = "#be5012", ink = "#18374a", muted = "#516979";

type Point = { label: string; a?: number; b?: number; pct?: number | null };
export type Series = "bddkMonth" | "bddkYear" | "scdxMonth" | "scdxYear";

/** Keep empty periods visible without inventing zero reports. The plant uses the Friday month. */
export function chartPoints(v: XuongWeekView, series: Series): Point[] {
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
      if (series === "bddkMonth") return { label, a: v.weeksInMonth.find(d => d.week === w)?.done };
      const point = v.scdxTrend.find(d => d.week === w);
      return { label, a: point?.total, b: point?.dat, pct: point?.total ? pctOf(point.dat, point.total) : null };
    });
}

const chartTitles = {
  bddkMonth: "BDĐK thực hiện theo tuần",
  bddkYear: "BDĐK lũy kế theo tháng",
  scdxMonth: "SCĐX theo tuần",
  scdxYear: "SCĐX lũy kế theo tháng"
};

/** Fixed viewBox units: rendered both inside the single report SVG and in the interactive dashboard. */
export function ReportChart({ view, series, width }: { view: XuongWeekView; series: Series; width: number }) {
  const points = chartPoints(view, series);
  const single = series === "bddkMonth";
  const annual = series.endsWith("Year");
  const labels = single ? ["Thực hiện"] : series === "bddkYear" ? ["Kế hoạch", "Thực hiện", "% HT"] : ["Hạng mục", "Đạt", "% đạt"];
  const highest = Math.max(1, ...points.map(p => Math.max(p.a ?? 0, p.b ?? 0)));
  const step = Math.pow(10, Math.max(0, Math.floor(Math.log10(highest)) - 1));
  const top = Math.ceil(highest / (4 * step)) * 4 * step;
  const left = annual ? 86 : 62;
  const dx = (width - left - (single ? 16 : 44)) / points.length;
  const bar = Math.min(32, dx * (single ? 0.46 : 0.27));
  const maxPct = Math.max(100, ...points.map(p => p.pct ?? 0));
  const x = (i: number) => left + (i + 0.5) * dx;
  const y = (pct: number) => 224 - 144 * pct / maxPct;
  return (
    <g role="group" aria-label={chartTitles[series]} fontFamily="Arial, sans-serif" fontSize="15" fill={ink}>
      <rect width={width} height="338" fill="#fff" stroke="#d5e3e8" rx="14" />
      <text x="18" y="30" fontSize="19" fontWeight="700">{chartTitles[series]}</text>
      {labels.map((label, i) => (
        <g key={label} transform={`translate(${18 + i * 124},50)`}>
          {i === 2 ? <path d="M0 0H19 M7 0a2.5 2.5 0 1 1 5 0a2.5 2.5 0 1 1 -5 0" stroke={orange} strokeWidth="3" />
            : <rect width="18" height="10" y="-5" rx="2" fill={i ? green : blue} />}
          <text x="25" y="5" fill={muted}>{label}</text>
        </g>
      ))}
      {[0, 1, 2, 3, 4].map(i => (
        <g key={i} transform={`translate(0,${224 - i * 36})`}>
          <path d={`M${left} 0h${dx * points.length}`} stroke="#dce7ec" strokeDasharray={i ? "4 4" : undefined}/>
          <text x={left - 8} y="5" textAnchor="end" fill={muted} fontSize="14">{numberText(top * i / 4)}</text>
          {!single && !(i % 2) && <text x={width - 6} y="5" fontSize="13" fill={orange} textAnchor="end">{percentText(maxPct * i / 4)}</text>}
        </g>
      ))}
      {points.map((p, i) => (
        <g key={p.label} transform={`translate(${x(i)},0)`} textAnchor="middle">
          {[p.a, p.b].map((n, j) => n == null ? null :
            <rect key={j} x={single ? -bar/2 : j ? 1 : -bar-1} y={224-144*n/top} width={bar}
              height={Math.max(0,144*n/top)} fill={j ? green : blue} rx="2"/>)}
          <text y="247" fontWeight="700">{p.label}</text>
          <text y={single ? 286 : 273} fill={blue} fontSize={single ? 20 : 15} fontWeight="700">{numberText(p.a)}</text>
          {!single && <>
            <text y="297" fill={green} fontWeight="700">{numberText(p.b)}</text>
            <text y="321" fill={orange} fontSize="14">{percentText(p.pct)}</text>
          </>}
        </g>
      ))}
      {points.map((p, i) => {
        const prev = points[i-1]?.pct;
        return p.pct == null ? null : (
          <g key={p.label}>
            {prev != null && <line x1={x(i-1)} x2={x(i)} y1={y(prev)} y2={y(p.pct)} stroke={orange} strokeWidth="2.5"/>}
            <circle cx={x(i)} cy={y(p.pct)} r="4.5" fill={orange} stroke="white" strokeWidth="1.5"/>
          </g>
        );
      })}
      {annual && ["KH", "TH", "%"].map((label, i) => (
        <text key={label} x="16" y={273 + i*24} fontWeight="700" fill={[blue,green,orange][i]}>
          {series === "scdxYear" ? ["Tổng", "Đạt", "%"][i] : label}
        </text>
      ))}
      {single && <text x={width / 2} y="319" textAnchor="middle" fill={muted}>Số hạng mục thực hiện trong tuần</text>}
    </g>
  );
}

export function RepairDonut({ scdx }: { scdx: XuongWeekView["scdx"] }) {
  const slices = [
    { label: "Đạt", n: scdx.dat, color: green },
    { label: "Chưa đạt", n: scdx.chuaDat, color: "#d13643" },
    { label: "Theo dõi trong tuần", n: scdx.theoDoi, color: "#e49520" }
  ];
  return (
    <g role="group" aria-label="Cơ cấu SCĐX tuần">
      <circle cx="90" cy="90" r="66" stroke="#e4ecee" strokeWidth="22" fill="none"/>
      {slices.map(({ label, n, color }, i) => {
        const portion = 2 * Math.PI * 66 / (scdx.total || 1);
        const start = slices.slice(0,i).reduce((a,b) => a+b.n,0);
        return <g key={label}>
          {n > 0 && scdx.total > 0 && <circle transform="rotate(-90 90 90)" cx="90" cy="90" r="66" stroke={color} strokeWidth="22" fill="none"
            strokeDasharray={`${portion*n} 500`} strokeDashoffset={-portion * start} />}
          <circle cx="208" cy={43+i*46} r="7" fill={color}/>
          <text x="227" y={49+i*46} fontSize="18" fill={ink}>{label}</text>
          <text x="476" y={49+i*46} fontSize="22" fontWeight="700" fill={ink} textAnchor="end">{numberText(n)}</text>
        </g>;
      })}
      <text x="90" y="89" fill={ink} fontSize="29" fontWeight="700" textAnchor="middle">{numberText(scdx.total)}</text>
      <text x="90" y="112" fill={muted} fontSize="15" textAnchor="middle">Tổng tuần</text>
    </g>
  );
}
