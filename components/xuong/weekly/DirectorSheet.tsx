import type { ReactNode } from "react";
import { isProjectJpeg, isProjectPhotoUrl } from "@/lib/xuong/weekly/photo";
import { PR_STATUS_LABELS } from "@/lib/xuong/weekly/types";
import type { WeeklyXuongResponse } from "@/lib/xuong/weekly/view";
import { daysInMonthOf, formatDmy, shiftWeek, weekLabel, weekNumber } from "@/lib/xuong/weekly/week";
import { ReportChart, RepairDonut, numberText, percentText } from "./ReportCharts";

export const REPORT_WIDTH = 1280;
const width = REPORT_WIDTH - 64;
const navy = "#103549", blue = "#08689f", teal = "#06755e", red = "#ab3542";
const muted = "#496274", border = "#d3e0e6", paper = "#f2f6f8";
const font = "Arial, sans-serif";
const lineHeight = 26;
type Block = { height: number; body: ReactNode };
type Measure = (text: string) => number;

// Measure before positioning the next block. No clipping or ellipsis, even for pasted paragraphs and long tags.
export function wrapLines(value: string, limit: number, measure: Measure): string[] {
  const lines: string[] = [];
  for (const paragraph of value.normalize("NFC").split(/\r\n?|\n/)) {
    let line = "";
    for (const word of paragraph.trim().split(/\s+/)) {
      const candidate = line ? line + " " + word : word;
      if (measure(candidate) <= limit) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const char of word) {
        if (line && measure(line + char) > limit) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
    lines.push(line);
  }
  return lines;
}

function stack(blocks: Block[], gap = 12): Block {
  let y = 0;
  const body = blocks.map(({ body, height }, index) => {
    const top = y;
    y += height + gap;
    return <g key={index} transform={`translate(0 ${top})`}>{body}</g>;
  });
  return { height: Math.max(0, y - gap), body };
}

function linesOf(lines: string[], x: number, y: number, bold = false) {
  return (
    <text fontSize="18" fontWeight={bold ? 700 : 400}>
      {lines.map((line, i) => <tspan key={i} x={x} y={y + lineHeight*i}>{line}</tspan>)}
    </text>
  );
}

function heading(index: string, name: string, aside: string, color: string): Block {
  return { height: 54, body: <>
    <rect width={width} height="54" rx="12" fill={color}/>
    <text x="20" y="35" fill="white" fontWeight="700" fontSize="22">{index}　{name}</text>
    <text x={width-20} y="34" textAnchor="end" fill="white" fontSize="17">{aside}</text>
  </> };
}

type Metric = [string, string, string?];
function metrics(items: Metric[]): Block {
  const w = (width+12) / items.length - 12;
  return { height: 92, body: items.map(([label, value, color], i) => (
    <g key={i} transform={`translate(${(w+12)*i} 0)`}>
      <rect width={w} height="92" fill="#fff" stroke={border} rx="12"/>
      <text x="17" y="29" fontSize="17" fill={muted}>{label}</text>
      <text x="17" y="71" fontSize="32" fontWeight="700" fill={color ?? navy}>{value}</text>
    </g>
  )) };
}

function note(text: string, measure: Measure, warn = false): Block {
  const lines = wrapLines(text, width-48, measure);
  const height = lines.length*lineHeight+24;
  return { height, body: <>
    <rect width={width} height={height} fill={warn ? "#fff0d7" : "#e2eef3"} rx="9"/>
    <g fill={warn ? "#894100" : navy}>{linesOf(lines,20,32)}</g>
  </> };
}

function table(columns: [string, number][], rows: string[][], measure: Measure): Block {
  const offsets = columns.map((_, i) => columns.slice(0,i).reduce((a,c) => a+c[1],0));
  const head = {
    height: 46,
    body: <>
      <rect width={width} height="46" rx="7" fill="#dbe9ef"/>
      {columns.map(([label], i) => <text key={i} x={offsets[i]+12} y="30" fontSize="17" fontWeight="700">{label}</text>)}
    </>
  };
  const entries = rows.map((row, n) => {
    const cells = row.map((value,i) => wrapLines(value || "—",columns[i][1]-26,measure));
    const height = Math.max(...cells.map(c => c.length))*lineHeight+24;
    return { height, body: <>
      <rect width={width} height={height} fill={n%2 ? "#f9fcfd" : "#fff"} stroke={border}/>
      {cells.map((lines,i) => <g key={i}>
        {i > 0 && <path d={`M${offsets[i]} 0v${height}`} stroke={border}/>}
        {linesOf(lines,offsets[i]+12,32)}
      </g>)}
    </> };
  });
  return stack([head,...entries],0);
}

type Project = WeeklyXuongResponse["view"]["toXuong"][number];
function projectCard(item: Project, index: number, unit: string, measure: Measure): Block {
  const title = wrapLines(`${index+1}. ${item.title || "Chưa đặt tên"}`, width-64,measure);
  const photo = item.photoLink ?? "";
  const hasPhoto = isProjectJpeg(photo) || isProjectPhotoUrl(photo);
  const bodyX = photo ? 310 : 24;
  const details = [
    item.content,
    item.detail !== item.content ? item.detail : "",
    item.milestone && "Mốc hoàn thành: " + item.milestone
  ].filter(Boolean).join("\n");
  const lines = wrapLines(details || "Chưa cập nhật tình hình.", width-bodyX-224,measure);
  const top = 30 + title.length*lineHeight;
  const height = top + Math.max(photo ? 196 : 130, lines.length*lineHeight+64) + 18;
  return { height, body: <>
    <rect width={width} height={height} fill="white" stroke={border} rx="14"/>
    <g fill={teal}>{linesOf(title,24,33,true)}</g>
    <path d={`M24 ${top-6}H${width-24}`} stroke={border}/>
    {photo && <g transform={`translate(20 ${top+8})`}>
      <rect width="268" height="184" fill={paper} rx="7"/>
      {hasPhoto ? <image x="2" y="2" width="264" height="180" preserveAspectRatio="xMidYMid meet" href={photo}>
        <title>{item.title}</title>
      </image> : <text x="16" y="90" fill={red}>Link ảnh không hợp lệ</text>}
    </g>}
    <text x={bodyX} y={top+29} fontSize="16" fontWeight="700" fill={muted}>{unit}   ·   Tình hình thực hiện</text>
    {linesOf(lines,bodyX,top+60)}
    <g transform={`translate(${width-190} ${top+12})`}>
      <rect width="168" height="112" rx="12" fill="#e6f6f0"/>
      <text x="84" y="27" textAnchor="middle" fontSize="16" fill={teal}>Hoàn thành</text>
      <text x="84" y="70" textAnchor="middle" fontSize="37" fontWeight="700" fill={teal}>{percentText(item.pct)}</text>
      <rect x="18" y="87" width="132" height="7" rx="3.5" fill="#c1e5d7"/>
      <rect x="18" y="87" width={1.32*Math.min(100,Math.max(0,item.pct ?? 0))} height="7" rx="3.5" fill={teal}/>
    </g>
  </> };
}

export function DirectorSheet({ data }: { data: WeeklyXuongResponse }) {
  const { view: v, prReport: pr, week } = data;
  const ctx = document.createElement("canvas").getContext("2d")!;
  // Allow extra room for the same font rasterized in the browser's SVG decoder.
  ctx.font = "bold 18px " + font;
  const measure: Measure = text => ctx.measureText(text).width * 1.015;
  const unit = (id: string) => data.teams.find(t => t.unitId === id)?.name ?? id;
  const owner = (text: string) => (text || "").split(",").map(s => data.names[s.trim()] ?? s.trim()).join(", ");
  const next = shiftWeek(week,1);
  const month = Number(v.month.slice(-2)) + "/" + v.month.slice(0,4);
  const sc = v.scdx;
  const carry = sc.carry ?? 0;
  const annual = v.scdxYear?.reportedWeeks ? v.scdxYear : undefined;
  const b = v.bddk;
  const cutoff = b.cutoffs.map(c => c.cutoff).filter((day): day is string => !!day).sort()[0];
  const calendarLeft = cutoff ? daysInMonthOf(cutoff) - Number(cutoff.slice(-2)) : null;
  const blocks: Block[] = [{
    height: 148,
    body: <>
      <rect width={width} height="148" fill={navy} rx="16"/>
      <rect x="22" y="22" width="104" height="104" rx="13" fill="white"/>
      <image x="32" y="30" width="84" height="88" href="/brand/pvcfc-logo.png"/>
      <text x="151" y="38" fontSize="18" fontWeight="700" letterSpacing="2" fill="#85e5c7">XƯỞNG ĐIỀU KHIỂN</text>
      <text x="150" y="84" fontSize="32" fontWeight="700" fill="white">
        Báo cáo công việc tuần {weekNumber(week)} và kế hoạch tuần {weekNumber(next)}
      </text>
      <text x="151" y="119" fill="#daedf5" fontSize="17">{weekLabel(week)}　·　{v.counted.length}/{data.teams.length} đội đã gửi</text>
      <text x={width-24} y="38" textAnchor="end" fontWeight="700" fontSize="17" fill="#fff">{PR_STATUS_LABELS[pr?.status ?? "nhap"]}</text>
      <text x={width-24} y="119" textAnchor="end" fill="#daedf5" fontSize="17">Ngày chốt: {formatDmy(cutoff) || "—"}</text>
    </>
  }];
  if (v.missing.length) blocks.push(note("Chưa tính số liệu tuần này của " + v.missing.join(", ") + ".",measure,true));
  if (!v.scdxYear || !v.nextWeek) blocks.push(note("Bản chốt cũ chưa lưu đầy đủ số liệu năm SCĐX, ảnh dự án và kế hoạch tuần tới.",measure,true));
  if (pr?.highlights) blocks.push(note("Điểm nổi bật: " + pr.highlights,measure));
  blocks.push(
    heading("01","BẢO DƯỠNG ĐỊNH KỲ","Tháng " + month, blue),
    metrics([
      ["Kế hoạch tháng",numberText(b.kh)], ["Đã thực hiện",numberText(b.th),blue],
      ["Hoàn thành",percentText(b.kh ? b.pct : null),teal], ["Chưa thực hiện",numberText(b.notDone),red],
      ["Ngày còn lại",numberText(calendarLeft)], ["Ngày làm việc còn",numberText(v.workDaysLeft)]
    ]),
    {height:338,body:<>
      <ReportChart view={v} series="bddkMonth" width={416}/>
      <g transform="translate(428 0)"><ReportChart view={v} series="bddkYear" width={788}/></g>
    </>},
    metrics([
      ["Kế hoạch lũy kế năm",numberText(v.year.kh)],["Thực hiện lũy kế năm",numberText(v.year.th),blue],
      ["Hoàn thành lũy kế",percentText(v.year.kh ? v.year.pct : null),teal],["Số mục tồn đọng",numberText(v.backlog.total),red]
    ]),
    note("Tồn đọng BDĐK trong tháng · " + (pr?.backlogText || v.backlog.sentence),measure),
    heading("02","SỬA CHỮA ĐỘT XUẤT", "Tuần " + weekNumber(week) + "   /   " + month,red),
    {height:180,body:<>
      <rect width={width} height="180" fill="white" stroke={border} rx="12"/>
      <RepairDonut scdx={sc}/>
      {[
        ["Tỷ lệ đạt tuần",percentText(sc.pct),teal],
        ["Từ kỳ trước",numberText(carry),navy],
        ["Tồn / phát sinh",numberText(sc.chuaDat + sc.theoDoi + carry),red]
      ].map(([label,value,color],i) =>
        <g key={i} transform={`translate(${510+i*230} 30)`}>
          <path d="M0 0v120" stroke={border}/>
          <text textAnchor="middle" x="115" y="33" fontSize="18" fill={muted}>{label}</text>
          <text textAnchor="middle" x="115" y="84" fontSize="38" fontWeight="700" fill={color}>{value}</text>
        </g>)}
      <text x="860" y="146" textAnchor="middle" fontSize="16" fill={muted}>Còn xử lý = chưa đạt + theo dõi trong tuần + chuyển tiếp từ kỳ trước</text>
    </>},
    {height:338,body:<>
      <ReportChart view={v} series="scdxMonth" width={416}/>
      <g transform="translate(428 0)"><ReportChart view={v} series="scdxYear" width={788}/></g>
    </>},
    metrics([
      ["Tổng SCĐX năm",numberText(annual?.total)],["Đạt lũy kế",numberText(annual?.dat),teal],
      ["Tỷ lệ đạt năm",percentText(annual?.pct),teal], ["Lượt tồn đọng năm",numberText(annual?.outstanding),red]
    ]),
    note(`SCĐX lũy kế từ ${numberText(v.scdxYear?.reportedWeeks)} tuần có số liệu. Lượt tồn đọng năm = tổng lượt − lượt đạt, không cộng lại việc chuyển tiếp. Dấu “—” chỉ kỳ thiếu số liệu hoặc chưa tính được tỷ lệ.`,measure),
    heading("03","HẠNG MỤC XỬ LÝ CHƯA ĐẠT TRONG TUẦN",v.notOk.length+" dòng chi tiết",red)
  );
  if (sc.dat + sc.chuaDat + sc.theoDoi !== sc.total) {
    blocks.push(note("Cần đối chiếu tổng SCĐX tuần với số đạt, chưa đạt và theo dõi trong tuần.",measure,true));
  }
  if (sc.chuaDat !== v.notOk.length) {
    blocks.push(note(`Cần đối chiếu: số liệu tuần ghi ${sc.chuaDat} chưa đạt, danh sách có ${v.notOk.length} dòng.`,measure,true));
  }
  if (v.notOk.length) blocks.push(table(
    [["STT",64],["Đội / Hạng mục",220],["Tình trạng sự cố",300],["Nội dung thực hiện xử lý",632]],
    v.notOk.map(({unitId,row},i) => [
      String(i+1),[unit(unitId),row.v.item_tag,row.v.wo].filter(Boolean).join("\n"), row.v.content,
      [row.v.cause && "Nguyên nhân: "+row.v.cause, row.v.status_note, row.v.outcome && "Kết quả: "+row.v.outcome,
        row.v.note, [owner(row.v.owner), percentText(row.pct)].filter(Boolean).join(" · ")].filter(Boolean).join("\n")
    ]),measure));
  else blocks.push(note("Không có dòng chi tiết chưa đạt.",measure));
  const projects = v.toXuong.filter(item => item.kind === "project");
  const proposals = v.toXuong.filter(item => item.kind === "proposal");
  blocks.push(heading("04","CẢI TIẾN, CẢI TẠO VÀ DỊCH VỤ",projects.length+" hạng mục",teal));
  projects.forEach((item,i) => blocks.push(projectCard(item,i,unit(item.unitId),measure)));
  if (!projects.length) blocks.push(note("Chưa có dự án được chọn đưa lên Xưởng.",measure));
  blocks.push(heading("05","KẾ HOẠCH TUẦN TIẾP THEO",weekLabel(next),teal));
  if (v.nextWeek?.length) blocks.push(table(
    [["STT",64],["Đơn vị",234],["Hạng mục công việc",508],["Phụ trách",182],["Thời gian hoàn thành",228]],
    v.nextWeek.map(({unitId,row},i) => [String(i+1),unit(unitId),[row.v.content,row.v.note].filter(Boolean).join("\n"),owner(row.v.owner),row.v.timing || "N/A"]),measure));
  else blocks.push(note(v.nextWeek ? "Chưa có kế hoạch từ các đội đã gửi." : "Không có dữ liệu trong bản đã chốt.",measure));
  if (proposals.length || pr?.qdComment) {
    blocks.push(heading("06","ĐỀ XUẤT VÀ CHỈ ĐẠO","",navy));
    proposals.forEach(item => blocks.push(note(unit(item.unitId)+" · "+item.title,measure)));
    if (pr?.qdComment) blocks.push(note("Quản đốc · "+pr.qdComment,measure));
  }
  const dates = b.cutoffs.map(c => unit(c.unitId)+" "+(formatDmy(c.cutoff) || "—")).join("    /    ");
  if (dates) blocks.push(note("Chốt số liệu theo đội · "+dates,measure));
  const content = stack(blocks);
  const height = content.height + 64;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${REPORT_WIDTH} ${height}`} width={REPORT_WIDTH} height={height}
      role="img" aria-label="Báo cáo tuần Xưởng Điều khiển" fontFamily={font} fontSize="18" fill={navy}>
      <rect width={REPORT_WIDTH} height={height} fill={paper}/>
      <g transform="translate(32 32)">{content.body}</g>
    </svg>
  );
}
