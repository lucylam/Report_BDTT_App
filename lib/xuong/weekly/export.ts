/**
 * Xuất Excel (.xlsx) cho Báo cáo tuần Đội, Sổ lịch sử năm và Báo cáo tuần Xưởng.
 * Chạy hoàn toàn trên trình duyệt bằng thư viện xlsx sẵn có của repo (không tốn băng thông server).
 */
import * as XLSX from "xlsx";
import type { TeamWeekView, XuongWeekView } from "@/lib/xuong/weekly/compute";
import { WEEKLY_SECTIONS } from "@/lib/xuong/weekly/template";
import type { PrReportRecord, WeeklyData, WeeklyTaskRecord } from "@/lib/xuong/weekly/types";
import type { XuongTeamCard } from "@/lib/xuong/weekly/view";

const personLabel = (raw: string, names: Readonly<Record<string, string>>): string =>
  raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => names[s] ?? s)
    .join(", ");

/** Tạo workbook báo cáo tuần Đội (tách hàm build để unit test đọc ngược lại được). */
export const buildTeamWeeklyWorkbook = (
  teamName: string,
  week: string,
  data: WeeklyData,
  view: TeamWeekView,
  names: Readonly<Record<string, string>>
): XLSX.WorkBook => {
  const wb = XLSX.utils.book_new();

  // Tab 1: Tổng quan & BDĐK theo Tổ chuyên môn
  const summaryRows: (string | number)[][] = [
    [`BÁO CÁO TUẦN ${week} - ${teamName.toUpperCase()}`],
    ["Ngày chốt số", data.info.cutoffDate ?? "", "Trạng thái nhịp", view.bddk.pace.label],
    ["BDĐK KH tháng", view.bddk.kh, "BDĐK TH lũy kế", view.bddk.th, "% HT", `${view.bddk.pct}%`, "Còn lại", view.bddk.notDone],
    ["SCĐX Tổng", view.scdx.total ?? 0, "Đạt", view.scdx.dat, "Chưa đạt", view.scdx.chuaDat, "Theo dõi", view.scdx.theoDoi],
    [],
    ["1. BDĐK THÁNG"],
    ["Tổ / Nhóm", "Hạng mục", "KH tháng", "TH tuần này", "TH lũy kế tháng", "% HT", "Còn lại", "Lý do / Ghi chú"]
  ];
  if ("pmWeekDone" in data.info) summaryRows.push(["Tổng đội", "", data.info.pmPlanned ?? "", data.info.pmWeekDone ?? "", data.info.pmDone ?? "", `${view.bddk.pct}%`, view.bddk.notDone, data.info.pmNote ?? ""]);
  for (const g of data.bddkGroups ?? []) {
    const pct = g.kh > 0 ? Math.round((g.thThang / g.kh) * 1000) / 10 : 0;
    summaryRows.push([
      g.code,
      g.name,
      g.kh,
      g.thTuan,
      g.thThang,
      `${pct}%`,
      Math.max(0, g.kh - g.thThang),
      [g.lyDo, g.ghiChu].filter(Boolean).join(" · ")
    ]);
  }
  summaryRows.push(
    [],
    ["10. NHẬN XÉT & ĐỀ XUẤT CỦA ĐỘI TRƯỞNG"],
    ["Nhận xét", data.info.comment],
    ["Đề xuất", data.info.proposal, data.info.proposalToWorkshop ? "Đưa lên Xưởng" : ""]
  );
  if (data.nextWeekLeaves?.length) {
    summaryRows.push([], ["NHÂN SỰ NGHỈ PHÉP TUẦN TỚI (TỪ MODULE NGHỈ PHÉP)"]);
    for (const lv of data.nextWeekLeaves) summaryRows.push([lv.fullName, lv.summary]);
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), "TongQuan_BDDK");

  // Tab 2: Chi tiết các mục 3–9
  const detailRows: (string | number)[][] = [
    ["Mục", "Nội dung / Hạng mục", "WO / Khu vực / Loại", "Tiến độ (%)", "Tình hình / Xử lý", "Phụ trách", "Ghi chú / Thời hạn"]
  ];
  for (const spec of WEEKLY_SECTIONS) {
    if (spec.key === "pm_monthly") continue;
    const rows = data.sections[spec.key];
    for (const r of rows) {
      const title =
        r.v.wo_tag ||
        [r.v.item_tag, r.v.content].filter(Boolean).join(" · ") ||
        r.v.title ||
        r.v.equipment ||
        r.v.item ||
        r.v.content ||
        "";
      const meta = [r.v.wo, r.v.area, r.v.category, r.v.reason, r.v.system, r.v.result].filter(Boolean).join(" · ");
      const status = r.v.status_note || r.v.current_action || r.v.action_plan || "";
      const note = [r.v.timing, r.v.end_date, r.v.milestone, r.v.resolved === "x" ? "Đã xử lý" : ""].filter(Boolean).join(" · ");
      detailRows.push([
        `${spec.no}. ${spec.title}`,
        title,
        meta,
        r.pct === null ? "" : r.pct,
        status,
        personLabel(r.v.owner ?? "", names),
        note
      ]);
    }
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(detailRows), "ChiTiet_CongViec");
  return wb;
};

