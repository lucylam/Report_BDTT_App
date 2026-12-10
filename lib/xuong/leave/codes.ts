import type { LeaveCode, LeaveSumColumn, LeaveSumKey } from "@/lib/xuong/leave/types";

/** Thứ tự cột tổng đúng phụ lục (docs/03 mục 1.3). */
export const LEAVE_SUM_COLUMNS: readonly LeaveSumColumn[] = [
  "HC", "VP", "CN", "CĐ", "HTCT", "TĐT", "P", "ĐB", "NBN", "NBNB", "H", "RO", "BDTT", "TOT"
];

/** Cột cộng vào Tổng ngày công (không cộng RO, BDTT). */
export const LEAVE_TOTAL_KEYS: readonly LeaveSumKey[] = [
  "HC", "VP", "CN", "CĐ", "HTCT", "TĐT", "P", "ĐB", "NBN", "NBNB", "H"
];

export const LEAVE_SUM_SHORT: Readonly<Record<LeaveSumColumn, string>> = {
  HC: "HC", VP: "VP", CN: "Ca N", "CĐ": "Ca Đ", HTCT: "HT/CT", "TĐT": "Trực ĐT", P: "P", "ĐB": "ĐB",
  NBN: "NBN", NBNB: "NBNB", H: "Lễ", RO: "RO", BDTT: "BDTT", TOT: "Tổng"
};

export const LEAVE_SUM_FULL: Readonly<Record<LeaveSumColumn, string>> = {
  HC: "Ngày công hành chánh",
  VP: "Ngày công làm việc tại văn phòng Công ty",
  CN: "Ngày công ca ngày",
  "CĐ": "Ngày công ca đêm",
  HTCT: "Ngày công hội thảo, học tập, công tác",
  "TĐT": "Ngày công trực điện điện thoại",
  P: "Nghỉ phép",
  "ĐB": "Nghỉ đặc biệt",
  NBN: "Nghỉ bù ca",
  NBNB: "Nghỉ bù nội bộ",
  H: "Nghỉ lễ",
  RO: "Nghỉ không lương",
  BDTT: "BDTT",
  TOT: "Tổng ngày công"
};

/** Bản sao danh mục mã của migration seed (dùng cho test và khi chưa tải được lv_codes). */
export const DEFAULT_LEAVE_CODES: readonly LeaveCode[] = [
  ["NM", "NM", "Làm việc tại Nhà máy", "HC", "none", 0, false, "k"],
  ["N", "N", "Ngày công ca ngày", "CN", "none", 0, false, "n"],
  ["Đ", "D", "Ngày công ca đêm", "CĐ", "none", 0, false, "d"],
  ["H", "H", "Nghỉ lễ", "H", "none", 0, false, "r"],
  ["O/H", "OH", "Nghỉ ca trùng vào ngày lễ", "H", "none", 0, false, "k"],
  ["NBL", "NBL", "Nghỉ bù lễ", "H", "none", 0, true, "k"],
  ["HT", "HT", "Ngày công học tập/ hội thảo", "HTCT", "none", 0, true, "k"],
  ["CT", "CT", "Ngày công tác", "HTCT", "none", 0, true, "ct"],
  ["VP", "VP", "Làm việc tại VP công ty", "VP", "none", 0, false, "vp"],
  ["ĐT", "DT", "Ngày công làm việc online", "TĐT", "none", 0, false, "dt"],
  ["P", "P", "Nghỉ phép", "P", "day", 1, true, "b"],
  ["ĐB", "DB", "Nghỉ đặc biệt", "ĐB", "none", 0, true, "b"],
  ["RO", "RO", "Nghỉ không lương", "RO", "none", 0, true, "b"],
  ["NBN", "NBN", "Nghỉ bù ca", "NBN", "hour", 8, true, "b"],
  ["NBNB", "NBNB", "Nghỉ bù nội bộ", "NBNB", "hour", 8, true, "b"],
  ["ĐCN", "DCN", "Đổi ca ngày", "CN", "none", 0, false, "o"],
  ["ĐCĐ", "DCD", "Đổi ca đêm", "CĐ", "none", 0, false, "o"]
].map(([code, typingKey, name, sumCol, quota, quotaAmount, away, legendStyle], index) => ({
  code: code as string,
  typingKey: typingKey as string,
  name: name as string,
  sumCol: sumCol as LeaveSumKey,
  quota: quota as LeaveCode["quota"],
  quotaAmount: quotaAmount as number,
  away: away as boolean,
  legendStyle: legendStyle as string,
  sort: index + 1,
  active: true
}));

const COMPOUND_RE = /^(?:(P|NBN) )?([NĐ])\.([0-9A-Z]+)$/;

