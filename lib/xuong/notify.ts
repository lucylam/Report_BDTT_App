/**
 * Thông báo chuông cho người liên quan tới một quy trình Xưởng (anh Vinh chốt 16/12/2026):
 * ai cần làm gì (duyệt, xem) hoặc cần biết kết quả thì nhận một dòng trong app_notifications (module "xuong").
 * Lỗi gửi thông báo không làm hỏng thao tác nghiệp vụ: hàm trả chuỗi lỗi để ghi log.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { getXuongToday } from "@/lib/xuong/permissions";
import type { XuongRole } from "@/lib/xuong/types";

export interface XuongNotice {
  readonly title: string;
  readonly message: string;
  readonly href: string;
  readonly eventType: string;
}

export interface RoleTarget {
  readonly role: XuongRole;
  /** Chỉ người giữ vai trò ở đơn vị này (null/undefined = mọi phạm vi). */
  readonly scopeUnitId?: string | null;
}

interface RoleRow {
  readonly employee_id: string;
  readonly role: XuongRole;
  readonly scope_unit_id: string | null;
  readonly valid_from: string;
  readonly valid_to: string | null;
}

/** Lọc người đang giữ vai trò (hàm thuần, có test). */
export const pickRoleHolders = (rows: readonly RoleRow[], targets: readonly RoleTarget[], today: string): string[] => {
  const ids = rows
    .filter((row) => row.valid_from <= today && (!row.valid_to || row.valid_to >= today))
    .filter((row) => targets.some((t) => t.role === row.role && (!t.scopeUnitId || t.scopeUnitId === row.scope_unit_id)))
    .map((row) => row.employee_id);
  return [...new Set(ids)];
};

/** Mã nhân viên đang giữ một trong các vai trò. */
export const findRoleHolders = async (supabase: SupabaseClient, targets: readonly RoleTarget[]): Promise<string[]> => {
  if (!targets.length) return [];
  const { data, error } = await supabase
    .from("core_role_assignments")
    .select("employee_id, role, scope_unit_id, valid_from, valid_to")
    .in("role", [...new Set(targets.map((t) => t.role))]);
  if (error) throw new Error(error.message);
  return pickRoleHolders((data ?? []) as RoleRow[], targets, getXuongToday());
};

/** Gửi một thông báo tới các nhân viên (bỏ người đang thao tác). Trả lỗi (nếu có), không ném. */
export const notifyEmployees = async (
  supabase: SupabaseClient,
  input: {
    readonly employeeIds?: readonly (string | null | undefined)[];
    readonly roles?: readonly RoleTarget[];
    readonly excludeId?: string | null;
    readonly entityId?: string | null;
    readonly notice: XuongNotice;
  }
): Promise<string | null> => {
  try {
    const byRole = input.roles?.length ? await findRoleHolders(supabase, input.roles) : [];
    const employeeIds = [...new Set([...(input.employeeIds ?? []), ...byRole])].filter(
      (id): id is string => Boolean(id) && id !== input.excludeId
    );
    if (!employeeIds.length) return null;
    const profiles = await supabase.from("core_employees").select("auth_user_id").in("id", employeeIds);
    if (profiles.error) return profiles.error.message;
    const recipients = [
      ...new Set(
        ((profiles.data ?? []) as { auth_user_id: string | null }[])
          .map((row) => row.auth_user_id)
          .filter((id): id is string => Boolean(id))
      )
    ];
    if (!recipients.length) return null;
    const { error } = await supabase.from("app_notifications").insert(
      recipients.map((recipientId) => ({
        recipient_id: recipientId,
        module: "xuong",
        event_type: input.notice.eventType,
        entity_id: input.entityId ?? null,
        href: input.notice.href,
        title: input.notice.title,
        message: input.notice.message
      }))
    );
    return error?.message ?? null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
};
