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

  it("mở 4 mục: Tổng quan, Báo cáo tuần, Danh sách nhân sự, Kế hoạch nghỉ phép", () => {
    const active = groups.flatMap((g) => g.items).filter((i) => i.href !== null);
    expect(active.map((i) => [i.key, i.href])).toEqual([
      ["home", "/xuong"],
      ["weekly", "/xuong/bao-cao-tuan"],
      ["people", "/xuong/nhan-su"],
      ["leave", "/xuong/nghi-phep"]
    ]);
  });

  it("tổng quan → home", () => {
    expect(getActiveNavKey(groups, "/xuong", "")).toBe("home");
  });

  it("báo cáo tuần → weekly", () => {
    expect(getActiveNavKey(groups, "/xuong/bao-cao-tuan", "")).toBe("weekly");
  });

  it("nhân sự → Danh sách nhân sự", () => {
    expect(getActiveNavKey(groups, "/xuong/nhan-su", "")).toBe("people");
  });

  it("nghỉ phép → Kế hoạch nghỉ phép", () => {
    expect(getActiveNavKey(groups, "/xuong/nghi-phep", "")).toBe("leave");
  });

  it("trang ngoài /xuong → không mục nào", () => {
    expect(getActiveNavKey(groups, "/", "")).toBeNull();
  });
});

describe("Tạm khóa BDTT, AM trên menu Cổng Xưởng", () => {
  const modules: XuongPortalLink[] = [
    { key: "bdtt", label: "Bảo dưỡng tổng thể", shortLabel: "BDTT", icon: "workorder", href: "/worker" },
    { key: "am", label: "Công tác AM", shortLabel: "AM", icon: "calendar", href: "/am" },
    { key: "xuong", label: "Cổng quản lý Xưởng", shortLabel: "Xưởng", icon: "dashboard", href: "/xuong" }
  ];

  it("menu Nhiệm vụ lớn tạm khóa BDTT, AM và KHMT (href: null)", () => {
    const group = getXuongNavigation(qd, modules).find((item) => item.label === "Nhiệm vụ lớn");
    expect(group?.items.map((item) => [item.key, item.href])).toEqual([
      ["module-bdtt", null],
      ["module-am", null],
      ["khmt", null]
    ]);
  });

  it("trang chủ chuyển sang /xuong khi được cấp công tác Xưởng", () => {
    expect(getXuongPortalRedirect(modules, "")).toBe("/xuong");
  });

  it("không chuyển khi mở ?cong=chung hoặc không phải người Xưởng", () => {
    expect(getXuongPortalRedirect(modules, "?cong=chung")).toBeNull();
    expect(getXuongPortalRedirect(modules.slice(0, 2), "")).toBeNull();
  });
});
