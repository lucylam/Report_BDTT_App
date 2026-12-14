/**
 * Đọc mẫu Google Sheet chung (đã lấy về dạng bảng thô) → dữ liệu báo cáo tuần + lỗi từng ô.
 * Hàm thuần, không gọi mạng/DB: dùng chung cho Google Sheet và file .xlsx tải lên.
 */
import {
  columnKeyOf,
  INFO_TAB,
  LIST_TAB,
  SCDX_RESULT_NOT_OK,
  REQUIRED_TABS,
  WEEKLY_SECTIONS,
  YEAR_TAB,
  type WeeklyColumn,
  type WeeklySectionKey,
  type WeeklySectionSpec
} from "@/lib/xuong/weekly/template";
import type {
  RawCell,
  RawTabs,
  WeeklyData,
  WeeklyInfo,
  WeeklyIssue,
  WeeklyMonthRow,
  WeeklyParseResult,
  WeeklyRow
} from "@/lib/xuong/weekly/types";
import { isIsoWeek, toYmd, weekFriday, weekMonth } from "@/lib/xuong/weekly/week";

export interface WeeklyParseContext {
  /** Đội của nguồn dữ liệu: ô `doi` phải khớp. */
  readonly unitId: string;
  /** Mã NV hợp lệ (core_employees.id, 6 số). */
  readonly employeeIds: ReadonlySet<string>;
}

// ---------- Chuẩn hóa ô ----------
const TRUTHY = new Set(["x", "có", "co", "1", "true", "yes", "✓", "v"]);

/** Ô lỗi công thức Excel/Google Sheets (#DIV/0!, #REF!, #N/A…): coi như trống. */
const EXCEL_ERROR = /^#(DIV\/0!|REF!|N\/A|VALUE!|NAME\?|NUM!|NULL!|ERROR!|SPILL!|CALC!)$/i;
export const isExcelError = (raw: RawCell): boolean => typeof raw === "string" && EXCEL_ERROR.test(raw.trim());

export const cellText = (raw: RawCell): string => {
  if (raw === null || raw === undefined) return "";
  if (isExcelError(raw)) return "";
  if (typeof raw === "number") return Number.isInteger(raw) ? String(raw) : String(Math.round(raw * 1e6) / 1e6);
  if (typeof raw === "boolean") return raw ? "x" : "";
  return String(raw).replace(/\r\n/g, "\n").trim();
};

/** Ngày seri của Google Sheets/Excel (gốc 30/12/1899). */
const serialToYmd = (serial: number): string => toYmd(new Date(Date.UTC(1899, 11, 30) + Math.round(serial) * 86_400_000));

const validYmd = (y: number, m: number, d: number): string | null => {
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 ? toYmd(date) : null;
};

/** yyyy-mm-dd | dd/mm/yyyy | d-m-yyyy | ddmmyyyy | số seri → yyyy-mm-dd; trống → ""; sai → null. */
export const parseDateCell = (raw: RawCell): string | null => {
  if (typeof raw === "number" && raw > 20000 && raw < 80000) return serialToYmd(raw);
  const text = cellText(raw);
  if (!text) return "";
  // ddmmyyyy gõ liền (báo cáo TBCH: 26112026).
  const m8 = /^(\d{2})(\d{2})(\d{4})$/.exec(text);
  if (m8) return validYmd(Number(m8[3]), Number(m8[2]), Number(m8[1]));
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(text);
  if (m) return validYmd(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  if (m) return validYmd(Number(m[3]), Number(m[2]), Number(m[1]));
  return null;
};

/** yyyy-mm | mm/yyyy | T11/2026 | ngày → yyyy-mm; trống → ""; sai → null. */
export const parseMonthCell = (raw: RawCell): string | null => {
  if (typeof raw === "number") {
    const d = parseDateCell(raw);
    return d ? d.slice(0, 7) : null;
  }
  const text = cellText(raw).replace(/^(tháng|t)\s*/i, "");
  if (!text) return "";
  let m = /^(\d{4})[-/.](\d{1,2})$/.exec(text);
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) return `${m[1]}-${m[2].padStart(2, "0")}`;
  m = /^(\d{1,2})[-/.](\d{4})$/.exec(text);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 12) return `${m[2]}-${m[1].padStart(2, "0")}`;
  const d = parseDateCell(text);
  return d ? d.slice(0, 7) : null;
};

