import { NextResponse } from "next/server";
import { buildAndUploadCampaignArchive, BDTT_ARCHIVE_BUCKET } from "@/lib/api/campaignArchive";
import { forbiddenOriginMessage, isAllowedRequestOrigin } from "@/lib/api/security";
import { getAuthenticatedDataAdmin, isUuid } from "@/lib/api/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 300;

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
  const expectedVersion = Number(body?.expectedVersion);
  if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
    return NextResponse.json({ ok: false, error: "Phiên bản đợt không hợp lệ." }, { status: 400 });
  }

  const { data: campaign, error: campaignError } = await supabase
    .from("bdtt_campaigns")
    .select("id, status, version")
    .eq("id", campaignId)
    .maybeSingle();
  if (campaignError) return NextResponse.json({ ok: false, error: campaignError.message }, { status: 500 });
  if (!campaign) return NextResponse.json({ ok: false, error: "Không tìm thấy đợt BDTT." }, { status: 404 });
  if (!['closing', 'correction'].includes(String(campaign.status))) {
    return NextResponse.json({ ok: false, error: "Phải khóa đợt BDTT trước khi archive." }, { status: 409 });
  }
  if (Number(campaign.version) !== expectedVersion) {
    return NextResponse.json({ ok: false, error: "Dữ liệu đợt BDTT đã thay đổi. Hãy tải lại trang." }, { status: 409 });
  }

  let archive: Awaited<ReturnType<typeof buildAndUploadCampaignArchive>> | null = null;
  try {
    archive = await buildAndUploadCampaignArchive({ supabase, campaignId });
    const { data, error } = await supabase.rpc("finalize_bdtt_campaign_archive", {
      p_campaign_id: campaignId,
      p_expected_version: expectedVersion,
      p_actor_id: auth.profile.id,
      p_manifest_path: archive.manifestPath,
      p_snapshot_path: archive.snapshotPath,
      p_workbook_path: archive.workbookPath,
      p_checksum: archive.checksum,
      p_record_counts: archive.recordCounts
    });
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true, archive: data });
  } catch (error) {
    if (archive?.uploadedPaths.length) {
      await supabase.storage.from(BDTT_ARCHIVE_BUCKET).remove([...archive.uploadedPaths]);
    }
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Không tạo được archive BDTT." },
      { status: 500 }
    );
  }
};
