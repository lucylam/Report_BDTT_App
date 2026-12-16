import { describe, expect, it } from "vitest";
import { leaveDecisionNotice } from "@/lib/xuong/leave/notify";
import { needsLeaveConfirm } from "@/lib/xuong/leave/workflow";
import { unitHeadTitle, xuongRoleLabel } from "@/lib/xuong/permissions";

describe("Kế hoạch làm việc: chức danh, xác nhận, thông báo duyệt", () => {
  it("chức danh đứng đầu đơn vị: Tổ trưởng TC cho Tổ Trực ca, Đội trưởng cho các Đội", () => {
    expect(unitHeadTitle("tructa")).toBe("Tổ trưởng TC");
    expect(unitHeadTitle("tbdl")).toBe("Đội trưởng");
    expect(unitHeadTitle(null)).toBe("Đội/Tổ trưởng");
    expect(xuongRoleLabel("unit_head", "tructa")).toBe("Tổ trưởng TC");
    expect(xuongRoleLabel("manager", null)).toBe("Quản đốc");
  });

  it("Quản đốc không cần xác nhận đã điền", () => {
    expect(needsLeaveConfirm({ title: "Quản đốc" })).toBe(false);
    expect(needsLeaveConfirm({ title: "Phó Quản đốc" })).toBe(true);
    expect(needsLeaveConfirm({ title: "Kỹ sư" })).toBe(true);
  });

  it("thông báo duyệt kèm nhận xét, trả lại kèm lý do", () => {
    const approved = leaveDecisionNotice({
      decision: "approveL2",
      unitId: "tbdl",
      unitName: "Đội TB Đo lường",
      month: "2027-01",
      actorName: "Quách Kía",
      note: "Lưu ý ngày 15 thiếu người trực"
    });
    expect(approved.title).toBe("Kế hoạch làm việc tháng 01/2027 · Đội TB Đo lường đã được duyệt");
    expect(approved.message).toContain("Nhận xét: Lưu ý ngày 15 thiếu người trực");
    expect(approved.href).toBe("/xuong/nghi-phep?thang=2027-01&donVi=tbdl");
    expect(approved.eventType).toBe("leave_plan_approved");

    const returned = leaveDecisionNotice({
      decision: "return",
      unitId: "tructa",
      unitName: "Tổ Trực ca điều khiển",
      month: "2027-01",
      actorName: "Quách Kía",
      note: "Kíp 2 trùng phép"
    });
    expect(returned.title).toContain("bị trả lại");
    expect(returned.message).toContain("Lý do: Kíp 2 trùng phép");
    expect(returned.message).toContain("Tổ trưởng TC sửa rồi gửi duyệt lại.");
  });
});
