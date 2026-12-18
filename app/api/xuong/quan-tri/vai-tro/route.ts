import { NextResponse } from "next/server";
import { forbiddenOriginMessage, isAllowedRequestOrigin } from "@/lib/api/security";
import { getXuongContext } from "@/lib/xuong/actor";
import { writeXuongAudit } from "@/lib/xuong/audit";
import { canXuong, delegationUnits, getXuongToday, hasXuongRole, isXuongManager } from "@/lib/xuong/permissions";
import type { XuongOrgUnit, XuongRole } from "@/lib/xuong/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_ROLES: ReadonlySet<XuongRole> = new Set([
  "manager",
  "deputy_manager",
  "unit_head",
  "coordinator",
  "admin"
]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (v: string): boolean => ISO_DATE_RE.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
const trim = (v: unknown): string => typeof v === "string" ? v.trim() : "";

const jsonError = (status: number, error: string): NextResponse =>
  NextResponse.json({ ok: false, error }, { status });

const isActiveOn = (
  row: { readonly valid_from: string; readonly valid_to: string | null },
  today: string
): boolean => row.valid_from <= today && (row.valid_to === null || row.valid_to >= today);

export const GET = async (request: Request): Promise<NextResponse> => {
  const context = await getXuongContext(request);
  if (!context.ok) return jsonError(context.status, context.error);

  const { supabase, actor } = context;
  const today = getXuongToday();
  const canManageRoles = canXuong(actor, "role.manage", { today });
  const canResetPassword = canXuong(actor, "account.resetPassword", { today });

  const delegateUnits = delegationUnits(actor, today);
  const manager = isXuongManager(actor, today);
  if (!canXuong(actor, "role.viewDelegations", { today }) && !canResetPassword) {
    return jsonError(403, "Bạn không có quyền truy cập quản trị vai trò và tài khoản.");
  }

  const [unitsRes, employeesRes, assignmentsRes, rolesRes, profilesRes] = await Promise.all([
    supabase
      .from("core_org_units")
      .select("id, name, short_name, kind, sort")
      .eq("active", true)
      .order("sort"),
    supabase
      .from("core_employees")
      .select("id, full_name, title, work_mode, auth_user_id")
      .eq("active", true),
    supabase
      .from("core_employee_assignments")
      .select("employee_id, org_unit_id, crew, valid_from, valid_to"),
    supabase
      .from("core_role_assignments")
      .select("id, employee_id, role, scope_unit_id, valid_from, valid_to, delegated_by, note, created_at")
      .order("created_at", { ascending: false }),
    canResetPassword ? supabase
      .from("profiles")
      .select("id, username, is_active, must_change_password") : Promise.resolve({ data: [], error: null })
  ]);

  const failed = [unitsRes, employeesRes, assignmentsRes, rolesRes, profilesRes].find((r) => r.error);
  if (failed?.error) return jsonError(500, failed.error.message);

  const units = (unitsRes.data ?? []).map((u) => ({
    id: String(u.id),
    name: String(u.name),
    shortName: String(u.short_name),
    kind: u.kind as XuongOrgUnit["kind"],
    parentId: null,
    sort: Number(u.sort ?? 99)
  }));
  const unitNameMap = new Map(units.map((u) => [u.id, u.name]));
  const unitSortMap = new Map(units.map((u) => [u.id, u.sort]));

  const currentUnitByEmployee = new Map<string, { unitId: string; validFrom: string }>();
  for (const row of assignmentsRes.data ?? []) {
    const validFrom = String(row.valid_from);
    const validTo = row.valid_to ? String(row.valid_to) : null;
    if (!isActiveOn({ valid_from: validFrom, valid_to: validTo }, today)) continue;
    const empId = String(row.employee_id);
    const prev = currentUnitByEmployee.get(empId);
    if (!prev || prev.validFrom < validFrom) {
      currentUnitByEmployee.set(empId, { unitId: String(row.org_unit_id), validFrom });
    }
  }

  const profileById = new Map(
    (profilesRes.data ?? []).map((p) => [
      String(p.id),
      {
        username: p.username ? String(p.username) : null,
        isActive: p.is_active !== false,
        mustChangePassword: Boolean(p.must_change_password)
      }
    ])
  );

  const rolesByEmployee = new Map<
    string,
    Array<{
      readonly id: string;
      readonly role: XuongRole;
      readonly scopeUnitId: string | null;
      readonly validFrom: string;
      readonly validTo: string | null;
      readonly delegatedBy: string | null;
      readonly note: string | null;
    }>
  >();

  for (const row of rolesRes.data ?? []) {
    const validFrom = String(row.valid_from);
    const validTo = row.valid_to ? String(row.valid_to) : null;
    if (validTo !== null && validTo < today) continue;
    const empId = String(row.employee_id);
    if (!canManageRoles && (!row.delegated_by || !validTo ||
      (!manager && (row.role !== "unit_head" || String(row.scope_unit_id) !== actor.unitId)))) continue;
    const list = rolesByEmployee.get(empId) ?? [];
    list.push({
      id: String(row.id),
      role: row.role as XuongRole,
      scopeUnitId: row.scope_unit_id ? String(row.scope_unit_id) : null,
      validFrom,
      validTo,
      delegatedBy: row.delegated_by ? String(row.delegated_by) : null,
      note: row.note ? String(row.note) : null
    });
    rolesByEmployee.set(empId, list);
  }

  const employees = (employeesRes.data ?? [])
    .map((emp) => {
      const id = String(emp.id);
      const unitId = currentUnitByEmployee.get(id)?.unitId ?? null;
      const profile = emp.auth_user_id ? profileById.get(String(emp.auth_user_id)) ?? null : null;
      return {
        id,
        fullName: String(emp.full_name),
        title: String(emp.title),
        unitId,
        unitName: unitId ? unitNameMap.get(unitId) ?? unitId : null,
        username: profile?.username ?? null,
        accountActive: profile ? profile.isActive : null,
        mustChangePassword: profile ? profile.mustChangePassword : false,
        roles: rolesByEmployee.get(id) ?? []
      };
    })
    .sort(
      (a, b) =>
        (unitSortMap.get(a.unitId ?? "") ?? 99) - (unitSortMap.get(b.unitId ?? "") ?? 99) ||
        a.fullName.localeCompare(b.fullName, "vi")
    );

  return NextResponse.json({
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
    units: canManageRoles || manager ? units : units.filter(u => u.id === actor.unitId),
    employees: canManageRoles ? employees : employees.filter(e =>
      (delegateUnits.includes(e.unitId ?? "") && e.id !== actor.employeeId) ||
      e.roles.length > 0 || [...rolesByEmployee.values()].some(roles => roles.some(r => r.delegatedBy === e.id)))
  });
};