/** Số (cho phép dấu phẩy thập phân); trống → null; sai → NaN. */
export const parseNumberCell = (raw: RawCell): number | null => {
  if (typeof raw === "number") return raw;
  const text = cellText(raw).replace(/\s/g, "");
  if (!text) return null;
  const normalized = /^\d{1,3}(\.\d{3})+$/.test(text) ? text.replace(/\./g, "") : text.replace(",", ".");
  return /^-?\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : Number.NaN;
};

export const isTruthyFlag = (raw: RawCell): boolean => TRUTHY.has(cellText(raw).toLowerCase());

/** Mã NV: bỏ ký tự không phải số, đệm 6 số. */
export const normalizeEmployeeCode = (value: string): string => value.replace(/\D/g, "").padStart(6, "0");

const norm = (value: string): string => value.normalize("NFC").trim().toLowerCase();

// ---------- Đọc tab ----------
interface TabRead {
  readonly header: Map<string, number>;
  readonly rows: readonly (readonly RawCell[])[];
}

const readTab = (tabs: RawTabs, name: string): TabRead | null => {
  const key = Object.keys(tabs).find((k) => norm(k) === norm(name));
  if (!key) return null;
  const values = tabs[key] ?? [];
  const header = new Map<string, number>();
  (values[0] ?? []).forEach((cell, index) => {
    const label = norm(cellText(cell));
    if (label && !header.has(label)) header.set(label, index);
  });
  return { header, rows: values.slice(1) };
};

const isBlankRow = (row: readonly RawCell[]): boolean => row.every((cell) => cellText(cell) === "");

/** Danh mục: tên cột DanhMuc → tập giá trị (chữ thường). Cột trống = không kiểm. */
const readLists = (tabs: RawTabs): Map<string, Map<string, string>> => {
  const lists = new Map<string, Map<string, string>>();
  const tab = readTab(tabs, LIST_TAB);
  if (!tab) return lists;
  for (const [name, index] of tab.header) {
    const values = new Map<string, string>();
    for (const row of tab.rows) {
      const text = cellText(row[index]);
      if (text) values.set(norm(text), text);
    }
    if (values.size) lists.set(name, values);
  }
  return lists;
};

const EMPTY_INFO: WeeklyInfo = {
  team: "",
  week: null,
  cutoffDate: null,
  pmPlanned: null,
  pmDone: null,
  cmTotal: null,
  cmPassed: null,
  cmFailed: null,
  cmMonitoring: null,
  comment: "",
  proposal: "",
  proposalToWorkshop: false
};

const emptySections = (): Record<WeeklySectionKey, WeeklyRow[]> =>
  Object.fromEntries(WEEKLY_SECTIONS.map((s) => [s.key, [] as WeeklyRow[]])) as Record<WeeklySectionKey, WeeklyRow[]>;

// ---------- Tab 0_ThongTin ----------
/** Khóa 0_ThongTin gõ tiếng Việt cũng nhận. */
const INFO_KEY_ALIASES: ReadonlyMap<string, string> = new Map(
  (
    [
      ["doi", ["doi", "ma doi"]],
      ["tuan", ["tuan", "tuan bao cao"]],
      ["ngay_chot", ["ngay chot", "ngay chot so", "ngay chot so bddk", "ngay bao cao"]],
      ["bddk_ke_hoach", ["bddk ke hoach", "ke hoach bddk", "wo theo kh thang"]],
      ["bddk_thuc_hien", ["bddk thuc hien", "thuc hien bddk", "wo da thuc hien trong thang"]],
      ["nhan_xet", ["nhan xet", "nhan xet cua doi truong"]],
      ["de_xuat", ["de xuat", "kien nghi", "kien nghi de xuat", "de xuat kien nghi"]],
      ["de_xuat_len_xuong", ["de xuat len xuong", "len xuong"]]
    ] as const
  ).flatMap(([key, labels]) => labels.map((label) => [label, key] as const))
);

