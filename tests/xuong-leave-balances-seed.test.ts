import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LEAVE_BALANCES_2026 } from "@/lib/xuong/leave/balances2026";
import { testBalanceBase } from "@/lib/xuong/testLeaveStore";
import { SEED_PERSONNEL_ROWS } from "@/lib/xuong/testPersonas";

const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
const byUnit = (unitId: string) => LEAVE_BALANCES_2026.filter((row) => row.unitId === unitId);

describe("Quỹ phép 2026 thật (55 CBCNV)", () => {
  it("đủ 55 người, đúng đơn vị như danh sách nhân sự", () => {
    expect(LEAVE_BALANCES_2026).toHaveLength(55);
    const unitOf = new Map(SEED_PERSONNEL_ROWS.assignments.map((a) => [a.employee_id, a.org_unit_id]));
    for (const row of LEAVE_BALANCES_2026) expect(unitOf.get(row.employeeId)).toBe(row.unitId);
  });

  it("khớp dòng Tổng của bảng Tổ trực ca", () => {
    const rows = byUnit("tructa");
    expect(sum(rows.map((r) => r.entitledDays))).toBe(439.5);
    expect(sum(rows.map((r) => r.openingDays))).toBe(197);
    expect(sum(rows.map((r) => r.openingCompHours))).toBe(121); // chỉ NBNB, không gồm giờ off ca
  });

  it("file SQL nạp production khớp dữ liệu trong code", () => {
    const sql = readFileSync(join(process.cwd(), "docs/cong-quan-ly-xuong/supabase/seed/03_quy_phep_2026.sql"), "utf8");
    const parsed = [...sql.matchAll(/\('(\d{6})', 2026, ([\d.]+), '2026-12-01', ([\d.]+), ([\d.]+),/g)].map((m) => ({
      employeeId: m[1],
      entitledDays: Number(m[2]),
      openingDays: Number(m[3]),
      openingCompHours: Number(m[4])
    }));
    expect(parsed).toEqual(
      LEAVE_BALANCES_2026.map(({ employeeId, entitledDays, openingDays, openingCompHours }) => ({
        employeeId,
        entitledDays,
        openingDays,
        openingCompHours
      }))
    );
  });

  it("Chế độ Test: tháng 12/2026 có quỹ, tháng khác chưa có", () => {
    expect(testBalanceBase("000126", "2026-12")).toEqual({ phepDuocNghi: 33.5, phepConTruoc: 22, gioNbConTruoc: 12 });
    expect(testBalanceBase("000126", "2027-01")).toBeNull();
  });
});
