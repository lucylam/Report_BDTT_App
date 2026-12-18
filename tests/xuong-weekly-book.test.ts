import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import type { XuongActor } from "@/lib/xuong/types";
import {
  canApproveXuongWeekly,
  canComposeXuongWeekly,
  canEditWeeklyBook,
  canSendWeekly,
  canSyncWeekly,
  canReceiveWeekly,
  canViewXuongWeekly,
  xuongTransitionError
} from "@/lib/xuong/weekly/access";
import { computeTeamWeek, computeXuongWeek } from "@/lib/xuong/weekly/compute";
import { buildTeamWeeklyWorkbook, buildXuongWeeklyWorkbook } from "@/lib/xuong/weekly/export";
import {
  buildWeeklyDataFromBook,
  DEFAULT_BDDK_GROUPS,
  isTaskVisibleInWeek,
  mergeBddkGroups,
  parseQuickPasteRows,
  sumBddkGroups,
  validateBookInfo
} from "@/lib/xuong/weekly/tasks";
import type { WeeklyTaskRecord } from "@/lib/xuong/weekly/types";

const makeActor = (overrides: Partial<XuongActor>): XuongActor => ({
  employeeId: "000999",
  profileId: "p-1",
  fullName: "Nguyễn Văn A",
  title: "Kỹ thuật viên",
  workMode: "office",
  unitId: "tbdl",
  unitName: "Đội TB Đo lường",
  roles: [],
  ...overrides
});

describe("Báo cáo tuần Hướng 1 · Phân quyền Đội/Tổ/Xưởng", () => {
  const today = "2026-12-14";

  it("Tổ trưởng cùng đội được soạn Sổ sống, nhưng CHỈ Đội trưởng được Gửi Quản đốc", () => {
    const toTruong = makeActor({ employeeId: "000248", fullName: "Trần Chí Bằng", title: "Tổ trưởng", unitId: "tbdl" });
    const doiTruong = makeActor({
      employeeId: "000332",
      fullName: "Nguyễn Thanh Hải",
      title: "Đội trưởng",
      unitId: "tbdl",
      roles: [{ role: "unit_head", scopeUnitId: "tbdl", validFrom: "2026-01-01", validTo: null }]
    });
    const ktv = makeActor({ employeeId: "001068", title: "Kỹ thuật viên", unitId: "tbdl" });

    expect(canEditWeeklyBook(toTruong, "tbdl", today)).toBe(true);
    expect(canEditWeeklyBook(toTruong, "tbch", today)).toBe(false);
    expect(canSendWeekly(toTruong, "tbdl", today)).toBe(false);

    expect(canEditWeeklyBook(doiTruong, "tbdl", today)).toBe(true);
    expect(canSendWeekly(doiTruong, "tbdl", today)).toBe(true);

    expect(canEditWeeklyBook(ktv, "tbdl", today)).toBe(false);
    expect(canSendWeekly(ktv, "tbdl", today)).toBe(false);
  });

  it("Người duyệt được cấu hình chỉ được sửa và duyệt cuối dashboard cấp Xưởng", () => {
    const approverId = "TEST-APPROVER";
    const official = makeActor({ employeeId: approverId, fullName: "Người duyệt mẫu", unitId: "tbhtdk" });
    const sameName = makeActor({ employeeId: "TEST-OTHER", fullName: "Người duyệt mẫu", unitId: "tbhtdk" });
    expect(canViewXuongWeekly(official, today, approverId)).toBe(true);
    expect(canComposeXuongWeekly(official, today, approverId)).toBe(true);
    expect(canApproveXuongWeekly(official, today, approverId)).toBe(true);
    expect(canApproveXuongWeekly(official, today)).toBe(false);
    expect(canReceiveWeekly(official, today)).toBe(false);
    expect(canEditWeeklyBook(official, "tbch", today)).toBe(false);
    expect(canSyncWeekly(official, "tbch", today)).toBe(false);
    expect(canApproveXuongWeekly(sameName, today, approverId)).toBe(false);
  });

  it("Người tổng hợp và Quản đốc có đúng quyền trên Báo cáo Xưởng", () => {
    const tongHop = makeActor({
      employeeId: "001496",
      unitId: "nvx",
      roles: [{ role: "coordinator", scopeUnitId: null, validFrom: "2026-01-01", validTo: null }]
    });
    const qd = makeActor({
      employeeId: "000101",
      unitId: "nvx",
      roles: [{ role: "manager", scopeUnitId: null, validFrom: "2026-01-01", validTo: null }]
    });

    expect(canComposeXuongWeekly(tongHop, today)).toBe(true);
    expect(canApproveXuongWeekly(tongHop, today)).toBe(false);
    expect(canApproveXuongWeekly(qd, today)).toBe(true);
    expect(xuongTransitionError("chuyen_qd", "nhap")).toBeNull();
    expect(xuongTransitionError("duyet", "da_gui")).not.toBeNull();
  });
});

