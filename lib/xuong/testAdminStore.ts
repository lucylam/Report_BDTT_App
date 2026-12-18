import { delegationUnits, canXuong, getXuongToday, hasXuongRole, isXuongManager } from "@/lib/xuong/permissions";
import { SEED_PERSONNEL_ROWS } from "@/lib/xuong/testPersonas";
import type { XuongActor, XuongRole } from "@/lib/xuong/types";

const TEST_ADMIN_KEY = "xuong_test_admin_v1";

interface TestRoleRecord {
  readonly id: string;
  readonly employeeId: string;
  readonly role: XuongRole;
  readonly scopeUnitId: string | null;
  readonly validFrom: string;
  readonly validTo: string | null;
  readonly delegatedBy: string | null;
  readonly note: string | null;
}

interface TestAccountState {
  readonly active: boolean;
  readonly mustChangePassword: boolean;
}

interface TestAuditEntry {
  readonly id: number;
  readonly at: string;
  readonly actorId: string | null;
  readonly actorName: string;
  readonly entity: string;
  readonly entityId: string;
  readonly action: string;
  readonly oldValue: unknown;
  readonly newValue: unknown;
  readonly reason: string | null;
}

interface TestAdminDb {
  roles: TestRoleRecord[];
  accounts: Record<string, TestAccountState>;
  audit: TestAuditEntry[];
  seq: number;
}

const seedTestAdminDb = (): TestAdminDb => {
  const accounts: Record<string, TestAccountState> = {};
  for (const emp of SEED_PERSONNEL_ROWS.employees) {
    accounts[emp.id] = { active: true, mustChangePassword: false };
  }
  return {
    roles: SEED_PERSONNEL_ROWS.roles.map((r, idx) => ({
      id: `seed-role-${idx + 1}`,
      employeeId: r.employee_id,
      role: r.role,
      scopeUnitId: r.scope_unit_id,
      validFrom: r.valid_from,
      validTo: r.valid_to,
      delegatedBy: null,
      note: "Vai trò khởi tạo"
    })),
    accounts,
    audit: [
      {
        id: 1,
        at: new Date(Date.now() - 2 * 3600_000).toISOString(),
        actorId: "001496",
        actorName: "Lâm Phùng Phước Vinh",
        entity: "core_role_assignments",
        entityId: "seed-role-3",
        action: "grant_role",
        oldValue: null,
        newValue: { employeeId: "001496", role: "admin" },
        reason: "Khởi tạo Quản trị hệ thống Cổng Xưởng"
      },
      {
        id: 2,
        at: new Date(Date.now() - 45 * 60_000).toISOString(),
        actorId: "000101",
        actorName: "Quách Kía",
        entity: "lv_plans",
        entityId: "tbch",
        action: "approve",
        oldValue: { status: "pending" },
        newValue: { status: "approved" },
        reason: "Duyệt kế hoạch nghỉ phép tháng"
      }
    ],
    seq: 10
  };
};

const loadAdminDb = (): TestAdminDb => {
  if (typeof window === "undefined") return seedTestAdminDb();
  try {
    const raw = window.localStorage.getItem(TEST_ADMIN_KEY);
    if (raw) return JSON.parse(raw) as TestAdminDb;
  } catch {
    // ignore corrupt cache
  }
  const fresh = seedTestAdminDb();
  saveAdminDb(fresh);
  return fresh;
};

const saveAdminDb = (db: TestAdminDb): void => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TEST_ADMIN_KEY, JSON.stringify(db));
  } catch {
    // ignore quota error
  }
};

export const resetTestAdminCache = (): void => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(TEST_ADMIN_KEY);
  } catch {
    // ignore
  }
};

const jsonRes = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" }
  });

const usernameForEmployee = (id: string, fullName: string): string => {
  if (id === "001496") return "vinhlpp";
  if (id === "000101") return "kiaq";
  const parts = fullName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim()
    .split(/\s+/);
  const last = parts[parts.length - 1] ?? "user";
  const initials = parts
    .slice(0, -1)
    .map((p) => p[0] ?? "")
    .join("");
  return `${last}${initials}`;
};

