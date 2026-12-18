import { describe, expect, it } from "vitest";
import {
  canApproveOwnPlan,
  canXuong,
  getViewableUnitIds,
  getXuongScopeLabel,
  getXuongToday,
  hasXuongRole
} from "@/lib/xuong/permissions";
import type { XuongActor, XuongRoleAssignment } from "@/lib/xuong/types";

const TODAY = "2026-12-09";
const role = (r: XuongRoleAssignment["role"], scopeUnitId: string | null = null, validTo: string | null = null): XuongRoleAssignment =>
  ({ role: r, scopeUnitId, validFrom: "2026-01-01", validTo });
const actor = (employeeId: string, unitId: string, roles: XuongRoleAssignment[] = []): XuongActor => ({
  employeeId, profileId: `p-${employeeId}`, fullName: employeeId, title: "", workMode: "office",
  unitId, unitName: unitId, roles
});

const qd = actor("000101", "nvx", [role("manager")]);
const leadTbdl = actor("000332", "tbdl", [role("unit_head", "tbdl")]);
const ktvTbdl = actor("000329", "tbdl");
const ktvTbhtdk = actor("001207", "tbhtdk");
const tongHop = actor("001160", "tbdl", [role("coordinator")]);
const admin = actor("001496", "nvx", [role("admin")]);
const pqdExpired = actor("000200", "nvx", [role("deputy_manager", null, "2026-11-30")]);
const o = { today: TODAY };

describe("ma trận quyền docs/02 mục 4", () => {
  it("xem bảng kế hoạch: CBCNV và trưởng đơn vị chỉ đơn vị mình; tổng hợp, QĐ toàn Xưởng; admin không", () => {
    expect(canXuong(ktvTbdl, "plan.view", { ...o, unitId: "tbdl" })).toBe(true);
    expect(canXuong(ktvTbdl, "plan.view", { ...o, unitId: "tbch" })).toBe(false);
    expect(canXuong(leadTbdl, "plan.view", { ...o, unitId: "tbch" })).toBe(false);
    expect(canXuong(tongHop, "plan.view", { ...o, unitId: "tbch" })).toBe(true);
    expect(canXuong(qd, "plan.view", { ...o, unitId: "tructa" })).toBe(true);
    expect(canXuong(admin, "plan.view", { ...o, unitId: "tbch" })).toBe(false);
  });

  it("sửa ô: CBCNV chỉ dòng mình; trưởng đơn vị cả đơn vị; QĐ mọi đơn vị; tổng hợp, admin không", () => {
    expect(canXuong(ktvTbdl, "plan.editOwnRow", { ...o, ownerId: "000329" })).toBe(true);
    expect(canXuong(ktvTbdl, "plan.editOwnRow", { ...o, ownerId: "000350" })).toBe(false);
    expect(canXuong(ktvTbdl, "plan.editUnit", { ...o, unitId: "tbdl" })).toBe(false);
    expect(canXuong(leadTbdl, "plan.editUnit", { ...o, unitId: "tbdl" })).toBe(true);
    expect(canXuong(leadTbdl, "plan.editUnit", { ...o, unitId: "tbch" })).toBe(false);
    expect(canXuong(qd, "plan.editUnit", { ...o, unitId: "tbch" })).toBe(true);
    expect(canXuong(tongHop, "plan.editUnit", { ...o, unitId: "tbdl" })).toBe(false);
    expect(canXuong(admin, "plan.editUnit", { ...o, unitId: "tbdl" })).toBe(false);
  });

  it("duyệt: cấp 1 trưởng đơn vị của đơn vị mình; cấp 2 QĐ", () => {
    expect(canXuong(leadTbdl, "plan.approveL1", { ...o, unitId: "tbdl" })).toBe(true);
    expect(canXuong(leadTbdl, "plan.approveL1", { ...o, unitId: "tbhtdk" })).toBe(false);
    expect(canXuong(qd, "plan.approveL1", { ...o, unitId: "tbdl" })).toBe(false);
    expect(canXuong(qd, "plan.approveL2", { ...o, unitId: "nvx" })).toBe(true);
    expect(canXuong(leadTbdl, "plan.approveL2", { ...o, unitId: "tbdl" })).toBe(false);
  });

  it("Quản đốc tự duyệt kế hoạch của mình (chốt 08/12/2026), người khác không", () => {
    expect(canApproveOwnPlan(qd, TODAY)).toBe(true);
    expect(canApproveOwnPlan(leadTbdl, TODAY)).toBe(false);
  });

  it("tra cứu khi duyệt, đề nghị đổi", () => {
    expect(canXuong(leadTbdl, "leave.lookup", { ...o, unitId: "tbdl" })).toBe(true);
    expect(canXuong(ktvTbdl, "leave.lookup", { ...o, unitId: "tbdl" })).toBe(false);
    expect(canXuong(ktvTbdl, "plan.requestChange", { ...o, ownerId: "000329" })).toBe(true);
    expect(canXuong(leadTbdl, "plan.decideChange", { ...o, unitId: "tbdl" })).toBe(true);
    expect(canXuong(qd, "plan.decideChange", { ...o, unitId: "tbch" })).toBe(true);
  });

  it("phụ lục, quỹ phép", () => {
    expect(canXuong(tongHop, "annex.export", { ...o, unitId: "tbch" })).toBe(true);
    expect(canXuong(ktvTbdl, "annex.export", { ...o, unitId: "tbdl" })).toBe(false);
    expect(canXuong(tongHop, "balance.edit", o)).toBe(true);
    expect(canXuong(qd, "balance.edit", o)).toBe(false);
    expect(canXuong(ktvTbdl, "balance.viewOwn", { ...o, ownerId: "000329" })).toBe(true);
    expect(canXuong(ktvTbdl, "balance.viewUnit", { ...o, unitId: "tbdl" })).toBe(false);
  });

  it("công việc và báo cáo", () => {
    expect(canXuong(ktvTbdl, "task.updateAssigned", { ...o, assigneeId: "000329" })).toBe(true);
    expect(canXuong(ktvTbhtdk, "task.updateAssigned", { ...o, assigneeId: "000329" })).toBe(false);
    expect(canXuong(leadTbdl, "task.create", { ...o, unitId: "tbdl" })).toBe(true);
    expect(canXuong(leadTbdl, "weekly.send", { ...o, unitId: "tbdl" })).toBe(true);
    expect(canXuong(qd, "weekly.receive", o)).toBe(true);
    expect(canXuong(tongHop, "xuongReport.compose", o)).toBe(true);
    expect(canXuong(tongHop, "xuongReport.approve", o)).toBe(false);
    expect(canXuong(qd, "xuongReport.approve", o)).toBe(true);
  });

  it("cấu hình, tài khoản và nhật ký: chỉ admin kỹ thuật reset MK & khóa tài khoản; không có quyền duyệt nghiệp vụ", () => {
    expect(canXuong(admin, "config.edit", o)).toBe(true);
    expect(canXuong(qd, "config.edit", o)).toBe(false);
    expect(canXuong(tongHop, "config.editHolidaysQuota", o)).toBe(true);
    expect(canXuong(admin, "plan.approveL2", o)).toBe(false);
    expect(canXuong(ktvTbdl, "audit.view", { ...o, unitId: "tbdl" })).toBe(false);

    expect(canXuong(admin, "account.resetPassword", o)).toBe(true);
    expect(canXuong(qd, "account.resetPassword", o)).toBe(false);
    expect(canXuong(tongHop, "account.resetPassword", o)).toBe(false);
    expect(canXuong(leadTbdl, "account.resetPassword", o)).toBe(false);
    expect(canXuong(ktvTbdl, "account.resetPassword", o)).toBe(false);

    expect(canXuong(admin, "account.manageStatus", o)).toBe(true);
    expect(canXuong(qd, "account.manageStatus", o)).toBe(false);

    expect(canXuong(admin, "role.manage", o)).toBe(true);
    expect(canXuong(qd, "role.manage", o)).toBe(false);
    expect(canXuong(qd, "role.viewDelegations", o)).toBe(true);
    expect(canXuong(leadTbdl, "role.viewDelegations", o)).toBe(true);
    expect(canXuong(leadTbdl, "role.manage", o)).toBe(false);
  });

  it("vai trò hết hạn (ủy quyền) tự hết quyền", () => {
    expect(hasXuongRole(pqdExpired, "deputy_manager", null, TODAY)).toBe(false);
    expect(canXuong(pqdExpired, "plan.approveL2", o)).toBe(false);
    expect(canXuong(pqdExpired, "plan.approveL2", { today: "2026-11-15" })).toBe(true);
  });

  it("không đăng nhập thì không có quyền gì", () => {
    expect(canXuong(null, "personnel.view")).toBe(false);
  });
});

