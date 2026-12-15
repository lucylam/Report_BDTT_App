import { NextResponse } from "next/server";
import { DEFAULT_INITIAL_PASSWORD, getLoginUsername } from "@/lib/accounts";
import { forbiddenOriginMessage, isAllowedRequestOrigin } from "@/lib/api/security";
import { getAuthenticatedAccount } from "@/lib/api/session";
import { hashPassword } from "@/lib/password";
import { isDataAdminAccount } from "@/lib/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { writeXuongAudit } from "@/lib/xuong/audit";
import { getXuongToday } from "@/lib/xuong/permissions";

export const runtime = "nodejs";

interface ResetPasswordBody {
  readonly username?: string;
  readonly reason?: string;
}

interface ResetTargetProfile {
  readonly id: string;
  readonly username: string | null;
  readonly is_active: boolean | null;
}

const errorResponse = (error: string, status: number): NextResponse =>
  NextResponse.json({ ok: false, error }, { status });

const isMissingPasswordColumn = (message: string): boolean =>
  message.toLowerCase().includes("password_hash") ||
  message.toLowerCase().includes("must_change_password");

const resolveCallerAdminAccess = async (
  supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>,
  profileId: string,
  accountUsername: string
): Promise<{ readonly authorized: boolean; readonly callerEmployeeId: string | null }> => {
  let callerEmployeeId: string | null = null;
  let hasActiveAdminRole = false;

  try {
    const employeeResult = await supabase
      .from("core_employees")
      .select("id, active")
      .eq("auth_user_id", profileId)
      .maybeSingle();

    const employee = employeeResult.data as { id?: string; active?: boolean } | null;
    if (!employeeResult.error && employee?.id && employee.active !== false) {
      callerEmployeeId = String(employee.id);
      const today = getXuongToday();
      const roleResult = await supabase
        .from("core_role_assignments")
        .select("role, valid_from, valid_to")
        .eq("employee_id", callerEmployeeId)
        .eq("role", "admin");

      if (!roleResult.error && Array.isArray(roleResult.data)) {
        hasActiveAdminRole = roleResult.data.some((row) => {
          const item = row as { role?: string; valid_from?: string; valid_to?: string | null };
          const validFrom = String(item.valid_from ?? "");
          const validTo = item.valid_to ?? null;
          return item.role === "admin" && validFrom <= today && (validTo === null || validTo >= today);
        });
      }
    }
  } catch (caught) {
    console.warn("[admin-reset-password.resolveCallerAdminAccess]", caught);
  }

  const authorized = hasActiveAdminRole || isDataAdminAccount({ username: accountUsername });
  return { authorized, callerEmployeeId };
};

export const POST = async (request: Request): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) {
    return errorResponse(forbiddenOriginMessage, 403);
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return errorResponse("Hệ thống chưa cấu hình máy chủ xác thực.", 503);
  }

  const auth = await getAuthenticatedAccount(request, supabase);
  if (!auth.ok) return errorResponse(auth.error, auth.status);

  const { authorized, callerEmployeeId } = await resolveCallerAdminAccess(
    supabase,
    auth.profile.id,
    auth.account.username
  );
  if (!authorized) {
    return errorResponse("Chỉ Quản trị hệ thống (admin) mới được đặt lại mật khẩu tài khoản.", 403);
  }

  const body = (await request.json().catch(() => null)) as ResetPasswordBody | null;
  const username = getLoginUsername(body?.username ?? "");
  if (!username) {
    return errorResponse("Thiếu tài khoản cần đặt lại mật khẩu.", 400);
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, is_active")
    .eq("username", username)
    .maybeSingle();

  if (error) return errorResponse(error.message, 500);

  const profile = data as ResetTargetProfile | null;
  if (!profile?.id || !profile.username) {
    return errorResponse("Không tìm thấy tài khoản.", 404);
  }
  if (profile.is_active === false) {
    return errorResponse("Tài khoản chưa được kích hoạt.", 400);
  }

  const { error: authUpdateError } = await supabase.auth.admin.updateUserById(
    profile.id,
    { password: DEFAULT_INITIAL_PASSWORD }
  );
  if (authUpdateError) {
    return errorResponse(`Không đặt lại được tài khoản xác thực: ${authUpdateError.message}`, 500);
  }

  const { error: profileUpdateError } = await supabase
    .from("profiles")
    .update({
      password_hash: hashPassword(DEFAULT_INITIAL_PASSWORD),
      must_change_password: true
    })
    .eq("id", profile.id);

  if (profileUpdateError) {
    return errorResponse(
      isMissingPasswordColumn(profileUpdateError.message)
        ? "Chưa cập nhật bảng xác thực mật khẩu trên hệ thống."
        : profileUpdateError.message,
      isMissingPasswordColumn(profileUpdateError.message) ? 503 : 500
    );
  }

  const normalizedTarget = getLoginUsername(profile.username);
  try {
    const audit = await writeXuongAudit(supabase, {
      actorId: callerEmployeeId,
      entity: "auth_account",
      entityId: profile.id,
      action: "reset_password",
      oldValue: { username: normalizedTarget },
      newValue: { username: normalizedTarget, must_change_password: true },
      reason: body?.reason?.trim() || "Đặt lại mật khẩu mặc định"
    });
    if (audit.error && !audit.error.toLowerCase().includes("core_audit_log")) {
      console.warn("[admin-reset-password.audit]", audit.error);
    }
  } catch (caught) {
    console.warn("[admin-reset-password.audit]", caught);
  }

  return NextResponse.json({
    ok: true,
    username: normalizedTarget,
    mustChangePassword: true
  });
};
