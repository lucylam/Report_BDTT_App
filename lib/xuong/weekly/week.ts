/** Tuần ISO (thứ Hai đầu tuần), ngày dạng yyyy-mm-dd, tính theo UTC để không lệch múi giờ. */

export type IsoWeek = string;

const pad = (n: number): string => String(n).padStart(2, "0");
const DAY_MS = 86_400_000;

export const isIsoWeek = (value: unknown): value is IsoWeek =>
  typeof value === "string" && /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(value) && weeksInYear(Number(value.slice(0, 4))) >= Number(value.slice(6));

const toUtc = (date: string): Date => new Date(`${date}T00:00:00Z`);
export const toYmd = (date: Date): string =>
  `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
export const addDays = (date: string, days: number): string => toYmd(new Date(toUtc(date).getTime() + days * DAY_MS));

/** Thứ trong tuần ISO: 1 = thứ Hai … 7 = Chủ nhật. */
export const isoWeekday = (date: string): number => {
  const d = toUtc(date).getUTCDay();
  return d === 0 ? 7 : d;
};

const weeksInYear = (year: number): number => {
  const dec28 = `${year}-12-28`;
  return Number(isoWeekOf(dec28).slice(6));
};

export const isoWeekOf = (date: string): IsoWeek => {
  const thursday = addDays(date, 4 - isoWeekday(date));
  const year = Number(thursday.slice(0, 4));
  const jan1 = toUtc(`${year}-01-01`).getTime();
  const week = Math.floor((toUtc(thursday).getTime() - jan1) / DAY_MS / 7) + 1;
  return `${year}-W${pad(week)}`;
};

export const weekMonday = (week: IsoWeek): string => {
  const year = Number(week.slice(0, 4));
  const n = Number(week.slice(6));
  const jan4 = `${year}-01-04`;
  return addDays(jan4, 1 - isoWeekday(jan4) + (n - 1) * 7);
};

export const weekFriday = (week: IsoWeek): string => addDays(weekMonday(week), 4);

export const shiftWeek = (week: IsoWeek, delta: number): IsoWeek => isoWeekOf(addDays(weekMonday(week), delta * 7));

/** Tháng báo cáo của tuần = tháng của thứ Sáu (mockup wmonth). */
export const weekMonth = (week: IsoWeek): string => weekFriday(week).slice(0, 7);

export const weekNumber = (week: IsoWeek): number => Number(week.slice(6));

const ddmm = (date: string): string => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
export const formatDmy = (date: string | null | undefined): string =>
  date && /^\d{4}-\d{2}-\d{2}/.test(date) ? `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}` : date ?? "";

/** "Tuần 49 (30/11–06/12/2026)" */
export const weekLabel = (week: IsoWeek): string => {
  const monday = weekMonday(week);
  const sunday = addDays(monday, 6);
  return `Tuần ${weekNumber(week)} (${ddmm(monday)}–${ddmm(sunday)}/${sunday.slice(0, 4)})`;
};

export const daysInMonthOf = (date: string): number => {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/** Hạn gửi báo cáo đội mặc định khi `core_settings.weekly.deadline` chưa có: T5 17:00 (anh Vinh chọn 14/12/2026, docs/11 #13). */
export const WEEKLY_DEADLINE_DEFAULT = { weekday: 4, time: "17:00" } as const;

/** Hạn gửi báo cáo đội của tuần (giờ VN). Trả về ISO có +07:00. */
export const weekDeadline = (
  week: IsoWeek,
  weekday: number = WEEKLY_DEADLINE_DEFAULT.weekday,
  time: string = WEEKLY_DEADLINE_DEFAULT.time
): string =>
  `${addDays(weekMonday(week), weekday - 1)}T${/^\d{2}:\d{2}$/.test(time) ? time : WEEKLY_DEADLINE_DEFAULT.time}:00+07:00`;

/** Số phút trễ (0 nếu đúng hạn). */
export const lateMinutes = (sentAt: Date, deadlineIso: string): number =>
  Math.max(0, Math.round((sentAt.getTime() - new Date(deadlineIso).getTime()) / 60_000));
