import { expect, test } from "@playwright/test";

test("Đăng ký có ảnh, duyệt và ghi nhận vào ma trận KHMT", async ({ page }) => {
  let role = "staff",
    id = "",
    status = "draft",
    revision = 1,
    assigned = false,
    hasImage = false;
  const year = 2026;
  const item = () => ({
    id,
    sk_code: "FI/07/2026-TBCH-01",
    title: "Sáng kiến kiểm thử",
    status,
    revision,
    org_unit_id: "tbch",
    author_employee_id: "000001",
    author_name: "Người thử",
    created_by: "000001",
    created_at: "2026-07-01",
    registration_month: 7,
    registration_year: year,
    content_description: "Nội dung thử",
    completion_plan: "Dự kiến hoàn thành 01/01/2027",
    status_history: [],
    execution_status: null,
    consider_for_khmt: assigned,
    khmt_month: assigned ? 7 : null,
    khmt_year: assigned ? year : null
  });
  await page.route("**/api/modules", (r) => r.fulfill({ json: { ok: true, modules: [] } }));
  await page.route("**/api/xuong/me", (r) =>
    r.fulfill({
      json: {
        ok: true,
        actor: {
          employeeId: "000001",
          fullName: "Người thử",
          title: "Kỹ thuật viên",
          unitId: "tbch",
          unitName: "TBCH",
          roles: []
        },
        scopeLabel: "TBCH",
        access: {}
      }
    })
  );
  await page.route("**/api/xuong/fi**", async (r) => {
    const req = r.request(),
      url = new URL(req.url()),
      suffix = url.pathname.replace(/^\/api\/xuong\/fi\/?/, "");
    if (!suffix)
      return r.fulfill({
        json: {
          ok: true,
          role,
          employee_id: role === "staff" ? "000001" : "000002",
          org_unit_id: "tbch",
          items: id ? [item()] : [],
          guards: [],
          allocations: [],
          assessments: [],
          authors: [{ id: "000001", full_name: "Người thử", org_unit_id: "tbch" }]
        }
      });
    if (suffix === "items" && req.method() === "POST") {
      expect(req.postDataJSON()).toMatchObject({
        author_employee_id: "000001",
        completion_plan: "Dự kiến hoàn thành 01/01/2027"
      });
      id = "sample";
      return r.fulfill({ json: { ok: true, id, revision } });
    }
    if (suffix === "sample")
      return r.fulfill({
        json: {
          ok: true,
          item: item(),
          images: hasImage
            ? [
                {
                  id: "i",
                  file_name: "sample.png",
                  stage: "registration",
                  uploaded_by: "000001",
                  signed_url: null
                }
              ]
            : [],
          audit: []
        }
      });
    if (suffix.endsWith("/images")) {
      hasImage = true;
      return r.fulfill({ json: { ok: true, revision: ++revision } });
    }
    if (suffix.endsWith("/actions")) {
      const body = req.postDataJSON();
      expect(body.revision).toBe(revision);
      if (body.action === "submit") status = "submitted";
      else if (body.action === "approve") status = "approved";
      else if (body.action === "assign_khmt") {
        expect(body.khmt_year).toBe(year);
        assigned = true;
      }
      return r.fulfill({ json: { ok: true, revision: ++revision } });
    }
    return r.fulfill({ status: 404, json: { ok: false } });
  });
  await page.goto("/xuong/fi");
  await page.getByRole("button", { name: "Đăng ký SK-CTKT", exact: true }).click();
  await page.getByLabel("Tên SK-CTKT").fill("Sáng kiến kiểm thử");
  await page.getByLabel("Nội dung đăng ký").fill("Nội dung thử");
  await page.getByLabel("Ngày dự kiến hoàn thành").fill("2027-01-01");
  await page.getByLabel("Thêm tài liệu đính kèm").setInputFiles({
    name: "thuyet-minh.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 thử")
  });
  await expect(page.getByText("thuyet-minh.pdf")).toBeVisible();
  await page.getByRole("button", { name: "Lưu bản nháp" }).click();
  await page.getByLabel("Chọn ảnh").setInputFiles({
    name: "sample.png",
    mimeType: "image/png",
    buffer: Buffer.from("iVBORw0KGgo=", "base64")
  });
  await page.getByRole("button", { name: "Tải ảnh lên" }).click();
  await expect(page.getByText("Đã tải ảnh lên.")).toBeVisible();
  const act = async (key: string) => {
    await page.getByRole("combobox", { name: "Thao tác", exact: true }).selectOption(key);
    if (key === "assign_khmt") await page.getByLabel("Tháng tính KHMT").fill("2026-07");
    await page.getByRole("button", { name: "Xác nhận thao tác" }).click();
    await expect(page.getByText("Đã cập nhật sáng kiến.")).toBeVisible();
  };
  await act("submit");
  role = "fi_coordinator";
  await page.goto("/xuong/fi?id=sample");
  await act("approve");
  role = "team_account";
  await page.goto("/xuong/fi?id=sample");
  await act("assign_khmt");
  await page.getByRole("button", { name: "Đóng", exact: true }).last().click();
  await page.getByRole("button", { name: "FI Dashboard", exact: true }).click();
  await page.goto(`/xuong/fi?tab=dashboard&nam=${year}`);
  await expect(page.getByText(`Năm ${year}`, { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "TBCH tháng 7", exact: true })).toHaveText("1");
  await page.getByRole("button", { name: "TBCH tháng 7", exact: true }).click();
  await expect(page.getByText("Sáng kiến kiểm thử", { exact: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("fi-dashboard.png"), fullPage: true });
});
