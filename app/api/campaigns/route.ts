import { NextResponse } from "next/server";
import { getRequestedCampaignId, loadCampaignData } from "@/lib/api/campaigns";
import { forbiddenOriginMessage, isAllowedRequestOrigin } from "@/lib/api/security";
import { getAuthenticatedAccount, getAuthenticatedDataAdmin } from "@/lib/api/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const errorResponse = (error: string, status: number): NextResponse =>
  NextResponse.json({ ok: false, error }, { status });

const text = (value: unknown, maxLength: number): string =>
  typeof value === "string" ? value.trim().slice(0, maxLength) : "";

export const GET = async (request: Request): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) return errorResponse(forbiddenOriginMessage, 403);
  const supabase = await createServerSupabaseClient();
  if (!supabase) return errorResponse("Chưa cấu hình Supabase server.", 503);
  const auth = await getAuthenticatedAccount(request, supabase);
  if (!auth.ok) return errorResponse(auth.error, auth.status);

  try {
    const data = await loadCampaignData({
      supabase,
      account: auth.account,
      profileId: auth.profile.id,
      requestedCampaignId: getRequestedCampaignId(request)
    });
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error
      ? Number(error.status) || 500
      : 500;
    return errorResponse(error instanceof Error ? error.message : "Không tải được đợt BDTT.", status);
  }
};
export const POST = async (request: Request): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) return errorResponse(forbiddenOriginMessage, 403);
  const supabase = await createServerSupabaseClient();
  if (!supabase) return errorResponse("Chưa cấu hình Supabase server.", 503);
  const auth = await getAuthenticatedDataAdmin(request, supabase);
  if (!auth.ok) return errorResponse(auth.error, auth.status);

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const code = text(body?.code, 50).toUpperCase();
  const name = text(body?.name, 160);
  const year = Number(body?.year);
  const startDate = text(body?.startDate, 10);
  const finishDate = text(body?.finishDate, 10);
  if (!/^[A-Z0-9][A-Z0-9_-]{2,49}$/.test(code)) {
    return errorResponse("Mã đợt chỉ gồm chữ, số, dấu gạch ngang hoặc gạch dưới.", 400);
  }
  if (name.length < 3) return errorResponse("Tên đợt phải có ít nhất 3 ký tự.", 400);
  if (!Number.isInteger(year) || year < 2020 || year > 2200) {
    return errorResponse("Năm BDTT không hợp lệ.", 400);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(finishDate)) {
    return errorResponse("Ngày bắt đầu/kết thúc không hợp lệ.", 400);
  }
  if (finishDate < startDate) return errorResponse("Ngày kết thúc phải sau ngày bắt đầu.", 400);

  const { data, error } = await supabase
    .from("bdtt_campaigns")
    .insert({
      code,
      name,
      campaign_year: year,
      start_date: startDate,
      finish_date: finishDate,
      status: "draft",
      created_by: auth.profile.id
    })
    .select("id, code, name, campaign_year, status, version, start_date, finish_date")
    .single();
  if (error) {
    return errorResponse(
      error.code === "23505" ? "Mã đợt đã tồn tại." : error.message,
      error.code === "23505" ? 409 : 500
    );
  }

  await supabase.from("bdtt_campaign_events").insert({
    campaign_id: data.id,
    event_type: "created",
    actor_id: auth.profile.id,
    details: { code, year }
  });
  return NextResponse.json({ ok: true, campaign: data }, { status: 201 });
};
