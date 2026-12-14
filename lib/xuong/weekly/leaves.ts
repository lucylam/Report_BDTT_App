/**
 * Tự động kéo danh sách nhân sự nghỉ phép tuần tới từ module Kế hoạch nghỉ phép (lv_*)
 * để hiển thị ngay trong Mục 9 (Kế hoạch tuần tới) của Báo cáo tuần — không phải gõ tay lại.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { WeeklyLeaveSummaryItem } from "@/lib/xuong/weekly/types";
import { addDays, shiftWeek, weekMonday, type IsoWeek } from "@/lib/xuong/weekly/week";

/** Tách mã gốc (vd "P N.472" → "P") giống lv_base_code. */
const baseLeaveCode = (cell: string): string => {
  const first = cell.trim().split(/\s+/)[0] ?? "";
  return first.split(".")[0]?.toUpperCase() ?? "";
};

const fmtShortDay = (ymd: string): string => `${Number(ymd.slice(8, 10))}/${Number(ymd.slice(5, 7))}`;

/**
 * Đọc kế hoạch nghỉ phép của `unitId` cho 7 ngày (T2–CN) của tuần kế tiếp (`isoWeek + 1`).
 * Nếu chưa có bảng lv_* hoặc chưa lập kế hoạch tháng → trả mảng rỗng, không báo lỗi.
 */
export const loadNextWeekLeaves = async (
  supabase: SupabaseClient,
  unitId: string,
  isoWeek: IsoWeek
): Promise<WeeklyLeaveSummaryItem[]> => {
  const nextWeek = shiftWeek(isoWeek, 1);
  const monday = weekMonday(nextWeek);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const months = [...new Set(days.map((d) => `${d.slice(0, 7)}-01`))];

  const [codesRes, plansRes] = await Promise.all([
    supabase.from("lv_codes").select("code, away").eq("away", true),
    supabase.from("lv_plans").select("id, month").eq("org_unit_id", unitId).in("month", months)
  ]);
  if (codesRes.error || plansRes.error) return [];

  const awayCodes = new Set(((codesRes.data ?? []) as { code: string }[]).map((c) => c.code.toUpperCase()));
  const plans = (plansRes.data ?? []) as { id: string; month: string }[];
  if (!awayCodes.size || !plans.length) return [];

  const planMonthById = new Map(plans.map((p) => [p.id, p.month.slice(0, 7)]));
  const rowsRes = await supabase
    .from("lv_plan_rows")
    .select("plan_id, employee_id, cells")
    .in(
      "plan_id",
      plans.map((p) => p.id)
    );
  if (rowsRes.error) return [];

  const rows = (rowsRes.data ?? []) as { plan_id: string; employee_id: string; cells: string[] | null }[];
  const empIds = [...new Set(rows.map((r) => r.employee_id))];
  if (!empIds.length) return [];

  const empRes = await supabase.from("core_employees").select("id, full_name").in("id", empIds);
  const nameById = new Map(((empRes.data ?? []) as { id: string; full_name: string }[]).map((e) => [e.id, e.full_name]));

  const entries = new Map<string, { day: string; code: string }[]>();
  for (const row of rows) {
    const ym = planMonthById.get(row.plan_id);
    if (!ym || !Array.isArray(row.cells)) continue;
    for (const ymd of days) {
      if (ymd.slice(0, 7) !== ym) continue;
      const dayNum = Number(ymd.slice(8, 10));
      const raw = row.cells[dayNum - 1] ?? "";
      const code = baseLeaveCode(raw);
      if (code && awayCodes.has(code)) {
        const list = entries.get(row.employee_id) ?? [];
        list.push({ day: ymd, code });
        entries.set(row.employee_id, list);
      }
    }
  }

  return [...entries.entries()]
    .map(([employeeId, list]) => {
      const sorted = list.sort((a, b) => a.day.localeCompare(b.day));
      const fullName = nameById.get(employeeId) ?? employeeId;
      const labelDays = sorted.map((x) => `${fmtShortDay(x.day)} (${x.code})`);
      return {
        employeeId,
        fullName,
        days: sorted.map((x) => x.day),
        summary: `${fullName}: ${labelDays.join(", ")}`
      };
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName, "vi"));
};
