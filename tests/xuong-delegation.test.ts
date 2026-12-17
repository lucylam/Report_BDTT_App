import { describe, expect, it } from "vitest";
import { toAuditRow } from "@/lib/xuong/audit";
import {
  auditActorLabel,
  buildDelegationView,
  canManageDelegation,
  delegationDays,
  onBehalfOf,
  revokePlan,
  validateDelegation
} from "@/lib/xuong/delegation";
import { canEditLeaveRow, checkPlanAction } from "@/lib/xuong/leave/workflow";
import { getXuongNavigation } from "@/lib/xuong/navigation";
import { canXuong, unitHeadTitle, xuongRoleLabel } from "@/lib/xuong/permissions";
import { canSendWeekly } from "@/lib/xuong/weekly/access";
import type { XuongActor, XuongRoleAssignment } from "@/lib/xuong/types";

const TODAY = "2026-12-17";
const role = (
  r: XuongRoleAssignment["role"],
  scopeUnitId: string | null = null,
  extra: Partial<XuongRoleAssignment> = {}
): XuongRoleAssignment => ({ role: r, scopeUnitId, validFrom: "2026-01-01", validTo: null, ...extra });
const mk = (employeeId: string, unitId: string, roles: XuongRoleAssignment[] = []): XuongActor => ({
  employeeId, profileId: "p", fullName: employeeId, title: "", workMode: "office", unitId, unitName: null, roles
});

const head = mk("000332", "tbdl", [role("unit_head", "tbdl")]);
/** Được Đội trưởng TBĐL ủy quyền 17–20/12. */
const deputy = mk("000248", "tbdl", [
  role("unit_head", "tbdl", { id: "uq-1", validFrom: "2026-12-17", validTo: "2026-12-20", delegatedBy: "000332" })
]);
const ktv = mk("000329", "tbdl");
const qd = mk("000101", "nvx", [role("manager")]);
const admin = mk("001496", "nvx", [role("admin")]);
const loi = mk("000103", "tructa", [role("unit_head", "tructa"), role("crew_head", "tructa", { scopeCrew: 4 })]);
const doi = mk("000099", "tructa", [role("crew_head", "tructa", { scopeCrew: 1 })]);

describe("người được ủy quyền có toàn quyền Đội trưởng trong thời hạn", () => {
  it("trong hạn: sửa/duyệt kế hoạch tháng, gửi báo cáo tuần", () => {
    expect(canXuong(deputy, "plan.editUnit", { unitId: "tbdl", today: TODAY })).toBe(true);
    expect(canXuong(deputy, "plan.approveL1", { unitId: "tbdl", today: TODAY })).toBe(true);
    expect(canSendWeekly(deputy, "tbdl", TODAY)).toBe(true);
    expect(canXuong(deputy, "plan.editUnit", { unitId: "tbch", today: TODAY })).toBe(false);
  });
  it("hết hạn hoặc chưa tới ngày: hết quyền", () => {
    expect(canXuong(deputy, "plan.editUnit", { unitId: "tbdl", today: "2026-12-21" })).toBe(false);
    expect(canSendWeekly(deputy, "tbdl", "2026-12-16")).toBe(false);
  });
  it("Đội trưởng vẫn giữ quyền khi đã ủy quyền", () => {
    expect(canSendWeekly(head, "tbdl", TODAY)).toBe(true);
  });
});

describe("ai được tạo ủy quyền", () => {
  it("Đội/Tổ trưởng chính thức, QĐ, admin; người được ủy quyền thì không", () => {
    expect(canManageDelegation(head, "tbdl", TODAY)).toBe(true);
    expect(canManageDelegation(head, "tbch", TODAY)).toBe(false);
    expect(canManageDelegation(deputy, "tbdl", TODAY)).toBe(false);
    expect(canManageDelegation(ktv, "tbdl", TODAY)).toBe(false);
    expect(canManageDelegation(qd, "tructa", TODAY)).toBe(true);
    expect(canManageDelegation(admin, "tbch", TODAY)).toBe(true);
    expect(canManageDelegation(qd, "nvx", TODAY)).toBe(false);
    expect(canManageDelegation(loi, "tructa", TODAY)).toBe(true);
  });
});

