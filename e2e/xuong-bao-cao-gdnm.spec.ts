import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const weekly = "/xuong/bao-cao-tuan";
const project = "Hiệu chuẩn bộ đo GD-260";
const plan = "Nghiệm thu GD-260 tại hiện trường";
const lastLine = "Đã kiểm tra tín hiệu GD-260";
const report = (page: Page) => page.getByRole("img", { name: "Báo cáo tuần Xưởng Điều khiển", exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

const openAs = async (page: Page, role: string, tab = "doi") => {
  await page.evaluate((id) => window.localStorage.setItem("xuong_test_role", id), role);
  await page.goto(`${weekly}?tab=${tab}`);
};

const addTask = async (page: Page, key: "corrective" | "projects" | "next_week") => {
  const picker = page.getByLabel("Chọn mục báo cáo", { exact: true });
  await expect(picker).toBeAttached();
  if (await picker.isVisible()) {
    await picker.selectOption(key);
  } else {
    const nav = page.getByRole("navigation", { name: /^Các mục báo cáo tuần/ });
    const labels = { projects: /Dự án, cải tiến/, corrective: /Sửa chữa đột xuất/, next_week: /Kế hoạch tuần tới/ };
    await nav.getByRole("button", { name: labels[key] }).click();
  }
  await button(page, "+ Thêm dòng").click();
  await page.getByRole("row").filter({ hasText: "Công việc mới" }).getByRole("button", { name: "Sửa" }).click();
  return page.getByRole("dialog");
};

/** Ảnh một màu riêng biệt để kiểm tra cả điểm ảnh sau khi tải PNG, kể cả khi SVG hiển thị đúng. */
const testPhoto = async (page: Page) => {
  const url = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 180;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#f400ee";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  });
  return { name: "gd-260.png", mimeType: "image/png", buffer: Buffer.from(url.split(",")[1], "base64") };
};

const checkPng = async (page: Page) => {
  const ratio = await report(page).evaluate((el) => {
    const box = (el as SVGSVGElement).viewBox.baseVal;
    return box.height / box.width;
  });
  const [download] = await Promise.all([page.waitForEvent("download"), button(page, "Xuất ảnh PNG").click()]);
  expect(download.suggestedFilename()).toMatch(/\.png$/i);
  const bytes = await readFile(await download.path());
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  expect(width).toBeGreaterThanOrEqual(2000);
  expect(height / width).toBeCloseTo(ratio, 2);

  await page.route("**/test-gdnm.png", (route) => route.fulfill({ contentType: "image/png", body: bytes }));
  const pixels = await page.evaluate(async () => {
    const image = new Image();
    image.src = "/test-gdnm.png";
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = Math.round((canvas.width * image.naturalHeight) / image.naturalWidth);
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let matches = 0;
    let blueBars = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] === 2 && data[i + 1] === 132 && data[i + 2] === 199) blueBars++;
      if (data[i] > 220 && data[i + 1] < 25 && data[i + 2] > 220) matches++;
    }
    return { matches, blueBars };
  });
  expect(pixels.matches).toBeGreaterThan(100);
  expect(pixels.blueBars).toBeGreaterThan(100);
};

