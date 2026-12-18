import { teamEmailReport, xuongEmailReport } from "@/lib/xuong/weekly/emailReport";
import { withWorkshopHistory, type WorkshopHistory } from "@/lib/xuong/weekly/workshopHistory";
import { WEEKLY_SECTIONS } from "@/lib/xuong/weekly/template";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import {
  ageLabel,
  backlogSentence,
  computeTeamWeek,
  computeScdxAnnual,
  computeXuongWeek,
  expectedPace,
  isOldBacklog,
  paceOf,
  pctOf,
  workDaysLeft
} from "@/lib/xuong/weekly/compute";
import {
  cellText,
  khmtPercent,
  normalizeEmployeeCode,
  parseDateCell,
  parseMonthCell,
  parseNumberCell,
  parseWeeklyTabs
} from "@/lib/xuong/weekly/parse";
import type { RawTabs, WeeklyData } from "@/lib/xuong/weekly/types";
import {
  isIsoWeek,
  isoWeekOf,
  lateMinutes,
  shiftWeek,
  weekDeadline,
  weekLabel,
  weekMonday,
  weekMonth
} from "@/lib/xuong/weekly/week";
import { readWeeklyXlsx } from "@/lib/xuong/weekly/xlsx";

const root = join(__dirname, "..");
const EMPLOYEES = new Set(
  readFileSync(join(root, "docs/cong-quan-ly-xuong/reference/data/nhan-su.csv"), "utf8")
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.split(",")[0]?.trim())
    .filter((id): id is string => Boolean(id && /^\d{6}$/.test(id)))
);
const fixture = (name: string): RawTabs =>
  readWeeklyXlsx(readFileSync(join(root, "e2e/fixtures/bao-cao-tuan", `${name}.xlsx`)));
const parse = (name: string, unitId: string) => parseWeeklyTabs(fixture(name), { unitId, employeeIds: EMPLOYEES });
const HOLIDAYS = new Set(["2027-01-01"]);

describe("tuần ISO", () => {
  it("thứ Hai, tháng của tuần, nhãn, chuyển tuần qua năm", () => {
    expect(weekMonday("2026-W49")).toBe("2026-11-30");
    expect(weekMonth("2026-W49")).toBe("2026-12");
    expect(weekMonth("2026-W48")).toBe("2026-11");
    expect(isoWeekOf("2026-12-09")).toBe("2026-W50");
    expect(isoWeekOf("2027-01-01")).toBe("2026-W53");
    expect(shiftWeek("2026-W53", 1)).toBe("2027-W01");
    expect(weekLabel("2026-W49")).toBe("Tuần 49 (30/11–06/12/2026)");
    expect(isIsoWeek("2026-W53")).toBe(true);
    expect(isIsoWeek("2027-W53")).toBe(false);
    expect(isIsoWeek("2026-W5")).toBe(false);
  });

  it("hạn gửi T6 14:00 giờ VN, số phút trễ", () => {
    expect(weekDeadline("2026-W49")).toBe("2026-12-03T17:00:00+07:00");
    expect(weekDeadline("2026-W49", 5, "14:00")).toBe("2026-12-04T14:00:00+07:00");
    expect(lateMinutes(new Date("2026-12-03T10:05:00Z"), weekDeadline("2026-W49"))).toBe(5);
    expect(lateMinutes(new Date("2026-12-03T10:00:00Z"), weekDeadline("2026-W49"))).toBe(0);
  });
});

describe("chuẩn hóa ô", () => {
  it("ngày: dd/mm/yyyy, ISO, số seri; sai trả null", () => {
    expect(parseDateCell("04/12/2026")).toBe("2026-12-04");
    expect(parseDateCell("2026-12-04")).toBe("2026-12-04");
    expect(parseDateCell(46360)).toBe("2026-12-04");
    expect(parseDateCell("31/02/2026")).toBeNull();
    expect(parseDateCell("")).toBe("");
  });
  it("tháng, số, mã NV", () => {
    expect(parseMonthCell("03/2026")).toBe("2026-03");
    expect(parseMonthCell("T11/2026")).toBe("2026-11");
    expect(parseMonthCell("2026-1")).toBe("2026-01");
    expect(parseNumberCell("12,5")).toBe(12.5);
    expect(parseNumberCell("1.081")).toBe(1081);
    expect(Number.isNaN(parseNumberCell("abc"))).toBe(true);
    expect(normalizeEmployeeCode("329")).toBe("000329");
    expect(cellText(0.1 + 0.2)).toBe("0.3");
  });
  it("% KHMT: tích lũy ÷ kế hoạch, cho > 100%, thường xuyên không tính", () => {
    expect(khmtPercent({ planned: "30", accumulated: "24" })).toBe(80);
    expect(khmtPercent({ planned: "10", accumulated: "12" })).toBe(120);
    expect(khmtPercent({ planned: "10", accumulated: "12", recurring: "x" })).toBeNull();
    expect(khmtPercent({ planned: "", accumulated: "3" })).toBeNull();
  });
});

