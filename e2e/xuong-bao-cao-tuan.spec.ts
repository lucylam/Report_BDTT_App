import { readFileSync } from "node:fs";
import type { WeeklyStored } from "../lib/xuong/weekly/types";
import { expect, type Page, test } from "@playwright/test";
import { createWeeklyState, fixturePath, mockWeeklyApi } from "./fixtures/weekly-mock";

const expectNoHorizontalScroll = async (page: Page): Promise<void> => {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
};

test("Luồng báo cáo tuần: đội tải sheet → gửi QĐ → Tổng quan Xưởng tự cộng 3 đội → QĐ nhận", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Luồng Đội trưởng/QĐ trên máy tính");
  test.setTimeout(75_000);
  const state = createWeeklyState();

  // 1. Đội trưởng Đo lường: tuần 49 chưa có → tải file .xlsx theo mẫu chung (cùng dữ liệu đọc từ Google Sheet).
  await mockWeeklyApi(page, "lead", state);
  await page.goto("/xuong/bao-cao-tuan?tuan=2026-W49");
  await expect(page.getByRole("heading", { name: "Tuần này chưa có báo cáo" })).toBeVisible();
  await page.getByTestId("weekly-file").setInputFiles(fixturePath("tbdl-2026-W49"));
  await expect(page.getByRole("heading", { name: /BDĐK tháng 12 đạt 20,6%/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Cần chú ý" })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Tải PNG" }).click();
  const image = await download;
  expect(image.suggestedFilename()).toBe("bao-cao-tbdl-2026-W49.png");
  await image.saveAs("e2e/.results/bao-cao-tuan-email.png");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Sao chép ảnh" }).click();
  await expect(page.getByRole("button", { name: "Đã sao chép" })).toBeVisible();
  // Intercept only the native print dialog, then save the exact print DOM as PDF in Chromium.
  await page.evaluate(() => {
    const append = document.body.appendChild;
    document.body.appendChild = function <T extends Node>(node: T): T {
      const result = append.call(this, node) as T;
      if (node instanceof HTMLIFrameElement && node.contentWindow) {
        node.contentWindow.print = () => { node.dataset.printed = "true"; };
      }
      return result;
    };
  });
  await page.getByRole("button", { name: "In PDF" }).click();
  const printFrame = page.locator("iframe[data-printed=true]");
  await expect(printFrame).toHaveCount(1);
  const printHtml = await printFrame.evaluate((frame: HTMLIFrameElement) => frame.contentDocument?.documentElement.outerHTML ?? "");
  const printPage = await page.context().newPage();
  await printPage.setContent(printHtml);
  await printPage.locator("img").first().screenshot({ path: "e2e/.results/bao-cao-tuan-dashboard-page1.png" });
  const pdf = await printPage.pdf({ path: "e2e/.results/bao-cao-tuan-email.pdf", printBackground: true, preferCSSPageSize: true });
  expect(pdf.byteLength).toBeGreaterThan(1000);
  await printPage.close();
  await printFrame.evaluate(frame => frame.remove());
  await expect(page.getByRole("heading", { name: /Hệ thống chuyên ngành/ })).toBeVisible();

  // Chi tiết: bảng theo tab, có ID của đội.
  await page.getByRole("button", { name: "Chi tiết" }).click();
  await expect(page.locator("#wr-pm_backlog-TD-001")).toBeVisible();
  const corrective = page.locator('article[id^="wr-corrective-"]').first();
  await expect(corrective).toBeVisible();
  await expect(corrective).toContainText("Sự cố / yêu cầu");
  await expect(corrective).toContainText("Nguyên nhân");
  await expect(corrective).toContainText("Kết quả xử lý");
  expect(await corrective.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await corrective.screenshot({path:"e2e/.results/scdx-card-desktop.png"});
  await page.getByRole("button", { name: "Tổng quan", exact: true }).click();

  // Gửi Quản đốc → khóa.
  await page.getByRole("button", { name: "Gửi Quản đốc" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Gửi", exact: true }).click();
  await expect.poll(() => state.reports.get("tbdl|2026-W49")?.status).toBe("pending");
  await expect(page.getByText(/Đang xem bản đã chốt khi gửi/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Tải file .xlsx" })).toHaveCount(0);
  await page.screenshot({ fullPage: true, path: "e2e/.results/bao-cao-tuan-doi.png" });

  // 2. Quản đốc: Tổng quan Xưởng tuần 49 = cộng 3 đội đã gửi.
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockWeeklyApi(page, "qd", state);
  await page.goto("/xuong/bao-cao-tuan?tab=xuong&tuan=2026-W49");
  await expect(page.getByRole("heading", { name: "Tổng quan Xưởng" })).toBeVisible();
  // KH 640 + 320 + 407 = 1.367; TH 150 + 27 + 84 = 261 → 19,1%
  await expect(page.getByRole("heading", { name: /BDĐK Xưởng tháng 12 đạt 19,1%/ })).toBeVisible();
  await expect(page.getByText(/261\s*\/\s*1\.367 WO/).first()).toBeVisible();
  await expect(page.getByText("3/3 đội đã gửi", { exact: false })).toBeVisible();
  const workshopDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Tải PNG" }).click();
  expect((await workshopDownload).suggestedFilename()).toBe("bao-cao-xuong-2026-W49.png");
  await page.screenshot({ fullPage: true, path: "e2e/.results/bao-cao-tuan-xuong.png" });

  // Bấm thẻ đội → báo cáo đội → Đã nhận.
  await page.getByRole("button", { name: /Đội TB Đo lường/ }).first().click();
  await expect(page.getByRole("heading", { name: "Báo cáo đội" })).toBeVisible();
  await page.getByRole("button", { name: "Đã nhận" }).click();
  await expect.poll(() => state.reports.get("tbdl|2026-W49")?.status).toBe("approved");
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
  await expect(page.getByRole("button", { name: /Đề xuất lên Xưởng.*1 mục/ })).toBeVisible();

  // File của đội khác → không nhận.
  await page.getByTestId("weekly-file").setInputFiles(fixturePath("tbch-2026-W49"));
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: "không phải đội tbdl" })).toBeVisible();
});

test("Sheet có lỗi: báo lỗi từng ô, chặn gửi", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Đội trưởng trên máy tính");
  const state = createWeeklyState();
  await mockWeeklyApi(page, "leadTbch", state);
  await page.goto("/xuong/bao-cao-tuan?tuan=2026-W50");
  await page.getByTestId("weekly-file").setInputFiles(fixturePath("tbch-2026-W50-loi"));
  await expect(page.getByText(/\d+ lỗi chặn gửi/).first()).toBeVisible();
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
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await mockWeeklyApi(page, "ktv", state);
  await page.goto("/xuong/bao-cao-tuan?tuan=2026-W49");
  await expect(page.getByRole("heading", { name: /BDĐK tháng 12 đạt 20,6%/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Gửi Quản đốc" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Đồng bộ" })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await page.getByRole("button", { name: "Chi tiết" }).click();
  const card = page.locator('article[id^="wr-corrective-"]').first();
  await expect(card).toBeVisible();
  expect(await card.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await card.screenshot({path:"e2e/.results/scdx-card-390.png"});
  await page.getByRole("button", { name: "Tổng quan", exact: true }).click();
  await page.screenshot({ fullPage: true, path: "e2e/.results/bao-cao-tuan-390.png" });
});

/** Optional local read-only fixture. Never check real report contents into Git. */
test("Week 51 real data full report export", async ({page}, info) => {
  test.skip(info.project.name !== "desktop" || !process.env.WEEK51_SAMPLE, "Optional real data preview");
  test.setTimeout(120_000);
  const input=JSON.parse(readFileSync(process.env.WEEK51_SAMPLE!, "utf8")) as WeeklyStored;
  const state=createWeeklyState();
  state.reports.set("tbdl|2026-W51",{status:"draft",stored:input,snapshot:null,sentAt:null,returnReason:null,log:[]});
  await mockWeeklyApi(page,"lead",state);
  await page.goto("/xuong/bao-cao-tuan?tuan=2026-W51");
  await expect(page.getByRole("heading",{name:/BDĐK tháng 12 đạt/})).toBeVisible();
  await page.evaluate(() => {
    const append=document.body.appendChild;
    document.body.appendChild=function<T extends Node>(node:T):T {
      const result=append.call(this,node) as T;
      if(node instanceof HTMLIFrameElement&&node.contentWindow)node.contentWindow.print=()=>{node.dataset.printed="true";};
      return result;
    };
  });
  await page.getByRole("button",{name:"In PDF"}).click();
  const frame=page.locator("iframe[data-printed=true]");
  await expect(frame).toHaveCount(1,{timeout:45_000});
  const html=await frame.evaluate((f:HTMLIFrameElement)=>f.contentDocument?.documentElement.outerHTML??"");
  const pdfPage=await page.context().newPage();
  await pdfPage.setContent(html,{timeout:45_000});
  await pdfPage.locator("img").first().screenshot({path:"e2e/.results/bao-cao-tuan51-dashboard.png"});
  const pdf=await pdfPage.pdf({path:"e2e/.results/bao-cao-tuan51-tbdl-day-du.pdf",printBackground:true,preferCSSPageSize:true});
  expect(pdf.byteLength).toBeGreaterThan(1000);
  await pdfPage.close();
  await frame.evaluate(f=>f.remove());
  const downloaded=page.waitForEvent("download",{timeout:60_000});
  await page.getByRole("button",{name:"Tải PNG"}).click();
  const image=await downloaded;
  expect(image.suggestedFilename()).toMatch(/^bao-cao-tbdl-2026-W51(?:\.png|-cac-trang\.zip)$/);
  await image.saveAs("e2e/.results/"+image.suggestedFilename());
});

/** Optional layout preview: aggregate local copies of three draft reports; never submit them. */
test("Week 51 workshop compact preview", async ({page}, info) => {
  test.skip(info.project.name!=="desktop"||!process.env.WEEK51_XUONG_SAMPLE,"Optional preview");
  test.setTimeout(90_000);
  const rows=JSON.parse(readFileSync(process.env.WEEK51_XUONG_SAMPLE!,"utf8")) as {org_unit_id:string;data:WeeklyStored}[];
  const state=createWeeklyState();
  state.reports.clear();
  state.previewDrafts=true;
  for(const row of rows)state.reports.set(`${row.org_unit_id}|2026-W51`,{status:"pending",stored:row.data,snapshot:row.data,sentAt:null,returnReason:null,log:[]});
  await mockWeeklyApi(page,"qd",state);
  await page.goto("/xuong/bao-cao-tuan?tab=xuong&tuan=2026-W51");
  await expect(page.getByRole("heading",{name:/BDĐK Xưởng tháng 12 đạt/})).toBeVisible();
  await page.evaluate(() => {
    const append=document.body.appendChild;
    document.body.appendChild=function<T extends Node>(node:T):T {
      const result=append.call(this,node) as T;
      if(node instanceof HTMLIFrameElement&&node.contentWindow)node.contentWindow.print=()=>{node.dataset.printed="true";};
      return result;
    };
  });
  await page.getByRole("button",{name:"In PDF"}).click();
  const frame=page.locator("iframe[data-printed=true]");
  await expect(frame).toHaveCount(1,{timeout:30_000});
  const html=await frame.evaluate((f:HTMLIFrameElement)=>f.contentDocument?.documentElement.outerHTML??"");
  const pdfPage=await page.context().newPage();
  await pdfPage.setContent(html);
  await pdfPage.locator("img").first().screenshot({path:"e2e/.results/mau-xuong-tuan51.png"});
  await pdfPage.pdf({path:"e2e/.results/mau-xuong-tuan51.pdf",printBackground:true,preferCSSPageSize:true});
  await pdfPage.close();
  await frame.evaluate(f=>f.remove());
  const downloading=page.waitForEvent("download");
  await page.getByRole("button",{name:"Tải PNG"}).click();
  const image=await downloading;
  expect(image.suggestedFilename()).toBe("bao-cao-xuong-2026-W51.png");
  await image.saveAs("e2e/.results/mau-xuong-tuan51-day-du.png");
});
