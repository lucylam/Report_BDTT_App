import { ageLabel, type TeamWeekView, type XuongWeekView } from "./compute";
import { SPECIALTY_TITLES, WEEKLY_DETAIL_COLUMNS, WEEKLY_SECTIONS, type WeeklySectionKey } from "./template";
import type { WeeklyData, WeeklyRow } from "./types";
import type { XuongTeamCard } from "./view";
import { formatDmy, shiftWeek, weekLabel, weekMonth, weekNumber } from "./week";

type Metric = { label: string; value: string; detail: string };
export type ReportLine = { label: string; detail: string; pct?: number | null; photo?: string };
type Section = { title: string; lines: ReportLine[]; table?: { columns: { label: string; width: number }[]; rows: string[][]; accent?: "warning" | "success"; dark?: boolean } };
export type ReportChart = {
  title: string;
  kind: "bar" | "line" | "donut" | "pie" | "horizontal";
  labels: string[];
  series: { label: string; values: (number | null)[]; color: string }[];
  suffix?: string;
  caption?: string;
  metrics?: { value: string; label: string; tone?: "accent" | "warning" }[];
  focus?: number;
  showValues?: boolean;
  annualLabel?: string;
  periodBadge?: string;
  note?: string;
  percentLine?: {label:string;values:(number|null)[]};
};
export type EmailReport = { layout?: "workshop"; period?: string; title: string; subtitle: string; summary: string; metrics: Metric[]; charts: ReportChart[]; sections: Section[] };

const green = "#0d9488", blue = "#3b82f6", amber = "#e9a23b", red = "#dc5252", light = "#bad6d3";
const vn = (value: number | null | undefined, digits = 1): string => value == null ? "—" : value.toLocaleString("vi-VN", { maximumFractionDigits: digits });
const percent = (n: number | null | undefined): string => n == null ? "—" : `${vn(n)}%`;
const owners = (v: string, names: Readonly<Record<string, string>>): string => v.split(",").map(s => names[s.trim()] ?? s.trim()).filter(Boolean).join(", ");
const weeklyLabel = (v: string): string => `T${v.slice(-2)}`;
const monthLabel = (v: string): string => `T${Number(v.slice(-2))}`;
const date = (v: string | null | undefined): string => formatDmy(v) || "—";
const series = (label: string, values: (number | null)[], color = green) => ({label, values, color});
const line = (label: string, detail: string, pct?: number | null): ReportLine => ({label, detail, pct});
const field = (label: string, value: string | number | null | undefined) => value == null || value === "" ? "" : `${label}: ${value}`;
const join = (...s: (string | undefined | null)[]) => s.filter(Boolean).join("\n");