describe("đọc mẫu chung: tuần 49 thật của 3 đội", () => {
  it("HTĐK tuần 49: số mục 1, lũy kế năm, đủ dòng, không lỗi chặn", () => {
    const r = parse("tbhtdk-2026-W49", "tbhtdk");
    expect(r.fatal).toBeNull();
    expect(r.issues.filter((i) => i.level === "error")).toEqual([]);
    expect(r.data.info).toMatchObject({ team: "tbhtdk", week: "2026-W49", cutoffDate: "2026-12-04", pmPlanned: 320, pmDone: 27, cmTotal: 17, cmPassed: 16, cmFailed: 1, cmMonitoring: 0 });
    expect(r.data.year).toHaveLength(12);
    expect(r.data.year[11]).toEqual({ month: "2026-12", planned: null, done: null });
    expect(r.data.sections.corrective).toHaveLength(2);
    expect(r.data.sections.targets).toHaveLength(6);
    expect(r.data.sections.specialty[0].v.date).toBe("2013-01-11");
    expect(r.data.sections.corrective[0].v.owner).toBe("000330");
  });

  it("3 đội không có lỗi chặn", () => {
    for (const unit of ["tbch", "tbhtdk", "tbdl"]) {
      const r = parse(`${unit}-2026-W49`, unit);
      expect(r.fatal, unit).toBeNull();
      expect(r.issues.filter((i) => i.level === "error"), unit).toEqual([]);
    }
  });

  it("sheet của đội khác hoặc thiếu tab 0_ThongTin: không nhận", () => {
    expect(parse("tbdl-2026-W49", "tbch").fatal).toMatch(/không phải đội tbch/);
    expect(parseWeeklyTabs({}, { unitId: "tbch", employeeIds: EMPLOYEES }).fatal).toMatch(/0_ThongTin/);
  });

  it("lỗi chặn: TH > KH, ngày chốt sai; còn lại chỉ cảnh báo (ID trống, % chữ, mã NV lạ, ngoài danh mục)", () => {
    const r = parse("tbch-2026-W50-loi", "tbch");
    expect(r.fatal).toBeNull();
    const loi = r.issues.filter((i) => i.level === "error").map((i) => `${i.tab}!${i.col}:${i.msg}`);
    const canhBao = r.issues.filter((i) => i.level === "warn").map((i) => `${i.tab}!${i.col}:${i.msg}`);
    expect(loi.some((m) => m.includes("Thực hiện BDĐK (700) lớn hơn kế hoạch (640)"))).toBe(true);
    expect(loi.some((m) => m.startsWith("0_ThongTin!ngay_chot:"))).toBe(true);
    expect(canhBao.some((m) => m.startsWith("4_SCDX!") && m.includes("abc"))).toBe(true);
    expect(canhBao.some((m) => m.includes("Mã NV 999999"))).toBe(true);
    expect(canhBao.some((m) => m.includes('"Tốt" không có trong danh mục ket_qua'))).toBe(true);
    expect(canhBao.some((m) => m.startsWith("0_ThongTin!scdx_tong:SCĐX"))).toBe(true);
    // Dòng không có ID: web tự sinh ID từ hạng mục + WO.
    expect(r.data.sections.corrective[0].id).toBe("SC-w08301-n-a");
    expect(r.data.sections.corrective[0].v.auto_id).toBe("x");
  });

  it("không nhận ra cột chính là lỗi chặn; trùng ID đội đặt là lỗi; phụ trách ghi tên được nhận", () => {
    const tabs = fixture("tbhtdk-2026-W49") as Record<string, unknown[][]>;
    const scdx = tabs["4_SCDX"].map((row) => [...row]);
    scdx[2][0] = scdx[1][0];
    scdx[1][10] = "Nguyễn Văn A\nTổ TBHTPC";
    let r = parseWeeklyTabs({ ...tabs, "4_SCDX": scdx } as RawTabs, { unitId: "tbhtdk", employeeIds: EMPLOYEES });
    const msgs = r.issues.filter((i) => i.level === "error").map((i) => i.msg);
    expect(msgs.some((m) => m.startsWith("Trùng ID"))).toBe(true);
    expect(r.data.sections.corrective[0].v.owner).toBe("Nguyễn Văn A\nTổ TBHTPC");
    const renamed = scdx.map((row) => [...row]);
    renamed[0][1] = "x1";
    renamed[0][3] = "x2";
    r = parseWeeklyTabs({ ...tabs, "4_SCDX": renamed } as RawTabs, { unitId: "tbhtdk", employeeIds: EMPLOYEES });
    expect(r.issues.some((i) => i.level === "error" && i.tab === "4_SCDX" && i.msg.startsWith("Không nhận ra hàng tiêu đề"))).toBe(true);
  });

  it("dữ liệu kiểu báo cáo thật: mức độ 0–1, ô #DIV/0!, ngày ddmmyyyy, mốc chữ, file .xls", () => {
    expect(parseDateCell("26112026")).toBe("2026-11-26");
    expect(parseDateCell(26112026)).toBe("2026-11-26");
    expect(cellText("#DIV/0!")).toBe("");
    const tabs = fixture("tbch-2026-W49") as Record<string, unknown[][]>;
    const scdx = tabs["4_SCDX"].map((row) => [...row]);
    const col = (name: string): number => scdx[0].indexOf(name);
    scdx[1][col("tien_do")] = 1;
    scdx[2][col("tien_do")] = 0.66;
    scdx[3][col("tien_do")] = "#DIV/0!";
    scdx[1][col("ket_thuc")] = "N/A";
    scdx[2][col("ket_thuc")] = "15/5/206";
    const r = parseWeeklyTabs({ ...tabs, "4_SCDX": scdx } as RawTabs, { unitId: "tbch", employeeIds: EMPLOYEES });
    const rows = r.data.sections.corrective;
    expect(rows[0].pct).toBe(100);
    expect(rows[1].pct).toBe(66);
    expect(rows[2].pct).toBeNull();
    expect(rows[0].v.end_date).toBe("N/A");
    const scdxIssues = r.issues.filter((i) => i.tab === "4_SCDX");
    expect(scdxIssues.some((i) => i.level === "warn" && i.msg.includes("#DIV/0!"))).toBe(true);
    expect(scdxIssues.some((i) => i.msg.includes('"N/A"'))).toBe(false);
    expect(scdxIssues.some((i) => i.level === "warn" && i.msg.includes("15/5/206"))).toBe(true);
    expect(scdxIssues.some((i) => i.level === "error" && i.col === "tien_do")).toBe(false);

    // .xls (BIFF8) có ô lỗi công thức: đọc được, ô lỗi thành chữ, không thành số 7.
    const wb = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([["khoa", "gia_tri"], ["doi", "tbhtdk"], ["bddk_ke_hoach", 0]]);
    sheet.B3 = { t: "e", v: 7, w: "#DIV/0!" };
    XLSX.utils.book_append_sheet(wb, sheet, "0_ThongTin");
    const xls = XLSX.write(wb, { type: "array", bookType: "biff8" }) as ArrayBuffer;
    const read = readWeeklyXlsx(new Uint8Array(xls));
    expect(read["0_ThongTin"]?.[1]?.[1]).toBe("tbhtdk");
    expect(read["0_ThongTin"]?.[2]?.[1]).toBe("#DIV/0!");
  });
});