const parseInfo = (
  tabs: RawTabs,
  issues: WeeklyIssue[]
): { readonly info: WeeklyInfo; readonly rowOf: ReadonlyMap<string, number> } | null => {
  const tab = readTab(tabs, INFO_TAB);
  if (!tab) return null;
  const keyCol = tab.header.get("khoa") ?? 0;
  const valueCol = tab.header.get("gia_tri") ?? 1;
  const raw = new Map<string, RawCell>();
  const rowOf = new Map<string, number>();
  tab.rows.forEach((row, index) => {
    const label = normHeader(cellText(row[keyCol]));
    const key = INFO_KEY_ALIASES.get(label) ?? label.replace(/ /g, "_");
    if (key && !raw.has(key)) {
      raw.set(key, row[valueCol]);
      rowOf.set(key, index + 2);
    }
  });
  const at = (key: string): number | null => rowOf.get(key) ?? null;
  const issue = (key: string, msg: string, level: WeeklyIssue["level"] = "error"): void => {
    issues.push({ level, tab: INFO_TAB, row: at(key), col: key, msg });
  };
  const num = (key: string, label: string, required: boolean): number | null => {
    const value = parseNumberCell(raw.get(key));
    if (value === null) {
      if (required) issue(key, `Chưa nhập ${label}`);
      return null;
    }
    if (Number.isNaN(value) || value < 0 || !Number.isInteger(value)) {
      issue(key, `${label} phải là số nguyên ≥ 0`);
      return null;
    }
    return value;
  };

  const tuanText = cellText(raw.get("tuan")).toUpperCase().replace(/\s/g, "");
  const tuanMatch = /^(\d{4})-?W(\d{1,2})$/.exec(tuanText);
  const tuan = tuanMatch ? `${tuanMatch[1]}-W${tuanMatch[2].padStart(2, "0")}` : null;

  const ngayRaw = raw.get("ngay_chot");
  const ngay = parseDateCell(ngayRaw);
  if (ngay === null) issue("ngay_chot", `Ngày chốt "${cellText(ngayRaw)}" không đúng dạng ngày (dd/mm/yyyy)`);

  const info: WeeklyInfo = {
    team: norm(cellText(raw.get("doi"))),
    week: tuan && isIsoWeek(tuan) ? tuan : null,
    cutoffDate: ngay || null,
    // KH/TH: ưu tiên cộng từ tab 1_BDDK; số SCĐX: web tự đếm từ tab 4_SCDX (xem parseWeeklyTabs).
    pmPlanned: num("bddk_ke_hoach", "KH BDĐK tháng", false),
    pmDone: num("bddk_thuc_hien", "TH BDĐK lũy kế tháng", false),
    // Số SCĐX gõ tay (đếm từ hệ thống WO) nếu đội có; không có thì web đếm dòng tab 4_SCDX.
    cmTotal: num("scdx_tong", "tổng SCĐX tuần", false),
    cmPassed: num("scdx_dat", "SCĐX đạt", false),
    cmFailed: num("scdx_chua_dat", "SCĐX chưa đạt", false),
    cmMonitoring: num("scdx_theo_doi", "SCĐX theo dõi", false),
    comment: cellText(raw.get("nhan_xet")),
    proposal: cellText(raw.get("de_xuat")),
    proposalToWorkshop: isTruthyFlag(raw.get("de_xuat_len_xuong"))
  };
  if (info.cutoffDate && info.week === null) issue("tuan", "Tuần không đúng dạng YYYY-Www");
  return { info, rowOf };
};

// ---------- Tab 2_LuyKeNam ----------
const parseYear = (tabs: RawTabs, issues: WeeklyIssue[]): WeeklyMonthRow[] => {
  const tab = readTab(tabs, YEAR_TAB);
  if (!tab) return [];
  const iT = tab.header.get("thang") ?? 0;
  const iK = tab.header.get("ke_hoach") ?? 1;
  const iH = tab.header.get("thuc_hien") ?? 2;
  const out = new Map<string, WeeklyMonthRow>();
  tab.rows.forEach((row, index) => {
    if (isBlankRow(row)) return;
    const sheetRow = index + 2;
    const thang = parseMonthCell(row[iT]);
    if (!thang) {
      issues.push({ level: "error", tab: YEAR_TAB, row: sheetRow, col: "thang", msg: `Tháng "${cellText(row[iT])}" không đúng dạng yyyy-mm` });
      return;
    }
    const kh = parseNumberCell(row[iK]);
    const th = parseNumberCell(row[iH]);
    const bad = (v: number | null): boolean => v !== null && (Number.isNaN(v) || v < 0);
    if (bad(kh)) issues.push({ level: "error", tab: YEAR_TAB, row: sheetRow, col: "ke_hoach", msg: "Kế hoạch phải là số ≥ 0" });
    if (bad(th)) issues.push({ level: "error", tab: YEAR_TAB, row: sheetRow, col: "thuc_hien", msg: "Thực hiện phải là số ≥ 0" });
    if (out.has(thang)) issues.push({ level: "error", tab: YEAR_TAB, row: sheetRow, col: "thang", msg: `Trùng tháng ${thang}` });
    out.set(thang, { month: thang, planned: bad(kh) ? null : kh, done: bad(th) ? null : th });
  });
  return [...out.values()].sort((a, b) => a.month.localeCompare(b.month));
};

