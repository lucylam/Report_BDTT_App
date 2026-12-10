import { describe, expect, it } from "vitest";
import { getActiveNavKey, getXuongNavigation, getXuongPortalRedirect, type XuongPortalLink } from "@/lib/xuong/navigation";
import type { XuongActor } from "@/lib/xuong/types";

const qd: XuongActor = {
  employeeId: "000101",
  profileId: "p1",
  fullName: "Quản đốc",
  title: "Quản đốc",
  workMode: "office",
  unitId: "XDK",
  unitName: "Xưởng Điều khiển",
  roles: [{ role: "manager", scopeUnitId: null, validFrom: "2026-01-01", validTo: null }]
};

describe("getActiveNavKey", () => {
  const groups = getXuongNavigation(qd, [
    { key: "bdtt", label: "Bảo dưỡng tổng thể", shortLabel: "BDTT", icon: "workorder", href: "/admin" }
  ]);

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

describe("BDTT, AM là module của Cổng Xưởng", () => {
  const modules: XuongPortalLink[] = [
    { key: "bdtt", label: "Bảo dưỡng tổng thể", shortLabel: "BDTT", icon: "workorder", href: "/worker" },
    { key: "am", label: "Công tác AM", shortLabel: "AM", icon: "calendar", href: "/am" },
    { key: "xuong", label: "Cổng quản lý Xưởng", shortLabel: "Xưởng", icon: "dashboard", href: "/xuong" }
  ];

  it("menu Nhiệm vụ lớn có BDTT, AM theo quyền, không lặp lại chính Cổng Xưởng", () => {
    const group = getXuongNavigation(qd, modules).find((item) => item.label === "Nhiệm vụ lớn");
    expect(group?.items.map((item) => [item.key, item.href])).toEqual([
      ["module-bdtt", "/worker"],
      ["module-am", "/am"],
      ["khmt", null]
    ]);
  });

  it("người không được cấp AM thì không thấy AM", () => {
    const keys = getXuongNavigation(qd, modules.slice(0, 1)).flatMap((g) => g.items).map((i) => i.key);
    expect(keys).toContain("module-bdtt");
    expect(keys).not.toContain("module-am");
  });

  it("trang chủ chuyển sang /xuong khi được cấp công tác Xưởng", () => {
    expect(getXuongPortalRedirect(modules, "")).toBe("/xuong");
  });

  it("không chuyển khi mở ?cong=chung hoặc không phải người Xưởng", () => {
    expect(getXuongPortalRedirect(modules, "?cong=chung")).toBeNull();
    expect(getXuongPortalRedirect(modules.slice(0, 2), "")).toBeNull();
  });
});
