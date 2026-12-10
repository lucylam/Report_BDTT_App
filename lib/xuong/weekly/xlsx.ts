/** File .xlsx theo mẫu chung (tải xuống từ Google Sheet) → bảng thô từng tab. Dùng thư viện xlsx sẵn có của repo. */
import * as XLSX from "xlsx";
import { WEEKLY_TABS } from "@/lib/xuong/weekly/template";
import type { RawCell, RawTabs } from "@/lib/xuong/weekly/types";

export const MAX_WEEKLY_XLSX_BYTES = 5 * 1024 * 1024;

export const readWeeklyXlsx = (buffer: ArrayBuffer | Uint8Array): RawTabs => {
  const workbook = XLSX.read(buffer, { type: "array", cellDates: false, cellFormula: false, cellHTML: false });
  const wanted = new Set(WEEKLY_TABS.map((t) => t.toLowerCase()));
  const tabs: Record<string, RawCell[][]> = {};
  for (const name of workbook.SheetNames) {
    if (!wanted.has(name.trim().toLowerCase())) continue;
    const sheet = workbook.Sheets[name];
    if (!sheet) continue;
    tabs[name.trim()] = XLSX.utils.sheet_to_json<RawCell[]>(sheet, { header: 1, raw: true, defval: null, blankrows: true });
  }
  return tabs;
};