// ---------- Tab 3–9 ----------
const parseCell = (
  column: WeeklyColumn,
  raw: RawCell,
  ctx: WeeklyParseContext,
  lists: Map<string, Map<string, string>>,
  report: (msg: string, level?: WeeklyIssue["level"]) => void
): string => {
  const text = cellText(raw);
  switch (column.kind) {
    case "date": {
      const d = parseDateCell(raw);
      // Chữ không có số (N/A, Hàng tuần, BDCH, Thường xuyên…) là mốc mô tả, giữ nguyên, không cảnh báo.
      if (d === null && !/\d/.test(text)) return text;
      if (d === null) {
        report(`"${text}" không đúng dạng ngày (dd/mm/yyyy)`, "warn");
        return text;
      }
      return d;
    }
    case "month": {
      const m = parseMonthCell(raw);
      if (m === null) {
        report(`"${text}" không đúng dạng tháng (mm/yyyy)`, "warn");
        return text;
      }
      return m;
    }
    case "num": {
      const n = parseNumberCell(raw);
      if (n !== null && Number.isNaN(n)) report(`"${text}" không phải số`);
      return n === null || Number.isNaN(n) ? "" : String(n);
    }
    case "flag":
      return isTruthyFlag(raw) ? "x" : "";
    case "emp": {
      // Báo cáo thật ghi tên người, tên tổ, tên đội (nhiều tên xuống dòng): nhận chữ tự do.
      // Chỉ phần là mã số mới kiểm với danh sách Xưởng (cảnh báo).
      if (!text) return "";
      for (const part of text.split(/[,;/+\n]+/).map((p) => p.trim())) {
        if (/^\d{3,6}$/.test(part) && !ctx.employeeIds.has(normalizeEmployeeCode(part))) {
          report(`Mã NV ${normalizeEmployeeCode(part)} không có trong danh sách Xưởng`, "warn");
        }
      }
      return text;
    }
    default: {
      if (column.list && text) {
        const listName = column.list.replace("{doi}", ctx.unitId);
        const list = lists.get(listName);
        if (list) {
          const hit = list.get(norm(text));
          if (!hit) {
            report(`"${text}" không có trong danh mục ${listName}`, "warn");
            return text;
          }
          return hit;
        }
      }
      return text;
    }
  }
};

/** tien_do: số 0–100; "85%" được; số lẻ ≤ 1 (ô định dạng %) đổi ×100 kèm cảnh báo. */
/** Mốc mô tả thay cho số % (N/A, Thường xuyên…): coi là trống, không cảnh báo. */
const PCT_PLACEHOLDER = /^(n\/?a|tx|thường xuyên|hàng (ngày|tuần|tháng|quý|năm)|-+|—|…|\.\.\.)$/i;

const parsePct = (raw: RawCell, report: (msg: string, level?: WeeklyIssue["level"]) => void): number | null => {
  const text = cellText(raw);
  if (!text || PCT_PLACEHOLDER.test(text)) return null;
  if (/^(đã )?hoàn thành$|^xong$/i.test(text)) return 100;
  const hasPercentSign = /%$/.test(text);
  let value = parseNumberCell(hasPercentSign ? text.slice(0, -1).trim() : raw);
  if (value === null) return null;
  if (Number.isNaN(value)) {
    report(`Mức độ hoàn thành "${text}" không phải số, web bỏ qua`, "warn");
    return null;
  }
  // Báo cáo các đội ghi mức độ hoàn thành dạng 0–1 (1 = xong). Số ≤ 1 không có dấu % → hiểu là phân số.
  if (!hasPercentSign && value >= 0 && value <= 1) value = value * 100;
  if (value < 0 || value > 100) {
    report(`Mức độ hoàn thành ${text} ngoài khoảng 0–100%, web bỏ qua`, "warn");
    return null;
  }
  return Math.round(value * 10) / 10;
};

/** Chuẩn hóa tiêu đề cột: bỏ dấu, đ→d, chữ thường, ký tự khác chữ/số thành khoảng trắng. */
export const normHeader = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

