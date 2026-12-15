import type { LeavePerson, ShiftPattern } from "@/lib/xuong/leave/types";

/** Tháng dạng 'yyyy-mm'. */
export type MonthKey = string;

const pad = (value: number): string => String(value).padStart(2, "0");

export const isMonthKey = (value: unknown): value is MonthKey =>
  typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

export const monthToDate = (month: MonthKey): string => `${month}-01`;

export const dateToMonth = (date: string): MonthKey => date.slice(0, 7);

export const daysInMonth = (month: MonthKey): number => {
  const [year, mon] = month.split("-").map(Number);
  return new Date(Date.UTC(year, mon, 0)).getUTCDate();
};

/** Ngày trong tháng (0-based) → yyyy-mm-dd. */
export const dayKey = (month: MonthKey, dayIndex: number): string => `${month}-${pad(dayIndex + 1)}`;

/** 0 = Chủ nhật … 6 = Thứ 7. */
export const dayOfWeek = (month: MonthKey, dayIndex: number): number => {
  const [year, mon] = month.split("-").map(Number);
  return new Date(Date.UTC(year, mon - 1, dayIndex + 1)).getUTCDay();
};

export const isWeekend = (month: MonthKey, dayIndex: number): boolean => {
  const dow = dayOfWeek(month, dayIndex);
  return dow === 0 || dow === 6;
};

export const WEEKDAY_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"] as const;
export const WEEKDAY_ANNEX = ["chủ nhật", "thứ 2", "thứ 3", "thứ 4", "thứ 5", "thứ 6", "thứ 7"] as const;

/**
 * Ma trận các tuần trong tháng (mỗi tuần 7 cột: T2 -> CN),
 * giá trị là dayIndex (0-based) hoặc null với ô trống đầu/cuối tháng.
 */
export const buildMonthCalendarWeeks = (month: MonthKey): readonly (number | null)[][] => {
  const total = daysInMonth(month);
  if (total <= 0) return [];
  // dayOfWeek: 0=CN..6=T7 -> chuyển sang offset theo chuẩn T2=0..CN=6.
  const firstOffset = (dayOfWeek(month, 0) + 6) % 7;
  const cells: (number | null)[] = Array.from({ length: firstOffset }, () => null);
  for (let day = 0; day < total; day += 1) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
};

export const shiftMonth = (month: MonthKey, delta: number): MonthKey => {
  const [year, mon] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, mon - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`;
};

export const monthLabel = (month: MonthKey): string => `${month.slice(5)}/${month.slice(0, 4)}`;

const dayNumber = (isoDate: string): number => {
  const [year, mon, day] = isoDate.split("-").map(Number);
  return Math.round(Date.UTC(year, mon - 1, day) / 86_400_000);
};

/** Ca của kíp k (1..4) ngày d: cycle[((d - anchor) + (k-1)*crewOffset) mod len] (lv_shift_patterns). */
export const shiftCodeFor = (pattern: ShiftPattern, crew: number, isoDate: string): string => {
  const length = pattern.cycle.length;
  if (!length) return "";
  const offset = dayNumber(isoDate) - dayNumber(pattern.anchor) + (crew - 1) * pattern.crewOffset;
  return pattern.cycle[((offset % length) + length) % length] ?? "";
};

/**
 * Dòng điền sẵn khi mở bảng (docs/03 mục 1.1):
 * HC: T2–T6 = NM, T7/CN trống, lễ = H. Trực ca: theo lịch ca kíp; ngày nghỉ ca trùng lễ = O/H.
 */
export const defaultLeaveRow = (
  person: Pick<LeavePerson, "workMode" | "crew">,
  month: MonthKey,
  holidays: ReadonlySet<string>,
  pattern: ShiftPattern | null
): string[] => {
  const total = daysInMonth(month);
  const cells: string[] = [];
  const onShift = person.workMode === "shift" && person.crew !== null && pattern !== null;
  for (let day = 0; day < total; day += 1) {
    const iso = dayKey(month, day);
    const holiday = holidays.has(iso);
    if (onShift) {
      const shift = shiftCodeFor(pattern, person.crew as number, iso);
      cells.push(holiday && !shift ? "O/H" : shift);
    } else {
      cells.push(holiday ? "H" : isWeekend(month, day) ? "" : "NM");
    }
  }
  return cells;
};

/** Định dạng dd/mm/yyyy HH:mm theo giờ Việt Nam. */
export const formatVnDateTime = (iso: string | null | undefined): string => {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(date);
  const get = (type: string): string => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}`;
};

/**
 * Ngày mở bảng tháng sau (TẠM docs/11 #12). Bản gốc nằm ở core_settings 'leave.deadlines'.open;
 * giao diện chỉ dùng số này để chọn tháng mặc định, đổi ở đây nếu đổi cấu hình.
 */
export const LEAVE_OPEN_DAY_DEFAULT = 20;

/** Tháng mặc định khi mở màn nghỉ phép: từ ngày mở bảng trở đi là tháng sau. */
export const defaultPlanMonth = (today: string, openDay: number = LEAVE_OPEN_DAY_DEFAULT): MonthKey => {
  const month = dateToMonth(today);
  return Number(today.slice(8, 10)) >= openDay ? shiftMonth(month, 1) : month;
};