const donut = (total: number | null, passed: number, failed: number, monitoring: number): ReportChart => ({
  title: "Cơ cấu xử lý SCĐX tuần", kind: "donut", labels: ["Đạt","Theo dõi / xử lý","Chưa đạt", "Chưa phân loại"],
  series: [
    series("Đạt", [total == null ? null : passed], green),
    series("Theo dõi / xử lý", [total == null ? null : monitoring], amber),
    series("Chưa đạt", [total == null ? null : failed], red),
    series("Chưa phân loại", [total == null ? null : Math.max(0,total-passed-failed-monitoring)], "#94a3b8")
  ]
});
const monthlyChart = (months: TeamWeekView["year"]["months"]): ReportChart => ({
  title: "BDĐK theo tháng", kind: "bar", labels: months.map(m => monthLabel(m.thang)),
  series: [series("Thực hiện",months.map(m=>m.th)),series("Kế hoạch",months.map(m=>m.kh),light)]
});
const annualChart = (months: TeamWeekView["year"]["months"], currentMonth: string): ReportChart => {
  const closed=months.filter(m=>m.thang<currentMonth);
  return {title:"Lũy kế năm · % tháng đã chốt",kind:"line",labels:closed.map(m=>monthLabel(m.thang)),series:[series("% hoàn thành",closed.map(m=>m.pct))],suffix:"%"};
};
const backlogChart = (reasons: readonly (readonly [string,number])[]): ReportChart => ({
  title:"Tồn đọng BDĐK theo lý do",kind:"horizontal",labels:reasons.map(([r])=>r),series:[series("Số mục",reasons.map(([,n])=>n),amber)]
});
const weeklyCharts = (weeks: XuongWeekView["weeksInMonth"], trend: XuongWeekView["scdxTrend"]): ReportChart[] => [
  {title:"BDĐK theo tuần trong tháng",kind:"bar",labels:weeks.map(w=>weeklyLabel(w.week)),series:[series("TH tuần",weeks.map(w=>w.done)),series("Lũy kế",weeks.map(w=>w.cum),light)]},
  {title:"SCĐX theo tuần",kind:"bar",labels:trend.map(w=>weeklyLabel(w.week)),series:[series("Tổng việc",trend.map(w=>w.total),light),series("Đạt",trend.map(w=>w.dat),blue)]}
];
const annualSection = (view: TeamWeekView | XuongWeekView): Section => ({
  title: `2 · Lũy kế năm BDĐK · ${vn(view.year.th,0)}/${vn(view.year.kh,0)} WO · ${percent(view.year.pct)}`,
  lines: view.year.months.map(m=>line(`${m.thang.slice(5)}/${m.thang.slice(0,4)}`,`KH ${vn(m.kh,0)} WO   ·   TH ${vn(m.th,0)} WO   ·   ${percent(m.pct)}`,m.pct))
});
const weeklySection = (weeks: readonly { week: string; done: number; cum: number; pct?: number }[]): Section => ({
  title:"BDĐK theo tuần trong tháng",lines:weeks.map(w=>line(weekLabel(w.week),join(`Thực hiện ${vn(w.done,0)} WO   ·   Lũy kế ${vn(w.cum,0)} WO`,w.pct==null?"":percent(w.pct)),w.pct))
});
const attentionSection = (items: readonly { title: string; detail: string; label: string }[]): Section => ({
  title:"Cần chú ý",lines:items.map(a=>line(a.title,join(a.label,a.detail)))
});
const titleKeys: Record<WeeklySectionKey,string> = {
  pm_monthly:"work_group",pm_backlog:"wo_tag",corrective:"item_tag",adhoc:"item",other:"category",targets:"item",projects:"title",specialty:"equipment",next_week:"content"
};
const formatValue = (key: string, value: string, names: Readonly<Record<string,string>>): string => {
  if (key === "owner") return owners(value,names);
  if (["date","start_date","end_date","expected","timing","milestone"].includes(key)) return formatDmy(value);
  if (["repeat","resolved","to_workshop","recurring"].includes(key)) return value === "x" ? "Có" : value;
  if (key==="month" && /^\d{4}-\d{2}$/.test(value)) return `${value.slice(5)}/${value.slice(0,4)}`;
  return value;
};
const rowLine = (key: WeeklySectionKey,r: WeeklyRow,names: Readonly<Record<string,string>>,week: string): ReportLine => {
  const titleKey=titleKeys[key];
  const columns=[...WEEKLY_DETAIL_COLUMNS[key]];
  const spec=WEEKLY_SECTIONS.find(s=>s.key===key);
  // Preserve source fields beyond the visible table when populated.
  for(const col of spec?.columns??[])if(!columns.some(([k])=>k===col.key)&&col.key!=="id"&&col.key!=="seq")columns.push([col.key,col.aliases?.[0]??col.name]);
  const detail=columns.filter(([k])=>k!==titleKey&&k!=="progress"&&k!=="pct"&&k!=="photo_link")
    .map(([k,label])=>field(label,formatValue(k,r.v[k]??"",names)));
  if(key==="corrective"){
    const cause=r.v.cause||r.v.root_cause||r.v.nguyen_nhan;
    if(cause&&!r.v.cause)detail.push(field("Nguyên nhân",cause));
    if(r.v.resolution||r.v.result_note)detail.push(field("Kết quả xử lý",r.v.resolution||r.v.result_note));
  }
  if(key==="targets"&&r.pct==null)detail.push("Tiến độ: Thường xuyên / chưa có số liệu");
  if(key==="specialty"){const age=ageLabel(r.v.date??"",week);if(age)detail.push(field("Thời gian tồn",age.label));}
  const photo=/^https:\/\//.test(r.v.photo_link??"")?r.v.photo_link:undefined;
  return {label:r.v[titleKey]||"Hạng mục",detail:join(...detail,photo?field("Ảnh đính kèm",photo):""),pct:r.pct,photo};
};

