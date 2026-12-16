import { expect, type Page, test } from "@playwright/test";
import type { AppData, Profile } from "@/types/domain";
import { createLeaveState, mockLeaveApi } from "./fixtures/leave-mock";

type Role = "manager" | "unit_head" | "admin";

const meFor = (kind: "ktv" | "qd" | "admin") => {
  const base = {
    ktv: { employeeId: "000329", fullName: "Huỳnh Chí Hiền", title: "Kỹ thuật viên", unitId: "tbdl", unitName: "Đội TB Đo lường", roles: [] as { role: Role; label: string; scopeUnitId: string | null; validTo: string | null }[] },
    qd: { employeeId: "000101", fullName: "Quách Kía", title: "Quản đốc", unitId: "nvx", unitName: "Nhân viên Xưởng", roles: [{ role: "manager" as Role, label: "Quản đốc", scopeUnitId: null, validTo: null }] },
    admin: { employeeId: "001496", fullName: "Lâm Phùng Phước Vinh", title: "Kỹ sư", unitId: "nvx", unitName: "Nhân viên Xưởng", roles: [{ role: "admin" as Role, label: "Quản trị cấu hình", scopeUnitId: null, validTo: null }] }
  }[kind];
  return {
    ok: true,
    actor: base,
    scopeLabel: kind === "qd" ? "Phạm vi: Toàn Xưởng" : kind === "admin" ? "Phạm vi: Cấu hình hệ thống" : "Phạm vi: Dòng của tôi",
    access: { viewAllUnits: kind === "qd", configAdmin: kind === "admin", auditView: kind !== "ktv" }
  };
};

const personnel = (showRoles: boolean) => ({
  ok: true,
  showRoles,
  units: [
    { id: "xdk", name: "Xưởng Điều khiển", shortName: "XĐK", kind: "workshop", parentId: null, sort: 0 },
    { id: "tbch", name: "Đội TB Chấp hành", shortName: "TBCH", kind: "team", parentId: "xdk", sort: 1 },
    { id: "tbdl", name: "Đội TB Đo lường", shortName: "TBĐL", kind: "team", parentId: "xdk", sort: 3 }
  ],
  employees: [
    { id: "000126", fullName: "Lý Ngọc Lĩnh", title: "Đội trưởng", workMode: "office", unitId: "tbch", crew: null, hasAccount: true, roles: showRoles ? [{ role: "unit_head", scopeUnitId: "tbch", validFrom: "2026-01-01", validTo: null }] : [] },
    { id: "000332", fullName: "Nguyễn Thanh Hải", title: "Đội trưởng", workMode: "office", unitId: "tbdl", crew: null, hasAccount: true, roles: showRoles ? [{ role: "unit_head", scopeUnitId: "tbdl", validFrom: "2026-01-01", validTo: null }] : [] },
    { id: "000329", fullName: "Huỳnh Chí Hiền", title: "Kỹ thuật viên", workMode: "office", unitId: "tbdl", crew: null, hasAccount: false, roles: [] }
  ]
});

const mockApi = async (page: Page, kind: "ktv" | "qd" | "admin", workshopAccess = true): Promise<void> => {
  await page.route("**/api/xuong/me", (route) => route.fulfill({ json: meFor(kind) }));
  await page.route("**/api/xuong/nhan-su", (route) => route.fulfill({ json: personnel(kind !== "ktv") }));
  // Công tác cổng chung: KTV chỉ có BDTT; QĐ/admin có BDTT + AM. Ai cũng có Cổng Xưởng.
  const modules = [
    { key: "bdtt", label: "Bảo dưỡng tổng thể", shortLabel: "BDTT", description: "Cập nhật tiến độ, giám sát WorkOrder.", icon: "workorder", adminHref: "/admin", workerHref: "/worker", href: kind === "ktv" ? "/worker" : "/admin" },
    ...(kind === "ktv" ? [] : [{ key: "am", label: "Công tác AM", shortLabel: "AM", description: "Giao việc, báo cáo cho Tổ AM.", icon: "calendar", adminHref: "/am", workerHref: "/am", href: "/am" }]),
    ...(workshopAccess ? [{ key: "xuong", label: "Cổng quản lý Xưởng", shortLabel: "Xưởng", description: "", icon: "dashboard", adminHref: "/xuong", workerHref: "/xuong", href: "/xuong" }] : [])
  ];
  await page.route("**/api/modules", (route) => route.fulfill({ json: { ok: true, modules } }));
};

