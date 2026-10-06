import { NextResponse } from "next/server";
import { forbiddenOriginMessage, isAllowedRequestOrigin } from "@/lib/api/security";
import { getAuthenticatedDataAdmin } from "@/lib/api/session";
import { getActiveBdttTrialRun } from "@/lib/api/demoMode";
import { getBootstrapLockState, parseBootstrapSheet } from "@/lib/google/bootstrap";
import { computeSheetChecksum, readDataSheetValues } from "@/lib/google/sheets";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { resolveDataAdminEditableCampaign } from "@/lib/api/campaigns";
import {
  createTaskReporterPeople,
  resolveTaskReporterId
} from "@/lib/taskReporter";

export const runtime = "nodejs";
export const maxDuration = 60;

interface BootstrapBody {
  readonly action?: "preview" | "apply";
  readonly expectedChecksum?: string;
  readonly campaignId?: string;
  readonly campaignVersion?: number;
}

interface DbProfile {
  readonly id: string;
  readonly username: string | null;
  readonly resource_name: string | null;
  readonly role: string | null;
  readonly org_group: string | null;
  readonly subgroup: string | null;
  readonly org_role: string | null;
}

interface DbCampaignMember {
  readonly id: string;
  readonly profile_id: string | null;
  readonly username: string | null;
  readonly resource_name: string | null;
  readonly group_id: string | null;
  readonly subgroup_id: string | null;
  readonly role_code: string;
  readonly can_report: boolean | null;
  readonly is_active: boolean | null;
}

const resolveCampaignReporter = (
  assignedMember: DbCampaignMember | null | undefined,
  members: readonly DbCampaignMember[],
  legacyReporterProfileId: string | null
): DbCampaignMember | null => {
  const legacy = legacyReporterProfileId
    ? members.find((member) => member.profile_id === legacyReporterProfileId && member.can_report)
    : null;
  if (legacy) return legacy;
  if (!assignedMember) return null;
  const roleRank = new Map([
    ["pnt", 0],
    ["nhomPho", 1],
    ["nhomTruong", 2],
    ["toTruong", 3],
    ["supervisor", 4],
    ["member", 5]
  ]);
  return members
    .filter((member) => member.is_active && member.can_report && member.profile_id)
    .sort((left, right) => {
      const leftScope = left.subgroup_id && left.subgroup_id === assignedMember.subgroup_id
        ? 0
        : left.group_id && left.group_id === assignedMember.group_id
          ? 1
          : 2;
      const rightScope = right.subgroup_id && right.subgroup_id === assignedMember.subgroup_id
        ? 0
        : right.group_id && right.group_id === assignedMember.group_id
          ? 1
          : 2;
      return leftScope - rightScope || (roleRank.get(left.role_code) ?? 9) - (roleRank.get(right.role_code) ?? 9);
    })[0] ?? null;
};

const errorResponse = (error: string, status: number): NextResponse =>
  NextResponse.json({ ok: false, error }, { status });