describe("dán thẳng bảng từ báo cáo tuần thật (anh Vinh chọn 09/12/2026)", () => {
  it("TBCH tuần 48: tiêu đề tiếng Việt, tự tìm hàng tiêu đề, BDĐK theo tổ, SCĐX tự đếm, dòng con", () => {
    const r = parse("tbch-2026-W48-that", "tbch");
    expect(r.fatal).toBeNull();
    expect(r.issues.filter((i) => i.level === "error")).toEqual([]);
    expect(r.data.info).toMatchObject({
      week: "2026-W48",
      cutoffDate: "2026-11-26",
      pmPlanned: 689,
      pmDone: 652,
      cmTotal: 7,
      cmPassed: 6,
      cmFailed: 0,
      cmMonitoring: 1,
      proposal: "- Không"
    });
    const { pm_monthly: bddk, corrective: scdx, adhoc: phat_sinh, targets: khmt, projects: du_an, specialty: chuyen_nganh, next_week: tuan_toi } = r.data.sections;
    expect(bddk.map((x) => [x.v.crew, x.v.planned, x.v.done, x.pct])).toEqual([
      ["ĐB-XH", "234", "230", 98.3],
      ["VAN-JB", "231", "229", 99.1],
      ["PHÂN TÍCH", "116", "116", 100],
      ["NPK", "108", "77", 71.3]
    ]);
    expect(scdx[0]).toMatchObject({ id: "SC-w08301-n-a", pct: 20, v: { result: "Đang xử lý", end_date: "N/A", owner: "Đội TBCH" } });
    // 48WT-48101 có một dòng con (STT, hạng mục trống) → gộp vào việc phía trên.
    expect(phat_sinh).toHaveLength(4);
    expect(phat_sinh[2].v.content).toContain("• Thay các ống luồn cáp");
    expect(phat_sinh[2].v.start_date).toBe("2026-11-17");
    // KHMT: mức độ 0–1, "N/A" + "Thường xuyên" → không tính %.
    expect(khmt.map((x) => x.pct)).toEqual([100, 86.2, 100, 75, 87.5, null, 100, null, null]);
    // Dự án: 1 việc 10 bước; % lấy cột "chung", trống thì "chi tiết"; câu mô tả trong ô % chuyển sang Tình hình.
    expect(du_an.map((x) => x.pct)).toEqual([50, 75, 95, 100]);
    expect(du_an[0].v.content.split("\n")).toHaveLength(10);
    expect(du_an[1].v.status_note).toContain("Hoàn thành lập khái toán");
    expect(chuyen_nganh.map((x) => x.id)).toEqual(["CN-ems-ww", "CN-ems-ww-2", "CN-ems-ww-3", "CN-ems-ww-4", "CN-ems-cw", "CN-ems-cw-2"]);
    expect(tuan_toi).toHaveLength(16);
  });

  it("TB đo: bảng BDĐK có dòng nhóm Tháng 11/Tháng 12, dòng KẾT QUẢ, ô #DIV/0!; chỉ cộng tháng báo cáo", () => {
    const tabs = fixture("tbdl-2026-W49") as Record<string, unknown[][]>;
    const info = tabs["0_ThongTin"].filter((row) => !["bddk_ke_hoach", "bddk_thuc_hien"].includes(String(row[0])));
    const H = ["TT", "Hạng mục công việc", "% WO thực hiện", "WO thực hiện tuần", "WO thực hiện tháng", "WO trong tháng", "WO chưa thực hiện theo KH", "Lý do\n (Các WO không thực hiện được)", null, "Chuyên môn", "Ghi chú"];
    const bddk = [
      ["1 Công tác bảo dưỡng định kỳ trong tháng"],
      H,
      ["Bảo dưỡng định kỳ tháng"],
      ["Tháng 11"],
      [1, "Bảo dưỡng thiết bị Nhiệt độ-độ rung", 0.8797, 8, 117, 133, 16, "8 hạng mục thuộc máy nén khí", null, "BEN-TT"],
      [2, "Bảo dưỡng thiết bị tổ HC-SC", "#DIV/0!", 0, 0, 0, 0, null, null, "HCSC"],
      [3, "Bảo dưỡng thiết bị Mức-Áp-Lưu Lượng", 0.9916, 7, 236, 238, 2, "Có 3 WO không thực hiện được", null, "MALL"],
      ["KẾT QUẢ BẢO DƯỠNG THÁNG 11", null, 0.9515, 15, 353, 371, 18],
      ["Tháng 12"],
      [4, "Bảo dưỡng thiết bị Nhiệt độ-độ rung", 0.28125, 54, 54, 192, 138, null, null, "BEN-TT"],
      [5, "Bảo dưỡng thiết bị tổ HC-SC", "#DIV/0!", 0, 0, 0, 0, null, null, "HCSC"],
      [6, "Bảo dưỡng thiết bị Mức-Áp-Lưu Lượng", 0.1395, 30, 30, 215, 185, null, null, "MALL"],
      ["KẾT QUẢ BẢO DƯỠNG THÁNG 12", null, 0.2064, 84, 84, 407, 323],
      [7, "Bảo dưỡng NPK 12", "#DIV/0!", 0, 0, 0, 0, null, null, "TBĐL"]
    ];
    const r = parseWeeklyTabs({ ...tabs, "0_ThongTin": info, "1_BDDK": bddk } as RawTabs, { unitId: "tbdl", employeeIds: EMPLOYEES });
    expect(r.issues.filter((i) => i.level === "error")).toEqual([]);
    expect(r.data.info.pmPlanned).toBe(407);
    expect(r.data.info.pmDone).toBe(84);
    expect(r.data.sections.pm_monthly.map((x) => x.v.month)).toEqual(["2026-11", "2026-11", "2026-11", "2026-12", "2026-12", "2026-12", "2026-12"]);
    expect(r.data.sections.pm_monthly[0].v.reason).toBe("8 hạng mục thuộc máy nén khí");
  });

  it("file mẫu mới: mọi tab nhận ra hàng tiêu đề; mẫu trống chỉ thiếu số BDĐK", () => {
    const tabs = readWeeklyXlsx(readFileSync(join(root, "docs/cong-quan-ly-xuong/reference/mau-bao-cao-tuan-doi.xlsx"))) as Record<string, unknown[][]>;
    expect(Object.keys(tabs)).toEqual(expect.arrayContaining(["0_ThongTin", "1_BDDK", "4_SCDX", "9_TuanToi", "DanhMuc"]));
    const r = parseWeeklyTabs(tabs as RawTabs, { unitId: "tbdl", employeeIds: EMPLOYEES });
    expect(r.fatal).toBeNull();
    expect(r.issues.filter((i) => i.level === "error").map((i) => i.msg)).toEqual(["Chưa có số BDĐK tháng 12: nhập tab 1_BDDK (WO theo KH tháng, WO đã thực hiện trong tháng)"]);
  });

  it("thiếu số BDĐK (không có tab 1_BDDK, không gõ ở 0_ThongTin) là lỗi chặn", () => {
    const tabs = fixture("tbdl-2026-W49") as Record<string, unknown[][]>;
    const info = tabs["0_ThongTin"].filter((row) => !["bddk_ke_hoach", "bddk_thuc_hien"].includes(String(row[0])));
    const r = parseWeeklyTabs({ ...tabs, "0_ThongTin": info } as RawTabs, { unitId: "tbdl", employeeIds: EMPLOYEES });
    expect(r.issues.some((i) => i.level === "error" && i.msg.startsWith("Chưa có số BDĐK tháng 12"))).toBe(true);
  });
});

