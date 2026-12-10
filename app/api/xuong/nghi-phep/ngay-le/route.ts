import { NextResponse } from "next/server";
import { writeXuongAudit } from "@/lib/xuong/audit";
import { asText, isIsoDate, jsonError, readJson, withXuong } from "@/lib/xuong/leave/http";
import { canXuong, getXuongToday } from "@/lib/xuong/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Thêm/sửa ngày lễ (Tổng hợp, admin cấu hình). Bảng tháng đã tạo không tự đổi: sửa ô nếu cần. */
export const POST = (request: Request): Promise<NextResponse> =>
  withXuong(request, async ({ supabase, actor }) => {
    if (!canXuong(actor, "config.editHolidaysQuota", { today: getXuongToday() })) return jsonError(403, "Bạn không sửa được ngày lễ.");
    const body = await readJson<{ day?: unknown; name?: unknown }>(request);
    const name = asText(body?.name, 120).trim();
    if (!isIsoDate(body?.day) || !name) return jsonError(400, "Nhập ngày (yyyy-mm-dd) và tên ngày lễ.");
    const result = await supabase.from("lv_holidays").upsert({ day: body?.day, name }, { onConflict: "day" });
    if (result.error) return jsonError(400, result.error.message);
    await writeXuongAudit(supabase, { actorId: actor.employeeId, entity: "lv_holidays", entityId: String(body?.day), action: "upsert", newValue: { name } });
    return NextResponse.json({ ok: true });
  });

export const DELETE = (request: Request): Promise<NextResponse> =>
  withXuong(request, async ({ supabase, actor }) => {
    if (!canXuong(actor, "config.editHolidaysQuota", { today: getXuongToday() })) return jsonError(403, "Bạn không sửa được ngày lễ.");
    const day = new URL(request.url).searchParams.get("ngay");
    if (!isIsoDate(day)) return jsonError(400, "Ngày không hợp lệ.");
    const old = await supabase.from("lv_holidays").select("day, name").eq("day", day).maybeSingle();
    const result = await supabase.from("lv_holidays").delete().eq("day", day);
    if (result.error) return jsonError(400, result.error.message);
    await writeXuongAudit(supabase, { actorId: actor.employeeId, entity: "lv_holidays", entityId: day, action: "delete", oldValue: old.data ?? null });
    return NextResponse.json({ ok: true });
  });
