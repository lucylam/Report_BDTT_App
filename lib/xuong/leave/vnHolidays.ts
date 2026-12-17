/**
 * Ngày nghỉ lễ chính thức trong năm của Việt Nam (Bộ luật Lao động 2019 · Điều 112, sửa đổi 2026: thêm 27/7, 24/11 từ 2027).
 * Tự động cung cấp ngày lễ cố định dương lịch cho mọi năm + lịch Tết Nguyên đán & Giỗ Tổ Hùng Vương 2025–2030,
 * gộp chung với bảng lv_holidays trên Supabase (admin vẫn tùy chỉnh / bổ sung được ở tab Danh mục & quỹ phép).
 */
import type { LeaveHolidayView } from "@/lib/xuong/leave/view";

/** Lịch Tết Nguyên đán (5 ngày chính thức), Giỗ Tổ Hùng Vương (10/3 Âm lịch) & ngày liền kề Quốc khánh 2025–2030. */
const LUNAR_AND_EXTRA_BY_YEAR: Readonly<Record<number, readonly LeaveHolidayView[]>> = {
  2025: [
    { day: "2025-01-28", name: "Tết Nguyên đán (29 Tết)" },
    { day: "2025-01-29", name: "Tết Nguyên đán (Mùng 1)" },
    { day: "2025-01-30", name: "Tết Nguyên đán (Mùng 2)" },
    { day: "2025-01-31", name: "Tết Nguyên đán (Mùng 3)" },
    { day: "2025-02-01", name: "Tết Nguyên đán (Mùng 4)" },
    { day: "2025-04-07", name: "Giỗ Tổ Hùng Vương (10/3 ÂL)" },
    { day: "2025-09-01", name: "Nghỉ lễ Quốc khánh" }
  ],
  2026: [
    { day: "2026-02-16", name: "Tết Nguyên đán Bính Ngọ (29 Tết)" },
    { day: "2026-02-17", name: "Tết Nguyên đán Bính Ngọ (Mùng 1)" },
    { day: "2026-02-18", name: "Tết Nguyên đán Bính Ngọ (Mùng 2)" },
    { day: "2026-02-19", name: "Tết Nguyên đán Bính Ngọ (Mùng 3)" },
    { day: "2026-02-20", name: "Tết Nguyên đán Bính Ngọ (Mùng 4)" },
    { day: "2026-04-26", name: "Giỗ Tổ Hùng Vương (10/3 ÂL)" },
    { day: "2026-04-27", name: "Nghỉ bù Giỗ Tổ Hùng Vương" },
    { day: "2026-09-01", name: "Nghỉ lễ Quốc khánh" }
  ],
  2027: [
    // Thông báo 11483/TB-BNV (09/10/2026): nghỉ Tết 04/02–10/02/2027, Quốc khánh 02–03/09/2027.
    { day: "2027-02-04", name: "Tết Nguyên đán Đinh Mùi (28 Tết)" },
    { day: "2027-02-05", name: "Tết Nguyên đán Đinh Mùi (29 Tết)" },
    { day: "2027-02-06", name: "Tết Nguyên đán Đinh Mùi (Mùng 1)" },
    { day: "2027-02-07", name: "Tết Nguyên đán Đinh Mùi (Mùng 2)" },
    { day: "2027-02-08", name: "Tết Nguyên đán Đinh Mùi (Mùng 3)" },
    { day: "2027-02-09", name: "Nghỉ bù Tết Nguyên đán (Mùng 4)" },
    { day: "2027-02-10", name: "Nghỉ bù Tết Nguyên đán (Mùng 5)" },
    { day: "2027-04-16", name: "Giỗ Tổ Hùng Vương (10/3 ÂL)" },
    { day: "2027-05-03", name: "Nghỉ bù Quốc tế Lao động" },
    { day: "2027-09-03", name: "Nghỉ lễ Quốc khánh" }
  ],
  2028: [
    { day: "2028-01-03", name: "Nghỉ bù Tết Dương lịch" },
    { day: "2028-01-25", name: "Tết Nguyên đán Mậu Thân (29 Tết)" },
    { day: "2028-01-26", name: "Tết Nguyên đán Mậu Thân (Mùng 1)" },
    { day: "2028-01-27", name: "Tết Nguyên đán Mậu Thân (Mùng 2)" },
    { day: "2028-01-28", name: "Tết Nguyên đán Mậu Thân (Mùng 3)" },
    { day: "2028-01-29", name: "Tết Nguyên đán Mậu Thân (Mùng 4)" },
    { day: "2028-04-04", name: "Giỗ Tổ Hùng Vương (10/3 ÂL)" },
    { day: "2028-09-01", name: "Nghỉ lễ Quốc khánh" }
  ],
  2029: [
    { day: "2029-02-12", name: "Tết Nguyên đán Kỷ Dậu (29 Tết)" },
    { day: "2029-02-13", name: "Tết Nguyên đán Kỷ Dậu (Mùng 1)" },
    { day: "2029-02-14", name: "Tết Nguyên đán Kỷ Dậu (Mùng 2)" },
    { day: "2029-02-15", name: "Tết Nguyên đán Kỷ Dậu (Mùng 3)" },
    { day: "2029-02-16", name: "Tết Nguyên đán Kỷ Dậu (Mùng 4)" },
    { day: "2029-04-23", name: "Giỗ Tổ Hùng Vương (10/3 ÂL)" },
    { day: "2029-09-03", name: "Nghỉ lễ Quốc khánh" }
  ],
  2030: [
    { day: "2030-02-02", name: "Tết Nguyên đán Canh Tuất (29 Tết)" },
    { day: "2030-02-03", name: "Tết Nguyên đán Canh Tuất (Mùng 1)" },
    { day: "2030-02-04", name: "Tết Nguyên đán Canh Tuất (Mùng 2)" },
    { day: "2030-02-05", name: "Tết Nguyên đán Canh Tuất (Mùng 3)" },
    { day: "2030-02-06", name: "Tết Nguyên đán Canh Tuất (Mùng 4)" },
    { day: "2030-04-12", name: "Giỗ Tổ Hùng Vương (10/3 ÂL)" },
    { day: "2030-09-03", name: "Nghỉ lễ Quốc khánh" }
  ]
};