describe("kiểm một lần ủy quyền", () => {
  const base = {
    actorId: "000332",
    unitId: "tbdl",
    employeeId: "000248",
    employeeUnitId: "tbdl",
    employeeIsOfficialHead: false,
    validFrom: "2026-12-18",
    validTo: "2026-12-24",
    existing: [],
    today: TODAY
  };
  it("hợp lệ", () => expect(validateDelegation(base)).toBeNull());
  it("tối đa 30 ngày tính cả hai đầu", () => {
    expect(delegationDays("2026-12-18", "2027-01-16")).toBe(30);
    expect(validateDelegation({ ...base, validTo: "2027-01-16" })).toBeNull();
    expect(validateDelegation({ ...base, validTo: "2027-01-17" })).toMatch(/30 ngày/);
  });
  it("chặn: người ngoài đơn vị, tự ủy quyền, ngày quá khứ, đảo ngày", () => {
    expect(validateDelegation({ ...base, employeeUnitId: "tbch" })).toMatch(/trong đơn vị/);
    expect(validateDelegation({ ...base, employeeId: "000332" })).toMatch(/Không tự/);
    expect(validateDelegation({ ...base, validFrom: "2026-12-16" })).toMatch(/trước hôm nay/);
    expect(validateDelegation({ ...base, validTo: "2026-12-17" })).toMatch(/Ngày kết thúc/);
    expect(validateDelegation({ ...base, employeeIsOfficialHead: true })).toMatch(/đã có quyền/);
  });
  it("1 người/đơn vị cùng lúc: chặn khoảng ngày chồng nhau", () => {
    const existing = [{ id: "x", employeeId: "000329", validFrom: "2026-12-20", validTo: "2026-12-22" }];
    expect(validateDelegation({ ...base, existing })).toMatch(/đã có người/);
    expect(validateDelegation({ ...base, existing, validFrom: "2026-12-23", validTo: "2026-12-25" })).toBeNull();
  });
});

describe("thu hồi", () => {
  it("chưa bắt đầu → xóa; đang hiệu lực → hết quyền từ hôm sau; đã hết → báo", () => {
    expect(revokePlan({ validFrom: "2026-12-18", validTo: "2026-12-20" }, TODAY)).toEqual({ kind: "delete" });
    expect(revokePlan({ validFrom: "2026-12-17", validTo: "2026-12-20" }, TODAY)).toEqual({ kind: "end", validTo: TODAY });
    expect(revokePlan({ validFrom: "2026-12-01", validTo: "2026-12-10" }, TODAY)).toEqual({ kind: "ended" });
  });
});

describe("nhật ký ghi “thay mặt”", () => {
  it("người được ủy quyền: gắn uyQuyen; Đội trưởng, QĐ: không", () => {
    expect(onBehalfOf(deputy, "tbdl", TODAY)).toEqual({ id: "uq-1", thay: "000332", donVi: "tbdl" });
    expect(onBehalfOf(head, "tbdl", TODAY)).toBeUndefined();
    expect(onBehalfOf(qd, "tbdl", TODAY)).toBeUndefined();
    expect(onBehalfOf(deputy, "tbdl", "2026-12-25")).toBeUndefined();
  });
  it("toAuditRow gộp uyQuyen vào new_value", () => {
    const row = toAuditRow({
      actorId: "000248",
      entity: "wr_reports",
      entityId: "r1",
      action: "submit",
      newValue: { status: "sent" },
      onBehalf: { id: "uq-1", thay: "000332", donVi: "tbdl" }
    });
    expect(row.new_value).toEqual({ status: "sent", uyQuyen: { id: "uq-1", thay: "000332", donVi: "tbdl" } });
    expect(toAuditRow({ actorId: "a", entity: "e", entityId: "1", action: "x" }).new_value).toBeNull();
  });
  it("hiển thị tên “(thay …)”", () => {
    const names = new Map([["000332", "Nguyễn Thanh Hải"]]);
    expect(auditActorLabel("Trần Chí Bằng", { uyQuyen: { thay: "000332" } }, (id) => names.get(id))).toBe(
      "Trần Chí Bằng (thay Nguyễn Thanh Hải)"
    );
    expect(auditActorLabel("Trần Chí Bằng", { status: "sent" }, () => undefined)).toBe("Trần Chí Bằng");
  });
});