export const POST = async (request: Request): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) return jsonError(403, forbiddenOriginMessage);

  const context = await getXuongContext(request);
  if (!context.ok) return jsonError(context.status, context.error);

  const { supabase, actor } = context;
  const today = getXuongToday();
  if (!canXuong(actor, "role.manage", { today }) && !delegationUnits(actor, today).length) return jsonError(403, "Bạn không có quyền gán hoặc ủy quyền vai trò.");

  const body = (await request.json().catch(() => null)) as {
    readonly employeeId?: string;
    readonly role?: string;
    readonly scopeUnitId?: string | null;
    readonly validFrom?: string;
    readonly validTo?: string | null;
    readonly note?: string;
  } | null;

  const employeeId = trim(body?.employeeId);
  const role = trim(body?.role) as XuongRole | undefined;
  const scopeUnitId = trim(body?.scopeUnitId) || null;
  const validFrom = trim(body?.validFrom) || today;
  const validTo = trim(body?.validTo) || null;
  const note = trim(body?.note) || null;

  if (!employeeId) return jsonError(400, "Thiếu mã nhân sự.");
  if (!role || !ALLOWED_ROLES.has(role)) return jsonError(400, "Vai trò không hợp lệ.");

  if (role === "admin" && !hasXuongRole(actor, "admin", null, today)) {
    return jsonError(403, "Chỉ Quản trị hệ thống (admin) mới được gán vai trò admin.");
  }
  if (role === "unit_head" && !scopeUnitId) {
    return jsonError(400, "Vai trò Trưởng đơn vị phải chọn đơn vị phụ trách.");
  }
  if (!isDate(validFrom) || (validTo && !isDate(validTo))) {
    return jsonError(400, "Định dạng ngày hiệu lực phải là YYYY-MM-DD.");
  }
  if (validTo && validTo < validFrom) {
    return jsonError(400, "Ngày kết thúc không được nhỏ hơn ngày bắt đầu.");
  }

  if (validTo && role === "unit_head") {
    if (!scopeUnitId || !delegationUnits(actor, today).includes(scopeUnitId) || employeeId === actor.employeeId || validTo < today)
      return jsonError(403, "Chỉ Đội trưởng được ủy quyền có thời hạn cho người trong đội.");
    const [member, employee] = await Promise.all([
      supabase.from("core_employee_assignments").select("valid_from,valid_to").eq("employee_id", employeeId).eq("org_unit_id", scopeUnitId),
      supabase.from("core_employees").select("id").eq("id", employeeId).eq("active", true).maybeSingle()
    ]);
    if (member.error || employee.error) return jsonError(500, "Không xác minh được nhân sự.");
    if (!employee.data || !member.data?.some(r => r.valid_from <= validFrom && (!r.valid_to || r.valid_to >= validTo)))
      return jsonError(403, "Người nhận phải thuộc đội trong thời hạn ủy quyền.");
  } else if (!canXuong(actor, "role.manage", { today })) {
    return jsonError(403, "Đội trưởng chỉ được ủy quyền có thời hạn trong đội.");
  }
  const resolvedScopeUnitId = role === "unit_head" ? scopeUnitId : null;

  const { data: inserted, error } = await supabase
    .from("core_role_assignments")
    .insert({
      employee_id: employeeId,
      role,
      scope_unit_id: resolvedScopeUnitId,
      valid_from: validFrom,
      valid_to: validTo,
      delegated_by: validTo ? actor.employeeId : null,
      note,
      created_by: actor.employeeId,
      updated_by: actor.employeeId
    })
    .select("id")
    .single();

  if (error || !inserted) {
    return jsonError(500, error?.message || "Không gán được vai trò.");
  }

  await writeXuongAudit(supabase, {
    actorId: actor.employeeId,
    entity: "core_role_assignments",
    entityId: String(inserted.id),
    action: "grant_role",
    newValue: {
      employeeId,
      role,
      scopeUnitId: resolvedScopeUnitId,
      validFrom,
      validTo
    },
    reason: note || `Gán vai trò ${role}`
  });

  return NextResponse.json({ ok: true, id: String(inserted.id) });
};