export const POST = async (request: Request): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) return errorResponse(forbiddenOriginMessage, 403);
  const supabase = await createServerSupabaseClient();
  if (!supabase) return errorResponse("Chưa cấu hình Supabase server cho khởi tạo DATA.", 503);
  const auth = await getAuthenticatedDataAdmin(request, supabase);
  if (!auth.ok) return errorResponse(auth.error, auth.status);
  const body = (await request.json().catch(() => ({}))) as BootstrapBody;
  const action = body.action ?? "preview";
  if (action !== "preview" && action !== "apply") {
    return errorResponse("Thao tác khởi tạo không hợp lệ.", 400);
  }
  let campaign;
  try {
    campaign = await resolveDataAdminEditableCampaign({
      supabase,
      account: auth.account,
      campaignId: body.campaignId,
      expectedVersion: body.campaignVersion
    });
  } catch (error) {
    return errorResponse(error instanceof Error ? error.message : "Campaign không hợp lệ.", Number((error as { status?: number }).status) || 409);
  }
  if (await getActiveBdttTrialRun(supabase, campaign.id)) {
    return errorResponse("Hãy kết thúc Demo Mode trước khi khởi tạo lại dữ liệu.", 409);
  }

  let checksumForLog = "unavailable";
  let rowCountForLog = 0;
  try {
    const [taskCountResult, progressCountResult, profileResult, memberResult, values] = await Promise.all([
      supabase
        .from("tasks")
        .select("id", { count: "exact", head: true })
        .eq("campaign_id", campaign.id)
        .eq("task_source", "plan"),
      supabase
        .from("progress")
        .select("id", { count: "exact", head: true })
        .eq("campaign_id", campaign.id),
      supabase
        .from("profiles")
        .select("id, username, resource_name, role, org_group, subgroup, org_role")
        .eq("is_active", true),
      supabase
        .from("bdtt_campaign_members")
        .select("id, profile_id, username, resource_name, group_id, subgroup_id, role_code, can_report, is_active")
        .eq("campaign_id", campaign.id)
        .eq("is_active", true),
      readDataSheetValues("A2:AG")
    ]);
    if (taskCountResult.error) throw new Error(taskCountResult.error.message);
    if (progressCountResult.error) throw new Error(progressCountResult.error.message);
    if (profileResult.error) throw new Error(profileResult.error.message);
    if (memberResult.error) throw new Error(memberResult.error.message);
    const taskCount = taskCountResult.count ?? 0;
    const progressCount = progressCountResult.count ?? 0;
    const lockState = getBootstrapLockState(taskCount, progressCount);
    if (lockState.isLocked) {
      return NextResponse.json({
        ok: true,
        initialized: true,
        action,
        rowCount: taskCount,
        taskCount,
        progressCount,
        canReinitialize: false,
        message: lockState.message
      });
    }

    const dbProfiles = (profileResult.data ?? []) as DbProfile[];
    const reporterPeople = createTaskReporterPeople(dbProfiles);
    const campaignMembers = (memberResult.data ?? []) as DbCampaignMember[];
    const preview = parseBootstrapSheet(values, campaignMembers.map((member) => ({
      id: String(member.id),
      username: String(member.username ?? ""),
      resourceName: String(member.resource_name ?? "")
    })));
    const checksum = computeSheetChecksum(values.slice(1));
    checksumForLog = checksum;
    rowCountForLog = preview.rowCount;
    const hasBlockingErrors =
      preview.rowCount === 0 ||
      preview.missingColumns.length > 0 ||
      preview.duplicateKeys.length > 0 ||
      preview.unmappedResourceNames.length > 0 ||
      preview.incompleteRows.length > 0;

    if (action === "preview") {
      return NextResponse.json({
        ok: true,
        initialized: false,
        taskCount,
        progressCount,
        canReinitialize: lockState.canReinitialize,
        message: lockState.message,
        checksum,
        rowCount: preview.rowCount,
        duplicateKeys: preview.duplicateKeys,
        unmappedResourceNames: preview.unmappedResourceNames,
        missingColumns: preview.missingColumns,
        incompleteRows: preview.incompleteRows,
        issues: preview.issues,
        progressModeHeaderMissing: preview.progressModeHeaderMissing,
        hasBlockingErrors,
        sample: preview.tasks.slice(0, 5)
      });
    }

    if (hasBlockingErrors) {
      return errorResponse("Google Sheet còn lỗi bắt buộc. Hãy sửa trước khi khởi tạo.", 409);
    }
    if (!body.expectedChecksum || body.expectedChecksum !== checksum) {
      return errorResponse("Google Sheet đã thay đổi. Hãy xem trước lại trước khi khởi tạo.", 409);
    }

    const memberById = new Map(campaignMembers.map((member) => [String(member.id), member]));
    const rows = preview.tasks.map((task) => {
      const assignedMember = task.assignedTo ? memberById.get(task.assignedTo) : null;
      const reporterProfileId = resolveTaskReporterId(
        assignedMember?.profile_id ? String(assignedMember.profile_id) : null,
        reporterPeople
      );
      const reporterMember = resolveCampaignReporter(
        assignedMember,
        campaignMembers,
        reporterProfileId
      );
      return {
        stt: task.stt,
        wo: task.wo,
        tagname: task.tagname,
        task_name: task.taskName,
        nhom: task.nhom,
        don_vi: task.donVi,
        section: task.section,
        duration: task.duration,
        priority: task.priority,
        start_date: task.startDate || null,
        finish_date: task.finishDate || null,
        resource_name: task.resourceName,
        nhom_truong: task.nhomTruong,
        assigned_to: assignedMember?.profile_id ?? null,
        reporter_id: reporterMember?.profile_id ?? null,
        assigned_member_id: assignedMember?.id ?? null,
        reporter_member_id: reporterMember?.id ?? null,
        progress_mode: task.progressMode
      };
    });
    const { error: bootstrapError } = await supabase.rpc("bootstrap_bdtt_campaign_plan", {
      p_campaign_id: campaign.id,
      p_expected_version: campaign.version,
      p_actor_id: auth.profile.id,
      p_checksum: checksum,
      p_rows: rows
    });
    if (bootstrapError) throw new Error(bootstrapError.message);

    return NextResponse.json({
      ok: true,
      initialized: false,
      action,
      taskCount: preview.rowCount,
      progressCount: 0,
      canReinitialize: preview.rowCount > 0,
      rowCount: preview.rowCount,
      message: `Đã thay thế kế hoạch bằng ${preview.rowCount} task từ Google Sheet. Có thể khởi tạo lại khi chưa có tiến độ.`,
      completedAt: new Date().toISOString()
    });
  } catch (error) {
    console.error("[api/google-sheets/bootstrap]", error);
    const message = error instanceof Error
      ? error.message
      : "Không khởi tạo được dữ liệu từ Google Sheet.";
    if (action === "apply") {
      await supabase.from("google_sheet_sync_runs").insert({
        campaign_id: campaign.id,
        run_type: "bootstrap",
        status: "failed",
        checksum: checksumForLog,
        actor_id: auth.profile.id,
        row_count: rowCountForLog,
        error_message: message,
        completed_at: new Date().toISOString()
      }).then(() => undefined, () => undefined);
    }
    return errorResponse(message, 500);
  }
};
