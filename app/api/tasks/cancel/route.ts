import { NextResponse } from "next/server";
import { findOwnedTask, getAuthenticatedProfile } from "@/lib/api/session";
import { forbiddenOriginMessage, isAllowedRequestOrigin } from "@/lib/api/security";
import { resolveWritableTaskCampaign } from "@/lib/api/campaigns";
import {
  getActiveBdttTrialRun,
  isTrialRunContextCurrent,
  saveBdttTrialTaskBackup
} from "@/lib/api/demoMode";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isReadOnlyBdttAccount } from "@/lib/permissions";
import type { Task } from "@/types/domain";

export const runtime = "nodejs";

interface CancelTaskBody {
  readonly trialRunId?: string | null;
  readonly campaignId?: string;
  readonly campaignVersion?: number;
  readonly task?: Task;
  readonly cancelReason?: string;
}

const normalizeText = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const toErrorResponse = (error: string, status: number): NextResponse =>
  NextResponse.json({ ok: false, error }, { status });

export const POST = async (request: Request): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) {
    return toErrorResponse(forbiddenOriginMessage, 403);
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return toErrorResponse(
      "Chua cau hinh Supabase server env cho API cancel task.",
      503
    );
  }

  const auth = await getAuthenticatedProfile(request, supabase);
  if (!auth.ok) return toErrorResponse(auth.error, auth.status);
  if (isReadOnlyBdttAccount(auth.profile)) {
    return toErrorResponse("Tài khoản này chỉ có quyền xem dữ liệu.", 403);
  }

  const body = (await request.json()) as CancelTaskBody;
  const task = body.task;
  const cancelReason = normalizeText(body.cancelReason);
  if (!task) return toErrorResponse("Thieu task can cancel.", 400);
  if (cancelReason.length < 3) {
    return toErrorResponse("Ly do cancel phai co it nhat 3 ky tu.", 400);
  }
  let campaign;
  try {
    campaign = await resolveWritableTaskCampaign({
      supabase,
      account: auth.profile,
      taskId: task.id,
      requestedCampaignId: body.campaignId ?? task.campaignId,
      expectedVersion: body.campaignVersion
    });
  } catch (error) {
    const status = error && typeof error === "object" && "status" in error ? Number(error.status) || 500 : 500;
    return toErrorResponse(error instanceof Error ? error.message : "Không kiểm tra được đợt BDTT.", status);
  }
  const trialRun = await getActiveBdttTrialRun(supabase, campaign.id);
  if (!isTrialRunContextCurrent(body.trialRunId, trialRun?.id ?? null)) {
    return toErrorResponse("Chế độ dùng thử đã thay đổi. Hãy tải lại trang.", 409);
  }

  const taskResult = await findOwnedTask(supabase, auth.profile.id, task);
  if (!taskResult.ok) return toErrorResponse(taskResult.error, taskResult.status);

  await saveBdttTrialTaskBackup(supabase, trialRun?.id ?? null, taskResult.task.id);

  const { data: updatedTask, error } = await supabase
    .from("tasks")
    .update({
      is_cancelled: true,
      cancel_reason: cancelReason,
      updated_at: new Date().toISOString()
    })
    .eq("id", taskResult.task.id)
    .eq("campaign_id", campaign.id)
    .eq("assigned_to", auth.profile.id)
    .select("id")
    .maybeSingle();

  if (error) return toErrorResponse(error.message, 500);
  if (!updatedTask?.id) {
    return toErrorResponse("Khong co quyen cancel hang muc nay.", 403);
  }

  return NextResponse.json({
    ok: true,
    taskId: taskResult.task.id,
    cancelReason
  });
};
