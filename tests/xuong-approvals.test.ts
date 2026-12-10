import { describe, expect, it } from "vitest";
import { activeApproval, lastApproval, lastReset, toApprovalRow, type ApprovalRecord } from "@/lib/xuong/approvals";
import { planApprovalState, toPlanHeader } from "@/lib/xuong/leave/server";
import { withApprovalFields } from "@/lib/xuong/weekly/server";

const rec = (
  action: ApprovalRecord["action"],
  createdAt: string,
  createdBy: string,
  level: ApprovalRecord["level"] = null,
  reason: string | null = null
): ApprovalRecord => ({ entityId: "p1", action, level, reason, createdAt, createdBy });

describe("core_approvals: luồng duyệt chung (docs/13 mục 3)", () => {
  const history = [
    rec("approve", "2026-11-23T09:00:00Z", "000126", 1),
    rec("approve", "2026-11-24T09:00:00Z", "000101", 2),
    rec("reopen", "2026-11-25T09:00:00Z", "000101", 2, "Sửa ngày 15"),
    rec("approve", "2026-11-26T09:00:00Z", "000126", 1)
  ];

  it("lần duyệt còn hiệu lực chỉ tính sau lần mở lại gần nhất", () => {
    expect(lastReset(history)?.reason).toBe("Sửa ngày 15");
    expect(activeApproval(history, 1)?.createdAt).toBe("2026-11-26T09:00:00Z");
    expect(activeApproval(history, 2)).toBeNull();
  });

  it("không phụ thuộc thứ tự dòng đọc về", () => {
    expect(lastApproval([...history].reverse(), "approve", { level: 1 })?.createdAt).toBe("2026-11-26T09:00:00Z");
  });

  it("trả lại, mở lại, từ chối bắt buộc có lý do", () => {
    const base = { entity: "lv_plans", entityId: "p1", actorId: "000101" } as const;
    expect(() => toApprovalRow({ ...base, action: "return", reason: "  " })).toThrow(/lý do/);
    expect(() => toApprovalRow({ ...base, action: "reopen" })).toThrow(/lý do/);
    expect(() => toApprovalRow({ ...base, action: "reject" })).toThrow(/lý do/);
    expect(toApprovalRow({ ...base, action: "approve", level: 2 })).toEqual({
      entity: "lv_plans",
      entity_id: "p1",
      action: "approve",
      level: 2,
      reason: null,
      created_by: "000101"
    });
  });
});

describe("kế hoạch nghỉ phép: đầu bảng đọc từ core_approvals", () => {
  const plan = { id: "p1", org_unit_id: "tbch", month: "2026-12-01", status: "approved" as const, memo_no: "12/TTr-TBCH" };
  const names = new Map([["000126", "Lý Ngọc Lĩnh"], ["000101", "Quản đốc"]]);

  it("đã duyệt 2 cấp: hiện người và giờ duyệt, số tờ trình", () => {
    const state = planApprovalState([
      rec("approve", "2026-11-23T09:25:00Z", "000126", 1),
      rec("approve", "2026-11-27T08:09:00Z", "000101", 2)
    ]);
    expect(toPlanHeader(plan, names, state)).toMatchObject({
      l1ByName: "Lý Ngọc Lĩnh",
      qdByName: "Quản đốc",
      qdAt: "2026-11-27T08:09:00Z",
      returnReason: null,
      toTrinhNo: "12/TTr-TBCH"
    });
  });

  it("bị trả lại: lý do chỉ hiện khi trạng thái đang là returned", () => {
    const state = planApprovalState([
      rec("approve", "2026-11-23T09:25:00Z", "000126", 1),
      rec("return", "2026-11-24T09:00:00Z", "000101", 2, "Thiếu người trực ngày 24")
    ]);
    expect(state.l1).toBeNull();
    expect(toPlanHeader({ ...plan, status: "returned" }, names, state).returnReason).toBe("Thiếu người trực ngày 24");
    expect(toPlanHeader({ ...plan, status: "draft" }, names, state).returnReason).toBeNull();
  });
});

describe("báo cáo tuần: gửi / nhận / trả lại đọc từ core_approvals", () => {
  const row = {
    id: "r1",
    org_unit_id: "tbdl",
    iso_week: "2026-W49",
    status: "approved" as const,
    source: "gsheet" as const,
    data: null,
    snapshot: null,
    error_count: 0,
    synced_at: null,
    synced_by: null,
    late_minutes: 0
  };

  it("gửi lại sau khi bị trả lại: nhận tính sau lần gửi mới nhất", () => {
    const report = withApprovalFields(row, [
      rec("submit", "2026-12-04T08:00:00Z", "000329"),
      rec("return", "2026-12-04T09:00:00Z", "000101", 2, "Thiếu SCĐX"),
      rec("submit", "2026-12-04T10:00:00Z", "000329"),
      rec("approve", "2026-12-04T11:00:00Z", "000101", 2)
    ]);
    expect(report).toMatchObject({
      sent_at: "2026-12-04T10:00:00Z",
      received_at: "2026-12-04T11:00:00Z",
      returned_at: "2026-12-04T09:00:00Z",
      return_reason: null
    });
  });

  it("đang bị trả lại: có lý do, chưa nhận", () => {
    const report = withApprovalFields({ ...row, status: "returned" }, [
      rec("submit", "2026-12-04T08:00:00Z", "000329"),
      rec("return", "2026-12-04T09:00:00Z", "000101", 2, "Thiếu SCĐX")
    ]);
    expect(report.received_at).toBeNull();
    expect(report.return_reason).toBe("Thiếu SCĐX");
  });
});
