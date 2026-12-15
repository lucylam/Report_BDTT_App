import { NextResponse } from "next/server";
import {
  AUTH_SESSION_COOKIE,
  getRequestCookie,
  verifyAuthSessionToken
} from "@/lib/authSession";
import { DEFAULT_INITIAL_PASSWORD } from "@/lib/accounts";
import { forbiddenOriginMessage, isAllowedRequestOrigin } from "@/lib/api/security";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

interface ChangePasswordBody {
  readonly nextPassword?: string;
}

interface DbPasswordProfile {
  readonly id: string;
  readonly username: string | null;
  readonly is_active: boolean | null;
  readonly password_hash: string | null;
}

const toErrorResponse = (error: string, status: number): NextResponse =>
  NextResponse.json({ ok: false, error }, { status });

const isMissingPasswordHashColumn = (error: { readonly message?: string }): boolean =>
  Boolean(error.message?.toLowerCase().includes("password_hash"));

export const POST = async (request: Request): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) {
    return toErrorResponse(forbiddenOriginMessage, 403);
  }

  const session = await verifyAuthSessionToken(
    getRequestCookie(request, AUTH_SESSION_COOKIE)
  );
  if (!session) {
    return toErrorResponse("Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.", 401);
  }

  const body = (await request.json()) as ChangePasswordBody;
  const nextPassword = typeof body.nextPassword === "string" ? body.nextPassword : "";
  if (nextPassword.length < 6) {
    return toErrorResponse("Mật khẩu mới phải có ít nhất 6 ký tự.", 400);
  }
  if (nextPassword === DEFAULT_INITIAL_PASSWORD) {
    return toErrorResponse("Không được dùng lại mật khẩu mặc định.", 400);
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return toErrorResponse(
      "Hệ thống chưa cấu hình máy chủ xác thực nên không thể đổi mật khẩu.",
      503
    );
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, is_active, password_hash")
    .eq("id", session.profileId)
    .maybeSingle();

  if (error) {
    if (isMissingPasswordHashColumn(error)) {
      return toErrorResponse(
        "Chưa cập nhật bảng xác thực mật khẩu trên hệ thống.",
        503
      );
    }
    return toErrorResponse(error.message, 500);
  }

  const profile = data as DbPasswordProfile | null;
  if (!profile?.id || profile.username !== session.username) {
    return toErrorResponse("Phiên đăng nhập không khớp tài khoản.", 401);
  }
  if (profile.is_active === false) {
    return toErrorResponse("Tài khoản chưa được kích hoạt.", 403);
  }

  const isSamePassword = profile.password_hash
    ? verifyPassword(nextPassword, profile.password_hash)
    : nextPassword === DEFAULT_INITIAL_PASSWORD;
  if (isSamePassword) {
    return toErrorResponse("Mật khẩu mới phải khác mật khẩu hiện tại.", 400);
  }

  const { error: updateError } = await supabase
    .from("profiles")
    .update({
      password_hash: hashPassword(nextPassword),
      must_change_password: false
    })
    .eq("id", profile.id);

  if (updateError) {
    if (isMissingPasswordHashColumn(updateError)) {
      return toErrorResponse(
        "Chưa cập nhật bảng xác thực mật khẩu trên hệ thống.",
        503
      );
    }
    return toErrorResponse(updateError.message, 500);
  }

  return NextResponse.json({ ok: true });
};
