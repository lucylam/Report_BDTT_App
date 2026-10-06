import { NextResponse } from "next/server";
import { forbiddenOriginMessage, isAllowedRequestOrigin } from "@/lib/api/security";
import { getAuthenticatedPersonnelAdmin, isUuid } from "@/lib/api/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

interface PersonnelUpdateBody {
  readonly campaignId?: string;
  readonly expectedVersion?: number;
  readonly memberId?: string;
  readonly groupId?: string;
  readonly subgroupId?: string | null;
  readonly roleCode?: string;
}

const text = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const errorResponse = (error: string, status: number): NextResponse =>
  NextResponse.json({ ok: false, error }, { status });

export const PATCH = async (request: Request): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) return errorResponse(forbiddenOriginMessage, 403);
  const supabase = await createServerSupabaseClient();
  if (!supabase) return errorResponse("Chưa cấu hình Supabase server.", 503);
  const auth = await getAuthenticatedPersonnelAdmin(request, supabase);
  if (!auth.ok) return errorResponse(auth.error, auth.status);

  const body = (await request.json().catch(() => null)) as PersonnelUpdateBody | null;
  const campaignId = text(body?.campaignId);
  const memberId = text(body?.memberId);
  const groupId = text(body?.groupId);
  const subgroupId = text(body?.subgroupId) || null;
  const roleCode = text(body?.roleCode);
  const expectedVersion = Number(body?.expectedVersion);
  if (![campaignId, memberId, groupId].every(isUuid)) {
    return errorResponse("Thiếu campaign, nhân sự hoặc nhóm cần cập nhật.", 400);
  }
  if (subgroupId && !isUuid(subgroupId)) return errorResponse("Phân nhóm không hợp lệ.", 400);
  if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
    return errorResponse("Version campaign không hợp lệ.", 400);
  }
  if (!["toTruong", "nhomTruong", "nhomPho", "pnt", "member", "placeholder", "supervisor"].includes(roleCode)) {
    return errorResponse("Vai trò nhân sự không hợp lệ.", 400);
  }

  const { data, error } = await supabase.rpc("update_bdtt_campaign_member", {
    p_campaign_id: campaignId,
    p_expected_version: expectedVersion,
    p_member_id: memberId,
    p_actor_id: auth.profile.id,
    p_group_id: groupId,
    p_subgroup_id: subgroupId,
    p_role_code: roleCode
  });
  if (error) {
    const missingMigration =
      error.message.toLowerCase().includes("update_bdtt_campaign_member") ||
      error.message.toLowerCase().includes("schema cache");
    const status = missingMigration
      ? 503
      : error.code === "40001" || error.code === "55000"
        ? 409
        : error.code === "42501"
          ? 403
          : 400;
    return errorResponse(missingMigration ? "Chưa áp dụng migration campaign BDTT." : error.message, status);
  }
  return NextResponse.json({ ok: true, member: data });
};