interface ResolvedHeader {
  /** Chỉ số hàng tiêu đề trong bảng thô (0-based). */
  readonly headerIndex: number;
  /** tên cột mẫu → chỉ số cột. */
  readonly cols: ReadonlyMap<string, number>;
}

const HEADER_SCAN_ROWS = 10;

/** Khớp tiêu đề một hàng với cột mẫu: khớp đúng trước, rồi "bắt đầu bằng"; tên dài khớp trước để không bị tên ngắn chiếm. */
const matchHeaderRow = (row: readonly RawCell[], columns: readonly WeeklyColumn[]): Map<string, number> => {
  const labels = row.map((cell) => normHeader(cellText(cell)));
  const pairs = columns
    .flatMap((column) => [column.name, ...(column.aliases ?? [])].map((alias) => ({ column: column.name, alias: normHeader(alias) })))
    .filter((pair) => pair.alias)
    .sort((a, b) => b.alias.length - a.alias.length);
  const cols = new Map<string, number>();
  const used = new Set<number>();
  for (const exact of [true, false]) {
    for (const { column, alias } of pairs) {
      if (cols.has(column)) continue;
      const index = labels.findIndex(
        (label, i) => !used.has(i) && label !== "" && (exact ? label === alias : label.startsWith(`${alias} `))
      );
      if (index >= 0) {
        cols.set(column, index);
        used.add(index);
      }
    }
  }
  return cols;
};

/** Hàng tiêu đề = hàng (trong 10 hàng đầu) khớp nhiều cột mẫu nhất. Đội dán cả tiêu đề mục phía trên vẫn đọc được. */
const resolveHeader = (values: readonly (readonly RawCell[])[], spec: WeeklySectionSpec): ResolvedHeader => {
  let best: ResolvedHeader = { headerIndex: 0, cols: new Map() };
  for (let i = 0; i < Math.min(HEADER_SCAN_ROWS, values.length); i += 1) {
    const cols = matchHeaderRow(values[i] ?? [], spec.columns);
    if (cols.size > best.cols.size) best = { headerIndex: i, cols };
  }
  return best;
};

/** Dòng tổng / tiêu đề nhóm của bảng gốc: không phải một việc. */
const SUMMARY_ROW = /^(tong|tong cong|ket qua|cong)\b/;

/** "Tháng 11", "BDĐK tháng 11", "Tháng 12/2026" → số tháng (dòng nhóm trong bảng BDĐK). */
const monthHeading = (text: string): number | null => {
  const m = /thang\s*(\d{1,2})(?:\s*(?:\/|nam)\s*(\d{4}))?\b/.exec(normHeader(text));
  const month = m ? Number(m[1]) : NaN;
  return month >= 1 && month <= 12 ? month : null;
};

const slugId = (value: string): string =>
  normHeader(value)
    .replace(/\s+/g, "-")
    .slice(0, 48);