export const exportTeamWeeklyXlsx = (
  teamName: string,
  week: string,
  data: WeeklyData,
  view: TeamWeekView,
  names: Readonly<Record<string, string>>
): void => {
  const wb = buildTeamWeeklyWorkbook(teamName, week, data, view, names);
  XLSX.writeFile(wb, `BaoCaoTuan_${week}_${teamName.replace(/\s+/g, "_")}.xlsx`);
};

export const buildXuongWeeklyWorkbook = (
  week: string,
  teams: readonly XuongTeamCard[],
  view: XuongWeekView,
  prReport: PrReportRecord | null,
  names: Readonly<Record<string, string>>
): XLSX.WorkBook => {
  const wb = XLSX.utils.book_new();
  const rows: (string | number)[][] = [
    [`BÁO CÁO TUẦN XƯỞNG ĐIỀU KHIỂN - ${week}`],
    ["Kết luận", view.headline],
    ["BDĐK Xưởng", `${view.bddk.th}/${view.bddk.kh} (${view.bddk.pct}%)`, "SCĐX đạt tuần", `${view.scdx.dat}/${view.scdx.total} (${view.scdx.pct ?? 0}%)`],
    ["Tồn đọng BDĐK", prReport?.backlogText || view.backlog.sentence],
    ["Điểm nổi bật", prReport?.highlights ?? ""],
    ["Nhận xét Quản đốc", prReport?.qdComment ?? ""],
    [],
    ["TỔNG HỢP THEO ĐỘI"],
    ["Đội", "Trạng thái", "BDĐK %", "SCĐX đạt %", "SCĐX chưa đạt", "Tồn đọng BDĐK", "Ngày chốt"]
  ];
  for (const t of teams) {
    rows.push([t.name, t.status ?? "Chưa nộp", t.bddkPct ?? "", t.scdxPct ?? "", t.notOk, t.backlog, t.cutoff ?? ""]);
  }
  if (view.notOk.length) {
    rows.push([], ["HẠNG MỤC SCĐX CHƯA ĐẠT"], ["Đội", "Hạng mục", "Nội dung", "Tình hình", "%", "Phụ trách"]);
    for (const item of view.notOk) {
      rows.push([
        teams.find((t) => t.unitId === item.unitId)?.name ?? item.unitId,
        item.row.v.item_tag ?? "",
        item.row.v.content ?? "",
        item.row.v.status_note ?? "",
        item.row.pct ?? "",
        personLabel(item.row.v.owner ?? "", names)
      ]);
    }
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "BaoCao_Xuong");
  return wb;
};

export const exportXuongWeeklyXlsx = (
  week: string,
  teams: readonly XuongTeamCard[],
  view: XuongWeekView,
  prReport: PrReportRecord | null,
  names: Readonly<Record<string, string>>
): void => {
  const wb = buildXuongWeeklyWorkbook(week, teams, view, prReport, names);
  XLSX.writeFile(wb, `BaoCaoTuan_XuongDK_${week}.xlsx`);
};

export const exportHistoryLedgerXlsx = (teamName: string, year: number, items: readonly WeeklyTaskRecord[]): void => {
  const wb = XLSX.utils.book_new();
  const rows: (string | number)[][] = [
    [`SỔ LỊCH SỬ CÔNG VIỆC HOÀN THÀNH ${year} - ${teamName.toUpperCase()}`],
    ["Loại", "Hạng mục / Tiêu đề", "Khu vực / WO", "Nội dung xử lý", "Phụ trách", "Ngày hoàn thành"]
  ];
  for (const item of items) {
    rows.push([
      item.kind,
      item.title,
      [item.detail.area, item.detail.wo].filter(Boolean).join(" · "),
      item.statusText,
      item.assigneeText || item.assigneeId || "",
      item.doneAt ? item.doneAt.slice(0, 10) : ""
    ]);
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), `LichSu_${year}`);
  XLSX.writeFile(wb, `SoLichSu_${year}_${teamName.replace(/\s+/g, "_")}.xlsx`);
};
