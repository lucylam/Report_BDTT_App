import type { SupabaseClient } from "@supabase/supabase-js";
import { getAuthenticatedProfile } from "@/lib/api/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getXuongToday } from "@/lib/xuong/permissions";
import type { XuongActor, XuongRole, XuongRoleAssignment } from "@/lib/xuong/types";

interface DbEmployee {
  readonly id: string;
  readonly full_name: string;
  readonly title: string;
  readonly work_mode: "office" | "shift";
  readonly active: boolean;
}

interface DbAssignment {
  readonly org_unit_id: string;
  readonly valid_from: string;
  readonly valid_to: string | null;
  readonly core_org_units: { readonly name: string } | null;
}

interface DbRole {
  readonly id?: string;
  readonly role: XuongRole;
  readonly scope_unit_id: string | null;
  readonly scope_crew?: number | null;
  readonly valid_from: string;
  readonly valid_to: string | null;
  readonly delegated_by?: string | null;
}

const ROLE_COLUMNS = "id, role, scope_unit_id, scope_crew, valid_from, valid_to, delegated_by";
/** Trước migration Tổ trưởng kíp (cột scope_crew chưa có) vẫn chạy được. */
const ROLE_COLUMNS_LEGACY = "id, role, scope_unit_id, valid_from, valid_to, delegated_by";

/** Đọc vai trò của một người; DB chưa có cột scope_crew thì đọc lại không có cột đó. */
export const loadRoleRows = async (
  supabase: SupabaseClient,
  employeeId: string
): Promise<{ readonly data: DbRole[]; readonly error: string | null }> => {
  const first = await supabase.from("core_role_assignments").select(ROLE_COLUMNS).eq("employee_id", employeeId);
  if (!first.error) return { data: (first.data ?? []) as DbRole[], error: null };
  if (!/scope_crew/i.test(first.error.message)) return { data: [], error: first.error.message };
  const legacy = await supabase.from("core_role_assignments").select(ROLE_COLUMNS_LEGACY).eq("employee_id", employeeId);
  return { data: (legacy.data ?? []) as DbRole[], error: legacy.error?.message ?? null };
};

export type XuongContextResult =
  | {
      readonly ok: true;
      readonly supabase: SupabaseClient;
      readonly actor: XuongActor;
    }
  | { readonly ok: false; readonly status: number; readonly error: string };

const isMissingCoreSchema = (message: string | undefined): boolean =>
  Boolean(message && /core_employees|core_role_assignments|core_employee_assignments/i.test(message));

export const toRoleAssignments = (rows: readonly DbRole[]): XuongRoleAssignment[] =>
  rows.map((row) => ({
    role: row.role,
    scopeUnitId: row.scope_unit_id,
    validFrom: row.valid_from,
    validTo: row.valid_to,
    ...(row.id ? { id: String(row.id) } : {}),
    scopeCrew: row.scope_crew ?? null,
    delegatedBy: row.delegated_by ?? null
  }));

/** Đơn vị hiện tại: phân công còn hiệu lực, mới nhất. */
export const pickCurrentAssignment = (
  rows: readonly DbAssignment[],
  today: string
): DbAssignment | null =>
  [...rows]
    .filter((row) => row.valid_from <= today && (row.valid_to === null || row.valid_to >= today))
    .sort((a, b) => b.valid_from.localeCompare(a.valid_from))[0] ?? null;

/**
 * Dựng người dùng Cổng Xưởng từ phiên đăng nhập BDTT:
 * profiles.id (phiên) → core_employees.auth_user_id → đơn vị, vai trò.
 * Không có trong core_employees (ngoài 55 người) → 403.
 */
export const getXuongContext = async (request: Request): Promise<XuongContextResult> => {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return { ok: false, status: 503, error: "Chưa cấu hình Supabase server cho Cổng Xưởng." };
  }

  const auth = await getAuthenticatedProfile(request, supabase);
  if (!auth.ok) return auth;

  const employeeResult = await supabase
    .from("core_employees")
    .select("id, full_name, title, work_mode, active")
    .eq("auth_user_id", auth.profile.id)
    .maybeSingle();
  if (employeeResult.error) {
    return isMissingCoreSchema(employeeResult.error.message)
      ? { ok: false, status: 503, error: "Chưa áp dụng migration Cổng Xưởng (core_*) trên Supabase." }
      : { ok: false, status: 500, error: employeeResult.error.message };
  }
  const employee = employeeResult.data as DbEmployee | null;
  if (!employee || !employee.active) {
    return {
      ok: false,
      status: 403,
      error: "Tài khoản này chưa được nối với danh sách nhân sự Xưởng Điều khiển."
    };
  }

  const today = getXuongToday();
  const [assignmentResult, roleResult] = await Promise.all([
    supabase
      .from("core_employee_assignments")
      .select("org_unit_id, valid_from, valid_to, core_org_units(name)")
      .eq("employee_id", employee.id),
    loadRoleRows(supabase, employee.id)
  ]);
  if (assignmentResult.error) return { ok: false, status: 500, error: assignmentResult.error.message };
  if (roleResult.error) return { ok: false, status: 500, error: roleResult.error };

  const assignment = pickCurrentAssignment(
    (assignmentResult.data ?? []) as unknown as DbAssignment[],
    today
  );

  return {
    ok: true,
    supabase,
    actor: {
      employeeId: employee.id,
      profileId: auth.profile.id,
      fullName: employee.full_name,
      title: employee.title,
      workMode: employee.work_mode,
      unitId: assignment?.org_unit_id ?? null,
      unitName: assignment?.core_org_units?.name ?? null,
      roles: toRoleAssignments(roleResult.data)
    }
  };
};
