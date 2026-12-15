import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  annexFileName,
  annexNote,
  annexTitle,
  annexToTrinhLine,
  buildAnnexHtml,
  buildAnnexTsv,
  formatAnnexNumber
} from "@/lib/xuong/leave/annex";
import { buildMonthCalendarWeeks, defaultLeaveRow, daysInMonth, shiftCodeFor } from "@/lib/xuong/leave/calendar";
import { leaveRowIssues } from "@/lib/xuong/leave/checks";
import {
  DEFAULT_LEAVE_CODES,
  isValidLeaveCell,
  leaveBaseCode,
  matchLeaveCodes,
  normalizeCompound,
  parseLeaveInput
} from "@/lib/xuong/leave/codes";
import { computeLeaveBalance, leaveQuotaUsed, leaveRowSums } from "@/lib/xuong/leave/sums";
import type { LeaveBalanceInput, LeavePerson } from "@/lib/xuong/leave/types";

const codes = DEFAULT_LEAVE_CODES;

/** Đọc dữ liệu tờ trình thật 12/2026 từ docs/cong-quan-ly-xuong/supabase/test/test_data_12-2026.sql. */
const loadTestData = (): Map<string, { unit: string; cells: string[]; note: string; balance: LeaveBalanceInput }> => {
  const sql = readFileSync(
    fileURLToPath(new URL("../docs/cong-quan-ly-xuong/supabase/test/test_data_12-2026.sql", import.meta.url)),
    "utf8"
  );
  const out = new Map<string, { unit: string; cells: string[]; note: string; balance: LeaveBalanceInput }>();
  const rowRe =
    /insert into lv_plan_rows \(plan_id,employee_id,cells,note,confirmed_at\) select id,'(\d{6})',array\[([^\]]*)\],'((?:[^']|'')*)',now\(\) from lv_plans where org_unit_id='(\w+)'/g;
  for (const match of sql.matchAll(rowRe)) {
    const cells = match[2].split(",").map((item) => item.trim().replace(/^'|'$/g, ""));
    out.set(match[1], {
      unit: match[4],
      cells,
      note: match[3].replace(/''/g, "'"),
      balance: { year: 0, phepDuocNghi: 0, startMonth: "", tonPhepDau: 0, tonGioNbDau: 0 }
    });
  }
  const balRe =
    /insert into lv_balances \(employee_id,year,entitled_days,start_month,opening_days,opening_comp_hours\) values \('(\d{6})',(\d+),([\d.]+),'([\d-]+)',([\d.]+),([\d.]+)\)/g;
  for (const match of sql.matchAll(balRe)) {
    const row = out.get(match[1]);
    if (!row) continue;
    row.balance = {
      year: Number(match[2]),
      phepDuocNghi: Number(match[3]),
      startMonth: match[4],
      tonPhepDau: Number(match[5]),
      tonGioNbDau: Number(match[6])
    };
  }
  return out;
};

type Expected = Record<
  string,
  {
    sums: Record<string, number>;
    balance: Record<
      "entitled_days" | "prev_days_left" | "prev_comp_hours_left" | "planned_days" | "planned_comp_hours" | "used_days" | "days_left" | "comp_hours_left",
      number
    >;
  }
>;
const expected = JSON.parse(
  readFileSync(fileURLToPath(new URL("./fixtures/xuong-nghi-phep-12-2026-ky-vong.json", import.meta.url)), "utf8")
) as Expected;

