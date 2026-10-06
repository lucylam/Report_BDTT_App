import { NextResponse } from "next/server";
import { forbiddenOriginMessage, isAllowedRequestOrigin } from "@/lib/api/security";
import { getAuthenticatedDataAdmin, isUuid } from "@/lib/api/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const allowedActions = new Set(["activate", "lock", "unlock", "open_correction"]);

export const POST = async (
  request: Request,
  context: { readonly params: Promise<{ readonly campaignId: string }> }
): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) {
    return NextResponse.json({ ok: false, error: forbiddenOriginMessage }, { status: 403 });
  }
  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ ok: false, error: "Chưa cấu hình Supabase server." }, { status: 503 });
  const auth = await getAuthenticatedDataAdmin(request, supabase);
  if (!auth.ok) return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });

  const { campaignId } = await context.params;
  if (!isUuid(campaignId)) return NextResponse.json({ ok: false, error: "Mã đợt không hợp lệ." }, { status: 400 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const action = typeof body?.action === "string" ? body.action.trim() : "";
  const expectedVersion = Number(body?.expectedVersion);
  const reason = typeof body?.reason === "string" ? body.reason.trim().slice(0, 1000) : "";
  if (!allowedActions.has(action)) return NextResponse.json({ ok: false, error: "Thao tác không hợp lệ." }, { status: 400 });
  if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
    return NextResponse.json({ ok: false, error: "Phiên bản đợt không hợp lệ." }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("transition_bdtt_campaign", {
    p_campaign_id: campaignId,
    p_expected_version: expectedVersion,
    p_action: action,
    p_actor_id: auth.profile.id,
    p_reason: reason
  });
  if (error) {
    const status = error.code === "40001" || error.code === "23505" ? 409 : error.code === "42501" ? 403 : 400;
    return NextResponse.json({ ok: false, error: error.message }, { status });
  }
  return NextResponse.json({ ok: true, campaign: data });
};
