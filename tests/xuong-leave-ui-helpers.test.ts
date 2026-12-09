import { describe, expect, it } from "vitest";
import { parseBalancePaste } from "@/lib/xuong/leave/balancePaste";
import { defaultPlanMonth } from "@/lib/xuong/leave/calendar";

describe("defaultPlanMonth", () => {
  it("trước ngày mở bảng → tháng này", () => {
    expect(defaultPlanMonth("2027-01-19")).toBe("2027-01");
  });
  it("từ ngày mở bảng → tháng sau, qua năm", () => {
    expect(defaultPlanMonth("2026-12-20")).toBe("2027-01");
    expect(defaultPlanMonth("2027-02-25", 25)).toBe("2027-03");
  });
});

describe("parseBalancePaste", () => {
  it("đọc dòng Excel, dấu phẩy thập phân, tháng m/yyyy, bỏ tiêu đề", () => {
    const text = "Mã NV\tPhép\tTháng\tTồn\tGiờ\n000331\t15\t3/2027\t14,5\t16\tghi chú\n469\t12\t2027-01\t3\t0";
    const { rows, errors } = parseBalancePaste(text, 2027);
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      { employeeId: "000331", year: 2027, phepDuocNghi: 15, startMonth: "2027-03", tonPhepDau: 14.5, tonGioNbDau: 16, note: "ghi chú" },
      { employeeId: "000469", year: 2027, phepDuocNghi: 12, startMonth: "2027-01", tonPhepDau: 3, tonGioNbDau: 0, note: "" }
    ]);
  });

  it("dán lại từ mẫu có cột Họ tên → bỏ cột tên", () => {
    const { rows } = parseBalancePaste("000331\tPhan Trung Kiên\t20\t2027-01\t19\t8\t", 2027);
    expect(rows[0]).toMatchObject({ employeeId: "000331", phepDuocNghi: 20, tonPhepDau: 19, tonGioNbDau: 8 });
  });

  it("báo lỗi khi thiếu số hoặc sai năm", () => {
    const { rows, errors } = parseBalancePaste("000331\t15\t2026-12\t1\t0\n000469\t\t2027-01\t1\t0", 2027);
    expect(rows).toEqual([]);
    expect(errors).toHaveLength(2);
  });
});
