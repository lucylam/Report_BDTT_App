import { expect, type Page, test } from "@playwright/test";
import { createLeaveState, LEAVE_MONTH, mockLeaveApi } from "./fixtures/leave-mock";

const URL_BANG = `/xuong/nghi-phep?thang=${LEAVE_MONTH}`;

const cell = (page: Page, employeeId: string, day: number) =>
  page.locator(`tr[data-row="${employeeId}"] td[data-c="${day - 1}"]`);

const expectNoHorizontalScroll = async (page: Page): Promise<void> => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
};

test("Bảng tháng 31 ngày: ngày cuối nằm trong vùng hiển thị ở 1366 px", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Kiểm bảng tháng trên máy tính");
  await page.setViewportSize({ width: 1366, height: 900 });
  await mockLeaveApi(page, "ktv", createLeaveState());
  await page.goto("/xuong/nghi-phep?thang=2026-12");
  const day = page.getByRole("grid").getByRole("columnheader", { exact: true, name: "31" });
  await expect(day).toBeInViewport({ ratio: 0.95 });
});

test("Luồng kế hoạch làm việc: KTV điền → xác nhận → Đội trưởng duyệt → QĐ duyệt → phụ lục", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Bảng tháng dùng trên máy tính");
  const state = createLeaveState();

  // 1. KTV điền dòng của mình như Excel.
  await mockLeaveApi(page, "ktv", state);
  await page.goto(URL_BANG);
  await expect(page.getByRole("heading", { name: "Bảng tháng" })).toBeVisible();
  const grid = page.getByRole("grid");
  await expect(grid).toBeVisible();
  await expect(cell(page, "000329", 1)).toHaveText("NM");
  await expect(cell(page, "000329", 5)).toHaveText("H");

  const started = Date.now();
  // Chọn ngày 15–17 (kéo chuột), gõ "p" + Enter → cả vùng thành P.
  await cell(page, "000329", 15).hover();
  await page.mouse.down();
  await cell(page, "000329", 17).hover();
  await page.mouse.up();
  await page.keyboard.type("p");
  await page.keyboard.press("Enter");
  await expect(cell(page, "000329", 15)).toHaveText("P");
  await expect(cell(page, "000329", 17)).toHaveText("P");
  // Mã ghép gõ không dấu: ngày 22 → "n.472" → N.472.
  await cell(page, "000329", 22).click();
  await page.keyboard.type("n.472");
  await page.keyboard.press("Enter");
  await expect(cell(page, "000329", 22)).toHaveText("N.472");
  // Ctrl+Z hoàn tác ô vừa gõ, Ctrl+Y làm lại.
  await page.keyboard.press("Control+z");
  await expect(cell(page, "000329", 22)).toHaveText("NM");
  await page.keyboard.press("Control+y");
  await expect(cell(page, "000329", 22)).toHaveText("N.472");
  // Không sửa được dòng người khác.
  await cell(page, "000901", 15).click();
  await page.keyboard.type("p");
  await page.keyboard.press("Enter");
  await expect(cell(page, "000901", 15)).toHaveText("NM");

  await page.getByLabel("Lý do, nơi nghỉ của tôi").fill("Về quê Quảng Ngãi");
  await expect(page.getByText("✓ Đã lưu")).toBeVisible({ timeout: 5000 });
  await page.getByRole("button", { name: "Xác nhận đã điền" }).click();
  await expect(page.getByRole("button", { name: /Đã xác nhận/ })).toBeVisible();
  const seconds = (Date.now() - started) / 1000;
  expect(seconds).toBeLessThan(60);
  expect(state.rows.get("000329")?.cells.slice(14, 17)).toEqual(["P", "P", "P"]);
  expect(state.rows.get("000329")?.note).toBe("Về quê Quảng Ngãi");
  expect(state.actions).toContain("confirm");
  await page.screenshot({ fullPage: true, path: "e2e/.results/nghi-phep-bang-ktv.png" });

  // 2. Đội trưởng duyệt & gửi QĐ.
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockLeaveApi(page, "lead", state);
  await page.goto(URL_BANG);
  await page.getByRole("button", { name: "Duyệt & gửi Quản đốc" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Duyệt & gửi Quản đốc" }).click();
  await expect.poll(() => state.status).toBe("pending");

  // 3. QĐ xem màn Duyệt rồi duyệt.
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockLeaveApi(page, "qd", state);
  await page.goto(`/xuong/nghi-phep?tab=duyet&thang=${LEAVE_MONTH}`);
  await expect(page.getByRole("heading", { name: "Duyệt", exact: true })).toBeVisible();
  await expect(page.getByText("1 đơn vị chờ Quản đốc duyệt", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Mở bảng" }).click();
  await page.getByRole("button", { name: "Quản đốc duyệt" }).click();
  // QĐ ghi nhận xét (không bắt buộc), Đội trưởng nhận kèm thông báo.
  await page.getByRole("dialog").getByLabel("Nhận xét gửi Đội trưởng (không bắt buộc)").fill("Ngày 15 thiếu người trực");
  await page.getByRole("dialog").getByRole("button", { name: "Duyệt" }).click();
  await expect.poll(() => state.status).toBe("approved");
  expect(state.lastReason).toBe("Ngày 15 thiếu người trực");

  // 4. Phụ lục: số tờ trình, xem trước, nút Xuất PDF.
  await page.getByRole("button", { name: "Xem phụ lục" }).click();
  await expect(page.getByRole("heading", { name: "Phụ lục tờ trình", exact: true })).toBeVisible();
  const toTrinh = page.getByPlaceholder("……/TTr-TBĐL");
  await toTrinh.fill("05/TTr-TBĐL");
  await toTrinh.press("Enter");
  await expect.poll(() => state.toTrinhNo).toBe("05/TTr-TBĐL");
  const frame = page.frameLocator("iframe");
  await expect(frame.getByText("(Đính kèm tờ trình số 05/TTr-TBĐL)")).toBeVisible();
  await expect(frame.getByText("Huỳnh Chí Hiền").first()).toBeVisible();
  await expect(frame.getByText("BẢN NHÁP", { exact: false })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Xuất PDF" })).toBeVisible();
  await page.screenshot({ fullPage: true, path: "e2e/.results/nghi-phep-phu-luc.png" });
});

test("QĐ: không còn tab Tra cứu khi duyệt, tab Danh mục đổi tên thành Quỹ phép", async ({ page }) => {
  await mockLeaveApi(page, "qd", createLeaveState());
  await page.goto(`/xuong/nghi-phep?tab=tra-cuu&thang=${LEAVE_MONTH}`);
  const tabs = page.getByRole("group", { name: "Màn nghỉ phép" });
  await expect(tabs.getByRole("button", { name: "Duyệt" })).toBeVisible();
  await expect(tabs.getByRole("button", { name: "Tra cứu khi duyệt" })).toHaveCount(0);
  await expect(tabs.getByRole("button", { name: "Quỹ phép", exact: true })).toBeVisible();
  await expect(tabs.getByRole("button", { name: /Danh mục/ })).toHaveCount(0);
  // Link cũ ?tab=tra-cuu về Bảng tháng.
  await expect(page.getByRole("grid")).toBeVisible();
});

test("KTV không thấy màn Duyệt; bảng tháng không tràn ngang trang trên điện thoại", async ({ page }, info) => {
  const state = createLeaveState();
  await mockLeaveApi(page, "ktv", state);
  await page.goto(URL_BANG);
  const tabs = page.getByRole("group", { name: "Màn nghỉ phép" });
  await expect(tabs.getByRole("button", { name: "Bảng tháng" })).toBeVisible();
  await expect(tabs.getByRole("button", { name: "Duyệt" })).toHaveCount(0);
  await expect(tabs.getByRole("button", { name: "Tra cứu khi duyệt" })).toHaveCount(0);
  // Điện thoại mở sẵn "Lịch của tôi"; bảng nằm ở "Bảng đơn vị".
  if (info.project.name === "mobile-390") await page.getByRole("button", { name: /Bảng đơn vị/ }).click();
  await expect(page.getByRole("grid")).toBeVisible();
  if (info.project.name === "mobile-390") await expectNoHorizontalScroll(page);
  await page.screenshot({ fullPage: true, path: `e2e/.results/nghi-phep-bang-ktv-${info.project.name}.png` });
});

test("Chép dòng người khác (chỉ đọc) rồi dán vào dòng của mình", async ({ page, context }, info) => {
  test.skip(info.project.name !== "desktop", "Ctrl+C/Ctrl+V trên máy tính");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const state = createLeaveState();
  const other = state.rows.get("000901");
  if (!other) throw new Error("thiếu dòng mẫu");
  other.cells[14] = "P";
  other.cells[15] = "P";
  other.cells[16] = "CT";
  await mockLeaveApi(page, "ktv", state);
  await page.goto(URL_BANG);
  await expect(cell(page, "000901", 15)).toHaveText("P");
  await expect(cell(page, "000329", 15)).toHaveText("NM");
  const otherBefore = await page.locator('tr[data-row="000901"] td[data-c]').allInnerTexts();

  // 1. Bấm tên người khác → chọn cả dòng; Ctrl+C chép được dù dòng chỉ đọc.
  await page.locator('tr[data-row="000901"] td[data-rh]').click();
  await page.keyboard.press("Control+c");
  await expect(page.getByText(/Đã chép 1 dòng của Trần Văn An/)).toBeVisible();
  // 2. Bấm tên mình → Ctrl+V → cả dòng giống dòng đã chép.
  await page.locator('tr[data-row="000329"] td[data-rh]').click();
  await page.keyboard.press("Control+v");
  await expect(cell(page, "000329", 15)).toHaveText("P");
  await expect(cell(page, "000329", 17)).toHaveText("CT");
  expect(await page.locator('tr[data-row="000329"] td[data-c]').allInnerTexts()).toEqual(otherBefore);
  // Dòng người khác không đổi; Ctrl+Z hoàn tác cả lần dán.
  expect(await page.locator('tr[data-row="000901"] td[data-c]').allInnerTexts()).toEqual(otherBefore);
  await page.keyboard.press("Control+z");
  await expect(cell(page, "000329", 15)).toHaveText("NM");

  // 3. Chép một đoạn ô của người khác, dán từ một ô của mình.
  await cell(page, "000901", 15).hover();
  await page.mouse.down();
  await cell(page, "000901", 17).hover();
  await page.mouse.up();
  await page.keyboard.press("Control+c");
  await cell(page, "000329", 20).click();
  await page.keyboard.press("Control+v");
  await expect(cell(page, "000329", 20)).toHaveText("P");
  await expect(cell(page, "000329", 22)).toHaveText("CT");
  // Dán vào dòng người khác vẫn bị chặn.
  await cell(page, "000901", 20).click();
  await page.keyboard.press("Control+v");
  await expect(page.getByText(/Bỏ qua 3 ô không có quyền sửa/)).toBeVisible();
  await expect(cell(page, "000901", 20)).not.toHaveText("P");
});