describe("mã ô và mã ghép (docs/03 mục 1.2)", () => {
  it("mã gốc giống lv_base_code", () => {
    expect(leaveBaseCode("P N.472")).toBe("P");
    expect(leaveBaseCode("Đ.100")).toBe("Đ");
    expect(leaveBaseCode("NBN Đ.97")).toBe("NBN");
    expect(leaveBaseCode("NM")).toBe("NM");
    expect(leaveBaseCode("")).toBeNull();
  });

  it("gõ không dấu và mã ghép được chuẩn hóa", () => {
    expect(parseLeaveInput("d", codes)).toBe("Đ");
    expect(parseLeaveInput("db", codes)).toBe("ĐB");
    expect(parseLeaveInput("oh", codes)).toBe("O/H");
    expect(parseLeaveInput("O/H", codes)).toBe("O/H");
    expect(parseLeaveInput("Đb", codes)).toBe("ĐB");
    expect(parseLeaveInput("n.472", codes)).toBe("N.472");
    expect(parseLeaveInput("p  d . 100", codes)).toBe("P Đ.100");
    expect(parseLeaveInput("nbn n.97", codes)).toBe("NBN N.97");
    expect(parseLeaveInput("  ", codes)).toBe("");
    expect(parseLeaveInput("XYZ", codes)).toBeNull();
    expect(normalizeCompound("NM")).toBeNull();
  });

  it("gợi ý khi gõ: khớp đúng lên đầu", () => {
    expect(matchLeaveCodes("N", codes)[0].code).toBe("N");
    expect(matchLeaveCodes("NB", codes).map((code) => code.code)).toEqual(["NBL", "NBN", "NBNB"]);
    expect(matchLeaveCodes("D", codes)[0].code).toBe("Đ");
  });

  it("ô hợp lệ: trống, mã danh mục, mã ghép", () => {
    expect(isValidLeaveCell("", codes)).toBe(true);
    expect(isValidLeaveCell("P Đ.100", codes)).toBe(true);
    expect(isValidLeaveCell("XYZ", codes)).toBe(false);
  });
});

describe("cột tổng khớp tờ trình 12/2026 (checks.sql)", () => {
  const data = loadTestData();

  it("đọc đủ 24 người của TBCH, TBHTĐK", () => {
    expect(data.size).toBe(24);
    expect(Object.keys(expected)).toHaveLength(24);
  });

  it("Hữu Văn Cưng: HC 14 + ca ngày 5 + phép 6 = 25", () => {
    const sums = leaveRowSums(data.get("001038")!.cells, codes);
    expect([sums.HC, sums.CN, sums.P, sums.TOT]).toEqual([14, 5, 6, 25]);
  });

  it("Võ Quang Minh: HC 22 + ĐT 2 + phép 1 = 25", () => {
    const sums = leaveRowSums(data.get("000125")!.cells, codes);
    expect([sums.HC, sums["TĐT"], sums.P, sums.TOT]).toEqual([22, 2, 1, 25]);
  });

  it("mọi người: cột tổng = lv_sums của Postgres", () => {
    for (const [id, row] of data) {
      const sums = leaveRowSums(row.cells, codes);
      const nonZero = Object.fromEntries(Object.entries(sums).filter(([, value]) => value !== 0));
      const sqlSums = { ...expected[id].sums };
      if (!("TOT" in nonZero)) nonZero.TOT = 0;
      expect(nonZero, id).toEqual(sqlSums);
    }
  });

  it("mã ghép đếm theo mã gốc: P Đ.100 tính 1 ngày phép", () => {
    const cells = [...data.get("000469")!.cells];
    cells[4] = "P Đ.100";
    expect(leaveRowSums(cells, codes).P).toBe(1);
    expect(leaveQuotaUsed(["NBN N.97", "NBNB", "P"], codes, "hour")).toBe(16);
  });
});

