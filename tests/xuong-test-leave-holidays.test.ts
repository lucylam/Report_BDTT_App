import { describe, expect, it } from "vitest";
import { buildLocalSeedLeavePlan, testHolidaysForMonth } from "@/lib/xuong/testLeaveStore";
import { getTestPersona, SEED_PERSONNEL_ROWS } from "@/lib/xuong/testPersonas";

describe("Chế độ Test: bảng Kế hoạch làm việc điền sẵn ngày lễ", () => {
  it("tháng 01/2027 có Tết Dương lịch 01/01", () => {
    expect(testHolidaysForMonth("2027-01").map((h) => h.day)).toEqual(["2027-01-01"]);
    expect(testHolidaysForMonth("2027-02").map((h) => h.day)).toContain("2027-02-06");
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
