import { expect, type Page, test } from "@playwright/test";
import { createLeaveState, LEAVE_MONTH, mockLeaveApi } from "./fixtures/leave-mock";

/** Cài đặt giao diện: lưu trên máy (localStorage), áp ngay, chỉ áp cho trang Xưởng. */

const mockModules = async (page: Page): Promise<void> => {
  const modules = [
    { key: "xuong", label: "Cổng quản lý Xưởng", shortLabel: "Xưởng", description: "", icon: "dashboard", adminHref: "/xuong", workerHref: "/xuong", href: "/xuong" }
  ];
  await page.route("**/api/modules", (route) => route.fulfill({ json: { ok: true, modules } }));
};

const expectNoHorizontalScroll = async (page: Page): Promise<void> => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
};

test("Cỡ chữ, chuyển động: đổi là áp ngay và giữ sau khi tải lại", async ({ page }, info) => {
  await mockLeaveApi(page, "ktv", createLeaveState());
  await mockModules(page);
  await page.goto("/xuong/cai-dat");
  await expect(page.getByRole("heading", { name: "Cài đặt giao diện" }).first()).toBeVisible();

  const before = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  await page.getByRole("radio", { name: /Rất lớn/ }).check({ force: true });
  await expect(page.locator("html")).toHaveAttribute("data-font-scale", "xl");
  const after = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  expect(after).toBeGreaterThan(before);

  await page.getByRole("radio", { name: /Giảm tối đa/ }).check({ force: true });
  await expect(page.locator("html")).toHaveAttribute("data-motion", "reduce");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-font-scale", "xl");
  await expect(page.getByRole("radio", { name: /Rất lớn/ })).toBeChecked();
  if (info.project.name !== "desktop") await expectNoHorizontalScroll(page);
  await page.screenshot({ fullPage: true, path: `e2e/.results/cai-dat-${info.project.name}.png` });

  // Bảng nghỉ phép ở chữ Rất lớn không tràn ngang trang.
  await page.goto(`/xuong/nghi-phep?thang=${LEAVE_MONTH}`);
  await expect(page.locator("html")).toHaveAttribute("data-font-scale", "xl");
  await page.waitForTimeout(800);
  if (info.project.name !== "desktop") await expectNoHorizontalScroll(page);
  await page.screenshot({ fullPage: false, path: `e2e/.results/cai-dat-nghi-phep-xl-${info.project.name}.png` });

  await page.goto("/xuong/cai-dat");
  await page.getByRole("button", { name: "Về mặc định" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-font-scale", "md");
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe("16px");
});

test("Cỡ chữ không áp cho trang BDTT", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem("xuong-ui-prefs", JSON.stringify({ fontScale: "xl" }));
  });
  await page.goto("/login");
  await expect(page.locator("html")).not.toHaveAttribute("data-font-scale", /.+/);
  const size = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  expect(size).toBe("16px");
});

test("Thu gọn menu bên trên máy tính", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Menu bên chỉ có trên máy tính");
  await mockLeaveApi(page, "ktv", createLeaveState());
  await mockModules(page);
  await page.goto("/xuong/cai-dat");
  const sidebar = page.getByRole("complementary");
  await expect(sidebar.getByText("Kế hoạch nghỉ phép")).toBeVisible();
  await sidebar.getByRole("button", { name: "Thu gọn menu" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-sidebar", "collapsed");
  await expect(sidebar.getByText("Kế hoạch nghỉ phép")).toBeHidden();
  const width = await sidebar.evaluate((el) => el.getBoundingClientRect().width);
  expect(width).toBeLessThan(90);
  await page.screenshot({ path: "e2e/.results/cai-dat-menu-thu-gon.png" });
  await sidebar.getByRole("button", { name: "Mở rộng menu" }).click();
  await expect(sidebar.getByText("Kế hoạch nghỉ phép")).toBeVisible();
});

test("Giao diện Theo máy đi theo chế độ tối của hệ điều hành", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await mockLeaveApi(page, "ktv", createLeaveState());
  await mockModules(page);
  await page.goto("/xuong/cai-dat");
  await page.getByRole("radio", { name: /Theo máy/ }).first().check({ force: true });
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  await page.reload();
  await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
});
