import { expect, type Page, test } from "@playwright/test";

/** Đăng nhập tài khoản test/test (Chế độ Test, không đụng DB) rồi đóng vai. */
const loginAs = async (page: Page, persona: string): Promise<void> => {
  await page.goto("/login");
  await page.getByLabel("Tên đăng nhập").fill("test");
  await page.getByLabel("Mật khẩu").fill("test");
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await page.waitForURL("**/xuong");
  await switchRole(page, persona);
};

const switchRole = async (page: Page, persona: string): Promise<void> => {
  await page.evaluate((id) => window.localStorage.setItem("xuong_test_role", id), persona);
};

test("Đội trưởng ủy quyền → người được ủy quyền thấy dải báo → thu hồi", async ({ page }) => {
  const realApi: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/api/xuong/uy-quyen") realApi.push(r.method());
  });
  await loginAs(page, "dt_tbdl");
  await page.goto("/xuong/uy-quyen");
  await expect(page.getByRole("heading", { name: "Ủy quyền", exact: true })).toBeVisible();
  await expect(page.getByLabel("Người được ủy quyền")).toBeVisible();

  await page.getByLabel("Người được ủy quyền").selectOption("000248");
  await page.getByLabel("Lý do (không bắt buộc)").fill("Đi công tác");
  await page.getByRole("button", { name: "Ủy quyền", exact: true }).click();
  await expect(page.getByText("Đã ủy quyền.")).toBeVisible();
  const list = page.getByRole("list", { name: "Danh sách ủy quyền" });
  await expect(list.getByText("Trần Chí Bằng")).toBeVisible();
  await expect(list.getByText("Đang hiệu lực")).toBeVisible();

  // Người được ủy quyền: dải báo trên mọi trang, mục Ủy quyền chỉ thấy phần của mình.
  await switchRole(page, "000248");
  await page.goto("/xuong/uy-quyen");
  await expect(page.getByText(/Bạn đang được ủy quyền Đội trưởng thay Nguyễn Thanh Hải/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Bạn đang được ủy quyền" })).toBeVisible();
  await expect(page.getByLabel("Người được ủy quyền")).toHaveCount(0);

  // Đội trưởng thu hồi (xác nhận ngay tại dòng).
  await switchRole(page, "dt_tbdl");
  await page.goto("/xuong/uy-quyen");
  await page.getByRole("button", { name: "Thu hồi" }).click();
  await page.getByRole("button", { name: "Xác nhận" }).click();
  await expect(page.getByText("Đã thu hồi ủy quyền.")).toBeVisible();
  expect(realApi).toEqual([]);
});

test("Tổ trưởng kíp sửa được dòng kíp mình, không sửa kíp khác", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Bảng tháng dùng trên máy tính");
  await loginAs(page, "000099"); // Nguyễn Tấn Đời, Tổ trưởng kíp 1
  await page.goto("/xuong/nghi-phep?donVi=tructa");
  await expect(page.getByRole("grid")).toBeVisible();
  const note = (name: string) => page.getByRole("textbox", { name: `Lý do, nơi nghỉ của ${name}` });
  await expect(note("Dương Chí Chiến")).toBeEnabled(); // kíp 1
  await expect(note("Nguyễn Quốc Toản")).toBeEnabled(); // kíp 1
  await expect(note("Đinh Văn Triển")).toBeDisabled(); // kíp 2
  await expect(note("Trịnh Thạnh Lợi")).toBeDisabled(); // kíp 4
});