describe("số liệu docs/06 mục 2", () => {
  it("%, nhịp đều, trạng thái nhịp", () => {
    expect(pctOf(27, 320)).toBe(8.4);
    expect(pctOf(5, 0)).toBe(0);
    expect(expectedPace("2026-12-04")).toBe(12.9);
    expect(paceOf(21.6, 25.8)).toEqual({ tone: "warn", label: "Chậm nhẹ" });
    expect(paceOf(12, 25.8).label).toBe("Chậm");
    expect(paceOf(30, 25.8).label).toBe("Đúng nhịp");
  });
  it("ngày làm việc còn lại: T2–T6 không phải lễ, sau ngày chốt", () => {
    expect(workDaysLeft("2026-12-04", HOLIDAYS)).toBe(19);
    expect(workDaysLeft("2026-12-31", HOLIDAYS)).toBe(0);
    expect(workDaysLeft("2026-12-30", new Set(["2026-12-31"]))).toBe(0);
    expect(workDaysLeft(null, HOLIDAYS)).toBeNull();
  });
  it("tuổi tồn đọng, tồn lâu", () => {
    expect(ageLabel("2013-01-11", "2026-W49")?.label).toBe("13 năm");
    expect(ageLabel("2025-08-07", "2026-W49")?.label).toBe("16 tháng");
    expect(ageLabel("2026-11-20", "2026-W49")?.label).toBe("14 ngày");
    const row = (month: string) => ({ id: "x", row: 2, v: { month }, pct: null });
    expect(isOldBacklog(row("2026-10"), "2026-12")).toBe(true);
    expect(isOldBacklog(row("2026-11"), "2026-12")).toBe(false);
    expect(isOldBacklog(row("2026-11"), "2027-01")).toBe(true);
  });
  it("câu tồn đọng tự sinh", () => {
    expect(backlogSentence(0, [])).toBe("Không còn mục BDĐK tồn đọng.");
    expect(backlogSentence(3, [["Chờ vật tư", 2], ["Khác", 1]])).toBe("Còn 3 mục BDĐK tồn đọng, trong đó: 2 mục chờ vật tư; 1 mục khác.");
  });
});