export const handleTestAdminRequest = async (
  path: string,
  method: string,
  url: URL,
  readBody: <T>() => T,
  actor: XuongActor
): Promise<Response | null> => {
  const today = getXuongToday();

  if (path === "/api/auth/admin-reset-password" && method === "POST") {
    if (!canXuong(actor, "account.resetPassword", { today })) {
      return jsonRes(
        { ok: false, error: "Chỉ Quản trị hệ thống (admin) mới được đặt lại mật khẩu tài khoản." },
        403
      );
    }
    const body = readBody<{ username?: string; reason?: string }>();
    const username = body.username?.trim().toLowerCase() ?? "";
    if (!username) return jsonRes({ ok: false, error: "Thiếu tài khoản cần đặt lại mật khẩu." }, 400);

    const db = loadAdminDb();
    const emp = SEED_PERSONNEL_ROWS.employees.find(
      (e) => usernameForEmployee(e.id, e.full_name) === username
    );
    if (!emp) return jsonRes({ ok: false, error: "Không tìm thấy tài khoản." }, 404);
    const curState = db.accounts[emp.id] ?? { active: true, mustChangePassword: false };
    if (!curState.active) return jsonRes({ ok: false, error: "Tài khoản chưa được kích hoạt." }, 400);

    db.accounts[emp.id] = { active: true, mustChangePassword: true };
    db.seq += 1;
    db.audit.unshift({
      id: db.seq,
      at: new Date().toISOString(),
      actorId: actor.employeeId,
      actorName: actor.fullName,
      entity: "auth_account",
      entityId: emp.id,
      action: "reset_password",
      oldValue: { username },
      newValue: { username, must_change_password: true },
      reason: body.reason?.trim() || "Đặt lại mật khẩu mặc định"
    });
    saveAdminDb(db);
    return jsonRes({ ok: true, username, mustChangePassword: true });
  }

  if (path === "/api/xuong/quan-tri/vai-tro") {
    const canManageRoles = canXuong(actor, "role.manage", { today });
    const delegateUnits = delegationUnits(actor, today);
    const canResetPassword = canXuong(actor, "account.resetPassword", { today });
    if (method === "GET") {
      if (!canXuong(actor, "role.viewDelegations", { today }) && !canResetPassword) {
        return jsonRes({ ok: false, error: "Bạn không có quyền truy cập quản trị vai trò và tài khoản." }, 403);
      }
      const db = loadAdminDb();
      const unitByEmp = new Map(SEED_PERSONNEL_ROWS.assignments.map((a) => [a.employee_id, a.org_unit_id]));
      const unitNameMap = new Map(SEED_PERSONNEL_ROWS.units.map((u) => [u.id, u.name]));
      return jsonRes({
        ok: true,
        today,
        actorEmployeeId: actor.employeeId,
        permissions: {
          canManageRoles,
          delegateUnits,
          canManageAdminRole: hasXuongRole(actor, "admin", null, today),
          canResetPassword,
          canManageAccountStatus: canXuong(actor, "account.manageStatus", { today })
        },
        units: SEED_PERSONNEL_ROWS.units.map((u) => ({
          id: u.id,
          name: u.name,
          shortName: u.short_name,
          kind: u.kind,
          parentId: u.parent_id,
          sort: u.sort
        })),
        employees: SEED_PERSONNEL_ROWS.employees.filter(e => canManageRoles || isXuongManager(actor, today) || unitByEmp.get(e.id) === actor.unitId).map((e) => {
          const unitId = unitByEmp.get(e.id) ?? null;
          const acc = db.accounts[e.id] ?? { active: true, mustChangePassword: false };
          return {
            id: e.id,
            fullName: e.full_name,
            title: e.title,
            unitId,
            unitName: unitId ? unitNameMap.get(unitId) ?? unitId : null,
            username: canManageRoles ? usernameForEmployee(e.id, e.full_name) : null,
            accountActive: canManageRoles ? acc.active : null,
            mustChangePassword: canManageRoles && acc.mustChangePassword,
            roles: db.roles.filter((r) => r.employeeId === e.id && (r.validTo === null || r.validTo >= today) && (canManageRoles || !!r.delegatedBy))
          };
        })
      });
    }

    if (method === "POST") {
      if (!canManageRoles && !delegateUnits.length) {
        return jsonRes({ ok: false, error: "Bạn không có quyền gán hoặc ủy quyền vai trò." }, 403);
      }
      const body = readBody<{
        employeeId?: string;
        role?: XuongRole;
        scopeUnitId?: string | null;
        validFrom?: string;
        validTo?: string | null;
        note?: string;
      }>();
      const employeeId = body.employeeId?.trim() ?? "";
      const role = body.role;
      const scopeUnitId = role === "unit_head" ? body.scopeUnitId?.trim() || null : null;
      const validFrom = body.validFrom?.trim() || today;
      const validTo = body.validTo?.trim() || null;
      const note = body.note?.trim() || null;
      if (!employeeId || !role) return jsonRes({ ok: false, error: "Thiếu thông tin gán vai trò." }, 400);
      if (role === "admin" && !hasXuongRole(actor, "admin", null, today)) {
        return jsonRes({ ok: false, error: "Chỉ Quản trị hệ thống (admin) mới được gán vai trò admin." }, 403);
      }
      if (role === "unit_head" && !scopeUnitId) {
        return jsonRes({ ok: false, error: "Vai trò Trưởng đơn vị phải chọn đơn vị phụ trách." }, 400);
      }

      if (validTo && role === "unit_head") {
        if (!scopeUnitId || !delegateUnits.includes(scopeUnitId) || employeeId === actor.employeeId || validTo < validFrom ||
          !SEED_PERSONNEL_ROWS.assignments.some(a => a.employee_id === employeeId && a.org_unit_id === scopeUnitId))
          return jsonRes({ ok: false, error: "Chỉ Đội trưởng được ủy quyền trong đội." }, 403);
      } else if (!canManageRoles) return jsonRes({ ok: false, error: "Chỉ được ủy quyền có thời hạn." }, 403);
      const db = loadAdminDb();
      db.seq += 1;
      const id = `test-role-${db.seq}`;
      db.roles.unshift({
        id,
        employeeId,
        role,
        scopeUnitId,
        validFrom,
        validTo,
        delegatedBy: validTo ? actor.employeeId : null,
        note
      });
      db.audit.unshift({
        id: db.seq,
        at: new Date().toISOString(),
        actorId: actor.employeeId,
        actorName: actor.fullName,
        entity: "core_role_assignments",
        entityId: id,
        action: "grant_role",
        oldValue: null,
        newValue: { employeeId, role, scopeUnitId, validFrom, validTo },
        reason: note || `Gán vai trò ${role}`
      });
      saveAdminDb(db);
      return jsonRes({ ok: true, id });
    }

    if (method === "DELETE") {
      if (!canManageRoles && !delegateUnits.length) {
        return jsonRes({ ok: false, error: "Bạn không có quyền thu hồi vai trò." }, 403);
      }
      const body = readBody<{ id?: string; reason?: string }>();
      const id = body.id?.trim() ?? "";
      const reason = body.reason?.trim() ?? "";
      if (!id) return jsonRes({ ok: false, error: "Thiếu mã phân quyền." }, 400);
      if (!reason) return jsonRes({ ok: false, error: "Vui lòng nhập lý do thu hồi vai trò." }, 400);

      const db = loadAdminDb();
      const target = db.roles.find((r) => r.id === id);
      if (!target) return jsonRes({ ok: false, error: "Không tìm thấy phân quyền này." }, 404);
      if (target.role === "unit_head" && target.validTo) {
        if (target.delegatedBy !== actor.employeeId || !delegateUnits.includes(target.scopeUnitId ?? "")) return jsonRes({ ok: false, error: "Chỉ Đội trưởng đã ủy quyền được thu hồi." }, 403);
      } else if (!canManageRoles) return jsonRes({ ok: false, error: "Bạn không có quyền thu hồi." }, 403);
      if (target.role === "admin") {
        if (!hasXuongRole(actor, "admin", null, today)) {
          return jsonRes({ ok: false, error: "Chỉ Quản trị hệ thống (admin) mới được gỡ vai trò admin." }, 403);
        }
        const activeAdmins = db.roles.filter(
          (r) => r.role === "admin" && r.validFrom <= today && (r.validTo === null || r.validTo >= today)
        );
        if (activeAdmins.length <= 1 && activeAdmins.some((r) => r.id === id)) {
          return jsonRes({ ok: false, error: "Không thể gỡ vai trò admin duy nhất còn lại của hệ thống." }, 409);
        }
      }

      db.roles = db.roles.filter((r) => r.id !== id);
      db.seq += 1;
      db.audit.unshift({
        id: db.seq,
        at: new Date().toISOString(),
        actorId: actor.employeeId,
        actorName: actor.fullName,
        entity: "core_role_assignments",
        entityId: id,
        action: "revoke_role",
        oldValue: target,
        newValue: null,
        reason
      });
      saveAdminDb(db);
      return jsonRes({ ok: true });
    }
  }

  if (path === "/api/xuong/quan-tri/tai-khoan" && method === "POST") {
    if (!canXuong(actor, "account.manageStatus", { today })) {
      return jsonRes({ ok: false, error: "Chỉ Quản trị hệ thống (admin) mới được khóa hoặc mở khóa tài khoản." }, 403);
    }
    const body = readBody<{ employeeId?: string; active?: boolean; reason?: string }>();
    const employeeId = body.employeeId?.trim() ?? "";
    const active = body.active;
    const reason = body.reason?.trim() ?? "";
    if (!employeeId || typeof active !== "boolean") {
      return jsonRes({ ok: false, error: "Thiếu dữ liệu tài khoản." }, 400);
    }
    if (!reason) return jsonRes({ ok: false, error: "Vui lòng nhập lý do khóa hoặc mở khóa tài khoản." }, 400);
    if (!active && employeeId === actor.employeeId) {
      return jsonRes({ ok: false, error: "Không thể tự khóa tài khoản đang đăng nhập của chính bạn." }, 400);
    }

    const db = loadAdminDb();
    const emp = SEED_PERSONNEL_ROWS.employees.find((e) => e.id === employeeId);
    if (!emp) return jsonRes({ ok: false, error: "Không tìm thấy nhân sự." }, 404);
    const oldActive = db.accounts[employeeId]?.active ?? true;
    const username = usernameForEmployee(emp.id, emp.full_name);
    db.accounts[employeeId] = {
      active,
      mustChangePassword: db.accounts[employeeId]?.mustChangePassword ?? false
    };
    db.seq += 1;
    db.audit.unshift({
      id: db.seq,
      at: new Date().toISOString(),
      actorId: actor.employeeId,
      actorName: actor.fullName,
      entity: "auth_account",
      entityId: employeeId,
      action: active ? "unlock_account" : "lock_account",
      oldValue: { username, is_active: oldActive },
      newValue: { username, is_active: active },
      reason
    });
    saveAdminDb(db);
    return jsonRes({ ok: true, username, active });
  }

  if (path === "/api/xuong/quan-tri/nhat-ky" && method === "GET") {
    if (!canXuong(actor, "audit.view", { unitId: actor.unitId, today })) {
      return jsonRes({ ok: false, error: "Bạn không có quyền xem nhật ký thay đổi." }, 403);
    }
    const db = loadAdminDb();
    const entity = url.searchParams.get("entity")?.trim() || "";
    const fullWorkshopScope =
      hasXuongRole(actor, "admin", null, today) || isXuongManager(actor, today);
    const unitByEmp = new Map(SEED_PERSONNEL_ROWS.assignments.map((a) => [a.employee_id, a.org_unit_id]));
    const entries = db.audit.filter((item) => {
      if (entity && item.entity !== entity) return false;
      if (fullWorkshopScope) return true;
      const actorUnit = item.actorId ? unitByEmp.get(item.actorId) : null;
      return actorUnit === actor.unitId || item.entityId === actor.unitId;
    });
    return jsonRes({ ok: true, fullWorkshopScope, entries });
  }

  return null;
};