export const teamEmailReport = (name:string,week:string,status:string,data:WeeklyData,view:TeamWeekView,names:Readonly<Record<string,string>>={},specialtyTitle?:string):EmailReport => {
  const b=view.bddk, g=data.bddkGroups??[], s=view.scdx;
  const bdChart:ReportChart=g.length?{title:"BDĐK theo tổ chuyên môn",kind:"bar",labels:g.map(v=>v.code),series:[series("Thực hiện",g.map(v=>v.thThang)),series("Kế hoạch",g.map(v=>v.kh),light)]}:monthlyChart(view.year.months);
  const detail=WEEKLY_SECTIONS.map(spec=>({
    title:`${spec.no} · ${spec.key==="specialty"?(specialtyTitle??SPECIALTY_TITLES[data.info.team as keyof typeof SPECIALTY_TITLES]??spec.title):spec.key==="pm_monthly"?"BDĐK trong tháng":spec.title} · ${data.sections[spec.key].length} mục`,
    lines:data.sections[spec.key].map(r=>rowLine(spec.key,r,names,week))
  }));
  return {
    title:`Báo cáo tuần · ${name}`,subtitle:`${weekLabel(week)} · ${status} · Chốt số ${date(b.cutoff)}`,summary:join(view.headline,view.subline),
    metrics:[
      {label:"BDĐK tháng",value:data.info.pmPlanned==null?"—":percent(b.pct),detail:`${vn(data.info.pmDone,0)}/${vn(data.info.pmPlanned,0)} WO · ${b.pace.label}`},
      {label:"SCĐX đạt tuần",value:percent(s.pct),detail:s.total==null?"Chưa có số":`${s.dat}/${s.total} việc đạt · ${s.theoDoi} theo dõi`},
      {label:"SCĐX chưa đạt",value:vn(view.notOk.length,0),detail:`${view.follow.length} mục theo dõi / xử lý`},
      {label:"Tồn đọng BDĐK",value:vn(view.backlog.open.length,0),detail:`${view.backlog.old.length} mục tồn lâu`}
    ],
    charts:[bdChart,donut(s.total,s.dat,s.chuaDat,s.theoDoi),...weeklyCharts(view.weeksInMonth,view.scdxTrend),annualChart(view.year.months,view.month),backlogChart(view.backlog.byReason)],
    sections:[
      {title:"Số liệu và tiến độ BDĐK",lines:[
        line("Kế hoạch và thực hiện",`KH tháng ${vn(data.info.pmPlanned,0)} WO · TH tuần ${vn(b.weekDone,0)} WO · TH lũy kế ${vn(data.info.pmDone,0)} WO · còn ${data.info.pmPlanned==null?"—":vn(b.notDone,0)} WO`,data.info.pmPlanned==null?null:b.pct),
        line("Nhịp đều",`Kỳ vọng ${percent(b.expected)} · Ngày làm việc còn lại ${vn(b.workDaysLeft,0)} · ${b.pace.label}`),
        line("Biến động công việc",view.hasPrev?`${view.changes.moi} mới · ${view.changes.cap_nhat} cập nhật · ${view.changes.khong_doi} không đổi · ${view.changes.dropped} đã bỏ`:"Chưa có dữ liệu tuần trước theo ID"),
        ...(data.info.pmNote?[line("Ghi chú BDĐK",data.info.pmNote)]:[])
      ]},
      attentionSection(view.attention),weeklySection(view.weeksInMonth),
      {title:"SCĐX theo tuần",lines:view.scdxTrend.map(w=>line(weekLabel(w.week),`Tổng ${w.total} · Đạt ${w.dat} · Chưa đạt ${w.chuaDat} · Theo dõi ${w.theoDoi}`))},
      annualSection(view),
      {title:"Tồn đọng BDĐK theo lý do",lines:view.backlog.byReason.map(([reason,n])=>line(reason,`${n} mục`))},
      ...detail,
      {title:"Nhân sự nghỉ phép tuần tới",lines:(data.nextWeekLeaves??[]).map(l=>line(l.fullName,l.summary))},
      {title:"10 · Nhận xét, đề xuất của Đội trưởng",lines:[line("Nhận xét",data.info.comment||"Chưa có nhận xét."),line("Đề xuất",join(data.info.proposal||"Không có",data.info.proposalToWorkshop?"Đưa lên Xưởng":""))]}
    ]
  };
};