describe("quỹ phép khớp lv_balance_at (docs/03 mục 2)", () => {
  const data = loadTestData();

  it("mọi người: 8 số của bảng thông tin phép = Postgres", () => {
    for (const [id, row] of data) {
      const balance = computeLeaveBalance({
        month: "2026-12",
        balance: row.balance,
        history: [],
        adjustments: [],
        currentCells: row.cells,
        codes
      });
      const sql = expected[id].balance;
      expect(balance, id).toEqual({
        phepDuocNghi: sql.entitled_days,
        phepConTruoc: sql.prev_days_left,
        gioNbConTruoc: sql.prev_comp_hours_left,
        phepDk: sql.planned_days,
        gioNbDk: sql.planned_comp_hours,
        phepDaNghi: sql.used_days,
        phepCon: sql.days_left,
        gioNbCon: sql.comp_hours_left
      });
    }
  });

  it("Lý Ngọc Lĩnh: còn 19, đã nghỉ 14,5, giờ NB 12, đăng ký 3", () => {
    const row = data.get("000126")!;
    const balance = computeLeaveBalance({ month: "2026-12", balance: row.balance, history: [], adjustments: [], currentCells: row.cells, codes });
    expect(balance).toMatchObject({ phepCon: 19, phepDaNghi: 14.5, gioNbCon: 12, phepDk: 3 });
  });

  it("phát hiện sai tờ trình HTĐK: Kiên đúng 19 (ghi 20), Quỳnh đúng 16 (ghi 19)", () => {
    const kien = data.get("001207")!;
    const quynh = data.get("001298")!;
    const k = computeLeaveBalance({ month: "2026-12", balance: kien.balance, history: [], adjustments: [], currentCells: kien.cells, codes });
    const q = computeLeaveBalance({ month: "2026-12", balance: quynh.balance, history: [], adjustments: [], currentCells: quynh.cells, codes });
    expect(k?.phepDaNghi).toBe(19);
    expect(k?.phepCon).toBe(1.5);
    expect(q?.phepDaNghi).toBe(16);
  });

  it("chỉ trừ bảng ĐÃ DUYỆT các tháng trước, cộng điều chỉnh, không tính tháng trước start_month", () => {
    const balance: LeaveBalanceInput = { year: 2027, phepDuocNghi: 14, startMonth: "2027-02-01", tonPhepDau: 10, tonGioNbDau: 24 };
    const p3 = Array(28).fill("NM");
    p3[1] = "P";
    p3[2] = "P";
    p3[3] = "NBN";
    const result = computeLeaveBalance({
      month: "2027-04",
      balance,
      history: [
        { month: "2027-01-01", status: "approved", cells: ["P", "P"] },
        { month: "2027-02-01", status: "approved", cells: p3 },
        { month: "2027-03-01", status: "pending", cells: ["P"] }
      ],
      adjustments: [
        { month: "2027-03-01", kind: "comp_hours", delta: 8 },
        { month: "2027-04-01", kind: "leave_days", delta: 5 }
      ],
      currentCells: ["P", "NBNB", ""],
      codes
    });
    expect(result).toEqual({
      phepDuocNghi: 14,
      phepConTruoc: 8,
      gioNbConTruoc: 24,
      phepDk: 1,
      gioNbDk: 8,
      phepDaNghi: 7,
      phepCon: 7,
      gioNbCon: 16
    });
  });

  it("chưa có quỹ phép năm của tháng → null", () => {
    const balance: LeaveBalanceInput = { year: 2026, phepDuocNghi: 14, startMonth: "2026-12-01", tonPhepDau: 1, tonGioNbDau: 0 };
    expect(computeLeaveBalance({ month: "2027-01", balance, history: [], adjustments: [], currentCells: [], codes })).toBeNull();
  });
});

describe("điền sẵn khi mở bảng (docs/03 mục 1.1)", () => {
  const holidays = new Set(["2027-02-04", "2027-02-05", "2027-02-06", "2027-02-07", "2027-02-08", "2027-02-09", "2027-02-10"]);
  const pattern = { cycle: ["N", "N", "Đ", "Đ", "", "", "", ""], anchor: "2027-01-01", crewOffset: 2 };

  it("HC: T2–T6 NM, T7/CN trống, lễ H", () => {
    const row = defaultLeaveRow({ workMode: "office", crew: null }, "2027-02", holidays, pattern);
    expect(row).toHaveLength(28);
    expect(row[0]).toBe("NM"); // T2 01/02/2027
    expect(row[3]).toBe("H"); // 04/02 lễ
    expect(row[5]).toBe("H"); // T7 06/02 lễ
    expect(row[12]).toBe(""); // T7 13/02
    expect(row[13]).toBe(""); // CN 14/02
  });

  it("Trực ca: theo kíp, lệch 2 ngày mỗi kíp; ngày nghỉ ca trùng lễ = O/H", () => {
    expect(shiftCodeFor(pattern, 1, "2027-01-01")).toBe("N");
    expect(shiftCodeFor(pattern, 1, "2027-01-03")).toBe("Đ");
    expect(shiftCodeFor(pattern, 2, "2027-01-01")).toBe("Đ");
    expect(shiftCodeFor(pattern, 1, "2026-12-31")).toBe("");
    const row = defaultLeaveRow({ workMode: "shift", crew: 1 }, "2027-02", holidays, pattern);
    // 01/02/2027 cách mốc 31 ngày → vị trí 7 (nghỉ); 04/02 → vị trí 2 (Đ, giữ ca); 05/02 → vị trí 3 (Đ); 06/02 → nghỉ trùng lễ
    expect(row.slice(0, 7)).toEqual(["", "N", "N", "Đ", "Đ", "O/H", "O/H"]);
  });

  it("số ngày tháng", () => {
    expect([daysInMonth("2027-02"), daysInMonth("2028-02"), daysInMonth("2026-12")]).toEqual([28, 29, 31]);
  });
});