/** Ngày nghỉ lễ chính thức của Việt Nam trong 1 năm dương lịch. */
export const officialVnHolidaysForYear = (year: number): LeaveHolidayView[] => {
  const fixed: LeaveHolidayView[] = [
    { day: `${year}-01-01`, name: "Tết Dương lịch" },
    { day: `${year}-04-30`, name: "Ngày Chiến thắng (30/4)" },
    { day: `${year}-05-01`, name: "Ngày Quốc tế Lao động (1/5)" },
    { day: `${year}-09-02`, name: "Ngày Quốc khánh (2/9)" },
    // Luật sửa đổi Bộ luật Lao động (Quốc hội thông qua 21/11/2026, hiệu lực 01/03/2027) bổ sung 27/7 và 24/11.
    ...(year >= 2027
      ? [
          { day: `${year}-07-27`, name: "Ngày Thương binh, Liệt sĩ (27/7)" },
          { day: `${year}-11-24`, name: "Ngày Văn hóa Việt Nam (24/11)" }
        ]
      : [])
  ];
  const extras = LUNAR_AND_EXTRA_BY_YEAR[year] ?? [];
  return [...fixed, ...extras].sort((a, b) => a.day.localeCompare(b.day));
};

/**
 * Gộp ngày lễ chính thức của Việt Nam trong khoảng [from, to] với ngày lễ trong lv_holidays.
 * Bản ghi trong lv_holidays ưu tiên tên nếu trùng ngày.
 */
export const mergeOfficialVnHolidays = (
  from: string,
  to: string,
  dbRows: readonly LeaveHolidayView[]
): LeaveHolidayView[] => {
  const yStart = Number(from.slice(0, 4));
  const yEnd = Number(to.slice(0, 4));
  const byDay = new Map<string, LeaveHolidayView>();
  if (Number.isInteger(yStart) && Number.isInteger(yEnd) && yStart <= yEnd && yEnd - yStart <= 10) {
    for (let y = yStart; y <= yEnd; y += 1) {
      for (const item of officialVnHolidaysForYear(y)) {
        if (item.day >= from && item.day <= to) byDay.set(item.day, item);
      }
    }
  }
  for (const row of dbRows) {
    if (row.day >= from && row.day <= to) byDay.set(row.day, row);
  }
  return [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day));
};