export const DELETE = async (request: Request): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) return jsonError(403, forbiddenOriginMessage);

  const context = await getXuongContext(request);
  if (!context.ok) return jsonError(context.status, context.error);

  const { supabase, actor } = context;
  const today = getXuongToday();
  if (!canXuong(actor, "role.manage", { today }) && !delegationUnits(actor, today).length) return jsonError(403, "Bạn không có quyền thu hồi vai trò.");

  const body = (await request.json().catch(() => null)) as {
    readonly id?: string;
    readonly reason?: string;
  } | null;

  const id = trim(body?.id);
  const reason = trim(body?.reason);
  if (!id) return jsonError(400, "Thiếu mã phân quyền cần thu hồi.");
  if (!reason) return jsonError(400, "Vui lòng nhập lý do thu hồi vai trò.");

  const { data: target, error: targetError } = await supabase
    .from("core_role_assignments")
    .select("id, employee_id, role, scope_unit_id, valid_from, valid_to, delegated_by")
    .eq("id", id)
    .maybeSingle();

  if (targetError) return jsonError(500, targetError.message);
  if (!target) return jsonError(404, "Không tìm thấy phân quyền này.");

  if (target.role === "unit_head" && target.valid_to) {
    if (target.delegated_by !== actor.employeeId || !delegationUnits(actor, today).includes(String(target.scope_unit_id)))
      return jsonError(403, "Chỉ Đội trưởng đã ủy quyền được thu hồi.");
  } else if (!canXuong(actor, "role.manage", { today })) {
    return jsonError(403, "Bạn không có quyền thu hồi vai trò này.");
  }
  if (target.role === "admin") {
    if (!hasXuongRole(actor, "admin", null, today)) {
      return jsonError(403, "Chỉ Quản trị hệ thống (admin) mới được gỡ vai trò admin.");
    }

    const { data: adminRows, error: adminErr } = await supabase
      .from("core_role_assignments")
      .select("id, valid_from, valid_to")
      .eq("role", "admin");

    if (adminErr) return jsonError(500, adminErr.message);

    const activeAdmins = (adminRows ?? []).filter((row) =>
      isActiveOn(
        {
          valid_from: String(row.valid_from),
          valid_to: row.valid_to ? String(row.valid_to) : null
        },
        today
      )
    );
    if (activeAdmins.length <= 1 && activeAdmins.some((row) => String(row.id) === id)) {
      return jsonError(409, "Không thể gỡ vai trò admin duy nhất còn lại của hệ thống.");
    }
  }

  const { error: deleteError } = await supabase
    .from("core_role_assignments")
    .delete()
    .eq("id", id);

  if (deleteError) return jsonError(500, deleteError.message);

  await writeXuongAudit(supabase, {
    actorId: actor.employeeId,
    entity: "core_role_assignments",
    entityId: id,
    action: "revoke_role",
    oldValue: {
      employeeId: target.employee_id,
      role: target.role,
      scopeUnitId: target.scope_unit_id,
      validFrom: target.valid_from,
      validTo: target.valid_to
    },
    reason
  });

  return NextResponse.json({ ok: true });
};