describe("phạm vi", () => {
  const all = ["xdk", "tbch", "tbhtdk", "tbdl", "tructa", "nvx"];
  it("đơn vị xem được", () => {
    expect(getViewableUnitIds(qd, all, TODAY)).toEqual(all);
    expect(getViewableUnitIds(ktvTbdl, all, TODAY)).toEqual(["tbdl"]);
    expect(getViewableUnitIds(actor("000103", "tructa", [role("unit_head", "tructa")]), all, TODAY)).toEqual(["tructa"]);
    expect(getViewableUnitIds(admin, all, TODAY)).toEqual(["nvx"]);
  });
  it("nhãn phạm vi", () => {
    expect(getXuongScopeLabel(qd, TODAY)).toBe("Phạm vi: Toàn Xưởng");
    expect(getXuongScopeLabel(leadTbdl, TODAY)).toBe("Phạm vi: tbdl");
    expect(getXuongScopeLabel(admin, TODAY)).toBe("Phạm vi: Cấu hình hệ thống");
    expect(getXuongScopeLabel(ktvTbdl, TODAY)).toBe("Phạm vi: Dòng của tôi");
  });
  it("ngày hôm nay theo giờ Việt Nam", () => {
    expect(getXuongToday(new Date("2026-12-08T17:30:00Z"))).toBe("2026-12-09");
    expect(getXuongToday(new Date("2026-12-08T16:59:00Z"))).toBe("2026-12-08");
  });
});
