import { expect, type Page, test } from "@playwright/test";
import { createWeeklyState, fixturePath, mockWeeklyApi } from "./fixtures/weekly-mock";

const expectNoHorizontalScroll = async (page: Page): Promise<void> => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
};

test("Luồng báo cáo tuần: đội tải sheet → gửi QĐ → Tổng quan Xưởng tự cộng 3 đội → QĐ mở xem", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Luồng Đội trưởng/QĐ trên máy tính");
  const state = createWeeklyState();

  // 1. Đội trưởng Đo lường: tuần 49 chưa có → tải file .xlsx theo mẫu chung (cùng dữ liệu đọc từ Google Sheet).
  await mockWeeklyApi(page, "lead", state);
  await page.goto("/xuong/bao-cao-tuan?tuan=2026-W49");
  await expect(page.getByRole("heading", { name: "Tuần này chưa có báo cáo" })).toBeVisible();
  await page.getByTestId("weekly-file").setInputFiles(fixturePath("tbdl-2026-W49"));
  await expect(page.getByText(/Đã đọc \d+ dòng tuần 49, không có lỗi chặn/)).toBeVisible();
  await expect(page.getByRole("heading", { name: /BDĐK tháng 12 đạt 20,6%/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cần chú ý" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Hệ thống chuyên ngành/ })).toBeVisible();

  // Chi tiết: cột STT lưu ID gốc của đội trong tiêu đề ô.
  await page.getByRole("button", { name: "Chi tiết" }).click();
  await expect(page.getByTitle("TD-001", { exact: true })).toHaveText("1");
  await expect(page.getByRole("row").filter({ has: page.getByTitle("TD-001", { exact: true }) })).toContainText("3 hạng mục");
  await page.getByRole("button", { name: "Tổng quan", exact: true }).click();

  // Gửi Quản đốc → khóa.
  await page.getByRole("button", { name: "Gửi Quản đốc" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Gửi", exact: true }).click();
  await expect.poll(() => state.reports.get("tbdl|2026-W49")?.status).toBe("pending");
  await expect(page.getByText(/Đang xem bản đã gửi lúc/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Cập nhật", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Nhập .xlsx" })).toHaveCount(0);
  await expect(page.getByTestId("weekly-file")).toHaveCount(0);
  await page.screenshot({ fullPage: true, path: "e2e/.results/bao-cao-tuan-doi.png" });

  // 2. Quản đốc: Tổng quan Xưởng tuần 49 = cộng 3 đội đã gửi.
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockWeeklyApi(page, "qd", state);
  await page.goto("/xuong/bao-cao-tuan?tab=xuong&tuan=2026-W49");
  await expect(page.getByRole("heading", { name: "Tổng quan Xưởng" })).toBeVisible();
  // KH 640 + 320 + 407 = 1.367; TH 150 + 27 + 84 = 261 → 19,1%
  await expect(page.getByRole("heading", { name: /BDĐK Xưởng tháng 12 đạt 19,1%/ })).toBeVisible();
  await expect(page.getByText("261/1.367 WO", { exact: true })).toBeVisible();
  await expect(page.getByText("3/3 đội đã gửi", { exact: false })).toBeVisible();
  await page.screenshot({ fullPage: true, path: "e2e/.results/bao-cao-tuan-xuong.png" });

  // Bấm thẻ đội → báo cáo đội: QĐ mở xem tự ghi "đã xem" (không còn nút Đã nhận / Trả lại).
  await page.getByRole("button", { name: /Đội TB Đo lường/ }).first().click();
  await expect(page.getByRole("heading", { name: "Báo cáo đội" })).toBeVisible();
  await expect.poll(() => state.actions.includes("seen:tbdl|2026-W49")).toBe(true);
  await expect(page.getByRole("button", { name: "Đã nhận" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Trả lại" })).toHaveCount(0);
});

test("Tuần 50: thực hiện tuần tính từ lũy kế tuần 49, so sánh theo ID; sheet đội khác bị từ chối", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Đội trưởng trên máy tính");
  const state = createWeeklyState();
  await mockWeeklyApi(page, "lead", state);
  await page.goto("/xuong/bao-cao-tuan?tuan=2026-W49");
  await page.getByTestId("weekly-file").setInputFiles(fixturePath("tbdl-2026-W49"));
  await expect(page.getByRole("heading", { name: /BDĐK tháng 12 đạt 20,6%/ })).toBeVisible();
  await page.getByTestId("weekly-file").setInputFiles(fixturePath("tbdl-2026-W50"));
  await expect(page).toHaveURL(/tuan=2026-W50/);
  await expect(page.getByRole("heading", { name: /BDĐK tháng 12 đạt 41,8%, đúng nhịp/ })).toBeVisible();
  await expect(page.getByText("Thực hiện tuần này")).toBeVisible();
  await expect(page.getByText("1 mới · 3 cập nhật", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: /Đề xuất.*cảm biến/ })).toBeVisible();

  // File của đội khác → không nhận.
  await page.getByTestId("weekly-file").setInputFiles(fixturePath("tbch-2026-W49"));
  await expect(page.getByText(/không phải đội tbdl/)).toBeVisible();
  await expect(page).toHaveURL(/tuan=2026-W50/);
  expect(state.actions.filter((action) => action.startsWith("tai-file:"))).toEqual(["tai-file:tbdl|2026-W49", "tai-file:tbdl|2026-W50"]);
});

test("Sheet có lỗi: báo lỗi từng ô, chặn gửi", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Đội trưởng trên máy tính");
  const state = createWeeklyState();
  await mockWeeklyApi(page, "leadTbch", state);
  await page.goto("/xuong/bao-cao-tuan?tuan=2026-W50");
  await page.getByTestId("weekly-file").setInputFiles(fixturePath("tbch-2026-W50-loi"));
  await expect(page.getByText(/Đã đọc \d+ dòng tuần 50, còn 2 lỗi chặn gửi/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Gửi Quản đốc" })).toBeDisabled();
  await page.getByRole("button", { name: /Thiếu số liệu/ }).first().click();
  const list = page.getByRole("list", { name: "Lỗi và lưu ý từ sheet" });
  await expect(list).toContainText("Thực hiện BDĐK (700) lớn hơn kế hoạch (640)");
  await expect(list).toContainText("Mã NV 999999");
  await expect(list).toContainText('"Tốt" không có trong danh mục ket_qua');
});

test("Dán thẳng bảng từ báo cáo tuần thật TBCH tuần 48: đọc được, không lỗi chặn, gửi được", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Đội trưởng trên máy tính");
  const state = createWeeklyState();
  await mockWeeklyApi(page, "leadTbch", state);
  await page.goto("/xuong/bao-cao-tuan?tuan=2026-W48");
  await page.getByTestId("weekly-file").setInputFiles(fixturePath("tbch-2026-W48-that"));
  await expect(page.getByText(/Đã đọc \d+ dòng tuần 48, không có lỗi chặn/)).toBeVisible();
  // KH 689, TH 652 cộng từ 4 tổ → 94,6%
  await expect(page.getByRole("heading", { name: /BDĐK tháng 11 đạt 94,6%/ })).toBeVisible();
  await page.screenshot({ fullPage: true, path: "e2e/.results/bao-cao-tuan-that-tong-quan.png" });
  await page.getByRole("button", { name: "Chi tiết" }).click();
  await expect(page.getByRole("cell", { name: "PHÂN TÍCH", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Đội TBCH", exact: true }).first()).toBeVisible();
  await page.screenshot({ fullPage: true, path: "e2e/.results/bao-cao-tuan-that.png" });
  await expect(page.getByRole("button", { name: "Gửi Quản đốc" })).toBeEnabled();
});

test("Điện thoại 390 px: KTV xem dashboard đội, không cuộn ngang, không có nút gửi", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile-390", "Màn điện thoại");
  const state = createWeeklyState();
  await mockWeeklyApi(page, "lead", state);
  await page.goto("/xuong/bao-cao-tuan?tuan=2026-W49");
  await page.getByTestId("weekly-file").setInputFiles(fixturePath("tbdl-2026-W49"));
  await expect(page.getByRole("heading", { name: /BDĐK tháng 12/ })).toBeVisible();
  // 17/12 (góp ý Đội trưởng): Tổng quan có mục lục 1–10 + dải nhóm; Nhập tuần đi đúng thứ tự 1 → 10.
  await expect(page.getByRole("navigation", { name: "Mục lục báo cáo tuần" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Sửa chữa & phát sinh/ })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Nhập tuần" }).first().click();
  await expect(page.getByLabel("Chọn mục báo cáo")).toHaveValue("bddk");
  await page.getByRole("button", { name: /^2\. Lũy kế năm/ }).click();
  await expect(page.getByLabel("Chọn mục báo cáo")).toHaveValue("year");
  await expect(page.getByRole("heading", { name: "Lũy kế năm BDĐK" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.unrouteAll({ behavior: "ignoreErrors" });
  // 17/12: KTV chưa thấy bản Đội trưởng đang soạn.
  await mockWeeklyApi(page, "ktv", state);
  await page.goto("/xuong/bao-cao-tuan?tuan=2026-W49");
  await expect(page.getByText("Đội trưởng chưa gửi báo cáo tuần")).toBeVisible();
  // Đội trưởng gửi → KTV xem được.
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockWeeklyApi(page, "lead", state);
  await page.goto("/xuong/bao-cao-tuan?tuan=2026-W49");
  await page.getByRole("button", { name: "Gửi Quản đốc" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Gửi", exact: true }).click();
  await expect.poll(() => state.reports.get("tbdl|2026-W49")?.status).toBe("pending");
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockWeeklyApi(page, "ktv", state);
  await page.goto("/xuong/bao-cao-tuan");
  await expect(page.getByRole("heading", { name: /BDĐK tháng 12 đạt 20,6%/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Gửi Quản đốc" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Đồng bộ" })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await page.screenshot({ fullPage: true, path: "e2e/.results/bao-cao-tuan-390.png" });
});

test("CBCNV xem Tổng quan Xưởng chỉ khi Quản đốc đã duyệt, chỉ đọc", async ({ page }) => {
  const state = createWeeklyState();
  await mockWeeklyApi(page, "ktv", state);
  await page.goto("/xuong/bao-cao-tuan?tab=xuong");
  await expect(page.getByText("Chưa có báo cáo Xưởng nào được Quản đốc duyệt.")).toBeVisible();

  state.prApproved.add("2026-W49");
  await page.reload();
  await expect(page.getByRole("heading", { name: /BDĐK Xưởng tháng 12/ })).toBeVisible();
  for (const name of ["Lưu nháp", "Chuyển Quản đốc", "Duyệt & chốt Xưởng", "Mở lại"]) {
    await expect(page.getByRole("button", { name })).toHaveCount(0);
  }
  await expect(page.getByRole("button", { name: /Đội TB Chấp hành/ }).first()).toBeDisabled();
  await expectNoHorizontalScroll(page);
  await page.screenshot({ fullPage: true, path: `e2e/.results/bao-cao-tuan-xuong-cbcnv-${test.info().project.name}.png` });
});
