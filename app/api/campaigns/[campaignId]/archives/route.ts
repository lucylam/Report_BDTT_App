import { NextResponse } from "next/server";
import { BDTT_ARCHIVE_BUCKET } from "@/lib/api/campaignArchive";
import { loadCampaignData } from "@/lib/api/campaigns";
import { getAuthenticatedAccount, isUuid } from "@/lib/api/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = async (
  request: Request,
  context: { readonly params: Promise<{ readonly campaignId: string }> }
): Promise<NextResponse> => {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ ok: false, error: "Chưa cấu hình Supabase server." }, { status: 503 });
  const auth = await getAuthenticatedAccount(request, supabase);
  if (!auth.ok) return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  const { campaignId } = await context.params;
  if (!isUuid(campaignId)) return NextResponse.json({ ok: false, error: "Mã đợt không hợp lệ." }, { status: 400 });

  try {
    await loadCampaignData({
      supabase,
      account: auth.account,
      profileId: auth.profile.id,
      requestedCampaignId: campaignId
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Không có quyền xem archive." },
      { status: 403 }
    );
  }

  const { data, error } = await supabase
    .from("bdtt_campaign_archive_revisions")
    .select("id, revision, manifest_path, snapshot_path, workbook_path, checksum, record_counts, created_at")
    .eq("campaign_id", campaignId)
    .order("revision", { ascending: false });
  if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });

  const revisions = await Promise.all((data ?? []).map(async (row) => {
    const [manifest, snapshot, workbook] = await Promise.all([
      supabase.storage.from(BDTT_ARCHIVE_BUCKET).createSignedUrl(row.manifest_path, 15 * 60),
      supabase.storage.from(BDTT_ARCHIVE_BUCKET).createSignedUrl(row.snapshot_path, 15 * 60),
      supabase.storage.from(BDTT_ARCHIVE_BUCKET).createSignedUrl(row.workbook_path, 15 * 60)
    ]);
    return {
      id: row.id,
      revision: row.revision,
      checksum: row.checksum,
      recordCounts: row.record_counts,
      createdAt: row.created_at,
      manifestUrl: manifest.data?.signedUrl,
      snapshotUrl: snapshot.data?.signedUrl,
      workbookUrl: workbook.data?.signedUrl
    };
  }));
  return NextResponse.json({ ok: true, revisions });
};
