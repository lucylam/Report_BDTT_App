import { describe, expect, it } from "vitest";
import {
  applyCellChanges,
  canDecideLeaveChange,
  canEditLeaveRow,
  canRequestLeaveChange,
  checkPlanAction,
  compareLeavePeople
} from "@/lib/xuong/leave/workflow";
import type { XuongActor, XuongRoleAssignment } from "@/lib/xuong/types";

const TODAY = "2026-12-09";
const role = (r: XuongRoleAssignment["role"], scopeUnitId: string | null = null, validTo: string | null = null): XuongRoleAssignment => ({
  role: r,
  scopeUnitId,
  validFrom: "2026-01-01",
  validTo
});
const mk = (employeeId: string, unitId: string, roles: XuongRoleAssignment[] = []): XuongActor => ({
  employeeId, profileId: "p", fullName: "", title: "", workMode: "HC", unitId, unitName: null, roles
});

const ktv = mk("000331", "tbch");
const lead = mk("000126", "tbch", [role("truong_don_vi", "tbch")]);
const otherLead = mk("000125", "tbhtdk", [role("truong_don_vi", "tbhtdk")]);
const qd = mk("000101", "nvx", [role("quan_doc")]);
const pqd = mk("000999", "nvx", [role("pho_quan_doc", null, "2026-12-31")]);
const summarizer = mk("001496", "nvx", [role("tong_hop"), role("admin")]);
const admin = mk("001496", "nvx", [role("admin")]);

describe("sửa ô theo trạng thái (docs/02 mục 4, docs/03 mục 5)", () => {
  const plan = (status: "nhap" | "cho_qd" | "da_duyet" | "tra_lai", unitId = "tbch") => ({ unitId, status });

  it("CBCNV: chỉ dòng mình, khi đang nhập hoặc bị trả lại", () => {
    expect(canEditLeaveRow(ktv, plan("nhap"), "000331", TODAY)).toBe(true);
    expect(canEditLeaveRow(ktv, plan("tra_lai"), "000331", TODAY)).toBe(true);
    expect(canEditLeaveRow(ktv, plan("nhap"), "000465", TODAY)).toBe(false);
    expect(canEditLeaveRow(ktv, plan("cho_qd"), "000331", TODAY)).toBe(false);
    expect(canEditLeaveRow(ktv, plan("da_duyet"), "000331", TODAY)).toBe(false);
  });

  it("Trưởng đơn vị: cả đơn vị đến khi QĐ duyệt; không sửa đơn vị khác", () => {
    expect(canEditLeaveRow(lead, plan("cho_qd"), "000465", TODAY)).toBe(true);
    expect(canEditLeaveRow(lead, plan("da_duyet"), "000465", TODAY)).toBe(false);
    expect(canEditLeaveRow(otherLead, plan("nhap"), "000465", TODAY)).toBe(false);
  });

  it("QĐ, PQĐ còn hạn ủy quyền: mọi đơn vị; Tổng hợp, admin: không sửa", () => {
    expect(canEditLeaveRow(qd, plan("cho_qd", "tbdl"), "000329", TODAY)).toBe(true);
    expect(canEditLeaveRow(pqd, plan("nhap", "tbdl"), "000329", TODAY)).toBe(true);
    expect(canEditLeaveRow(pqd, plan("nhap", "tbdl"), "000329", "2027-01-05")).toBe(false);
    expect(canEditLeaveRow(summarizer, plan("nhap"), "000331", TODAY)).toBe(false);
    expect(canEditLeaveRow(admin, plan("nhap"), "000331", TODAY)).toBe(false);
  });
});