const parseSection = (
  spec: WeeklySectionSpec,
  tabs: RawTabs,
  ctx: WeeklyParseContext,
  lists: Map<string, Map<string, string>>,
  issues: WeeklyIssue[],
  reportYear: number | null
): WeeklyRow[] => {
  const key = Object.keys(tabs).find((k) => norm(k) === norm(spec.tab));
  if (!key) return [];
  const values = tabs[key] ?? [];
  const { headerIndex, cols } = resolveHeader(values, spec);
  if (!spec.main.some((name) => cols.has(name))) {
    const labels = spec.main
      .map((name) => spec.columns.find((column) => column.name === name)?.aliases?.[0] ?? name)
      .join("” hoặc “");
    issues.push({ level: "error", tab: spec.tab, row: headerIndex + 1, col: null, msg: `Không nhận ra hàng tiêu đề: cần cột “${labels}”` });
    return [];
  }
  const label = (name: string): string => spec.columns.find((column) => column.name === name)?.aliases?.[0] ?? name;
  const seen = new Map<string, number>();
  const out: { id: string; row: number; v: Record<string, string>; pct: number | null }[] = [];
  let groupMonth: string | null = null;

  values.slice(headerIndex + 1).forEach((row, index) => {
    if (isBlankRow(row)) return;
    const sheetRow = headerIndex + index + 2;
    const get = (name: string): RawCell => {
      const i = cols.get(name);
      return i === undefined ? undefined : row[i];
    };
    // Chỉ xét cột của mẫu: dòng chỉ có cột riêng của đội được bỏ qua.
    if (spec.columns.every((column) => cellText(get(column.name)) === "")) return;
    const mainText = spec.main.map((name) => cellText(get(name))).find(Boolean) ?? "";
    const sttText = cellText(get("stt"));
    const explicitId = cellText(get("ID"));

    // Dòng nhóm "Tháng 11" / dòng tổng của bảng gốc: không phải việc.
    const hasNumbers = spec.columns.some((column) => column.kind === "num" && parseNumberCell(get(column.name)) !== null);
    const headingMonth = monthHeading(`${sttText} ${mainText}`);
    if (spec.key === "pm_monthly" && headingMonth !== null && !hasNumbers) {
      groupMonth = reportYear ? `${reportYear}-${String(headingMonth).padStart(2, "0")}` : null;
      return;
    }
    if (!explicitId && !/^\d/.test(sttText) && SUMMARY_ROW.test(normHeader(mainText || sttText))) return;

    // Dòng con: không STT, không tên việc, không ID → bước của việc phía trên (gộp nội dung, tình hình).
    const previous = out[out.length - 1];
    if (!explicitId && !sttText && !mainText && previous) {
      for (const name of ["noi_dung", "tinh_hinh", "noi_dung_yeu_cau", "tinh_trang", "xu_ly_hien_tai"]) {
        const text = cellText(get(name));
        if (text && cols.has(name)) previous.v[name] = previous.v[name] ? `${previous.v[name]}\n• ${text}` : `• ${text}`;
      }
      return;
    }
    if (!mainText && !explicitId) {
      issues.push({ level: "warn", tab: spec.tab, row: sheetRow, col: spec.main[0], msg: `Dòng không có ${label(spec.main[0])}, web bỏ qua` });
      return;
    }

    const v: Record<string, string> = {};
    let pct: number | null = null;
    let pctText = "";
    for (const column of spec.columns) {
      if (column.kind === "id" || column.name === "stt" || !cols.has(column.name)) continue;
      const report = (msg: string, level: WeeklyIssue["level"] = "error"): void => {
        issues.push({ level, tab: spec.tab, row: sheetRow, col: label(column.name), msg });
      };
      const raw = get(column.name);
      if (isExcelError(raw)) report(`Ô lỗi công thức ${String(raw).trim()}, web coi là trống`, "warn");
      if (column.kind === "pct") {
        // Ô mức độ chứa câu mô tả (đội ghi tình hình vào đây): chuyển sang Tình hình, không cảnh báo.
        const text = cellText(raw);
        if (text.length > 12 && Number.isNaN(parseNumberCell(text.replace(/%$/, "")) ?? 0)) {
          pctText = text;
          continue;
        }
        const value = parsePct(raw, report);
        // Cột mức độ phụ (vd. "chi tiết") chỉ dùng khi cột chính trống.
        if (pct === null) pct = value;
        v[column.name] = value === null ? "" : String(value);
        continue;
      }
      v[column.name] = parseCell(column, raw, ctx, lists, report);
      if (column.required && !v[column.name]) report(`Chưa nhập ${label(column.name)}`, "warn");
    }
    if (pctText) v.tinh_hinh = v.tinh_hinh ? `${pctText}\n${v.tinh_hinh}` : pctText;
    if (spec.key === "pm_monthly") {
      if (!v.thang && groupMonth) v.thang = groupMonth;
      const kh = Number(v.ke_hoach);
      if (v.ke_hoach && v.thuc_hien && kh > 0) pct = Math.round((Number(v.thuc_hien) / kh) * 1000) / 10;
    }

    // ID: đội đặt thì giữ (trùng là lỗi chặn); không đặt thì web tự sinh từ tên việc + WO để so với tuần trước.
    let id = explicitId;
    if (id) {
      const k = norm(id);
      if (seen.has(k)) {
        issues.push({ level: "error", tab: spec.tab, row: sheetRow, col: "ID", msg: `Trùng ID ${id} (hàng ${seen.get(k)})` });
        return;
      }
      seen.set(k, sheetRow);
    } else {
      const base = `${spec.idPrefix}-${slugId([v.thang ?? "", mainText, v.wo ?? ""].filter(Boolean).join(" ")) || sheetRow}`;
      id = base;
      for (let n = 2; seen.has(norm(id)); n += 1) id = `${base}-${n}`;
      seen.set(norm(id), sheetRow);
      v.id_tu_dong = "x";
    }
    out.push({ id, row: sheetRow, v, pct });
  });

  // Đọc theo tên cột mẫu; lưu theo khóa tiếng Anh (docs/13).
  const keyed = out.map((row) => ({
    ...row,
    v: Object.fromEntries(Object.entries(row.v).map(([name, value]) => [columnKeyOf(name), value]))
  }));
  return keyed.map((row) => {
    if (spec.key !== "targets") return row;
    const v = /thường xuyên|hàng (ngày|tuần|tháng|quý)/i.test(row.v.end_date ?? "") ? { ...row.v, recurring: "x" } : row.v;
    // % KHMT: tích lũy ÷ kế hoạch nếu có; không thì lấy mức độ hoàn thành đội ghi.
    return { ...row, v, pct: v.recurring === "x" ? null : (khmtPercent(v) ?? row.pct) };
  });
};

