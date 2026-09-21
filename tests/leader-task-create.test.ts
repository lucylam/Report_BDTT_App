import { describe, expect, it } from "vitest";
import { createProfilesFromAccounts, createSeedAccounts } from "@/lib/accounts";
import {
  getLeaderTaskLocations,
  getLeaderTaskSpecialties,
  getMissingLeaderTaskCreateFields,
  getMissingLeaderTaskEditFields,
  inferLeaderTaskOrg,
  inferLeaderTaskSpecialty
} from "@/lib/leaderTaskCreate";

const validInput = {
  taskName: "Kiểm tra van điều khiển",
  tagname: "FV-101",
  wo: "WO-2026-001",
  donVi: "PNT",
  section: "Section A",
  startDate: "2026-08-22",
  finishDate: "2026-08-23",
  priority: 2,
  progressMode: "continuous",
  specialtyGroup: "DK-VALVE",
  assigneeUsername: "worker",
  reporterUsername: "reporter"
} as const;

describe("getMissingLeaderTaskCreateFields", () => {
  it("accepts a create-task payload with every required field", () => {
    expect(getMissingLeaderTaskCreateFields(validInput)).toEqual([]);
  });

  it("reports every blank required text field", () => {
    expect(
      getMissingLeaderTaskCreateFields({
        ...validInput,
        taskName: " ",
        tagname: "",
        wo: undefined,
        donVi: null,
        section: "\t",
        startDate: "",
        finishDate: " ",
        assigneeUsername: "",
        reporterUsername: undefined
      })
    ).toEqual([
      "Tên công việc",
      "WorkOrder",
      "Đơn vị chủ quản",
      "Section",
      "Ngày bắt đầu",
      "Ngày kết thúc",
      "Người thực hiện",
      "Người báo cáo"
    ]);
  });

  it("cho phép để trống Tagname", () => {
    expect(getMissingLeaderTaskCreateFields({ ...validInput, tagname: "" })).toEqual([]);
  });

  it("bắt buộc chọn Nhóm chuyên môn", () => {
    expect(getMissingLeaderTaskCreateFields({ ...validInput, specialtyGroup: "" }))
      .toEqual(["Nhóm chuyên môn"]);
  });

  it("rejects an invalid priority or progress mode", () => {
    expect(
      getMissingLeaderTaskCreateFields({
        ...validInput,
        priority: 4,
        progressMode: "unknown"
      })
    ).toEqual(["Mức ưu tiên", "Chế độ tiến độ"]);
  });
});

describe("getMissingLeaderTaskEditFields", () => {
  it("không yêu cầu người thực hiện và người báo cáo khi sửa dữ liệu hạng mục", () => {
    expect(getMissingLeaderTaskEditFields(validInput)).toEqual([]);
  });

  it("vẫn kiểm tra các trường nghiệp vụ bắt buộc", () => {
    expect(getMissingLeaderTaskEditFields({ ...validInput, wo: "", finishDate: "" }))
      .toEqual(["WorkOrder", "Ngày kết thúc"]);
  });
});

describe("getLeaderTaskSpecialties", () => {
  it("chỉ trả về Nhóm chuyên môn từ WO kế hoạch", () => {
    expect(getLeaderTaskSpecialties([
      { assignedTo: "1", resourceName: "A", nhom: "DK-VALVE", taskSource: "plan" },
      { assignedTo: "2", resourceName: "B", nhom: "DK-AMLL", taskSource: "plan" },
      { assignedTo: "3", resourceName: "C", nhom: "TB Chấp hành", taskSource: "ad_hoc" },
      { assignedTo: "4", resourceName: "D", nhom: " DK-VALVE ", taskSource: "plan" }
    ])).toEqual(["DK-AMLL", "DK-VALVE"]);
  });
});