describe("dashboard đội và Tổng quan Xưởng", () => {
  const data = (name: string, unit: string): WeeklyData => parse(name, unit).data;

  it("Bản xuất đội giữ đủ biểu đồ, từng dòng và nội dung chi tiết", () => {
    const input = data("tbdl-2026-W49", "tbdl");
    const view = computeTeamWeek({ week: "2026-W49", data: input, issues: [], status: "draft", history: [], holidays: HOLIDAYS });
    const report = teamEmailReport("Đo lường", "2026-W49", "Nháp", input, view);
    expect(report.charts).toHaveLength(6);
    expect(report.charts.map(c => c.kind)).toEqual(["bar","donut","bar","bar","line","horizontal"]);
    for (const spec of WEEKLY_SECTIONS) {
      const section = report.sections.find(s => s.title.startsWith(`${spec.no} · `) && s.title.endsWith(`· ${input.sections[spec.key].length} mục`));
      expect(section?.lines).toHaveLength(input.sections[spec.key].length);
    }
    const repairs = report.sections.find(s => s.title.startsWith("4 · Sửa chữa đột xuất"));
    for (const row of input.sections.corrective) {
      expect(repairs?.lines.some(l => l.label === row.v.item_tag && (!row.v.content || l.detail.includes(row.v.content)) && (!row.v.status_note || l.detail.includes(row.v.status_note)))).toBe(true);
    }
    expect(report.sections.some(s => /Lịch sử|Nhật ký/.test(s.title))).toBe(false);
  });
  it("Bản xuất Xưởng giữ đúng nhóm nội dung theo mẫu", () => {
    const input = data("tbdl-2026-W49", "tbdl");
    const teamView = computeTeamWeek({ week: "2026-W49", data: input, issues: [], status: "pending", history: [], holidays: HOLIDAYS });
    const view = computeXuongWeek("2026-W49", [{unitId:"tbdl",name:"Đo lường",status:"pending",sentAt:null,lateMinutes:null,view:teamView,data:input}]);
    const card = {unitId:"tbdl",name:"Đo lường",status:"pending" as const,sentAt:null,lateMinutes:null,bddkPct:teamView.bddk.pct,scdxPct:teamView.scdx.pct,paceLabel:teamView.bddk.pace.label,paceTone:null,notOk:teamView.notOk.length,backlog:teamView.backlog.open.length,cutoff:teamView.bddk.cutoff};
    const report = xuongEmailReport("2026-W49","Nháp",[card],view,"Tồn đọng cần xử lý");
    expect(report.layout).toBe("workshop");
    expect(report.charts).toHaveLength(5);
    expect(report.charts.filter(c=>c.percentLine)).toHaveLength(3);
    const plan = report.sections.find(s=>s.title==="Kế hoạch tuần 50");
    expect(plan?.table?.rows.map(r=>r[0])).toEqual(input.sections.next_week.map(r=>r.v.content+"\nĐo lường"));
    const resolved = report.sections.find(s=>s.title.includes("đã xử lý"));
    expect(resolved?.table?.rows.length).toBe(view.scdx.resolvedBacklog);

    expect(report.charts.map(c=>c.kind)).toEqual(["bar","bar","pie","bar","bar"]);
    expect(report.charts[0].note).toBe("Tồn đọng cần xử lý");
    expect(report.sections.map(s=>s.title)).toEqual([
      "Hạng mục xử lý chưa đạt trong tuần 49",
      "Tiến độ cải tiến, cải tạo và dịch vụ",
      "Kế hoạch tuần 50",
      "Chi tiết các hạng mục tồn đọng và phát sinh đã xử lý"
    ]);
    expect(report.charts[1].labels).toEqual(Array.from({length:12},(_,i)=>`T${i+1}`));
    expect(report.sections.some(s=>/Tình hình từng đội|Cần chú ý|Lịch sử/.test(s.title))).toBe(false);
  });
  it("Lịch sử cấp Xưởng cung cấp kỳ gốc và chỉ cộng SCĐX đội sau mốc Excel", () => {
    const archive: WorkshopHistory = {
      week:"2026-W50", cutoff:"2026-12-12", source:"Báo cáo tuần 50.xlsx",
      pm:{planned:200,done:120,weeklyDone:50,note:"Báo cáo vào tuần cuối của tháng"},
      sc:{total:40,passed:35,failed:5,monitoring:3,monitoringIncluded:true},
      annualPm:[{month:"2026-11",planned:220,done:215},{month:"2026-12",planned:200,done:120}],
      annualScdx:[{month:"2026-11",total:80,passed:69},{month:"2026-12",total:70,passed:63}],
      annualResolved:144, annualBacklog:6, notOk:[], resolved:[], projects:[], plan:[],
    };
    const live = [{unitId:"tbch",week:"2026-W50",total:100,dat:100},{unitId:"tbch",week:"2026-W51",total:10,dat:8}];
    const w50 = withWorkshopHistory(computeXuongWeek("2026-W50",[],live), [archive], live);
    expect(w50.counted).toEqual([]);
    expect(w50.bddk).toMatchObject({kh:200,th:120,notDone:80});
    expect(w50.scdxAnnual).toMatchObject({total:150,dat:144,pct:96});
    expect(xuongEmailReport("2026-W50","",[],w50).charts[2].series.map(s => s.values[0])).toEqual([32,5,3]);
    const w51 = withWorkshopHistory(computeXuongWeek("2026-W51",[],live), [archive], live);
    expect(w51.scdxAnnual.months[11]).toMatchObject({total:80,dat:71});
    expect(w51.scdxAnnual).toMatchObject({total:160,dat:152,pct:95});
    expect(w51.weeksInMonth).toEqual([{week:"2026-W50",done:50,cum:120}]);
  });
  it("Lũy kế SCĐX chỉ cộng số liệu hợp lệ theo tuần và giữ tháng thiếu là null", () => {
    const samples = [
      {unitId:"tbch",week:"2026-W01",total:10,dat:8},
      {unitId:"tbch",week:"2026-W01",total:10,dat:8},
      {unitId:"tbdl",week:"2026-W05",total:20,dat:18},
      {unitId:"tbhtdk",week:"2026-W06",total:null,dat:null},
      {unitId:"tbch",week:"2026-W52",total:100,dat:100}
    ];
    const annual = computeScdxAnnual("2026-W51",samples);
    expect(annual).toMatchObject({total:30,dat:26,pct:86.7,reports:2,expectedReports:153});
    expect(annual.months[0]).toMatchObject({total:30,dat:26});
    expect(annual.months[1]).toMatchObject({total:null,dat:null,pct:null});
  });
  it("Tổng đội tuần 51 dùng số thực hiện tuần đã nhập khi không có lịch sử", () => {
    const base = data("tbdl-2026-W50", "tbdl");
    const v = computeTeamWeek({ week: "2026-W51", data: { ...base, info: { ...base.info, pmPlanned: 200, pmDone: 120, pmWeekDone: 50 } }, issues: [], status: "draft", history: [], holidays: HOLIDAYS });
    expect(v.bddk).toMatchObject({ kh: 200, th: 120, weekDone: 50, pct: 60, notDone: 80 });
    expect(v.weeksInMonth.at(-1)?.done).toBe(50);
    expect(v.attention.filter(a => a.section === "corrective")).toHaveLength(1);
  });
  it("Đo lường tuần 50 so với tuần 49: thực hiện tuần, tồn đọng, SCĐX chưa đạt, thay đổi theo ID", () => {
    const w49 = data("tbdl-2026-W49", "tbdl");
    const w50 = parse("tbdl-2026-W50", "tbdl");
    const v = computeTeamWeek({ week: "2026-W50", data: w50.data, issues: w50.issues, status: "draft", history: [{ week: "2026-W49", data: w49 }], holidays: HOLIDAYS });
    expect(v.bddk).toMatchObject({ kh: 407, th: 170, pct: 41.8, weekDone: 86, notDone: 237, workDaysLeft: 14 });
    expect(v.bddk.expected).toBe(35.5);
    expect(v.bddk.pace.label).toBe("Đúng nhịp");
    expect(v.scdx.pct).toBe(60);
    expect(v.scdx.prevPct).toBe(0);
    expect(v.notOk.map((r) => r.id)).toEqual(["SC-003"]);
    expect(v.backlog.prevOpen).toBe(9);
    expect(v.backlog.open).toHaveLength(7);
    expect(v.changes.moi).toBe(1);
    expect(v.changes.cap_nhat).toBe(3);
    expect(v.weeksInMonth.map((w) => [w.week, w.done, w.cum])).toEqual([["2026-W49", 84, 84], ["2026-W50", 86, 170]]);
    expect(v.year.months).toHaveLength(12);
    expect(v.headline).toBe("BDĐK tháng 12 đạt 41,8%, đúng nhịp (35,5%)");
    expect(v.attention.some((a) => a.label === "Đề xuất")).toBe(true);
    expect(v.attention.filter((a) => a.label === "Tồn lâu").length).toBeGreaterThan(0);
  });

  it("Xưởng tuần 49: cộng 3 đội đã gửi, % tính từ tổng, đội chưa gửi ghi rõ", () => {
    const team = (unitId: string, status: "pending" | "draft") => {
      const d = data(`${unitId}-2026-W49`, unitId);
      const view = computeTeamWeek({ week: "2026-W49", data: d, issues: [], status, history: [], holidays: HOLIDAYS });
      return { unitId, name: unitId.toUpperCase(), status, sentAt: null, lateMinutes: null, view, data: d };
    };
    const all = computeXuongWeek("2026-W49", [team("tbch", "pending"), team("tbhtdk", "pending"), team("tbdl", "pending")]);
    expect(all.bddk.kh).toBe(640 + 320 + 407);
    expect(all.bddk.th).toBe(150 + 27 + 84);
    expect(all.bddk.pct).toBe(pctOf(261, 1367));
    expect(all.scdx).toMatchObject({ total: 31, dat: 27, chuaDat: 1, theoDoi: 3 });
    expect(all.missing).toEqual([]);
    expect(all.year.months[0]).toMatchObject({ thang: "2026-01", kh: 856 + 255 + 699, th: 856 + 255 + 696 });
    expect(all.backlog.total).toBe(9);
    expect(all.headline).toMatch(/^BDĐK Xưởng tháng 12 đạt 19,1%/);

    const two = computeXuongWeek("2026-W49", [team("tbch", "pending"), team("tbhtdk", "draft"), team("tbdl", "pending")]);
    expect(two.missing).toEqual(["TBHTDK"]);
    expect(two.bddk.kh).toBe(640 + 407);
    expect(two.attention[0]).toMatchObject({ label: "Chưa gửi", unitId: "tbhtdk" });
  });
});