/** % KHMT = tích lũy ÷ kế hoạch, làm tròn, cho phép > 100%; thường xuyên → null (docs/06 mục 2). */
export const khmtPercent = (v: Readonly<Record<string, string>>): number | null => {
  if (v.recurring === "x" || /thường xuyên|hàng (ngày|tuần|tháng|quý)/i.test(v.end_date ?? "")) return null;
  const kh = Number(v.planned);
  const tl = Number(v.accumulated);
  if (!v.planned || !v.accumulated || !Number.isFinite(kh) || !Number.isFinite(tl) || kh <= 0) return null;
  return Math.round((tl / kh) * 100);
};

// ---------- Toàn bộ ----------
export const parseWeeklyTabs = (tabs: RawTabs, ctx: WeeklyParseContext): WeeklyParseResult => {
  const issues: WeeklyIssue[] = [];
  const empty: WeeklyData = { info: EMPTY_INFO, year: [], sections: emptySections() };
  const infoResult = parseInfo(tabs, issues);
  if (!infoResult) {
    return { data: empty, issues, fatal: `Không thấy tab ${INFO_TAB}. Sheet phải theo mẫu chung (không đổi tên tab).` };
  }
  const { info } = infoResult;
  if (info.team !== ctx.unitId) {
    return {
      data: empty,
      issues,
      fatal: `Ô doi của sheet là "${info.team || "(trống)"}", không phải đội ${ctx.unitId}. Kiểm tra lại sheet đã gắn cho đội.`
    };
  }
  if (!info.week) {
    return { data: empty, issues, fatal: "Ô tuan (tab 0_ThongTin) trống hoặc sai dạng YYYY-Www, vd 2026-W50." };
  }
  for (const tab of REQUIRED_TABS) {
    if (tab !== INFO_TAB && !readTab(tabs, tab)) {
      issues.push({ level: "error", tab, row: null, col: null, msg: `Thiếu tab ${tab} (không đổi tên tab bắt đầu bằng số)` });
    }
  }
  const lists = readLists(tabs);
  const year = parseYear(tabs, issues);
  const sections = emptySections();
  const reportYear = Number(info.week.slice(0, 4));
  for (const spec of WEEKLY_SECTIONS) sections[spec.key] = parseSection(spec, tabs, ctx, lists, issues, reportYear);
  const missingTabs = WEEKLY_SECTIONS.filter((spec) => !readTab(tabs, spec.tab)).map((spec) => spec.tab);
  if (missingTabs.length) {
    issues.push({ level: "warn", tab: INFO_TAB, row: null, col: null, msg: `Không có tab ${missingTabs.join(", ")}: coi như tuần này không có mục đó` });
  }
  const finalInfo = finishInfo(info, info.week, sections, Boolean(readTab(tabs, "4_SCDX")), issues);
  return { data: { info: finalInfo, year, sections }, issues, fatal: null };
};

/**
 * Số tổng do web tính (quy tắc dự án: tổng, % không gõ tay):
 * - BDĐK tháng: cộng các dòng tab 1_BDDK của tháng báo cáo (dòng tháng trước giữ để xem, không cộng).
 * - SCĐX: đội gõ số (đếm từ WO) ở 0_ThongTin thì dùng; không thì đếm dòng tab 4_SCDX. Không ghi Kết quả thì: 100% = Đạt; chưa xong mà quá hạn = Chưa đạt; còn lại = Đang xử lý.
 * - Ngày chốt trống: lấy thứ Sáu của tuần (docs/06 mục 4).
 */
