import { NextResponse } from "next/server";
import { getLoginUsername } from "@/lib/accounts";
import {
  findReportableTask,
  getAuthenticatedProfile,
  getTaskReportOwnerId,
  isSessionProfileReference
} from "@/lib/api/session";
import { forbiddenOriginMessage, isAllowedRequestOrigin } from "@/lib/api/security";
import { resolveWritableTaskCampaign } from "@/lib/api/campaigns";
import { isInlinePhotoDataUrl } from "@/lib/api/photoStorage";
import { getActiveBdttTrialRun, isTrialRunContextCurrent } from "@/lib/api/demoMode";
import { writeBdttTaskEvent } from "@/lib/api/taskEvents";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { resolveReportDateAtSubmission } from "@/lib/date";
import {
  mergeProgressFields,
  requiresProgressRegressionConfirmation
} from "@/lib/progress";
import { isPercentAllowedForMode } from "@/lib/progressMode";
import { isReadOnlyBdttAccount } from "@/lib/permissions";
import type { ProgressModifiedField, Task } from "@/types/domain";

export const runtime = "nodejs";

interface SubmitProgressBody {
  readonly trialRunId?: string | null;
  readonly campaignId?: string;
  readonly campaignVersion?: number;
  readonly update?: {
    readonly taskId?: string;
    readonly userId?: string;
    readonly reportDate?: string;
    readonly percent?: number;
    readonly note?: string;
    readonly photoPath?: string;
    readonly photoPaths?: string[];
    readonly modifiedFields?: ProgressModifiedField[];
    readonly confirmProgressRegression?: boolean;
  };
  readonly task?: Task;
  readonly worker?: {
    readonly username?: string;
    readonly fullName?: string;
    readonly resourceName?: string;
  };
}

const normalizeText = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const progressModifiedFields: readonly ProgressModifiedField[] = [
  "percent",
  "note",
  "photos"
];

const isProgressModifiedField = (
  value: unknown
): value is ProgressModifiedField =>
  value === "percent" || value === "note" || value === "photos";

const toErrorResponse = (error: string, status: number): NextResponse =>
  NextResponse.json({ ok: false, error }, { status });