/** Báo cáo cấp Xưởng chỉ tổng hợp chỉ tiêu, việc chưa đạt và dự án cần báo cáo lên Xưởng. */
export const xuongEmailReport = (
  week: string, status: string, teams: readonly XuongTeamCard[], view: XuongWeekView,
  backlogText?: string
): EmailReport => {
  const name = (id: string | null) => id === "xdk" ? "Xưởng Điều khiển" : teams.find(t => t.unitId === id)?.name ?? id ?? "";
  const s = view.scdx, b = view.bddk, annual = view.scdxAnnual;
  const archive = view.archive;
  const submitted = view.counted.length > 0 || Boolean(archive?.selected);
  const hasPm = archive?.selected ? archive.hasPm : submitted;
  const draftPreview = teams.some(t => t.status === "draft" && view.counted.includes(t.unitId));
  const months = Array.from({ length: 12 }, (_, i) => `${week.slice(0, 4)}-${String(i + 1).padStart(2, "0")}`);
  const monthWeeks = Array.from({ length: 11 }, (_, i) => shiftWeek(week, i - 5)).filter(w => weekMonth(w) === view.month);
  const pmMonth = months.map(m => view.year.months.find(r => r.thang === m));
  const scMonth = months.map(m => annual.months.find(r => r.thang === m));
  const pmWeek = monthWeeks.map(w => view.weeksInMonth.find(r => r.week === w));
  const scWeek = monthWeeks.map(w => view.scdxTrend.find(r => r.week === w));
  const pmCoverage = view.year.months.length;
  const annualCoverage = `${annual.reports}/${annual.expectedReports} báo cáo đội-tuần có số liệu`;
  const backlogNote = archive?.selected ? archive.pmNote || "File lịch sử không có ghi chú BDĐK cho tuần này." : backlogText && backlogText !== view.backlog.sentence
    ? backlogText
    : submitted ? `Còn ${view.backlog.total} mục BDĐK tồn đọng, trong đó ${view.backlog.old} mục quá một tháng.` : "Chưa có đội gửi báo cáo.";
  const notable = view.toXuong.filter(a => a.kind === "project");
  const equipment = (unitId: string, tag: string) => join(tag, name(unitId));
  const repairTable = (title: string, rows: string[][], resolved = false): Section => ({
    title, lines: [], table: { columns: [{label:"Thiết bị / Hạng mục",width:19},{label:"Tình trạng",width:21},{label:"Nguyên nhân và xử lý",width:35},{label:resolved?"Kết quả":"Kết quả và bước tiếp theo",width:25}], rows, accent: resolved ? "success" : "warning" }
  });
  const fixNote = (r: WeeklyRow) => join(r.v.cause || r.v.root_cause || r.v.nguyen_nhan, r.v.status_note || r.v.action_plan);
  const resultNote = (r: WeeklyRow) => r.v.resolution || r.v.result_note || r.v.result || r.v.note || "—";
  const year = week.slice(0,4);
  const month = Number(view.month.slice(-2));
  const next = weekNumber(shiftWeek(week,1));
  const focusWeek = monthWeeks.indexOf(week);
  const weekLabels = monthWeeks.map(w => `Tuần ${weekNumber(w)}`);
  const completeness = [
    pmCoverage<12 ? `BDĐK có số liệu ${pmCoverage}/12 tháng.` : "",
    archive?.through ? `Số lũy kế lịch sử lấy từ báo cáo Xưởng tuần ${weekNumber(archive.through)}.`
      : annual.reports < annual.expectedReports ? `SCĐX có số liệu ${annualCoverage}.` : "",
    pmWeek.some(w=>!w) || scWeek.some(w=>!w) ? "Tuần thiếu số liệu để trống." : ""
  ].filter(Boolean).join(" ");
  const passedSlice = archive?.monitoringIncluded ? s.dat - s.theoDoi : s.dat;
  const categories = donut(submitted?s.total:null,passedSlice,s.chuaDat,s.theoDoi).series;
  const pieSeries = archive?.scBreakdownKnown === false
    ? [series("Đạt", [s.dat]), series("Còn lại", [s.total - s.dat], amber)]
    : [categories[0],categories[2],categories[1],...(categories[3].values[0] ? [categories[3]] : [])];
  const scNote = submitted ? archive?.monitoringIncluded
    ? `${vn(s.dat,0)} đạt theo báo cáo gốc, gồm ${vn(s.theoDoi,0)} mục theo dõi.`
    : `Tỷ lệ đạt tính trên ${vn(s.total,0)} hạng mục ghi nhận trong tuần.` : "Chưa có đội gửi số liệu SCĐX.";
  return {
    layout: "workshop",
    period: `Tháng ${month}/${year}`,
    title: "XƯỞNG ĐIỀU KHIỂN",
    subtitle: `Báo cáo công việc tuần ${weekNumber(week)} và kế hoạch tuần ${next}`,
    summary: [archive?.selected ? "Báo cáo lịch sử Xưởng · nguồn Excel" : draftPreview ? "Mẫu xem trước · từ báo cáo nháp" : `${status} · ${view.counted.length}/${teams.length} đội đã gửi`, completeness].filter(Boolean).join(" · "),
    metrics: [],
    charts: [
      { title: "Bảo dưỡng định kỳ", kind: "bar", labels: weekLabels, series: [series("WO thực hiện",pmWeek.map(w=>w?.done??null))], focus: focusWeek, periodBadge: `THÁNG ${month}`, note:backlogNote,
        metrics: [{value:hasPm?percent(b.pct):"—",label:"Hoàn thành",tone:"accent"},{value:hasPm?vn(b.kh,0):"—",label:"Kế hoạch"},{value:hasPm?vn(b.th,0):"—",label:"Thực hiện"},{value:hasPm?vn(b.notDone,0):"—",label:"Chưa thực hiện",tone:"warning"}],
        caption: b.daysLeft!=null?`Còn ${vn(b.daysLeft,0)} ngày trong tháng`:hasPm?"Chưa có ngày chốt":"Chưa có số liệu tuần" },
      { title: "Bảo dưỡng định kỳ", annualLabel: `LŨY KẾ NĂM ${year}`, kind: "bar", labels: months.map(monthLabel), series: [series("Kế hoạch",pmMonth.map(r=>r?.kh??null),blue),series("Thực hiện",pmMonth.map(r=>r?.th??null),green)], percentLine: {label:"Tỷ lệ hoàn thành",values:pmMonth.map(r=>r?.kh?r.pct:null)},
        metrics:[{value:pmCoverage?vn(view.year.kh,0):"—",label:"Kế hoạch"},{value:pmCoverage?vn(view.year.th,0):"—",label:"Thực hiện"},{value:pmCoverage?percent(view.year.pct):"—",label:"Hoàn thành",tone:"accent"}], focus: month-1, showValues:true },
      {title:"Kết quả xử lý",kind:"pie",labels:pieSeries.map(k=>k.label),series:pieSeries,periodBadge:`TUẦN ${weekNumber(week)}`,note:scNote,metrics:[{value:percent(s.pct),label:"Tỷ lệ đạt",tone:"accent"},{value:submitted?vn(s.total,0):"—",label:"Hạng mục SCĐX"},{value:submitted?vn(s.resolvedBacklog,0):"—",label:"Tồn / phát sinh đã xử lý"}]},
      { title: "So sánh theo tuần", kind: "bar", labels: weekLabels, series: [series("Tổng số",scWeek.map(w=>w?.total??null),blue),series("Đạt",scWeek.map(w=>w?.dat??null),green)], percentLine:{label:"% đạt",values:scWeek.map(w=>w?.total?Math.round(w.dat/w.total*1000)/10:null)},focus:focusWeek },
      { title: "Sửa chữa đột xuất", annualLabel: `LŨY KẾ NĂM ${year}`, kind: "bar", labels: months.map(monthLabel), series: [series("Tổng số",scMonth.map(r=>r?.total??null),blue),series("Đạt",scMonth.map(r=>r?.dat??null),green)], percentLine:{label:"Tỷ lệ đạt",values:scMonth.map(r=>r?.pct??null)},
        metrics:[{value:vn(annual.total,0),label:"Tổng hạng mục"},{value:vn(archive?.annualBacklog ?? (submitted && archive?.scBreakdownKnown !== false ? s.chuaDat+s.theoDoi : null),0),label:archive?.annualBacklog != null ? "Tồn đọng" : "Chưa đạt / theo dõi tuần",tone:"warning"},{value:percent(annual.pct),label:"Tỷ lệ đạt",tone:"accent"}],focus:month-1,showValues:true }
    ],
    sections: [
      repairTable(`Hạng mục xử lý chưa đạt trong tuần ${weekNumber(week)}`,view.notOk.map(({unitId,row:r})=>[equipment(unitId,r.v.item_tag),r.v.content||"—",fixNote(r)||"—",resultNote(r)])),
      { title: "Tiến độ cải tiến, cải tạo và dịch vụ", lines: [], table: {
        columns:[{label:"Hạng mục",width:26},{label:"Tình hình thực hiện",width:62},{label:"Hoàn thành",width:12}],
        rows: notable.map(a=>[equipment(a.unitId,a.title),a.detail||a.content||"—",percent(a.pct)]),accent:"success"
      } },
      { title: `Kế hoạch tuần ${next}`, lines: [], table: {
        columns:[{label:"Nội dung công việc",width:80},{label:"Thời gian hoàn thành",width:20}],
        rows:view.nextWeek.map(({unitId,row:r})=>[join(r.v.content,name(unitId)),date(r.v.timing)]),dark:true
      } },
      repairTable("Chi tiết các hạng mục tồn đọng và phát sinh đã xử lý",view.resolvedWork.map(({unitId,row:r,kind})=>[
        equipment(unitId,kind==="pm_backlog"?r.v.wo_tag:r.v.item),
        (kind==="pm_backlog"?r.v.reason:r.v.content)||"—",
        fixNote(r)||"—",
        resultNote(r)
      ]),true)
    ]
  };
};
