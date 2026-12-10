import { expect, test } from "@playwright/test";
import { createDemoData } from "@/lib/demoData";

test("BDTT: mở báo cáo và WorkOrder, quản trị vẫn bật được Demo", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Kiểm báo cáo Excel và WorkOrder trên máy tính");
  const data = createDemoData();
  const admin = data.accounts.find((account) => account.role === "admin" && account.canLogin);
  const worker = data.accounts.find((account) => account.role === "worker" && account.canLogin);
  if (!admin || !worker) throw new Error("Thiếu tài khoản thử nghiệm BDTT");

  let accountId = admin.id;
  let canManage = true;
  await page.addInitScript(() => localStorage.setItem("bdtt-onboarding-2026-complete", "1"));
  await page.route(/\/api\/app-data(?:\?|$)/, (route) => route.fulfill({
    json: {
      ok: true,
      data: {
        ...data,
        accounts: data.accounts.map((account) => ({ ...account, password: "", mustChangePassword: false })),
        activeUserId: accountId
      }
    }
  }));
  await page.route(/\/api\/demo-mode(?:\?|$)/, (route) =>
    route.fulfill({ json: { ok: true, mode: "live", canManage } })
  );

  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: /Báo cáo ngắn tiến độ BDTT/ })).toBeVisible();
  await expect(page.getByText(/^Biểu đồ \d{2}$/)).toHaveCount(0);
  await page.getByRole("button", { name: "Bật dùng thử" }).click();
  await expect(page.getByRole("dialog", { name: "Bật Demo Mode" })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.goto("/admin/tasks");
  await expect(page.getByRole("heading", { name: "WorkOrder", exact: true })).toBeVisible();

  accountId = worker.id;
  canManage = false;
  await page.goto("/worker");
  await expect(page.getByRole("heading", { name: "Báo cáo tiến độ" })).toBeVisible();
  await expect(page.getByText("Chế độ chính thức · Demo đang tắt")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Bật dùng thử" })).toHaveCount(0);
});