export const POST = async (request: Request): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) {
    return toErrorResponse(forbiddenOriginMessage, 403);
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return toErrorResponse(
      "Chua cau hinh Supabase server env cho API ghi tien do.",
      503
    );
  }

  const auth = await getAuthenticatedProfile(request, supabase);
  if (!auth.ok) return toErrorResponse(auth.error, auth.status);
  const { profile } = auth;
  if (isReadOnlyBdttAccount(profile)) {
    return toErrorResponse("Tài khoản này chỉ có quyền xem dữ liệu.", 403);
  }

  const body = (await request.json()) as SubmitProgressBody;
  const update = body.update;
  const task = body.task;
  if (!update || !task) {
    return toErrorResponse("Thieu update hoac task.", 400);
  }
  let campaign;
  try {
    campaign = await resolveWritableTaskCampaign({
      supabase,
      account: profile,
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
    return toErrorResponse(
      "Chế độ dùng thử đã thay đổi. Hãy tải lại trang trước khi gửi báo cáo.",
      409
    );
  }

  const bodyUsername = normalizeText(body.worker?.username);
  if (bodyUsername && getLoginUsername(bodyUsername) !== profile.username) {
    return toErrorResponse("Tai khoan trong request khong khop phien dang nhap.", 403);
  }

  const updateUserId = normalizeText(update.userId);
  if (!updateUserId || !isSessionProfileReference(updateUserId, profile)) {
    return toErrorResponse("User cap nhat khong khop phien dang nhap.", 403);
  }

  const requestedReportDate = normalizeText(update.reportDate);
  if (!requestedReportDate) {
    return toErrorResponse("Dữ liệu tiến độ không hợp lệ.", 400);
  }
  const reportDate = resolveReportDateAtSubmission(requestedReportDate);
  if (
    update.modifiedFields !== undefined &&
    (!Array.isArray(update.modifiedFields) ||
      update.modifiedFields.length === 0 ||
      !update.modifiedFields.every(isProgressModifiedField))
  ) {
    return toErrorResponse("Danh sách nội dung cập nhật không hợp lệ.", 400);
  }
  const modifiedFields = new Set<ProgressModifiedField>(
    update.modifiedFields ?? progressModifiedFields
  );
  if (modifiedFields.has("percent") && typeof update.percent !== "number") {
    return toErrorResponse("Dữ liệu tiến độ không hợp lệ.", 400);
  }

  const requestedPhotoPath = normalizeText(update.photoPath);
  const requestedPhotoPaths = Array.from(
    new Set(
      [
        ...(Array.isArray(update.photoPaths) ? update.photoPaths : []),
        requestedPhotoPath
      ]
        .map(normalizeText)
        .filter(Boolean)
    )
  );
  if (modifiedFields.has("photos") && requestedPhotoPaths.length > 5) {
    return toErrorResponse("Moi bao cao chi duoc toi da 5 anh.", 400);
  }
  if (
    modifiedFields.has("photos") &&
    requestedPhotoPaths.some(isInlinePhotoDataUrl)
  ) {
    return toErrorResponse("Anh can duoc upload len storage truoc khi submit.", 400);
  }

  const taskResult = await findReportableTask(supabase, profile.id, task);
  if (!taskResult.ok) return toErrorResponse(taskResult.error, taskResult.status);
  if (taskResult.task.is_cancelled) {
    return toErrorResponse("Hạng mục đã hủy, không thể cập nhật tiến độ.", 409);
  }
  const progressMode =
    taskResult.task.progress_mode === "binary" ? "binary" : "continuous";
  const reportOwnerId = getTaskReportOwnerId(taskResult.task, profile.id);

  let previousProgressQuery = supabase
    .from("progress")
    .select(
      "user_id, submitted_by, report_date, percent, note, photo_path, photo_paths, submitted_at"
    )
    .eq("task_id", taskResult.task.id)
    .eq("campaign_id", campaign.id)
    .lte("report_date", reportDate)
    .order("report_date", { ascending: false })
    .order("submitted_at", { ascending: false })
    .limit(1);
  previousProgressQuery = trialRun?.id
    ? previousProgressQuery.eq("trial_run_id", trialRun.id)
    : previousProgressQuery.is("trial_run_id", null);
  const { data: previousProgress, error: previousProgressError } =
    await previousProgressQuery.maybeSingle();
  if (previousProgressError) {
    console.error(
      "[api/progress/submit.previousProgress]",
      previousProgressError.message
    );
    return toErrorResponse(
      "Không kiểm tra được tiến độ đã lưu. Vui lòng thử lại để tránh ghi đè dữ liệu.",
      500
    );
  }

  const previousPhotoPaths = Array.from(
    new Set(
      [
        ...(Array.isArray(previousProgress?.photo_paths)
          ? previousProgress.photo_paths
          : []),
        previousProgress?.photo_path
      ]
        .map(normalizeText)
        .filter(Boolean)
    )
  );
  const mergedProgress = mergeProgressFields(
    {
      percent: previousProgress?.percent ?? 0,
      note: normalizeText(previousProgress?.note),
      photoPaths: previousPhotoPaths
    },
    {
      percent: typeof update.percent === "number" ? update.percent : 0,
      note: normalizeText(update.note),
      photoPaths: requestedPhotoPaths
    },
    [...modifiedFields]
  );
  const { percent, note, photoPaths } = mergedProgress;
  if (
    requiresProgressRegressionConfirmation(
      previousProgress?.percent,
      percent,
      [...modifiedFields]
    ) &&
    update.confirmProgressRegression !== true
  ) {
    return NextResponse.json(
      {
        ok: false,
        code: "PROGRESS_REGRESSION_CONFIRMATION_REQUIRED",
        error: `Tiến độ đang là ${previousProgress?.percent}%. Cần xác nhận riêng trước khi giảm xuống ${percent}%.`,
        previousPercent: previousProgress?.percent,
        requestedPercent: percent
      },
      { status: 409 }
    );
  }
  if (!isPercentAllowedForMode(percent, progressMode)) {
    return toErrorResponse(
      progressMode === "binary"
        ? "Hạng mục này chỉ cho phép tiến độ 0% hoặc 100%."
        : "Phần trăm tiến độ phải là số nguyên từ 0 đến 100.",
      400
    );
  }
  const now = new Date().toISOString();
  const baseRow = {
    task_id: taskResult.task.id,
    user_id: reportOwnerId,
    report_date: reportDate,
    percent,
    note,
    photo_path: photoPaths[0] || null,
    submitted_by: profile.id,
    submitted_at: now,
    updated_at: now,
    trial_run_id: trialRun?.id ?? null,
    campaign_id: campaign.id
  };

  let { error: progressError } = await supabase.from("progress").upsert(
    { ...baseRow, photo_paths: photoPaths },
    { onConflict: "campaign_id,task_id,user_id,report_date,trial_run_id" }
  );

  if (progressError?.message.toLowerCase().includes("photo_paths")) {
    const fallback = await supabase.from("progress").upsert(baseRow, {
      onConflict: "campaign_id,task_id,user_id,report_date,trial_run_id"
    });
    progressError = fallback.error;
  }

  if (progressError) {
    return toErrorResponse(progressError.message, 500);
  }

  const eventError = await writeBdttTaskEvent(supabase, {
    taskId: taskResult.task.id,
    eventType: "report_updated",
    actorId: profile.id,
    details: {
      reporter_id: reportOwnerId,
      submitted_by: profile.id,
      report_date: reportDate,
      percent,
      note,
      photo_paths: photoPaths,
      modified_fields: [...modifiedFields],
      progress_regression_confirmed: update.confirmProgressRegression === true,
      previous_report: previousProgress ?? null
    },
    trialRunId: trialRun?.id ?? null
  });
  if (eventError) {
    console.error("[api/progress/submit.writeEvent]", eventError);
  }

  return NextResponse.json({
    ok: true,
    taskId: taskResult.task.id,
    reportDate,
    progress: { percent, note, photoPath: photoPaths[0], photoPaths }
  });
};
