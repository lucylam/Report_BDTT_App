/**
 * Phụ lục tờ trình (docs/cong-quan-ly-xuong/docs/04): tài liệu HTML độc lập, A4 ngang,
 * xem trước trong iframe và in "Lưu dưới dạng PDF". Port từ annexDoc() của mockup.
 */
import { activeCodes, LEAVE_SUM_COLUMNS, LEAVE_SUM_FULL, leaveBaseCode, codeMap } from "@/lib/xuong/leave/codes";
import { dayKey, dayOfWeek, daysInMonth, isWeekend, WEEKDAY_ANNEX, type MonthKey } from "@/lib/xuong/leave/calendar";
import { leaveRowSums } from "@/lib/xuong/leave/sums";
import type { LeaveBalance, LeaveCode, LeavePerson } from "@/lib/xuong/leave/types";

export interface AnnexRow {
  readonly person: LeavePerson;
  readonly cells: readonly string[];
  readonly note: string;
  readonly balance: LeaveBalance | null;
}

export interface AnnexInput {
  readonly unitId: string;
  readonly unitShortName: string;
  readonly month: MonthKey;
  readonly toTrinhNo: string | null;
  /** Trưởng đơn vị chưa duyệt (và QĐ chưa duyệt) → dấu BẢN NHÁP. */
  readonly draft: boolean;
  readonly holidays: ReadonlySet<string>;
  readonly codes: readonly LeaveCode[];
  readonly rows: readonly AnnexRow[];
}

const SHIFT_UNIT_ID = "tructa";