describe("kiểm tra tự động (docs/03 mục 3)", () => {
  const person: LeavePerson = { id: "000331", fullName: "Nguyễn Ngọc Sơn", title: "Kỹ thuật viên", workMode: "office", crew: null };
  const base = { phepDuocNghi: 12, phepConTruoc: 2, gioNbConTruoc: 8 };
  const full = defaultLeaveRow({ workMode: "office", crew: null }, "2027-03", new Set(), null);

  it("phép vượt còn lại → lỗi chặn duyệt, chỉ tới ô phép đầu tiên", () => {
    const cells = [...full];
    cells[1] = "P";
    cells[2] = "P";
    cells[3] = "P";
    const issues = leaveRowIssues({ person, month: "2027-03", cells, note: "Về quê", balanceBase: base, holidays: new Set(), codes });
    expect(issues).toEqual([
      { level: "error", employeeId: "000331", day: 1, message: "Nguyễn Ngọc Sơn: đăng ký 3 ngày phép, chỉ còn 2" }
    ]);
  });

  it("giờ nghỉ bù vượt → lỗi; thiếu lý do khi có P/ĐB → nhắc; HC để trống ngày làm việc → nhắc", () => {
    const cells = [...full];
    cells[0] = "NBN";
    cells[1] = "NBNB";
    cells[2] = "ĐB";
    cells[3] = "";
    const issues = leaveRowIssues({ person, month: "2027-03", cells, note: " ", balanceBase: base, holidays: new Set(), codes });
    expect(issues.map((issue) => [issue.level, issue.day])).toEqual([
      ["error", 0],
      ["warn", "note"],
      ["warn", 3]
    ]);
    expect(issues[0].message).toContain("nghỉ bù 16 giờ, chỉ còn 8 giờ");
  });

  it("chưa có quỹ phép mà đăng ký phép → nhắc, không chặn", () => {
    const cells = [...full];
    cells[5] = "P Đ.100";
    const issues = leaveRowIssues({ person, month: "2027-03", cells, note: "x", balanceBase: null, holidays: new Set(), codes });
    expect(issues).toHaveLength(1);
    expect(issues[0].level).toBe("warn");
  });

  it("trực ca không bị nhắc ô trống", () => {
    const shift: LeavePerson = { ...person, workMode: "shift", crew: 2 };
    const issues = leaveRowIssues({ person: shift, month: "2027-03", cells: Array(31).fill(""), note: "", balanceBase: base, holidays: new Set(), codes });
    expect(issues).toEqual([]);
  });
});