describe("duyệt 2 cấp", () => {
  const base = { rowOwnerIds: ["000126", "000331"], errorCount: 0, today: TODAY };

  it("trưởng đơn vị duyệt → chờ QĐ; bị chặn khi còn lỗi", () => {
    expect(checkPlanAction("approveL1", { ...base, actor: lead, plan: { unitId: "tbch", status: "nhap" } })).toEqual({ ok: true, nextStatus: "cho_qd" });
    expect(checkPlanAction("approveL1", { ...base, errorCount: 2, actor: lead, plan: { unitId: "tbch", status: "nhap" } })).toMatchObject({ ok: false, status: 400 });
    expect(checkPlanAction("approveL1", { ...base, actor: otherLead, plan: { unitId: "tbch", status: "nhap" } })).toMatchObject({ ok: false, status: 403 });
    expect(checkPlanAction("approveL1", { ...base, actor: qd, plan: { unitId: "tbch", status: "nhap" } })).toMatchObject({ ok: false, status: 403 });
  });

  it("QĐ duyệt bảng chờ QĐ → đã duyệt; chưa qua cấp 1 → không được", () => {
    expect(checkPlanAction("approveL2", { ...base, actor: qd, plan: { unitId: "tbch", status: "cho_qd" } })).toEqual({ ok: true, nextStatus: "da_duyet" });
    expect(checkPlanAction("approveL2", { ...base, actor: qd, plan: { unitId: "tbch", status: "nhap" } })).toMatchObject({ ok: false, status: 409 });
    expect(checkPlanAction("approveL2", { ...base, actor: lead, plan: { unitId: "tbch", status: "cho_qd" } })).toMatchObject({ ok: false, status: 403 });
  });

  it("nvx: QĐ duyệt thẳng từ đang nhập; QĐ tự duyệt bảng có dòng mình (chốt 08/12/2026)", () => {
    const nvx = { ...base, rowOwnerIds: ["000101", "001496"], actor: qd, plan: { unitId: "nvx", status: "nhap" as const } };
    expect(checkPlanAction("approveL2", nvx)).toEqual({ ok: true, nextStatus: "da_duyet" });
    expect(checkPlanAction("approveL1", { ...nvx, actor: lead })).toMatchObject({ ok: false, status: 409 });
  });

  it("PQĐ không tự duyệt bảng có dòng mình", () => {
    const nvx = { ...base, rowOwnerIds: ["000999"], actor: pqd, plan: { unitId: "nvx", status: "nhap" as const } };
    expect(checkPlanAction("approveL2", nvx)).toMatchObject({ ok: false, status: 403 });
  });

  it("trả lại bắt buộc lý do; mở lại bảng đã duyệt chỉ QĐ, bắt buộc lý do", () => {
    const pending = { ...base, actor: qd, plan: { unitId: "tbch", status: "cho_qd" as const } };
    expect(checkPlanAction("return", { ...pending, reason: "  " })).toMatchObject({ ok: false, status: 400 });
    expect(checkPlanAction("return", { ...pending, reason: "Sai ngày" })).toEqual({ ok: true, nextStatus: "tra_lai" });
    const approved = { ...base, actor: qd, plan: { unitId: "tbch", status: "da_duyet" as const } };
    expect(checkPlanAction("reopen", { ...approved, reason: "Đổi lịch BDTT" })).toEqual({ ok: true, nextStatus: "nhap" });
    expect(checkPlanAction("reopen", { ...approved, actor: lead, reason: "x" })).toMatchObject({ ok: false, status: 403 });
  });

  it("xác nhận đã điền: chỉ người có dòng, khi đang nhập", () => {
    expect(checkPlanAction("confirm", { ...base, actor: ktv, plan: { unitId: "tbch", status: "nhap" } })).toMatchObject({ ok: true });
    expect(checkPlanAction("confirm", { ...base, actor: otherLead, plan: { unitId: "tbch", status: "nhap" } })).toMatchObject({ ok: false, status: 403 });
    expect(checkPlanAction("confirm", { ...base, actor: ktv, plan: { unitId: "tbch", status: "cho_qd" } })).toMatchObject({ ok: false, status: 409 });
  });

  it("số tờ trình: trưởng đơn vị, Tổng hợp, QĐ", () => {
    const p = { unitId: "tbch", status: "da_duyet" as const };
    expect(checkPlanAction("setToTrinh", { ...base, actor: lead, plan: p }).ok).toBe(true);
    expect(checkPlanAction("setToTrinh", { ...base, actor: summarizer, plan: p }).ok).toBe(true);
    expect(checkPlanAction("setToTrinh", { ...base, actor: ktv, plan: p }).ok).toBe(false);
  });
});

describe("đề nghị đổi sau khi duyệt", () => {
  it("CBCNV gửi cho dòng mình khi bảng đã duyệt", () => {
    expect(canRequestLeaveChange(ktv, { unitId: "tbch", status: "da_duyet" }, "000331", TODAY)).toBe(true);
    expect(canRequestLeaveChange(ktv, { unitId: "tbch", status: "nhap" }, "000331", TODAY)).toBe(false);
    expect(canRequestLeaveChange(ktv, { unitId: "tbch", status: "da_duyet" }, "000465", TODAY)).toBe(false);
  });

  it("trưởng đơn vị/QĐ duyệt; không tự duyệt đề nghị của mình (trừ QĐ)", () => {
    expect(canDecideLeaveChange(lead, "tbch", "000331", TODAY)).toBe(true);
    expect(canDecideLeaveChange(lead, "tbch", "000126", TODAY)).toBe(false);
    expect(canDecideLeaveChange(otherLead, "tbch", "000331", TODAY)).toBe(false);
    expect(canDecideLeaveChange(qd, "tbch", "000331", TODAY)).toBe(true);
    expect(canDecideLeaveChange(qd, "nvx", "000101", TODAY)).toBe(true);
    expect(canDecideLeaveChange(ktv, "tbch", "000465", TODAY)).toBe(false);
  });
});

describe("áp thay đổi ô", () => {
  it("bỏ ô ngoài tháng, gộp thay đổi trùng ô, bỏ thay đổi không đổi giá trị", () => {
    const result = applyCellChanges(["NM", "NM", ""], [
      { day: 0, value: "P" },
      { day: 0, value: "NM" },
      { day: 1, value: "CT" },
      { day: 2, value: "" },
      { day: 9, value: "P" },
      { day: -1, value: "P" }
    ]);
    expect(result.cells).toEqual(["NM", "CT", ""]);
    expect(result.changed).toEqual([{ day: 1, old: "NM", value: "CT" }]);
  });
});

describe("thứ tự dòng", () => {
  it("chức danh rồi tên (chữ cuối)", () => {
    const list = [
      { id: "3", title: "Kỹ thuật viên", fullName: "Hồ Đức Trung" },
      { id: "2", title: "Kỹ thuật viên", fullName: "Trương Đức Anh" },
      { id: "1", title: "Kỹ sư", fullName: "Phạm Văn Tuyên" },
      { id: "0", title: "Đội trưởng", fullName: "Lý Ngọc Lĩnh" }
    ].sort(compareLeavePeople);
    expect(list.map((item) => item.id)).toEqual(["0", "1", "2", "3"]);
  });
});