const mockModuleData = async (page: Page): Promise<void> => {
  const account: Profile = {
    id: "test-account",
    username: "test-admin",
    email: "test-admin@example.test",
    employeeCode: "000101",
    fullName: "Quản đốc thử",
    resourceName: "Quản đốc thử",
    nhom: "",
    nhomTruong: "",
    role: "admin",
    orgGroup: "",
    subgroup: "",
    orgRole: "supervisor",
    orgTitle: "Quản đốc",
    orgAssignment: "",
    managedGroups: [],
    managedSubgroups: [],
    isPlaceholder: false,
    canLogin: true,
    mustChangePassword: false
  };
  const data: AppData = {
    accounts: [account],
    profiles: [account],
    activeUserId: account.id,
    tasks: [],
    progress: [],
    dailySnapshots: [],
    offlineQueue: []
  };
  await page.route(/\/api\/app-data(?:\?|$)/, (route) => route.fulfill({ json: { ok: true, data } }));
  await page.route("**/api/am", (route) => route.fulfill({
    json: { ok: true, activities: [], people: [], permissions: { canAccess: true, canAssign: true } }
  }));
};

const expectNoHorizontalScroll = async (page: Page): Promise<void> => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
};

test("KTV: thấy tên, phạm vi của mình, sidebar chỉ hiện mục đang dùng, không có nhóm Quản trị", async ({ page }, info) => {
  await mockApi(page, "ktv");
  await page.goto("/xuong");
  await expect(page.getByRole("heading", { name: "Tổng quan" })).toBeVisible();
  await expect(page.getByText("Huỳnh Chí Hiền").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Phạm vi: Dòng của tôi")).toBeVisible();
  // Chỉ "Tổng quan" đang mở; link BDTT không được tô như trang hiện tại.
  await expect(page.locator('nav a[aria-current="page"]').filter({ visible: true })).toHaveText([/Tổng quan/]);
  // Hướng dẫn nhanh của BDTT không che Cổng Xưởng.
  await page.waitForTimeout(500);
  await expect(page.getByText("Bắt đầu làm việc với BDTT")).toHaveCount(0);
  if (info.project.name === "desktop") {
    const sidebar = page.getByRole("complementary");
    await expect(sidebar.getByText("Kế hoạch làm việc")).toBeVisible();
    await expect(sidebar.getByText("Chưa có", { exact: true })).toHaveCount(0);
    await expect(sidebar.getByText("Quản trị", { exact: true })).toHaveCount(0);
  } else {
    await expect(page.getByText(/chức năng sắp có/)).toBeVisible();
    await expectNoHorizontalScroll(page);
  }
  await page.screenshot({ fullPage: true, path: `e2e/.results/xuong-home-ktv-${info.project.name}.png` });
});

test("Menu tài khoản: đổi giao diện, Esc đóng và trả focus", async ({ page }) => {
  await mockApi(page, "ktv");
  await page.goto("/xuong");
  const trigger = page.getByRole("button", { name: "Tài khoản", exact: true });
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Huỳnh Chí Hiền" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Đăng xuất" })).toBeVisible();
  await dialog.getByRole("button", { name: "Chuyển sang giao diện tối" }).click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
});

test("QĐ: phạm vi toàn Xưởng, không thấy nhóm Quản trị (chỉ Quản trị viên thấy)", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Kiểm menu bên trái trên máy tính");
  await mockApi(page, "qd");
  await page.goto("/xuong");
  await expect(page.getByText("Phạm vi: Toàn Xưởng")).toBeVisible();
  await expect(page.getByRole("complementary").getByText("Quản trị", { exact: true })).toHaveCount(0);
});