describe("phụ lục tờ trình (docs/04)", () => {
  const data = loadTestData();
  const people: Record<string, LeavePerson> = {
    "000126": { id: "000126", fullName: "Lý Ngọc Lĩnh", title: "Đội trưởng", workMode: "office", crew: null },
    "001422": { id: "001422", fullName: "Trương Đức Anh", title: "Kỹ thuật viên", workMode: "office", crew: null }
  };
  const rows = Object.values(people).map((person) => {
    const row = data.get(person.id)!;
    return {
      person,
      cells: row.cells,
      note: row.note,
      balance: computeLeaveBalance({ month: "2026-12", balance: row.balance, history: [], adjustments: [], currentCells: row.cells, codes })
    };
  });

  it("tiêu đề, số tờ trình, tên file", () => {
    expect(annexTitle("tbch", "2026-12")).toBe(
      "PHỤ LỤC: BẢNG KẾ HOẠCH LÀM VIỆC/NGHỈ PHÉP/NGHỈ BÙ VÀ TRỰC CA TĂNG CƯỜNG THÁNG 12/2026"
    );
    expect(annexTitle("tructa", "2027-02")).toBe("PHỤ LỤC: BẢNG KẾ HOẠCH LÀM VIỆC/NGHỈ PHÉP/NGHỈ BÙ VÀ TRỰC CA THÁNG 02/2027");
    expect(annexToTrinhLine("12/TTr-TBCH", "TBCH")).toBe("(Đính kèm tờ trình số 12/TTr-TBCH)");
    expect(annexToTrinhLine("", "TBHTĐK")).toBe("(Đính kèm tờ trình số ……/TTr-TBHTĐK)");
    expect(annexFileName("TBCH", "2026-12")).toBe("Phụ lục kế hoạch làm việc TBCH 12-2026.pdf");
    expect(formatAnnexNumber(22)).toBe("22.0");
    expect(formatAnnexNumber(0.5)).toBe("0.5");
  });

  it("HTML: đủ 14 cột tổng, KTV viết tắt, số phép 1 chữ số thập phân, ghi chú giữ xuống dòng", () => {
    const html = buildAnnexHtml({
      unitId: "tbch",
      unitShortName: "TBCH",
      month: "2026-12",
      toTrinhNo: "12/TTr-TBCH",
      draft: false,
      holidays: new Set(),
      codes,
      rows
    });
    expect(html).toContain("<title>Phụ lục kế hoạch làm việc TBCH 12-2026</title>");
    expect(html).toContain("@page{size:A4 landscape;margin:7mm 6mm}");
    expect(html).not.toContain("BẢN NHÁP");
    expect((html.match(/<th rowspan="3" class="v">/g) ?? []).length).toBe(15);
    expect(html).toContain('<td class="l">KTV</td>');
    expect(html).toContain('<td class="g1 nb">33.5</td><td class="g1 nb">22.0</td><td class="g1 nr">12.0</td>');
    expect(html).toContain("- Lý do: Bận việc gia đình\n- Nơi nghỉ phép: Xã Quách Phẩm, Tỉnh Cà Mau");
    expect(html).toContain("- Không có kế hoạch nghỉ phép");
    expect(html).toContain('<td class="c a-b">P</td>');
    expect(html).toContain("Tích lũy số ngày phép/ giờ nghỉ bù còn lại tính đến hết tháng 11");
  });

  it("bản nháp khi chưa duyệt; tháng 1 ghi hết tháng 12", () => {
    const html = buildAnnexHtml({ unitId: "nvx", unitShortName: "XĐK", month: "2027-01", toTrinhNo: null, draft: true, holidays: new Set(), codes, rows: [] });
    expect(html).toContain("BẢN NHÁP · CHƯA DUYỆT");
    expect(html).toContain("còn lại tính đến hết tháng 12");
  });

  it("ghi chú trống: có nghỉ → để trống; không nghỉ → '- Không có kế hoạch nghỉ phép'", () => {
    expect(annexNote({ ...rows[0], note: "" })).toBe("");
    expect(annexNote({ ...rows[1], note: "" })).toBe("- Không có kế hoạch nghỉ phép");
  });

  it("TSV dán Excel: cột bảng chính + ghi chú một dòng", () => {
    const tsv = buildAnnexTsv({ month: "2026-12", codes, rows });
    const lines = tsv.split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[0].split("\t")).toHaveLength(5 + 31 + 14 + 1);
    expect(lines[1]).toContain("- Lý do: Bận việc gia đình; - Nơi nghỉ phép");
    expect(lines[1].split("\t").slice(-15, -1).join(",")).toBe("20,0,0,0,0,0,3,0,0,0,0,0,0,23");
  });

  it("buildMonthCalendarWeeks dựng ma trận 7 cột T2->CN khớp mọi tháng", () => {
    // 12/2026: ngày 1 là Thứ 3 (index 1 trong tuần T2..CN), 31 ngày -> tuần cuối kết thúc T5 (index 3)
    const dec2026 = buildMonthCalendarWeeks("2026-12");
    expect(dec2026.every((w) => w.length === 7)).toBe(true);
    expect(dec2026[0]).toEqual([null, 0, 1, 2, 3, 4, 5]);
    const flatDec = dec2026.flat().filter((d): d is number => d !== null);
    expect(flatDec).toHaveLength(31);
    expect(flatDec[0]).toBe(0);
    expect(flatDec[30]).toBe(30);

    // 02/2028 (năm nhuận): ngày 1 là Thứ 3, 29 ngày
    const feb2028 = buildMonthCalendarWeeks("2028-02");
    expect(feb2028.every((w) => w.length === 7)).toBe(true);
    expect(feb2028.flat().filter((d) => d !== null)).toHaveLength(29);

    // 11/2026: ngày 1 là Chủ nhật -> 6 ô trống T2..T7 ở đầu
    const nov2026 = buildMonthCalendarWeeks("2026-11");
    expect(nov2026[0]).toEqual([null, null, null, null, null, null, 0]);
    expect(nov2026.flat().filter((d) => d !== null)).toHaveLength(30);
  });
});
