import { describe, expect, it } from "vitest";
import { getActiveNavKey, getXuongNavigation } from "@/lib/xuong/navigation";
import type { XuongActor } from "@/lib/xuong/types";

const qd: XuongActor = {
  employeeId: "000101",
  profileId: "p1",
  fullName: "Quản đốc",
  title: "Quản đốc",
  workMode: "HC",
  unitId: "XDK",
  unitName: "Xưởng Điều khiển",
  roles: [{ role: "quan_doc", scopeUnitId: null, validFrom: "2026-01-01", validTo: null }]
};

describe("getActiveNavKey", () => {
  const groups = getXuongNavigation(qd, "/");

  it("trang chủ Xưởng chỉ tô Tổng quan, không tô link BDTT", () => {
    expect(getActiveNavKey(groups, "/xuong", "")).toBe("home");
  });

  it("nhân sự không query → Danh sách nhân sự", () => {
    expect(getActiveNavKey(groups, "/xuong/nhan-su", "")).toBe("people");
  });

  it("?xem=vai-tro → Vai trò & phạm vi", () => {
    expect(getActiveNavKey(groups, "/xuong/nhan-su", "xem=vai-tro")).toBe("access");
  });

  it("trang ngoài /xuong → không mục nào", () => {
    expect(getActiveNavKey(groups, "/", "")).toBeNull();
  });
});
