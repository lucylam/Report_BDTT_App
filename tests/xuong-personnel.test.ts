import { describe, expect, it } from "vitest";
import { pickCurrentAssignment } from "@/lib/xuong/actor";
import { toAuditRow, writeXuongAudit } from "@/lib/xuong/audit";
import { countUnavailable, getXuongNavigation } from "@/lib/xuong/navigation";
import { buildPersonnelView, type DbPersonnelRows } from "@/lib/xuong/personnel";
import type { XuongActor } from "@/lib/xuong/types";

const TODAY = "2026-12-09";
const rows: DbPersonnelRows = {
  units: [
    { id: "xdk", name: "Xưởng Điều khiển", short_name: "XĐK", kind: "workshop", parent_id: null, sort: 0 },
    { id: "tbch", name: "Đội TB Chấp hành", short_name: "TBCH", kind: "team", parent_id: "xdk", sort: 1 },
    { id: "tbdl", name: "Đội TB Đo lường", short_name: "TBĐL", kind: "team", parent_id: "xdk", sort: 3 }
  ],
  employees: [
    { id: "000126", full_name: "Lý Ngọc Lĩnh", title: "Đội trưởng", work_mode: "office", auth_user_id: "u1" },
    { id: "000329", full_name: "Huỳnh Chí Hiền", title: "Kỹ thuật viên", work_mode: "office", auth_user_id: null },
    { id: "000332", full_name: "Nguyễn Thanh Hải", title: "Đội trưởng", work_mode: "office", auth_user_id: "u3" }
  ],
  assignments: [
    { employee_id: "000126", org_unit_id: "tbch", crew: null, valid_from: "2026-01-01", valid_to: null },
    { employee_id: "000329", org_unit_id: "tbch", crew: null, valid_from: "2025-01-01", valid_to: "2025-12-31" },
    { employee_id: "000329", org_unit_id: "tbdl", crew: null, valid_from: "2026-01-01", valid_to: null },
    { employee_id: "000332", org_unit_id: "tbdl", crew: null, valid_from: "2026-01-01", valid_to: null }
  ],
  roles: [
    { employee_id: "000126", role: "unit_head", scope_unit_id: "tbch", valid_from: "2026-01-01", valid_to: null },
    { employee_id: "000332", role: "unit_head", scope_unit_id: "tbdl", valid_from: "2026-01-01", valid_to: null }
  ]
};
const mk = (employeeId: string, unitId: string, roles: XuongActor["roles"] = []): XuongActor => ({
  employeeId, profileId: "p", fullName: "", title: "", workMode: "office", unitId, unitName: null, roles
});

describe("danh sách nhân sự theo phạm vi", () => {
  it("KTV chỉ thấy đơn vị mình, không thấy vai trò người khác, không thấy tình trạng tài khoản", () => {
    const view = buildPersonnelView(rows, mk("000329", "tbdl"), TODAY);
    expect(view.employees.map((e) => e.id).sort()).toEqual(["000329", "000332"]);
    expect(view.employees.every((e) => e.unitId === "tbdl")).toBe(true);
    expect(view.employees.find((e) => e.id === "000332")?.roles).toEqual([]);
    expect(view.employees.every((e) => e.hasAccount === false)).toBe(true);
    expect(view.showRoles).toBe(false);
  });

  it("phân công cũ hết hạn không còn tính", () => {
    const view = buildPersonnelView(rows, mk("000329", "tbdl"), TODAY);
    expect(view.employees.find((e) => e.id === "000329")?.unitId).toBe("tbdl");
  });

  it("QĐ thấy toàn Xưởng, vai trò và tình trạng tài khoản", () => {
    const qd = mk("000101", "nvx", [{ role: "manager", scopeUnitId: null, validFrom: "2026-01-01", validTo: null }]);
    const view = buildPersonnelView(rows, qd, TODAY);
    expect(view.employees).toHaveLength(3);
    expect(view.showRoles).toBe(true);
    expect(view.employees.find((e) => e.id === "000126")?.hasAccount).toBe(true);
    expect(view.employees.find((e) => e.id === "000329")?.hasAccount).toBe(false);
    expect(view.employees[0]?.unitId).toBe("tbch");
  });
});

describe("đơn vị hiện tại", () => {
  it("chọn phân công còn hiệu lực mới nhất", () => {
    const picked = pickCurrentAssignment(
      [
        { org_unit_id: "tbch", valid_from: "2025-01-01", valid_to: "2025-12-31", core_org_units: null },
        { org_unit_id: "tbdl", valid_from: "2026-01-01", valid_to: null, core_org_units: { name: "Đội TB Đo lường" } }
      ],
      TODAY
    );
    expect(picked?.org_unit_id).toBe("tbdl");
    expect(pickCurrentAssignment([], TODAY)).toBeNull();
  });
});

describe("nhật ký core_audit_log", () => {
  it("chuẩn hóa dòng nhật ký", () => {
    expect(toAuditRow({ actorId: "000101", entity: " lv_plans ", entityId: "1", action: "approve", reason: "  " }))
      .toEqual({ created_by: "000101", entity: "lv_plans", entity_id: "1", action: "approve", old_value: null, new_value: null, reason: null });
    expect(() => toAuditRow({ actorId: null, entity: "", entityId: "1", action: "x" })).toThrow();
  });

  it("ghi qua supabase insert", async () => {
    const inserted: unknown[] = [];
    const fake = {
      from: (table: string) => ({
        insert: async (payload: unknown) => {
          inserted.push({ table, payload });
          return { error: null };
        }
      })
    };
    const result = await writeXuongAudit(fake as never, {
      actorId: "000101", entity: "lv_plan_rows", entityId: "9", action: "update", oldValue: { a: 1 }, newValue: { a: 2 }
    });
    expect(result.error).toBeNull();
    expect(inserted).toHaveLength(1);
    expect((inserted[0] as { table: string }).table).toBe("core_audit_log");
  });
});

describe("menu Cổng Xưởng", () => {
  it("nhóm Nhiệm vụ Xưởng mở BDTT khi được cấp; nhóm Quản trị chỉ cho người có quyền", () => {
    const ktv = getXuongNavigation(mk("000329", "tbdl"), [
      { key: "bdtt", label: "Bảo dưỡng tổng thể", shortLabel: "BDTT", icon: "workorder", href: "/worker" }
    ]);
    expect(ktv.map((g) => g.label)).toEqual(["Chung", "Công việc", "Nhiệm vụ Xưởng", "Nhân sự"]);
    expect(countUnavailable(ktv)).toBeGreaterThan(0);
    expect(ktv.flatMap((g) => g.items).find((i) => i.key === "module-bdtt")?.href).toBe("/worker");
    const admin = getXuongNavigation(
      mk("001496", "nvx", [{ role: "admin", scopeUnitId: null, validFrom: "2026-01-01", validTo: null }])
    );
    expect(admin.map((g) => g.label)).toContain("Quản trị");
  });
});
