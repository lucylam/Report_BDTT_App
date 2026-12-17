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

  it("mở các mục Xưởng kèm nhiệm vụ BDTT trực thuộc Xưởng", () => {
    const active = groups.flatMap((g) => g.items).filter((i) => i.href !== null);
    expect(active.map((i) => [i.key, i.href])).toEqual([
      ["home", "/xuong"],
      ["weekly", "/xuong/bao-cao-tuan"],
      ["module-bdtt", "/admin"],
      ["people", "/xuong/nhan-su"],
      ["leave", "/xuong/nghi-phep"],
      ["delegate", "/xuong/uy-quyen"]
    ]);
  });

  it("CBCNV thường không thấy nhóm Quản trị", () => {
    const ktv: XuongActor = {
      employeeId: "000329",
      profileId: "p2",
      fullName: "KTV",
      title: "Kỹ thuật viên",
      workMode: "office",
      unitId: "tbdl",
      unitName: "Đội TB Đo lường",
      roles: []
    };
    const ktvGroups = getXuongNavigation(ktv, []);
    expect(ktvGroups.find((g) => g.label === "Quản trị")).toBeUndefined();
  });

  it("Vai trò, Nhật ký chỉ hiện cho Quản trị viên (admin); QĐ, trưởng đơn vị không thấy", () => {
    const dtTbch: XuongActor = {
      employeeId: "000126",
      profileId: "p3",
      fullName: "Lý Ngọc Lĩnh",
      title: "Đội trưởng",
      workMode: "office",
      unitId: "tbch",
      unitName: "Đội TB Chấp hành",
      roles: [{ role: "unit_head", scopeUnitId: "tbch", validFrom: "2026-01-01", validTo: null }]
    };
    expect(getXuongNavigation(dtTbch, []).find((g) => g.label === "Quản trị")).toBeUndefined();
    expect(getXuongNavigation(qd, []).find((g) => g.label === "Quản trị")).toBeUndefined();
    const admin: XuongActor = {
      ...dtTbch,
      employeeId: "001496",
      roles: [{ role: "admin", scopeUnitId: null, validFrom: "2026-01-01", validTo: null }]
    };
    const adminItems = getXuongNavigation(admin, []).find((g) => g.label === "Quản trị")?.items ?? [];
    expect(adminItems.map((i) => [i.key, i.href])).toEqual([
      ["access", "/xuong/quan-tri/vai-tro"],
      ["audit", "/xuong/quan-tri/nhat-ky"]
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

  it("nghỉ phép → Kế hoạch làm việc", () => {
    expect(getActiveNavKey(groups, "/xuong/nghi-phep", "")).toBe("leave");
  });

  it("BDTT trên /admin, /worker, /xuong/bdtt → module-bdtt", () => {
    expect(getActiveNavKey(groups, "/admin", "")).toBe("module-bdtt");
    expect(getActiveNavKey(groups, "/worker", "")).toBe("module-bdtt");
    expect(getActiveNavKey(groups, "/xuong/bdtt", "")).toBe("module-bdtt");
  });

  it("trang ngoài /xuong → không mục nào", () => {
    expect(getActiveNavKey(groups, "/", "")).toBeNull();
  });
});

describe("Đưa BDTT và AM vào menu Cổng Xưởng", () => {
  const modules: XuongPortalLink[] = [
    { key: "bdtt", label: "Bảo dưỡng tổng thể", shortLabel: "BDTT", icon: "workorder", href: "/worker" },
    { key: "am", label: "Công tác AM", shortLabel: "AM", icon: "calendar", href: "/am" },
    { key: "xuong", label: "Cổng quản lý Xưởng", shortLabel: "Xưởng", icon: "dashboard", href: "/xuong" }
  ];

  it("menu Nhiệm vụ Xưởng mở BDTT và AM (KHMT giai đoạn 4 còn khóa)", () => {
    const groupsWithAm = getXuongNavigation(qd, modules);
    const group = groupsWithAm.find((item) => item.label === "Nhiệm vụ Xưởng");
    expect(group?.items.map((item) => [item.key, item.href])).toEqual([
      ["module-bdtt", "/worker"],
      ["module-am", "/am"],
      ["khmt", null]
    ]);
    expect(getActiveNavKey(groupsWithAm, "/am", "")).toBe("module-am");
    expect(getActiveNavKey(groupsWithAm, "/xuong/am", "")).toBe("module-am");

    const flat = groupsWithAm.flatMap((item) => item.items);
    expect(flat.find((i) => i.key === "mywork")?.disabled).toBe(true);
    expect(flat.find((i) => i.key === "module-bdtt")?.disabled).toBe(true);
    expect(flat.find((i) => i.key === "module-am")?.disabled).toBe(true);
    expect(flat.find((i) => i.key === "leave")?.disabled).toBeUndefined();
  });

  it("trang chủ chuyển sang /xuong khi được cấp công tác Xưởng", () => {
    expect(getXuongPortalRedirect(modules, "")).toBe("/xuong");
  });

  it("không chuyển khi mở ?cong=chung hoặc không phải người Xưởng", () => {
    expect(getXuongPortalRedirect(modules, "?cong=chung")).toBeNull();
    expect(getXuongPortalRedirect(modules.slice(0, 2), "")).toBeNull();
  });
});
