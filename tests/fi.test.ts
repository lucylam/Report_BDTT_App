import { describe, expect, it, vi } from "vitest";
import { fiAllowedActions, fiNextStatus } from "@/lib/xuong/fi/workflow";
import { buildFiMatrix, fiRegistrationPeriod } from "@/lib/xuong/fi/dashboard";
import { fiScheduledChange } from "@/lib/xuong/fi/writePlan";
import { createFi, writeFi } from "@/lib/xuong/fi/write";
import type { FiContext } from "@/lib/xuong/fi/server";

const actor = { role: "staff", employeeId: "000001", unitId: "tbch" };
const item = { author_employee_id: "000002", created_by: "000002", status: "submitted", org_unit_id: "tbch" };
describe("Quyền FI", () => {
  const expected: Record<string, string[]> = {
    draft: ["submit", "cancel"],
    submitted: ["submit", "cancel", "review", "request_info", "approve", "defer", "reject"],
    reviewed: ["approve", "reject", "defer", "cancel"],
    need_more_info: ["submit", "cancel"],
    approved: ["approve", "reject", "defer", "complete"],
    deferred: ["approve", "reject", "defer"],
    rejected: ["approve", "reject", "defer"],
    completed: [],
    cancelled: []
  };
  for (const [status, list] of Object.entries(expected))
    it("Kiểm tra mọi thao tác khi " + status, () => {
      for (const action of [
        "submit",
        "cancel",
        "review",
        "request_info",
        "approve",
        "defer",
        "reject",
        "complete"
      ]) {
        expect(Boolean(fiNextStatus(status, action))).toBe(list.includes(action));
        for (const role of [
          "staff",
          "team_account",
          "fi_coordinator",
          "fi_admin",
          "workshop_leader",
          "admin"
        ]) {
          const result = fiAllowedActions({ ...actor, role }, { ...item, status });
          const mayReview = ["fi_admin", "fi_coordinator"].includes(role) && status !== "draft";
          const permitted = mayReview && (role === "fi_admin" || !["cancel", "submit"].includes(action));
          expect(result.some((a) => a === action)).toBe(permitted && list.includes(action));
        }
      }
    });
  it("tác giả sửa, hủy được khi chưa qua thẩm định", () => {
    const own = { ...item, author_employee_id: actor.employeeId };
    for (const status of ["draft", "submitted", "need_more_info"]) {
      const list = fiAllowedActions(actor, { ...own, status });
      expect(list).toContain("edit");
      expect(list).toContain("cancel");
    }
    for (const status of ["reviewed", "approved", "deferred"]) {
      const list = fiAllowedActions(actor, { ...own, status });
      expect(list).not.toContain("edit");
      expect(list).not.toContain("cancel");
    }
  });
  it("chặn tự duyệt và gán tháng ngoài tổ", () => {
    expect(
      fiAllowedActions({ ...actor, role: "fi_coordinator" }, { ...item, created_by: actor.employeeId })
    ).not.toContain("approve");
    expect(
      fiAllowedActions({ ...actor, role: "team_account", unitId: "tbdl" }, { ...item, status: "approved" })
    ).not.toContain("assign_khmt");
  });
  it("kiểm quyền server trước khi gọi hàm ghi", async () => {
    const response = { data: item, error: null };
    const query = { select: () => query, eq: () => query, maybeSingle: async () => response };
    const rpc = vi.fn();
    const ctx = { actor, role: "staff", supabase: { from: () => query, rpc } } as unknown as FiContext;
    await expect(writeFi(ctx, "test", "approve", { revision: 1 })).rejects.toMatchObject({ status: 403 });
    await expect(createFi({ ...ctx, role: "workshop_leader" }, {}, null)).rejects.toMatchObject({
      status: 403
    });
    response.data = { ...item, status: "draft" };
    await expect(
      writeFi({ ...ctx, role: "fi_admin" }, "test", "delete", { revision: 1 })
    ).rejects.toMatchObject({ status: 404 });
    expect(rpc).not.toHaveBeenCalled();
  });
});
it("ma trận loại nháp và ưu tiên định mức đã chốt", () => {
  const row = {
    ...item,
    status: "approved",
    consider_for_khmt: true,
    khmt_year: 2026,
    khmt_month: 7,
    registration_month: 4,
    registration_year: 2026
  };
  const assessment = { org_unit_id: "tbch", year: 2026, month: 7, assessment: "excellent" };
  const cells = buildFiMatrix(
    [row, { ...row, status: "draft" }],
    [assessment],
    [{ ...assessment, status: "finalized", required_count: 0 }],
    2026,
    "2026-08-01"
  );
  expect(cells).toHaveLength(48);
  expect(cells[6]).toMatchObject({
    khmt_count: 1,
    registered_count: 0,
    required_count: 0,
    allocation_status: "matched"
  });
  expect(cells[3].registered_count).toBe(1);
  expect(
    fiRegistrationPeriod({
      created_at: "2025-12-31T23:59:00Z",
      status_history: [{ comments: { registration_month: "3", registration_year: 2024 } }]
    })
  ).toEqual({ month: 3, year: 2024 });
});
it("tự hoàn thành đúng ngày và giữ sáng kiến tạm dừng", () => {
  const row = {
    status: "approved",
    completion_plan: "Dự kiến hoàn thành 10/07/2026",
    execution_status: "in_progress",
    completed_at: null
  };
  expect(fiScheduledChange(row, "2026-07-10")?.execution_status).toBe("auto_completed");
  expect(fiScheduledChange({ ...row, execution_status: "paused" }, "2026-07-11")).toBeNull();
  expect(
    fiScheduledChange({ ...row, completion_plan: "Đã hoàn thành 10/07/2026" }, "2026-07-09")?.execution_status
  ).toBe("in_progress");
});
describe("Tài liệu FI", () => {
  it("nhận PDF và Office theo chữ ký tệp, chặn tệp giả", async () => {
    const { fiDocumentType } = await import("@/lib/xuong/fi/write");
    expect(fiDocumentType(Buffer.from("%PDF-1.7 ..."), "a.pdf")[0]).toBe("application/pdf");
    const zip = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0]);
    expect(fiDocumentType(zip, "Bao cao.xlsx")[1]).toBe("xlsx");
    expect(() => fiDocumentType(zip, "virus.exe")).toThrow();
    expect(() => fiDocumentType(Buffer.from("MZ......"), "a.pdf")).toThrow();
  });
});
