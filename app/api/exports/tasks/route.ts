import { NextResponse } from "next/server";
import { loadBdttSnapshot } from "@/lib/api/bdttSnapshot";
import { getRequestedCampaignId, loadCampaignData } from "@/lib/api/campaigns";
import { getCampaignScopedAppData } from "@/lib/api/campaignScope";
import { getAuthenticatedAccount } from "@/lib/api/session";
import {
  buildStyledExportWorkbookBytes,
  EXCEL_EXPORT_MIME_TYPE
} from "@/lib/excel/styledWorkbook";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export const GET = async (request: Request): Promise<NextResponse> => {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ error: "Chưa cấu hình Supabase cho xuất Excel." }, { status: 503 });
  const auth = await getAuthenticatedAccount(request, supabase);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  try {
    const campaignData = await loadCampaignData({
      supabase,
      account: auth.account,
      profileId: auth.profile.id,
      requestedCampaignId: getRequestedCampaignId(request)
    });
    const snapshot = await loadBdttSnapshot(supabase, campaignData.selectedCampaign.id);
    const scoped = getCampaignScopedAppData({
      data: {
        ...snapshot,
        campaigns: campaignData.campaigns,
        activeCampaign: campaignData.activeCampaign,
        selectedCampaign: campaignData.selectedCampaign,
        campaignGroups: campaignData.groups,
        campaignSubgroups: campaignData.subgroups,
        campaignMembers: campaignData.members
      },
      account: auth.account,
      profileId: auth.profile.id
    });
    const buffer = buildStyledExportWorkbookBytes(scoped);
    const date = new Date().toISOString().slice(0, 10);
    return new NextResponse(Uint8Array.from(buffer).buffer, {
      headers: {
        "content-type": EXCEL_EXPORT_MIME_TYPE,
        "content-disposition": `attachment; filename="${campaignData.selectedCampaign.code}-${auth.account.username}-${date}.xlsx"`,
        "cache-control": "private, no-store"
      }
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Không xuất được Excel." },
      { status: 500 }
    );
  }
};
