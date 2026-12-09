/**
 * Đọc mẫu Google Sheet chung (đã lấy về dạng bảng thô) → dữ liệu báo cáo tuần + lỗi từng ô.
 * Hàm thuần, không gọi mạng/DB: dùng chung cho Google Sheet và file .xlsx tải lên.
 */
import {
  INFO_TAB,
  LIST_TAB,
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
import { isIsoWeek, toYmd } from "@/lib/xuong/weekly/week";

export interface WeeklyParseContext {
  /** Đội của nguồn dữ liệu: ô `doi` phải khớp. */
  readonly unitId: string;
  /** Mã NV hợp lệ (core_employees.id, 6 số). */
  readonly employeeIds: ReadonlySet<string>;
}

// ---------- Chuẩn hóa ô ----------
const TRUTHY = new Set(["x", "có", "co", "1", "true", "yes", "✓", "v"]);

export const cellText = (raw: RawCell): string => {
  if (raw === null || raw === undefined) return "";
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

/** yyyy-mm-dd | dd/mm/yyyy | d-m-yyyy | số seri → yyyy-mm-dd; trống → ""; sai → null. */
export const parseDateCell = (raw: RawCell): string | null => {
  if (typeof raw === "number") return raw > 20000 && raw < 80000 ? serialToYmd(raw) : null;
  const text = cellText(raw);
  if (!text) return "";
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
    const key = norm(cellText(row[keyCol]));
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
  if (ngay === "") issue("ngay_chot", "Chưa nhập ngày chốt số BDĐK");
  else if (ngay === null) issue("ngay_chot", `Ngày chốt "${cellText(ngayRaw)}" không đúng dạng ngày (dd/mm/yyyy)`);

  // Khóa ô ở sheet giữ tiếng Việt (hợp đồng với Đội); khóa lưu trữ tiếng Anh (docs/13).
  const info: WeeklyInfo = {
    team: norm(cellText(raw.get("doi"))),
    week: tuan && isIsoWeek(tuan) ? tuan : null,
    cutoffDate: ngay || null,
    pmPlanned: num("bddk_ke_hoach", "KH BDĐK tháng", true),
    pmDone: num("bddk_thuc_hien", "TH BDĐK lũy kế tháng", true),
    cmTotal: num("scdx_tong", "tổng SCĐX tuần", true),
    cmPassed: num("scdx_dat", "SCĐX đạt", true),
    cmFailed: num("scdx_chua_dat", "SCĐX chưa đạt", true),
    cmMonitoring: num("scdx_theo_doi", "SCĐX theo dõi", true),
    comment: cellText(raw.get("nhan_xet")),
    proposal: cellText(raw.get("de_xuat")),
    proposalToWorkshop: isTruthyFlag(raw.get("de_xuat_len_xuong"))
  };
  if (info.pmPlanned !== null && info.pmDone !== null && info.pmDone > info.pmPlanned) {
    issue("bddk_thuc_hien", "Thực hiện BDĐK lớn hơn kế hoạch");
  }
  const { cmTotal: t, cmPassed: d, cmFailed: cd, cmMonitoring: td } = info;
  if (t !== null && d !== null && cd !== null && td !== null && d + cd + td !== t) {
    issue("scdx_tong", `SCĐX: đạt ${d} + chưa đạt ${cd} + theo dõi ${td} ≠ tổng ${t}`);
  }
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
      if (!text) return "";
      const parts = text.split(/[,;/+\n]+|\s{1,}(?=\d)/).map((p) => p.trim()).filter(Boolean);
      const codes: string[] = [];
      for (const part of parts) {
        if (!/^\d{3,6}$/.test(part)) {
          report(`phu_trach ghi mã NV (6 số), không ghi tên: "${part}"`);
          continue;
        }
        const code = normalizeEmployeeCode(part);
        if (!ctx.employeeIds.has(code)) report(`Mã NV ${code} không có trong danh sách Xưởng`);
        else codes.push(code);
      }
      return codes.join(", ");
    }
    default: {
      if (column.list && text) {
        const listName = column.list.replace("{doi}", ctx.unitId);
        const list = lists.get(listName);
        if (list) {
          const hit = list.get(norm(text));
          if (!hit) {
            report(`"${text}" không có trong danh mục ${listName}`);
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
const parsePct = (raw: RawCell, report: (msg: string, level?: WeeklyIssue["level"]) => void): number | null => {
  const text = cellText(raw);
  if (!text) return null;
  const hasPercentSign = /%$/.test(text);
  let value = parseNumberCell(hasPercentSign ? text.slice(0, -1) : raw);
  if (value === null) return null;
  if (Number.isNaN(value)) {
    report(`tien_do "${text}" không phải số 0–100`);
    return null;
  }
  if (!hasPercentSign && typeof raw === "number" && value > 0 && value < 1) {
    value = value * 100;
    report("tien_do đang định dạng %, web đã đổi thành số 0–100", "warn");
  }
  if (value < 0 || value > 100) {
    report(`tien_do ${text} ngoài khoảng 0–100`);
    return null;
  }
  return Math.round(value * 10) / 10;
};

const parseSection = (
  spec: WeeklySectionSpec,
  tabs: RawTabs,
  ctx: WeeklyParseContext,
  lists: Map<string, Map<string, string>>,
  issues: WeeklyIssue[]
): WeeklyRow[] => {
  const tab = readTab(tabs, spec.tab);
  if (!tab) return [];
  for (const column of spec.columns) {
    if (!tab.header.has(norm(column.name))) {
      issues.push({ level: "error", tab: spec.tab, row: 1, col: column.name, msg: `Thiếu cột "${column.name}" ở hàng 1 (không đổi tên cột)` });
    }
  }
  const seen = new Map<string, number>();
  const out: WeeklyRow[] = [];
  tab.rows.forEach((row, index) => {
    if (isBlankRow(row)) return;
    const sheetRow = index + 2;
    const get = (name: string): RawCell => {
      const i = tab.header.get(norm(name));
      return i === undefined ? undefined : row[i];
    };
    // Chỉ xét cột của mẫu: dòng chỉ có cột riêng của đội (bên phải) được bỏ qua.
    if (spec.columns.every((column) => cellText(get(column.name)) === "")) return;
    const id = cellText(get("ID"));
    if (!id) {
      issues.push({ level: "error", tab: spec.tab, row: sheetRow, col: "ID", msg: "Thiếu ID (đội tự đặt, không đổi khi sửa dòng)" });
      return;
    }
    const key = norm(id);
    if (seen.has(key)) {
      issues.push({ level: "error", tab: spec.tab, row: sheetRow, col: "ID", msg: `Trùng ID ${id} (hàng ${seen.get(key)})` });
      return;
    }
    seen.set(key, sheetRow);
    const v: Record<string, string> = {};
    let pct: number | null = null;
    for (const column of spec.columns) {
      if (column.kind === "id") continue;
      const report = (msg: string, level: WeeklyIssue["level"] = "error"): void => {
        issues.push({ level, tab: spec.tab, row: sheetRow, col: column.name, msg });
      };
      const raw = get(column.name);
      if (column.kind === "pct") {
        pct = parsePct(raw, report);
        v[column.key] = pct === null ? "" : String(pct);
        continue;
      }
      v[column.key] = parseCell(column, raw, ctx, lists, report);
      if (column.required && !v[column.key]) report(`Chưa nhập ${column.name}`, "warn");
    }
    if (spec.key === "targets") pct = khmtPercent(v);
    out.push({ id, row: sheetRow, v, pct });
  });
  return out;
};

/** % KHMT = tích lũy ÷ kế hoạch, làm tròn, cho phép > 100%; thường xuyên → null (docs/06 mục 2). */
export const khmtPercent = (v: Readonly<Record<string, string>>): number | null => {
  if (v.recurring === "x") return null;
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
  for (const spec of WEEKLY_SECTIONS) sections[spec.key] = parseSection(spec, tabs, ctx, lists, issues);
  return { data: { info, year, sections }, issues, fatal: null };
};

export const countBlocking = (issues: readonly WeeklyIssue[]): number => issues.filter((i) => i.level === "error").length;
