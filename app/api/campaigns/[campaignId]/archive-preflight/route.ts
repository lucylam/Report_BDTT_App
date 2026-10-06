import { NextResponse } from "next/server";
import { getAuthenticatedDataAdmin, isUuid } from "@/lib/api/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = async (
  request: Request,
  context: { readonly params: Promise<{ readonly campaignId: string }> }
): Promise<NextResponse> => {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ ok: false, error: "Chưa cấu hình Supabase server." }, { status: 503 });
  const auth = await getAuthenticatedDataAdmin(request, supabase);
  if (!auth.ok) return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  const { campaignId } = await context.params;
  if (!isUuid(campaignId)) return NextResponse.json({ ok: false, error: "Mã đợt không hợp lệ." }, { status: 400 });

  const [campaign, tasks, progress, members, groups, planPoints, activeTrials, invalidReporters] = await Promise.all([
    supabase.from("bdtt_campaigns").select("id, code, status, version").eq("id", campaignId).maybeSingle(),
    supabase.from("tasks").select("id", { count: "exact", head: true }).eq("campaign_id", campaignId),
    supabase.from("progress").select("id", { count: "exact", head: true }).eq("campaign_id", campaignId),
    supabase.from("bdtt_campaign_members").select("id", { count: "exact", head: true }).eq("campaign_id", campaignId).eq("is_active", true),
    supabase.from("bdtt_campaign_groups").select("id", { count: "exact", head: true }).eq("campaign_id", campaignId),
    supabase.from("bdtt_campaign_plan_points").select("id", { count: "exact", head: true }).eq("campaign_id", campaignId),
    supabase.from("bdtt_trial_runs").select("id", { count: "exact", head: true }).eq("campaign_id", campaignId).eq("status", "active"),
    supabase.from("tasks").select("id", { count: "exact", head: true }).eq("campaign_id", campaignId).is("reporter_member_id", null)
  ]);
  const firstError = [campaign.error, tasks.error, progress.error, members.error, groups.error, planPoints.error, activeTrials.error, invalidReporters.error].find(Boolean);
  if (firstError) return NextResponse.json({ ok: false, error: firstError.message }, { status: 500 });
  if (!campaign.data) return NextResponse.json({ ok: false, error: "Không tìm thấy đợt BDTT." }, { status: 404 });

  const blockers: string[] = [];
  if ((activeTrials.count ?? 0) > 0) blockers.push("Phải kết thúc Demo Mode trước khi khóa dữ liệu.");
  if ((tasks.count ?? 0) === 0) blockers.push("Đợt BDTT chưa có WO.");
  const warnings: string[] = [];
  if ((invalidReporters.count ?? 0) > 0) warnings.push(`${invalidReporters.count} WO chưa liên kết người báo cáo theo đợt.`);
  if ((members.count ?? 0) === 0) warnings.push("Đợt BDTT chưa có snapshot nhân sự.");
  if ((groups.count ?? 0) === 0) warnings.push("Đợt BDTT chưa có cơ cấu nhóm.");
  if ((planPoints.count ?? 0) === 0) warnings.push("Đợt BDTT chưa có đường kế hoạch.");

  return NextResponse.json({
    ok: true,
    data: {
      campaign: campaign.data,
      canLock: blockers.length === 0,
      blockers,
      warnings,
      counts: {
        tasks: tasks.count ?? 0,
        progress: progress.count ?? 0,
        members: members.count ?? 0,
        groups: groups.count ?? 0,
        planPoints: planPoints.count ?? 0
      }
    }
  });
};