const finishInfo = (
  info: WeeklyInfo,
  tuan: NonNullable<WeeklyInfo["week"]>,
  sections: Record<WeeklySectionKey, WeeklyRow[]>,
  hasScdxTab: boolean,
  issues: WeeklyIssue[]
): WeeklyInfo => {
  const cutoffDate = info.cutoffDate ?? weekFriday(tuan);
  const month = weekMonth(tuan);

  let keHoach = info.pmPlanned;
  let thucHien = info.pmDone;
  const current = sections.pm_monthly.filter((row) => !row.v.month || row.v.month === month);
  const sum = (name: string): number | null => {
    const values = current.map((row) => row.v[name]).filter((value): value is string => Boolean(value));
    return values.length ? values.reduce((total, value) => total + Number(value), 0) : null;
  };
  const rowsKh = sum("planned");
  const rowsTh = sum("done");
  if (rowsKh !== null || rowsTh !== null) {
    if ((keHoach !== null && keHoach !== rowsKh) || (thucHien !== null && thucHien !== rowsTh)) {
      issues.push({
        level: "warn",
        tab: INFO_TAB,
        row: null,
        col: "bddk_ke_hoach",
        msg: `Số BDĐK gõ ở 0_ThongTin khác tổng tab 1_BDDK (${rowsTh ?? 0}/${rowsKh ?? 0}): web dùng tổng tab 1_BDDK`
      });
    }
    keHoach = rowsKh;
    thucHien = rowsTh;
  }
  if (keHoach === null || thucHien === null) {
    issues.push({
      level: "error",
      tab: "1_BDDK",
      row: null,
      col: null,
      msg: `Chưa có số BDĐK tháng ${Number(month.slice(5))}: nhập tab 1_BDDK (WO theo KH tháng, WO đã thực hiện trong tháng)`
    });
  } else if (thucHien > keHoach) {
    issues.push({ level: "error", tab: "1_BDDK", row: null, col: null, msg: `Thực hiện BDĐK (${thucHien}) lớn hơn kế hoạch (${keHoach})` });
  }

  let tong: number | null = null;
  let dat = 0;
  let chuaDat = 0;
  let theoDoi = 0;
  if (hasScdxTab) {
    sections.corrective = sections.corrective.map((row) => {
      let ketQua = row.v.result;
      const auto = !ketQua;
      if (auto) {
        const overdue = /^\d{4}-\d{2}-\d{2}$/.test(row.v.end_date ?? "") && (row.v.end_date ?? "") < cutoffDate;
        ketQua = row.pct === 100 ? "Đạt" : overdue ? SCDX_RESULT_NOT_OK : "Đang xử lý";
      }
      if (ketQua === "Đạt") dat += 1;
      else if (ketQua === SCDX_RESULT_NOT_OK) chuaDat += 1;
      else theoDoi += 1;
      return auto ? { ...row, v: { ...row.v, result: ketQua, auto_result: "x" } } : row;
    });
    tong = sections.corrective.length;
  }
  if (info.cmTotal !== null) {
    // Đội gõ số SCĐX (đếm từ hệ thống WO): dùng số đội gõ, kiểm cộng đúng (cảnh báo).
    const typed = [info.cmPassed, info.cmFailed, info.cmMonitoring];
    if (typed.every((value) => value !== null) && typed.reduce<number>((a, b) => a + (b ?? 0), 0) !== info.cmTotal) {
      issues.push({ level: "warn", tab: INFO_TAB, row: null, col: "scdx_tong", msg: `SCĐX: đạt + chưa đạt + theo dõi ≠ tổng ${info.cmTotal}` });
    }
    return {
      ...info,
      cutoffDate,
      pmPlanned: keHoach,
      pmDone: thucHien,
      cmPassed: info.cmPassed ?? 0,
      cmFailed: info.cmFailed ?? 0,
      cmMonitoring: info.cmMonitoring ?? 0
    };
  }

  return {
    ...info,
    cutoffDate,
    pmPlanned: keHoach,
    pmDone: thucHien,
    cmTotal: tong,
    cmPassed: tong === null ? null : dat,
    cmFailed: tong === null ? null : chuaDat,
    cmMonitoring: tong === null ? null : theoDoi
  };
};

export const countBlocking = (issues: readonly WeeklyIssue[]): number => issues.filter((i) => i.level === "error").length;