describe("Báo cáo tuần Hướng 1 · BDĐK theo Tổ chuyên môn & Sổ sống", () => {
  it("cộng tổng BDĐK từ 4 Tổ chuyên môn TBĐL", () => {
    const groups = mergeBddkGroups(DEFAULT_BDDK_GROUPS.tbdl, [
      { code: "BEN-TT", name: "Nhiệt độ - Độ rung", kh: 192, thTuan: 24, thThang: 78, lyDo: "", ghiChu: "" },
      { code: "MALL", name: "Mức - Áp - Lưu lượng", kh: 215, thTuan: 92, thThang: 122, lyDo: "", ghiChu: "" }
    ]);
    const sums = sumBddkGroups(groups);
    expect(groups).toHaveLength(4);
    expect(sums).toEqual({ kh: 407, th: 200, thTuan: 116 });
  });

  it("việc đang mở tự chuyển tuần sau; việc đã xong trước mốc chốt tuần trước ẩn vào Sổ lịch sử", () => {
    const base: WeeklyTaskRecord = {
      id: "t-1",
      orgUnitId: "tbdl",
      kind: "scdx",
      title: "04TT-2081",
      detail: { item_tag: "04TT-2081", content: "Kéo transmitter", result: "Đạt" },
      assigneeId: null,
      assigneeText: "Tổ PT-NPK, CNKT",
      progress: 100,
      statusText: "Đã xong",
      state: "xong",
      closed: false,
      doneAt: "2026-12-01T10:00:00Z",
      reportToXuong: false,
      repeatWeekly: false,
      lastConfirmedWeek: null,
      sortOrder: 0,
      updatedAt: "2026-12-01T10:00:00Z"
    };
    const prevSentAt = "2026-12-04T07:00:00Z";
    expect(isTaskVisibleInWeek(base, prevSentAt)).toBe(false);
    expect(isTaskVisibleInWeek({ ...base, doneAt: "2026-12-09T09:00:00Z" }, prevSentAt)).toBe(true);
    expect(isTaskVisibleInWeek({ ...base, state: "mo", progress: 50, doneAt: null }, prevSentAt)).toBe(true);
    expect(isTaskVisibleInWeek({ ...base, state: "huy" }, prevSentAt)).toBe(false);
  });

  it("dán nhanh nhiều dòng từ Excel/Zalo tự tách cột và nhận %", () => {
    const raw = [
      "04PI-5549\tHiệu chuẩn theo yêu cầu TCĐK\tDK-HC\t100%\tĐã bàn giao\tĐàm Trung Hiếu",
      "Hệ thống ACS mới\tĐào tạo Go-live\tDK-ACS\t30\tĐang theo nhà thầu\tTrần Chí Bằng"
    ].join("\n");
    const drafts = parseQuickPasteRows("corrective", raw);
    expect(drafts).toHaveLength(2);
    expect(drafts[0]).toMatchObject({
      kind: "scdx",
      progress: 100,
      state: "xong",
      assigneeText: "Đàm Trung Hiếu"
    });
    expect(drafts[1]).toMatchObject({
      progress: 30,
      state: "mo",
      assigneeText: "Trần Chí Bằng"
    });
  });

  it("kiểm lỗi tối thiểu: không chặn tên tổ/ngày chữ, chỉ chặn thiếu số BDĐK hoặc lệch tổng SCĐX", () => {
    const okIssues = validateBookInfo({
      team: "tbdl",
      week: "2026-W50",
      cutoffDate: "2026-12-10",
      pmPlanned: 407,
      pmDone: 200,
      cmTotal: 13,
      cmPassed: 12,
      cmFailed: 0,
      cmMonitoring: 1,
      comment: "",
      proposal: "",
      proposalToWorkshop: false
    });
    expect(okIssues).toHaveLength(0);

    const badIssues = validateBookInfo({
      team: "tbdl",
      week: "2026-W50",
      cutoffDate: null,
      pmPlanned: 100,
      pmDone: 120,
      cmTotal: 10,
      cmPassed: 5,
      cmFailed: 1,
      cmMonitoring: 1,
      comment: "",
      proposal: "",
      proposalToWorkshop: false
    });
    expect(badIssues.length).toBe(3);
  });

  it("dựng WeeklyData từ Sổ sống + xuất Excel Đội & Xưởng đọc ngược lại khớp số", () => {
    const groups = mergeBddkGroups(DEFAULT_BDDK_GROUPS.tbdl, [
      { code: "BEN-TT", name: "Nhiệt độ - Độ rung", kh: 192, thTuan: 24, thThang: 78, lyDo: "", ghiChu: "" },
      { code: "MALL", name: "Mức - Áp - Lưu lượng", kh: 215, thTuan: 92, thThang: 122, lyDo: "", ghiChu: "" }
    ]);
    const built = buildWeeklyDataFromBook({
      info: {
        team: "tbdl",
        week: "2026-W50",
        cutoffDate: "2026-12-10",
        pmPlanned: 407,
        pmDone: 200,
        cmTotal: 2,
        cmPassed: 1,
        cmFailed: 0,
        cmMonitoring: 1,
        comment: "Đạt tiến độ",
        proposal: "",
        proposalToWorkshop: false
      },
      bddkGroups: groups,
      year: [{ month: "2026-11", planned: 371, done: 353 }],
      tasks: [
        {
          id: "t-open",
          orgUnitId: "tbdl",
          kind: "scdx",
          title: "Hệ thống ACS",
          detail: { item_tag: "Hệ thống ACS", content: "Đào tạo Go-live", result: "Đang xử lý" },
          assigneeId: null,
          assigneeText: "Tổ Đo lường",
          progress: 30,
          statusText: "Đang đào tạo",
          state: "mo",
          closed: false,
          doneAt: null,
          reportToXuong: false,
          repeatWeekly: false,
          lastConfirmedWeek: "2026-W50",
          sortOrder: 0,
          updatedAt: "2026-12-10T08:00:00Z"
        }
      ],
      prevSentAt: null,
      nextWeekLeaves: [{ employeeId: "000334", fullName: "Phan Thanh Sang", days: ["2026-12-14"], summary: "Phan Thanh Sang: 14/12 (P)" }]
    });

    const view = computeTeamWeek({ week: "2026-W50", data: built.data, issues: built.issues, status: "draft", history: [], holidays: new Set() });
    const wbTeam = buildTeamWeeklyWorkbook("Đội TB Đo lường", "2026-W50", built.data, view, {});
    expect(wbTeam.SheetNames).toEqual(["TongQuan_BDDK", "ChiTiet_CongViec"]);
    const rows = XLSX.utils.sheet_to_json<(string | number)[]>(wbTeam.Sheets.TongQuan_BDDK, { header: 1 });
    expect(rows.some((r) => r.includes("BEN-TT") && r.includes(192))).toBe(true);

    const xuongView = computeXuongWeek("2026-W50", [
      { unitId: "tbdl", name: "Đội TB Đo lường", status: "pending", sentAt: "2026-12-11T06:00:00Z", lateMinutes: 0, view, data: built.data }
    ]);
    const wbXuong = buildXuongWeeklyWorkbook("2026-W50", [], xuongView, null, {});
    expect(wbXuong.SheetNames).toEqual(["BaoCao_Xuong"]);
  });
});