describe("inferLeaderTaskOrg", () => {
  const profiles = createProfilesFromAccounts(createSeedAccounts());
  const leader = profiles.find((profile) => profile.username === "minhvq")!;
  const pn5 = profiles.find((profile) => profile.username === "minhnc")!;
  const pn2 = profiles.find((profile) => profile.username === "tulb")!;
  const otherGroup = profiles.find((profile) => profile.username === "hieunv")!;

  it("lấy Nhóm, PN và Nhóm trưởng từ người thực hiện và người báo cáo", () => {
    expect(inferLeaderTaskOrg(pn5, leader, profiles)).toEqual({
      orgGroup: "TB HT Điều khiển",
      subgroup: "PN5",
      leaderName: "Võ Quang Minh"
    });
    expect(inferLeaderTaskOrg(leader, leader, profiles)).toEqual({
      orgGroup: "TB HT Điều khiển",
      subgroup: "",
      leaderName: "Võ Quang Minh"
    });
  });

  it("không gán nhầm khi hai người thuộc Nhóm hoặc PN khác nhau", () => {
    expect(inferLeaderTaskOrg(pn5, otherGroup, profiles)).toBeNull();
    expect(inferLeaderTaskOrg(pn5, pn2, profiles)).toBeNull();
  });

  it("vẫn suy ra Nhóm và PN khi danh sách hiển thị thiếu hồ sơ Nhóm trưởng", () => {
    expect(inferLeaderTaskOrg(pn5, pn5, [pn5])).toEqual({
      orgGroup: "TB HT Điều khiển",
      subgroup: "PN5",
      leaderName: null
    });
  });
});

describe("inferLeaderTaskSpecialty", () => {
  const assignee = {
    assigneeId: "worker-1",
    assigneeResourceName: "DƯƠNG VĂN HẰNG",
    orgGroup: "TB Chấp hành"
  } as const;

  it("suy ra Nhóm chuyên môn từ WO kế hoạch của người được phân công", () => {
    expect(inferLeaderTaskSpecialty({
      ...assignee,
      tasks: [
        { assignedTo: "worker-1", resourceName: "DƯƠNG VĂN HẰNG", nhom: "DK-VALVE", taskSource: "plan" },
        { assignedTo: "worker-1", resourceName: "DƯƠNG VĂN HẰNG", nhom: "DK-VALVE", taskSource: "plan" },
        { assignedTo: "worker-1", resourceName: "DƯƠNG VĂN HẰNG", nhom: "TB Chấp hành", taskSource: "ad_hoc" }
      ]
    })).toBe("DK-VALVE");
  });

  it("chọn Nhóm chuyên môn xuất hiện nhiều nhất khi người thực hiện có nhiều nhóm", () => {
    expect(inferLeaderTaskSpecialty({
      ...assignee,
      tasks: [
        { assignedTo: "worker-1", resourceName: "DƯƠNG VĂN HẰNG", nhom: "DK-AMLL", taskSource: "plan" },
        { assignedTo: "worker-1", resourceName: "DƯƠNG VĂN HẰNG", nhom: "DK-VALVE", taskSource: "plan" },
        { assignedTo: "worker-1", resourceName: "DƯƠNG VĂN HẰNG", nhom: "DK-VALVE", taskSource: "plan" }
      ]
    })).toBe("DK-VALVE");
  });

  it("không dùng Nhóm tổ chức làm Nhóm chuyên môn khi thiếu WO kế hoạch", () => {
    expect(inferLeaderTaskSpecialty({
      ...assignee,
      tasks: [
        { assignedTo: "worker-1", resourceName: "DƯƠNG VĂN HẰNG", nhom: "TB Chấp hành", taskSource: "ad_hoc" }
      ]
    })).toBeNull();
  });
});

describe("getLeaderTaskLocations", () => {
  it("chỉ đưa vào dropdown các cặp Đơn vị và Section đang có", () => {
    expect(getLeaderTaskLocations([
      { donVi: "UREA", section: "21000" },
      { donVi: "AMONIA", section: "4400" },
      { donVi: "UREA", section: "21000" },
      { donVi: " UREA ", section: " 22000 " },
      { donVi: "UTILITY", section: "" }
    ])).toEqual([
      { unit: "AMONIA", sections: ["4400"] },
      { unit: "UREA", sections: ["21000", "22000"] }
    ]);
  });
});