test("Quản trị viên thấy Vai trò & tài khoản, Nhật ký thay đổi", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Kiểm menu bên trái trên máy tính");
  await mockApi(page, "admin");
  await page.goto("/xuong");
  const sidebar = page.getByRole("complementary");
  await expect(sidebar.getByText("Vai trò & tài khoản")).toBeVisible();
  await expect(sidebar.getByText("Nhật ký thay đổi")).toBeVisible();
});

test("Chưa đăng nhập → về trang đăng nhập", async ({ page }) => {
  await page.route("**/api/xuong/me", (route) => route.fulfill({ status: 401, json: { ok: false, error: "x" } }));
  await page.goto("/xuong");
  await page.waitForURL(/\/login/);
});

test("Tài khoản ngoài 55 người → báo không có quyền, có nút về trang chủ", async ({ page }) => {
  await page.route("**/api/xuong/me", (route) =>
    route.fulfill({ status: 403, json: { ok: false, error: "Tài khoản này chưa được nối với danh sách nhân sự Xưởng Điều khiển." } })
  );
  await page.goto("/xuong");
  await expect(page.getByText("chưa được nối với danh sách nhân sự")).toBeVisible();
  await expect(page.getByRole("link", { name: "Về trang chủ" })).toBeVisible();
});

test("Nhân sự: lọc theo đơn vị, tìm không dấu, bàn phím", async ({ page }, info) => {
  await mockApi(page, "qd");
  await page.goto("/xuong/nhan-su");
  await expect(page.getByRole("heading", { name: "Danh sách nhân sự" })).toBeVisible();
  await page.getByRole("button", { name: "Đội TB Đo lường" }).click();
  await expect(page.getByText("Lý Ngọc Lĩnh")).toHaveCount(0);
  await page.getByRole("searchbox").fill("hien");
  await expect(page.getByText("Huỳnh Chí Hiền").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Nguyễn Thanh Hải")).toHaveCount(0);
  if (info.project.name === "mobile-390") await expectNoHorizontalScroll(page);
  await page.screenshot({ fullPage: true, path: `e2e/.results/xuong-nhan-su-qd-${info.project.name}.png` });
});

test("KTV không thấy cột tài khoản và vai trò người khác", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Bảng chỉ hiện trên máy tính");
  await mockApi(page, "ktv");
  await page.goto("/xuong/nhan-su");
  await expect(page.getByRole("columnheader", { name: "Tài khoản" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Chỉ người có vai trò" })).toHaveCount(0);
});

test("BDTT: trang đăng nhập vẫn mở như cũ", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator("form")).toBeVisible();
});

test("QĐ: bấm Vai trò & phạm vi khi đang ở Nhân sự → lọc người có vai trò, menu đổi mục đang mở", async ({ page }) => {
  await mockApi(page, "qd");
  await page.goto("/xuong/nhan-su");
  await expect(page.getByRole("heading", { name: "Danh sách nhân sự" })).toBeVisible();
  await page.locator('nav a[href="/xuong/nhan-su?xem=vai-tro"]').filter({ visible: true }).first().click();
  await expect(page.getByRole("heading", { name: "Vai trò & phạm vi" })).toBeVisible();
  await expect(page.locator('nav a[aria-current="page"]').filter({ visible: true })).toHaveCount(1);
  await expect(page.locator('nav a[aria-current="page"]').filter({ visible: true })).toHaveAttribute("href", "/xuong/nhan-su?xem=vai-tro");
});

test("BDTT, AM là module trong Cổng Xưởng, theo quyền", async ({ page }, info) => {
  await mockApi(page, "qd");
  await page.goto("/xuong");
  const cards = page.getByRole("heading", { name: "Công tác được cấp" });
  await expect(cards).toBeVisible();
  await expect(page.locator('main a[href="/admin"]').filter({ hasText: "Bảo dưỡng tổng thể" }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.locator('a[href="/am"]').filter({ visible: true }).first()).toBeVisible();
  // Không có thẻ trỏ lại chính Cổng Xưởng.
  await expect(page.locator("main a").filter({ hasText: "Cổng quản lý Xưởng" })).toHaveCount(0);
  if (info.project.name === "desktop") {
    const sidebar = page.getByRole("complementary");
    await expect(sidebar.getByRole("link", { name: /Bảo dưỡng tổng thể/ })).toHaveAttribute("href", "/admin");
    await expect(sidebar.getByRole("link", { name: /Công tác AM/ })).toHaveAttribute("href", "/am");
  } else {
    await expectNoHorizontalScroll(page);
  }
  await page.screenshot({ fullPage: true, path: `e2e/.results/xuong-module-qd-${info.project.name}.png` });
});

test("KTV không được cấp AM thì không thấy AM trong Cổng Xưởng", async ({ page }) => {
  await mockApi(page, "ktv");
  await page.goto("/xuong");
  await expect(page.locator('a[href="/worker"]').filter({ visible: true }).first()).toBeVisible();
  await expect(page.locator('a[href="/am"]')).toHaveCount(0);
});

test("Menu Xưởng giữ nguyên khi chuyển giữa Nghỉ phép, BDTT và AM", async ({ page }, info) => {
  await mockLeaveApi(page, "qd", createLeaveState());
  await mockApi(page, "qd");
  await mockModuleData(page);
  await page.goto("/xuong");
  const navigation = page.getByRole("navigation", { name: "Điều hướng Cổng Xưởng" });
  const original = await navigation.elementHandle();
  const position = await navigation.boundingBox();
  const assertNavigation = async (href: string): Promise<void> => {
    await expect(navigation.locator('a[aria-current="page"]')).toHaveAttribute("href", href);
    await expect(navigation).toHaveCount(1);
    expect(await original.evaluate((node) => node.isConnected)).toBe(true);
    expect(await navigation.boundingBox()).toMatchObject({ x: position?.x, width: position?.width });
    await expectNoHorizontalScroll(page);
  };

  await navigation.locator('a[href="/xuong/nghi-phep"]').click();
  await expect(page.getByRole("heading", { name: "Bảng tháng" })).toBeVisible();
  await assertNavigation("/xuong/nghi-phep");

  await navigation.locator('a[href="/admin"]').click();
  const supervision = page.getByRole("navigation", { name: "Điều hướng giám sát" });
  await expect(supervision.getByRole("link", { name: "WorkOrder" })).toBeVisible();
  await assertNavigation("/admin");
  const top = await navigation.evaluate((node) => node.getBoundingClientRect().top);
  await page.evaluate(() => window.scrollTo(0, 350));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await expect.poll(() => navigation.evaluate((node) => node.getBoundingClientRect().top)).toBeCloseTo(top, -1);

  const switcher = page.getByRole("navigation", { name: "Chuyển màn hình BDTT" });
  await switcher.getByRole("link", { name: "Workspace" }).click();
  const workerNavigation = page.getByRole("navigation", {
    name: info.project.name === "desktop" ? "Điều hướng công việc" : "Điều hướng Workspace"
  });
  await expect(workerNavigation.getByRole("button", { name: "Lịch sử" })).toBeVisible();
  await assertNavigation("/admin");

  await navigation.locator('a[href="/am"]').click();
  const amNavigation = page.getByRole("navigation", {
    name: info.project.name === "desktop" ? "Chức năng AM" : "Điều hướng AM"
  });
  await expect(amNavigation.getByRole("button", { name: "Cập nhật" })).toBeVisible();
  await assertNavigation("/am");

  await navigation.locator('a[href="/xuong"]').click();
  await expect(page.getByRole("heading", { name: "Tổng quan", exact: true })).toBeVisible();
  await assertNavigation("/xuong");
});

test("BDTT giữ điều hướng riêng khi tài khoản ngoài Cổng Xưởng", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Kiểm tra sidebar BDTT trên máy tính");
  await mockApi(page, "qd", false);
  await mockModuleData(page);
  await page.goto("/admin");
  const sidebar = page.getByRole("complementary");
  await expect(sidebar.getByRole("link", { name: "WorkOrder" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Điều hướng Cổng Xưởng" })).toHaveCount(0);
});
