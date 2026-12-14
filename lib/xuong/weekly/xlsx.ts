/** File .xlsx/.xls theo mẫu chung (tải xuống từ Google Sheet) → bảng thô từng tab. Dùng thư viện xlsx sẵn có của repo. */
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
    // Ô lỗi công thức: thư viện trả mã số (vd. #DIV/0! = 7) → đổi về chữ để bộ đọc coi là trống.
    for (const [address, cell] of Object.entries(sheet)) {
      if (address.startsWith("!")) continue;
      const c = cell as XLSX.CellObject;
      if (c.t === "e") {
        c.t = "s";
        c.v = c.w ?? "#ERROR!";
      }
    }
    tabs[name.trim()] = XLSX.utils.sheet_to_json<RawCell[]>(sheet, { header: 1, raw: true, defval: null, blankrows: true });
  }
  return tabs;
};
