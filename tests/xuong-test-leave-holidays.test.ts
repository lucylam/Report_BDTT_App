import { describe, expect, it } from "vitest";
import { buildLocalSeedLeavePlan, handleTestLeaveRequest, testHolidaysForMonth } from "@/lib/xuong/testLeaveStore";
import { officialVnHolidaysForYear } from "@/lib/xuong/leave/vnHolidays";
import { getTestPersona, SEED_PERSONNEL_ROWS } from "@/lib/xuong/testPersonas";

describe("Chế độ Test: bảng Kế hoạch làm việc điền sẵn ngày lễ", () => {
  it("mở 5 phụ lục tháng 12 theo vai Quản đốc, có dòng trực tăng cường và đủ 31 ngày", async () => {
    const actor = getTestPersona("qd").actor;
    const units = { nvx: 5, tbch: 14, tbhtdk: 10, tbdl: 12, tructa: 15 };
    const ids = new Set<string>();
    for (const [unit, size] of Object.entries(units)) {
      const url = new URL("https://example.test/api/xuong/nghi-phep/bang?thang=2026-12&donVi=" + unit);
      const response = await handleTestLeaveRequest(url, "GET", undefined, actor);
      const result = await response!.json() as import("@/lib/xuong/leave/view").LeavePlanResponse;
      expect(result.rows).toHaveLength(size);
      for (const row of result.rows) {
        ids.add(row.person.id);
        expect(row.cells).toHaveLength(31);
      }
      if (unit === "tructa") {
        const cells = result.rows.flatMap(row => row.cells);
        for (const [code, count] of Object.entries({ N: 118, Đ: 93, NBN: 9, P: 2 })) {
          expect(cells.filter(cell => cell === code)).toHaveLength(count);
        }
        expect(result.rows.find(r => r.person.id === "001038")?.cells.filter(Boolean)).toEqual(Array(5).fill("N"));
      }
    }
    expect(ids.size).toBe(55);
  });

  it("tháng 01/2027 có Tết Dương lịch 01/01", () => {
    expect(testHolidaysForMonth("2027-01").map((h) => h.day)).toEqual(["2027-01-01"]);
    expect(testHolidaysForMonth("2027-02").map((h) => h.day)).toEqual([
      "2027-02-04", "2027-02-05", "2027-02-06", "2027-02-07", "2027-02-08", "2027-02-09", "2027-02-10"
    ]);
  });

  it("2027 theo lịch chính thức: Giỗ Tổ, 30/4–3/5, 27/7, Quốc khánh, 24/11", () => {
    const days = officialVnHolidaysForYear(2027).map((h) => h.day).filter((d) => d >= "2027-03-01");
    expect(days).toEqual([
      "2027-04-16", "2027-04-30", "2027-05-01", "2027-05-03", "2027-07-27", "2027-09-02", "2027-09-03", "2027-11-24"
    ]);
    expect(officialVnHolidaysForYear(2026).map((h) => h.day)).not.toContain("2026-11-24");
  });

  it("ô 01/01/2027 là H (không phải NM) và tiêu đề cột có ngày lễ", () => {
    const unit = SEED_PERSONNEL_ROWS.units.find((u) =>
      SEED_PERSONNEL_ROWS.employees.some(
        (e) => e.work_mode !== "shift" && SEED_PERSONNEL_ROWS.assignments.some((a) => a.org_unit_id === u.id && a.employee_id === e.id)
      )
    );
    expect(unit).toBeDefined();
    const actor = getTestPersona("qd").actor;
    const plan = buildLocalSeedLeavePlan(unit!.id, "2027-01", actor, "2026-12-17");
    expect(plan.holidays.map((h) => h.day)).toContain("2027-01-01");
    const officeRow = plan.rows.find((r) => r.person.workMode !== "shift");
    expect(officeRow?.cells[0]).toBe("H");
    expect(officeRow?.defaults[0]).toBe("H");
    expect(officeRow?.cells[3]).toBe("NM"); // 04/01/2027 thứ Hai
  });
});
