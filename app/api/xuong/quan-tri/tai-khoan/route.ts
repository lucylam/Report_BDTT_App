import { NextResponse } from "next/server";
import { forbiddenOriginMessage, isAllowedRequestOrigin } from "@/lib/api/security";
import { getXuongContext } from "@/lib/xuong/actor";
import { writeXuongAudit } from "@/lib/xuong/audit";
import { canXuong, getXuongToday } from "@/lib/xuong/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const jsonError = (status: number, error: string): NextResponse =>
  NextResponse.json({ ok: false, error }, { status });

export const POST = async (request: Request): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) return jsonError(403, forbiddenOriginMessage);

  const context = await getXuongContext(request);
  if (!context.ok) return jsonError(context.status, context.error);

  const { supabase, actor } = context;
  const today = getXuongToday();
  if (!canXuong(actor, "account.manageStatus", { today })) {
    return jsonError(403, "Chỉ Quản trị hệ thống (admin) mới được khóa hoặc mở khóa tài khoản.");
  }

  const body = (await request.json().catch(() => null)) as {
    readonly employeeId?: string;
    readonly active?: boolean;
    readonly reason?: string;
  } | null;

  const employeeId = body?.employeeId?.trim() ?? "";
  const active = body?.active;
  const reason = body?.reason?.trim() ?? "";

  if (!employeeId) return jsonError(400, "Thiếu mã nhân sự.");
  if (typeof active !== "boolean") return jsonError(400, "Thiếu trạng thái tài khoản mới.");
  if (!reason) return jsonError(400, "Vui lòng nhập lý do khóa hoặc mở khóa tài khoản.");

  const { data: employee, error: empError } = await supabase
    .from("core_employees")
    .select("id, full_name, auth_user_id")
    .eq("id", employeeId)
    .maybeSingle();

  if (empError) return jsonError(500, empError.message);
  if (!employee?.auth_user_id) {
    return jsonError(400, "Nhân sự này chưa được liên kết tài khoản đăng nhập.");
  }

  const profileId = String(employee.auth_user_id);
  if (!active && profileId === actor.profileId) {
    return jsonError(400, "Không thể tự khóa tài khoản đang đăng nhập của chính bạn.");
  }

  const { data: profile, error: profError } = await supabase
    .from("profiles")
    .select("id, username, is_active")
    .eq("id", profileId)
    .maybeSingle();

  if (profError) return jsonError(500, profError.message);
  if (!profile) return jsonError(404, "Không tìm thấy hồ sơ tài khoản.");

  const oldActive = profile.is_active !== false;
  if (oldActive === active) {
    return NextResponse.json({
      ok: true,
      username: profile.username,
      active
    });
  }

  const { error: updateError } = await supabase
    .from("profiles")
    .update({ is_active: active })
    .eq("id", profileId);

  if (updateError) return jsonError(500, updateError.message);

  await writeXuongAudit(supabase, {
    actorId: actor.employeeId,
    entity: "auth_account",
    entityId: profileId,
    action: active ? "unlock_account" : "lock_account",
    oldValue: { username: profile.username, employeeId, is_active: oldActive },
    newValue: { username: profile.username, employeeId, is_active: active },
    reason
  });

  return NextResponse.json({
    ok: true,
    username: profile.username,
    active
  });
};