describe("quyền báo cáo tuần (docs/02 mục 4)", async () => {
  const { weeklyVisibleTeams, canSyncWeekly, canSendWeekly, canReceiveWeekly, canViewXuongWeekly, canEditWeeklySources, weeklyTransitionError } =
    await import("@/lib/xuong/weekly/access");
  const role = (r: "manager" | "deputy_manager" | "unit_head" | "coordinator" | "admin", scopeUnitId: string | null = null) =>
    ({ role: r, scopeUnitId, validFrom: "2026-01-01", validTo: null });
  const actor = (employeeId: string, unitId: string, roles: ReturnType<typeof role>[] = []) =>
    ({ employeeId, profileId: `p-${employeeId}`, fullName: employeeId, title: "", workMode: "office" as const, unitId, unitName: unitId, roles });
  const T = "2026-12-09";
  const qd = actor("000101", "nvx", [role("manager")]);
  const lead = actor("000332", "tbdl", [role("unit_head", "tbdl")]);
  const ktv = actor("000329", "tbdl");
  const tongHop = actor("001496", "nvx", [role("coordinator"), role("admin")]);
  const admin = actor("009999", "nvx", [role("admin")]);
  const tructa = actor("000103", "tructa", [role("unit_head", "tructa")]);

  it("xem: CBCNV, Đội trưởng đội mình; QĐ, Tổng hợp cả 3 đội; admin, Tổ trực ca không", () => {
    expect(weeklyVisibleTeams(ktv, T)).toEqual(["tbdl"]);
    expect(weeklyVisibleTeams(lead, T)).toEqual(["tbdl"]);
    expect(weeklyVisibleTeams(qd, T)).toEqual(["tbch", "tbhtdk", "tbdl"]);
    expect(weeklyVisibleTeams(tongHop, T)).toHaveLength(3);
    expect(weeklyVisibleTeams(admin, T)).toEqual([]);
    expect(weeklyVisibleTeams(tructa, T)).toEqual([]);
  });
  it("đồng bộ, gửi, nhận, Tổng quan Xưởng, sửa nguồn", () => {
    expect(canSyncWeekly(lead, "tbdl", T)).toBe(true);
    expect(canSyncWeekly(lead, "tbch", T)).toBe(false);
    expect(canSyncWeekly(ktv, "tbdl", T)).toBe(false);
    expect(canSyncWeekly(tongHop, "tbch", T)).toBe(true);
    expect(canSendWeekly(lead, "tbdl", T)).toBe(true);
    expect(canSendWeekly(qd, "tbdl", T)).toBe(false);
    expect(canReceiveWeekly(qd, T)).toBe(true);
    expect(canReceiveWeekly(lead, T)).toBe(false);
    expect(canViewXuongWeekly(lead, T)).toBe(true);
    expect(canViewXuongWeekly(ktv, T)).toBe(false);
    expect(canViewXuongWeekly(admin, T)).toBe(false);
    expect(canEditWeeklySources(admin, T)).toBe(true);
    expect(canEditWeeklySources(qd, T)).toBe(false);
  });
  it("chuyển trạng thái: chặn gửi khi còn lỗi, trả lại phải có lý do", () => {
    expect(weeklyTransitionError("submit", "draft", { blocking: 2 })).toMatch(/2 lỗi chặn/);
    expect(weeklyTransitionError("submit", "returned", { blocking: 0 })).toBeNull();
    expect(weeklyTransitionError("submit", "pending", { blocking: 0 })).toMatch(/đã gửi/);
    expect(weeklyTransitionError("approve", "draft", { blocking: 0 })).not.toBeNull();
    expect(weeklyTransitionError("return", "pending", { blocking: 0, reason: " " })).toMatch(/lý do/);
    expect(weeklyTransitionError("return", "approved", { blocking: 0, reason: "Thiếu số" })).toBeNull();
  });
});