/** Mã gốc của ô: 'P N.472' → P; 'Đ.100' → Đ; 'NM' → NM; '' → null (giống lv_base_code). */
export const leaveBaseCode = (cell: string | null | undefined): string | null => {
  if (!cell) return null;
  const match = COMPOUND_RE.exec(cell);
  if (!match) return cell;
  return match[1] ?? match[2];
};

export const isCompoundCode = (cell: string): boolean => COMPOUND_RE.test(cell);

/** Chuẩn hóa phím gõ: bỏ dấu, đ → D, viết hoa, chỉ giữ chữ (DB → ĐB, OH → O/H). */
export const normalizeTyping = (input: string): string =>
  input
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "D")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");

/**
 * Chuẩn hóa mã ghép trực thay: viết hoa, `D.` → `Đ.`, một khoảng trắng sau P/NBN.
 * 'n.472' → 'N.472'; 'p d.100' → 'P Đ.100'. Không phải mã ghép → null.
 */
export const normalizeCompound = (input: string): string | null => {
  const text = input.trim().toUpperCase();
  const match = /^(?:(P|NBN)\s+)?([NDĐ])\s*\.\s*([0-9A-Z]+)$/u.exec(text);
  if (!match) return null;
  const shift = match[2] === "D" ? "Đ" : match[2];
  return `${match[1] ? `${match[1]} ` : ""}${shift}.${match[3]}`;
};

export const activeCodes = (codes: readonly LeaveCode[]): LeaveCode[] =>
  codes.filter((code) => code.active).sort((a, b) => a.sort - b.sort);

/** Cột tổng của nhóm "Nghỉ" trên bảng mã (đi làm/nghỉ/đổi ca chỉ để dễ tìm, không ảnh hưởng cách tính). */
const REST_SUM_COLUMNS: ReadonlySet<LeaveSumKey> = new Set<LeaveSumKey>(["P", "ĐB", "RO", "NBN", "NBNB", "H"]);

export interface LeaveCodeGroup {
  readonly key: "work" | "rest" | "swap";
  readonly label: string;
  readonly codes: readonly LeaveCode[];
}

/** Chia bảng mã theo nghĩa, đọc từ dữ liệu mã (cột tổng, kiểu hiển thị), không gắn cứng tên mã. Bỏ nhóm rỗng. */
export const groupLeaveCodes = (codes: readonly LeaveCode[]): LeaveCodeGroup[] => {
  const work: LeaveCode[] = [];
  const rest: LeaveCode[] = [];
  const swap: LeaveCode[] = [];
  for (const code of activeCodes(codes)) {
    if (code.legendStyle === "o") swap.push(code);
    else if (code.sumCol && REST_SUM_COLUMNS.has(code.sumCol)) rest.push(code);
    else work.push(code);
  }
  const groups: LeaveCodeGroup[] = [
    { key: "work", label: "Đi làm", codes: work },
    { key: "rest", label: "Nghỉ", codes: rest },
    { key: "swap", label: "Đổi ca", codes: swap }
  ];
  return groups.filter((group) => group.codes.length > 0);
};

/** Danh sách gợi ý khi gõ: mã khớp đúng lên đầu, rồi theo độ dài phím gõ. */
export const matchLeaveCodes = (input: string, codes: readonly LeaveCode[]): LeaveCode[] => {
  const key = normalizeTyping(input);
  const list = activeCodes(codes);
  if (!key) return list;
  return list
    .filter((code) => code.typingKey.startsWith(key))
    .sort((a, b) =>
      a.typingKey === key ? -1 : b.typingKey === key ? 1 : a.typingKey.length - b.typingKey.length
    );
};

/**
 * Đổi chuỗi người dùng gõ/dán thành mã lưu trong ô.
 * '' → '' (trống); mã ghép → chuỗi chuẩn hóa; mã thường (gõ không dấu được) → mã; không có → null.
 */
export const parseLeaveInput = (input: string, codes: readonly LeaveCode[]): string | null => {
  const text = input.trim();
  if (!text) return "";
  const compound = normalizeCompound(text);
  if (compound) return compound;
  const exactCode = activeCodes(codes).find((code) => code.code === text.toUpperCase());
  if (exactCode) return exactCode.code;
  const key = normalizeTyping(text);
  const byKey = activeCodes(codes).find((code) => code.typingKey === key);
  return byKey ? byKey.code : null;
};

/** Ô hợp lệ để lưu: trống, mã có trong danh mục, hoặc mã ghép có mã gốc trong danh mục. */
export const isValidLeaveCell = (cell: string, codes: readonly LeaveCode[]): boolean => {
  if (cell === "") return true;
  const base = leaveBaseCode(cell);
  return activeCodes(codes).some((code) => code.code === base);
};

export const codeMap = (codes: readonly LeaveCode[]): ReadonlyMap<string, LeaveCode> =>
  new Map(codes.map((code) => [code.code, code]));
