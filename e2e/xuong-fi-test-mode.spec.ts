import { expect, test } from "@playwright/test";

test("Tài khoản test/test dùng được module FI với dữ liệu mẫu cục bộ", async ({ page }) => {
  const realFi: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname.startsWith("/api/xuong/fi")) realFi.push(r.method() + " " + r.url());
  });
  await page.goto("/login");
  await page.getByLabel("Tên đăng nhập").fill("test");
  await page.getByLabel("Mật khẩu").fill("test");
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await page.waitForURL("**/xuong");
  await page.goto("/xuong/fi?tab=tat-ca");
  await expect(page.getByRole("heading", { name: /SK-CTKT|Sáng kiến/ }).first()).toBeVisible();
  await expect(page.locator(".fi-rows tbody tr").first()).toBeVisible();

  await page.getByRole("button", { name: "Đăng ký SK-CTKT" }).click();
  await page.getByLabel("Tên SK-CTKT").fill("Sáng kiến chạy thử");
  await page.getByLabel("Nội dung đăng ký").fill("Nội dung thử");
  await page.getByLabel("Ngày dự kiến hoàn thành").fill("2027-06-30");
  await page.getByRole("button", { name: "Lưu và gửi xét duyệt" }).click();
  await expect(page.getByRole("dialog", { name: "Sáng kiến chạy thử" })).toBeVisible();
  await page.getByLabel("Thêm ảnh", { exact: true }).setInputFiles({
    name: "mau.png",
    mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgo=", "base64")
  });
  await expect(page.getByText("Đã tải ảnh lên.")).toBeVisible();
  await page.getByRole("combobox", { name: "Thao tác", exact: true }).selectOption("approve");
  await page.getByRole("button", { name: "Xác nhận thao tác" }).click();
  await expect(page.getByText("Đã cập nhật sáng kiến.")).toBeVisible();

  await page.goto("/xuong/fi?tab=dashboard");
  await expect(page.locator(".fi-matrix")).toBeVisible();
  expect(realFi).toEqual([]);
});

test("Tài khoản test/test mở được tab Quỹ phép với dữ liệu mẫu, không báo hết phiên", async ({ page }) => {
  const realConfig: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/api/xuong/nghi-phep/danh-muc") realConfig.push(r.url());
  });
  await page.goto("/login");
  await page.getByLabel("Tên đăng nhập").fill("test");
  await page.getByLabel("Mật khẩu").fill("test");
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await page.waitForURL("**/xuong");
  await page.goto("/xuong/nghi-phep?tab=danh-muc");
  await expect(page.getByText("Quỹ phép & giờ nghỉ bù")).toBeVisible();
  await expect(page.getByText("Phiên đăng nhập không hợp lệ")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Ký hiệu chấm công" })).toBeVisible();
  expect(realConfig).toEqual([]);
});