test("GĐNM: báo cáo từ sổ đội giữ ảnh, nội dung dài và kế hoạch khi xuất PNG và chốt", async ({ page }) => {
  test.setTimeout(90_000);
  const requests: string[] = [];
  await page.route("**/api/xuong/**", (route) => {
    requests.push(route.request().url());
    return route.abort();
  });
  await page.goto("/login");
  await page.getByPlaceholder("Nhập tên đăng nhập").fill("test");
  await page.getByPlaceholder("Nhập mật khẩu").fill("test");
  await button(page, "Đăng nhập").click();
  await page.waitForURL("**/xuong");
  await openAs(page, "dt_tbdl");
  await button(page, "Nhập tuần").first().click();

  const repair = await addTask(page, "corrective");
  await repair.getByLabel("Hạng mục / Tag thiết bị").fill("GD-260");
  await repair.getByLabel("Nội dung sự cố / yêu cầu").fill("Dao động tín hiệu");
  await repair.getByLabel("Nguyên nhân").fill("Tiếp điểm kém");
  await repair.getByLabel("Tình hình thực hiện / Hướng xử lý").fill("Vệ sinh đầu nối");
  await repair.getByLabel("Kết quả xử lý").fill("Chờ kiểm định lại");
  await repair.getByLabel("Kết quả SCĐX").selectOption("Chưa đạt");
  await button(page, "Lưu thay đổi").click();
  await expect(page.getByRole("row").filter({ hasText: "Tiếp điểm kém" })).toBeVisible();
  // Tổng hợp tuần phải dùng số đã báo, không đếm số dòng chưa đạt trong bảng chi tiết.
  for (const [label, value] of Object.entries({
    "Tổng tuần": "69", "Đạt": "66", "Chưa đạt": "3", "Theo dõi / đang xử lý": "0", "Theo dõi từ kỳ trước": "4"
  })) {
    await page.getByLabel(label, { exact: true }).fill(value);
  }
  await expect(page.getByText("Còn xử lý: 7 mục.", { exact: false })).toBeVisible();
  await expect(page.getByText("Đã lưu tự động")).toBeVisible();

  const editor = await addTask(page, "projects");
  await editor.getByLabel("Tên dự án / cải tiến").fill(project);
  await editor.getByLabel("Nội dung chi tiết").fill("Đối chiếu kết quả đo với biên bản mẫu");
  const status = "Rà soát hồ sơ và đối chiếu từng vị trí theo bản vẽ. ".repeat(10) + "\n" + lastLine;
  await editor.getByLabel("Tình hình thực hiện / Hướng xử lý").fill(status);
  await editor.getByLabel("Đưa hạng mục này lên Báo cáo Xưởng").check();
  await editor.getByLabel("Chọn ảnh dự án", { exact: true }).setInputFiles(await testPhoto(page));
  await expect(editor.getByText("Ảnh đã sẵn sàng", { exact: true })).toBeVisible();
  await button(page, "Lưu thay đổi").click();
  await expect(page.getByRole("row").filter({ hasText: project })).toBeVisible();

  const nextWeek = await addTask(page, "next_week");
  await nextWeek.getByLabel("Nội dung kế hoạch tuần tới").fill(plan);
  await nextWeek.getByLabel(/Thời gian dự kiến/).fill("T2–T3");
  await button(page, "Lưu thay đổi").click();
  await expect(page.getByRole("row").filter({ hasText: plan })).toBeVisible();
  await button(page, "Gửi Quản đốc").click();
  await page.getByRole("dialog").getByRole("button", { name: "Gửi", exact: true }).click();
  await expect(button(page, "Cập nhật")).toBeVisible();

  await button(page, "Báo cáo gửi GĐNM").click();
  await expect(page).toHaveURL(/tab=gdnm/);
  const preview = report(page);
  await expect(preview).toBeVisible();
  for (const text of [project, lastLine, plan, "T2–T3", "Tiếp điểm kém", "Vệ sinh đầu nối", "Chờ kiểm định lại"]) {
    await expect(preview).toContainText(text);
  }
  for (const title of ["BDĐK thực hiện theo tuần", "BDĐK lũy kế theo tháng", "SCĐX theo tuần", "SCĐX lũy kế theo tháng"]) {
    await expect(preview.locator(`g[aria-label="${title}"]`)).toBeVisible();
  }
  await expect(preview.locator('g[aria-label="Cơ cấu SCĐX tuần"]')).toContainText(/Đạt\s*66\s*Chưa đạt\s*3/);
  await expect(preview.locator('image[href^="data:image/jpeg;base64,"]').first()).toBeAttached();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  await checkPng(page);

  await openAs(page, "ktv_tbdl", "gdnm");
  await expect(page.getByText("Chưa có báo cáo Xưởng nào được Quản đốc duyệt.")).toBeVisible();
  await expect(preview).toHaveCount(0);
  await openAs(page, "qd", "xuong");
  const annual = page.getByRole("img", { name: "SCĐX lũy kế theo tháng" });
  await expect(annual.locator("svg path").first()).toBeAttached();
  await expect(annual.locator("svg")).toContainText("T12");
  expect(await annual.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await button(page, "Xem dạng bảng · Lũy kế năm SCĐX").click();
  await expect(page.getByRole("table", { name: "SCĐX lũy kế theo tháng" })).toContainText("T12");
  await button(page, "Xem biểu đồ · Lũy kế năm SCĐX").click();
  await expect(annual.locator("svg path").first()).toBeAttached();
  await button(page, "Duyệt & chốt Xưởng").click();
  await expect(button(page, "Mở lại")).toBeVisible();
  await openAs(page, "dt_tbdl");
  await button(page, "Cập nhật").click();
  await page.getByRole("dialog").getByRole("button", { name: "Cập nhật", exact: true }).click();
  await expect(button(page, "Gửi lại")).toBeVisible();
  await openAs(page, "ktv_tbdl", "gdnm");
  await expect(preview).toContainText(project);
  await expect(preview).toContainText(plan);
  await expect(preview.locator('image[href^="data:image/jpeg;base64,"]').first()).toBeAttached();
  expect(requests).toEqual([]);
});