describe("Tổ trưởng kíp (Tổ trực ca)", () => {
  const plan = (status: "draft" | "pending" | "approved" | "returned") => ({ unitId: "tructa", status });
  it("sửa dòng thành viên kíp mình khi bảng đang nhập/bị trả lại", () => {
    expect(canEditLeaveRow(doi, plan("draft"), "000467", TODAY, 1)).toBe(true);
    expect(canEditLeaveRow(doi, plan("returned"), "000467", TODAY, 1)).toBe(true);
    expect(canEditLeaveRow(doi, plan("draft"), "000328", TODAY, 2)).toBe(false);
    expect(canEditLeaveRow(doi, plan("pending"), "000467", TODAY, 1)).toBe(false);
    expect(canEditLeaveRow(doi, plan("approved"), "000467", TODAY, 1)).toBe(false);
  });
  it("Tổ trưởng kíp không duyệt cấp 1; Tổ trưởng TC (Lợi) sửa cả tổ và duyệt", () => {
    const ctx = { plan: plan("draft"), rowOwnerIds: [], errorCount: 0, today: TODAY };
    expect(checkPlanAction("approveL1", { ...ctx, actor: doi }).ok).toBe(false);
    expect(checkPlanAction("approveL1", { ...ctx, actor: loi }).ok).toBe(true);
    expect(canEditLeaveRow(loi, plan("pending"), "000467", TODAY, 1)).toBe(true);
  });
  it("nhãn", () => {
    expect(xuongRoleLabel("crew_head", "tructa", 3)).toBe("Tổ trưởng kíp 3");
    expect(unitHeadTitle("tructa")).toBe("Tổ trưởng TC");
  });
});

describe("trang Ủy quyền", () => {
  const rows = [
    { id: "uq-1", employee_id: "000248", scope_unit_id: "tbdl", valid_from: "2026-12-17", valid_to: "2026-12-20", delegated_by: "000332", note: null },
    { id: "uq-0", employee_id: "000329", scope_unit_id: "tbdl", valid_from: "2026-10-01", valid_to: "2026-10-05", delegated_by: "000332", note: null }
  ];
  const input = {
    today: TODAY,
    units: [{ id: "tbdl", name: "Đội TB Đo lường" }, { id: "tbch", name: "Đội TB Chấp hành" }],
    members: [
      { id: "000332", fullName: "Hải", title: "Đội trưởng", unitId: "tbdl" },
      { id: "000248", fullName: "Bằng", title: "Tổ trưởng", unitId: "tbdl" },
      { id: "000329", fullName: "Hiền", title: "KTV", unitId: "tbdl" }
    ],
    rows,
    officialHeads: new Map([["tbdl", ["000332"]]]),
    nameOf: (id: string) => ({ "000332": "Hải", "000248": "Bằng" })[id],
    headTitleOf: unitHeadTitle
  };
  it("Đội trưởng thấy đơn vị mình, danh sách chọn bỏ chính mình; ủy quyền cũ quá 30 ngày ẩn", () => {
    const view = buildDelegationView({ ...input, actor: head });
    expect(view.units.map((u) => u.id)).toEqual(["tbdl"]);
    expect(view.units[0].members.map((m) => m.id)).toEqual(["000248", "000329"]);
    expect(view.units[0].delegations.map((d) => d.id)).toEqual(["uq-1"]);
    expect(view.units[0].delegations[0]).toMatchObject({ state: "active", canRevoke: true, delegatedByName: "Hải" });
  });
  it("người được ủy quyền chỉ thấy phần của mình", () => {
    const view = buildDelegationView({ ...input, actor: deputy });
    expect(view.units).toEqual([]);
    expect(view.mine.map((d) => d.id)).toEqual(["uq-1"]);
  });
  it("menu có mục Ủy quyền cho Đội trưởng và người được ủy quyền, không cho KTV", () => {
    const has = (a: XuongActor) => getXuongNavigation(a, []).some((g) => g.items.some((i) => i.key === "delegate"));
    expect(has(head)).toBe(true);
    // Như giao diện: vai trò lấy từ /me (đang hiệu lực), validFrom đặt sớm.
    const navDeputy = mk("000248", "tbdl", [role("unit_head", "tbdl", { validFrom: "0000-01-01", validTo: null, delegatedBy: "000332" })]);
    expect(has(navDeputy)).toBe(true);
    expect(has(ktv)).toBe(false);
  });
});