const escapeHtml = (value: unknown): string =>
  String(value ?? "").replace(/[&<>"']/g, (char) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] as string
  );

const pad = (value: number): string => String(value).padStart(2, "0");

/** Số in 1 chữ số thập phân theo mẫu tờ trình: 22.0, 0.5. */
export const formatAnnexNumber = (value: number | null | undefined): string =>
  value === null || value === undefined ? "" : (Math.round(value * 10) / 10).toFixed(1);

export const annexTitleCase = (title: string): string => (title === "Kỹ thuật viên" ? "KTV" : title);

export const annexWorkMode = (person: LeavePerson): string =>
  person.workMode === "shift" && person.crew ? `Kíp ${person.crew}` : "HC";

export const annexFileName = (unitShortName: string, month: MonthKey): string =>
  `Phụ lục kế hoạch làm việc ${unitShortName} ${month.slice(5)}-${month.slice(0, 4)}.pdf`;

export const annexTitle = (unitId: string, month: MonthKey): string =>
  `PHỤ LỤC: BẢNG KẾ HOẠCH LÀM VIỆC/NGHỈ PHÉP/NGHỈ BÙ VÀ TRỰC CA${unitId === SHIFT_UNIT_ID ? "" : " TĂNG CƯỜNG"} THÁNG ${month.slice(5)}/${month.slice(0, 4)}`;

export const annexToTrinhLine = (toTrinhNo: string | null, unitShortName: string): string =>
  `(Đính kèm tờ trình số ${toTrinhNo?.trim() || `……/TTr-${unitShortName}`})`;

const STYLE_CLASS: Readonly<Record<string, string>> = {
  b: "b", vp: "vp", dt: "dt", ct: "ct", o: "o", n: "n", d: "d", r: "r"
};

const cellClass = (cell: string, map: ReadonlyMap<string, LeaveCode>): string => {
  const style = map.get(leaveBaseCode(cell) ?? "")?.legendStyle ?? "k";
  return STYLE_CLASS[style] ? ` a-${STYLE_CLASS[style]}` : "";
};

export const ANNEX_CSS = `@page{size:A4 landscape;margin:7mm 6mm}
*{box-sizing:border-box}html,body{margin:0;background:#fff}
body{font-family:"Times New Roman",Times,serif;color:#000;-webkit-print-color-adjust:exact;print-color-adjust:exact;width:285mm}
@media screen{body{width:297mm;padding:7mm 6mm}}
h1{font-size:11.5pt;text-align:center;margin:0;font-weight:bold}
.sub{text-align:center;font-weight:bold;font-size:10.5pt;margin:1mm 0 3mm}
table{border-collapse:collapse}td,th{border:.5pt solid #000;padding:0 .3mm;text-align:center;vertical-align:middle;line-height:1.15}
table.m{width:285mm;table-layout:fixed;font-size:7pt}table.m th{font-weight:bold}
table.m tbody td{height:4.2mm}table.m td.l{text-align:left;padding-left:1mm;white-space:nowrap;overflow:hidden}
th.v{height:28mm;padding:.4mm 0}th.v span{writing-mode:vertical-rl;transform:rotate(180deg);display:inline-block;max-height:27mm;white-space:normal;text-align:left;font-size:6pt;line-height:1}
th.wd{height:11mm}th.wd span{font-weight:normal;white-space:nowrap}th.cap{height:5mm}th.dn{height:5mm;font-weight:normal}
.wk{background:#dce6f2}.hol{background:#fbe0e6}
td.c{font-size:6.8pt;white-space:nowrap;overflow:hidden}td.c.x{font-size:5pt;letter-spacing:-.1pt}
.a-b{background:linear-gradient(#eef3fb,#5b84c4);color:#e00000;font-weight:bold}
.a-vp{background:linear-gradient(#e8eef8,#3f66a8);color:#e00000;font-weight:bold}
.a-dt{background:linear-gradient(#f3f3f3,#7a7a7a);color:#e00000;font-weight:bold}
.a-ct{background:linear-gradient(#fffbe6,#f3d27a);color:#e00000;font-weight:bold}
.a-o{background:linear-gradient(#fde6d2,#e9792e);font-weight:bold}
.a-n{background:#fdf2c4}.a-d{background:#e6e3f7}.a-r{color:#e00000;font-weight:bold}.a-s{font-size:6pt;font-weight:normal!important}
.low{display:flex;gap:5mm;align-items:flex-start;margin-top:4mm;break-inside:avoid}
.lgw{flex:0 0 64mm}.lt{font-weight:bold;text-decoration:underline;font-size:7.5pt;margin-bottom:1mm}
table.lg{width:64mm;font-size:6.2pt}table.lg td{height:3.55mm;line-height:1.05}table.lg td.l{text-align:left;padding-left:1mm}table.lg td:last-child{width:12mm;font-weight:bold}
.infw{flex:1}table.inf{width:100%;font-size:6.4pt}
table.inf th{font-weight:bold;color:#1f3864;padding:.4mm .4mm;font-size:6.2pt;line-height:1.1}th.cap2{background:#fff2cc;color:#000;font-size:7.5pt}
table.inf td{height:4.4mm;padding:.15mm .5mm;line-height:1.1}table.inf td.l{text-align:left;padding-left:1mm}table.inf td.nm{white-space:nowrap}
td.note{white-space:pre-line;font-size:6.1pt;width:62mm}
.g1{background:#eeeeee}.g2{background:#e2efda}.nb{color:#1f3864;font-weight:bold}.nr{color:#e00000;font-weight:bold}
.draft{position:fixed;top:1mm;right:2mm;border:1.2pt solid #c00;color:#c00;font:bold 9pt Arial,sans-serif;padding:1mm 2mm}
.many .low{break-before:page}`;

/** Ghi chú bảng phép: lý do giữ xuống dòng; trống và không nghỉ → "- Không có kế hoạch nghỉ phép". */
export const annexNote = (row: AnnexRow): string => {
  const note = row.note.replace(/\r\n?/g, "\n").trim();
  if (note) return note;
  const usesQuota = (row.balance?.phepDk ?? 0) > 0 || (row.balance?.gioNbDk ?? 0) > 0;
  return usesQuota ? "" : "- Không có kế hoạch nghỉ phép";
};

export const buildAnnexHtml = (input: AnnexInput): string => {
  const { month, rows, codes } = input;
  const total = daysInMonth(month);
  const year = Number(month.slice(0, 4));
  const mon = Number(month.slice(5));
  const prevMonth = mon === 1 ? 12 : mon - 1;
  const map = codeMap(codes);
  const dayClass = (day: number): string =>
    (isWeekend(month, day) ? " wk" : "") + (input.holidays.has(dayKey(month, day)) ? " hol" : "");

  const widths = { stt: 5, ma: 9.5, ten: 23.5, cd: 12.5, cdo: 8.5, sum: 5, gc: 6 };
  const dayWidth = (
    (285 - widths.stt - widths.ma - widths.ten - widths.cd - widths.cdo - widths.sum * LEAVE_SUM_COLUMNS.length - widths.gc) /
    total
  ).toFixed(2);

  const days = Array.from({ length: total }, (_, day) => day);
  let main = `<table class="m"><colgroup>${[widths.stt, widths.ma, widths.ten, widths.cd, widths.cdo]
    .map((width) => `<col style="width:${width}mm">`)
    .join("")}${`<col style="width:${dayWidth}mm">`.repeat(total)}${`<col style="width:${widths.sum}mm">`.repeat(
    LEAVE_SUM_COLUMNS.length
  )}<col style="width:${widths.gc}mm"></colgroup>`;
  main += `<thead><tr><th rowspan="3">Stt</th><th rowspan="3">Mã Nhân viên</th><th rowspan="3">Họ và tên</th><th rowspan="3" style="font-size:6.5pt">Chức danh công việc</th><th rowspan="3" style="font-size:6.2pt">Chế độ làm việc (ca/kíp)</th><th colspan="${total}" class="cap">Các ngày trong tháng ${mon}</th>${LEAVE_SUM_COLUMNS.map(
    (key) => `<th rowspan="3" class="v"><span>${escapeHtml(LEAVE_SUM_FULL[key])}</span></th>`
  ).join("")}<th rowspan="3" class="v"><span>Ghi chú</span></th></tr>`;
  main += `<tr>${days.map((day) => `<th class="dn${dayClass(day)}">${pad(day + 1)}</th>`).join("")}</tr>`;
  main += `<tr>${days
    .map((day) => `<th class="v wd${dayClass(day)}"><span>${WEEKDAY_ANNEX[dayOfWeek(month, day)]}</span></th>`)
    .join("")}</tr></thead><tbody>`;
  rows.forEach((row, index) => {
    const sums = leaveRowSums(row.cells, codes);
    main += `<tr><td>${index + 1}</td><td>${escapeHtml(row.person.id)}</td><td class="l">${escapeHtml(
      row.person.fullName
    )}</td><td class="l">${escapeHtml(annexTitleCase(row.person.title))}</td><td>${escapeHtml(annexWorkMode(row.person))}</td>`;
    main += days
      .map((day) => {
        const cell = row.cells[day] ?? "";
        const compound = cell && cell !== leaveBaseCode(cell) ? " x" : "";
        return `<td class="c${dayClass(day)}${cell ? cellClass(cell, map) : ""}${compound}">${escapeHtml(cell)}</td>`;
      })
      .join("");
    main += `${LEAVE_SUM_COLUMNS.map((key) => `<td>${sums[key]}</td>`).join("")}<td></td></tr>`;
  });
  main += "</tbody></table>";

  const legendRows: [string, string, string][] = activeCodes(codes).map((code) => {
    const style = code.legendStyle && !["n", "d", "k"].includes(code.legendStyle) ? code.legendStyle : "k";
    return [escapeHtml(code.name), escapeHtml(code.code), style];
  });
  legendRows.push(
    ["Điều trực ca ngày/đêm cho nhân sự trực ca nghỉ phép", "N/Đ.xx", "s"],
    ["Nhân sự trực ca nghỉ phép ca ngày/đêm và điều nhân sự trực thay", "P<br>N/Đ.xx", "s"],
    ["Nhân sự trực ca nghỉ bù ca ngày/đêm và điều nhân sự trực thay", "NBN<br>N/Đ.xx", "s"]
  );
  const legend = `<div class="lgw"><div class="lt">Ký hiệu chấm công:</div><table class="lg">${legendRows
    .map(([label, code, style]) => `<tr><td class="l">${label}</td><td class="a-${style}">${code}</td></tr>`)
    .join("")}</table></div>`;

  let info = `<div class="infw"><table class="inf"><thead><tr><th colspan="13" class="cap2">THÔNG TIN SỐ NGÀY PHÉP/GIỜ NGHỈ BÙ</th></tr>`;
  info += `<tr><th rowspan="2">Stt</th><th rowspan="2">Mã NV</th><th rowspan="2">Họ và tên</th><th rowspan="2">Chức danh công việc</th><th class="g1">Số ngày phép được nghỉ</th><th colspan="2" class="g1">Tích lũy số ngày phép/ giờ nghỉ bù còn lại tính đến hết tháng ${prevMonth}</th><th colspan="2">Số ngày ĐK nghỉ/giờ nghỉ bù trong tháng ${mon}</th><th colspan="3" class="g2">Số ngày phép/ giờ nghỉ bù ${year} đã nghỉ và còn lại đến hết tháng ${mon}</th><th rowspan="2">Ghi chú</th></tr>`;
  info += `<tr><th class="g1">Năm ${year}</th><th class="g1">Ngày phép</th><th class="g1">Giờ nghỉ bù</th><th>Ngày phép</th><th>Giờ nghỉ bù</th><th class="g2">Ngày phép đã nghỉ</th><th class="g2">Ngày phép còn lại</th><th class="g2">Giờ nghỉ bù còn lại</th></tr></thead><tbody>`;
  rows.forEach((row, index) => {
    const b = row.balance;
    const f = formatAnnexNumber;
    info += `<tr><td>${index + 1}</td><td>${escapeHtml(row.person.id)}</td><td class="l nm">${escapeHtml(
      row.person.fullName
    )}</td><td>${escapeHtml(annexTitleCase(row.person.title))}</td><td class="g1 nb">${f(b?.phepDuocNghi)}</td><td class="g1 nb">${f(
      b?.phepConTruoc
    )}</td><td class="g1 nr">${f(b?.gioNbConTruoc)}</td><td class="nb">${f(b?.phepDk)}</td><td>${f(b?.gioNbDk)}</td><td class="g2 nr">${f(
      b?.phepDaNghi
    )}</td><td class="g2 nb">${f(b?.phepCon)}</td><td class="g2 nr">${f(b?.gioNbCon)}</td><td class="l note">${escapeHtml(
      annexNote(row)
    )}</td></tr>`;
  });
  info += "</tbody></table></div>";

  const fileTitle = annexFileName(input.unitShortName, month).replace(/\.pdf$/, "");
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${escapeHtml(fileTitle)}</title><style>${ANNEX_CSS}</style></head><body class="${
    rows.length > 14 ? "many" : ""
  }">${input.draft ? '<div class="draft">BẢN NHÁP · CHƯA DUYỆT</div>' : ""}<h1>${escapeHtml(
    annexTitle(input.unitId, month)
  )}</h1><div class="sub">${escapeHtml(annexToTrinhLine(input.toTrinhNo, input.unitShortName))}</div>${main}<div class="low">${legend}${info}</div></body></html>`;
};

/** Sao chép dán Excel: cột bảng chính + ghi chú; xuống dòng trong ghi chú đổi thành "; ". */
export const buildAnnexTsv = (input: Pick<AnnexInput, "month" | "codes" | "rows">): string => {
  const total = daysInMonth(input.month);
  const header = [
    "Stt", "Mã NV", "Họ và tên", "Chức danh", "Chế độ làm việc",
    ...Array.from({ length: total }, (_, day) => pad(day + 1)),
    ...LEAVE_SUM_COLUMNS.map((key) => LEAVE_SUM_FULL[key]),
    "Ghi chú"
  ];
  const lines = [header.join("\t")];
  input.rows.forEach((row, index) => {
    const sums = leaveRowSums(row.cells, input.codes);
    lines.push(
      [
        String(index + 1),
        row.person.id,
        row.person.fullName,
        annexTitleCase(row.person.title),
        annexWorkMode(row.person),
        ...Array.from({ length: total }, (_, day) => row.cells[day] ?? ""),
        ...LEAVE_SUM_COLUMNS.map((key) => String(sums[key])),
        row.note.trim().replace(/\s*\n+\s*/g, "; ").replace(/\t/g, " ")
      ].join("\t")
    );
  });
  return lines.join("\n");
};
