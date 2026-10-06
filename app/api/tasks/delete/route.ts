import { NextResponse } from "next/server";
import {
  getAuthenticatedDataAdmin,
  isUuid
} from "@/lib/api/session";
import {
  isAbsolutePhotoUrl,
  isInlinePhotoDataUrl,
  TASK_PHOTOS_BUCKET
} from "@/lib/api/photoStorage";
import {
  forbiddenOriginMessage,
  isAllowedRequestOrigin
} from "@/lib/api/security";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { resolveWritableTaskCampaign } from "@/lib/api/campaigns";

export const runtime = "nodejs";

interface DeleteTaskBody {
  readonly taskId?: string;
  readonly confirmation?: string;
  readonly campaignId?: string;
  readonly campaignVersion?: number;
}

interface ProgressPhotoRow {
  readonly photo_path: string | null;
  readonly photo_paths: readonly string[] | null;
}

const normalizeText = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const toErrorResponse = (error: string, status: number): NextResponse =>
  NextResponse.json({ ok: false, error }, { status });

const getStoragePhotoPaths = (rows: readonly ProgressPhotoRow[]): string[] =>
  Array.from(
    new Set(
      rows
        .flatMap((row) => [row.photo_path, ...(row.photo_paths ?? [])])
        .map(normalizeText)
        .filter(
          (path) =>
            Boolean(path) &&
            !isInlinePhotoDataUrl(path) &&
            !isAbsolutePhotoUrl(path)
        )
    )
  );

export const POST = async (request: Request): Promise<NextResponse> => {
  if (!isAllowedRequestOrigin(request)) {
    return toErrorResponse(forbiddenOriginMessage, 403);
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return toErrorResponse("Chưa cấu hình Supabase cho chức năng xóa hạng mục.", 503);
  }

  const auth = await getAuthenticatedDataAdmin(request, supabase);
  if (!auth.ok) return toErrorResponse(auth.error, auth.status);

  const body = (await request.json().catch(() => ({}))) as DeleteTaskBody;
  const taskId = normalizeText(body.taskId);
  if (!isUuid(taskId)) {
    return toErrorResponse("Mã hạng mục không hợp lệ.", 400);
  }

  const { data: task, error: taskError } = await supabase
    .from("tasks")
    .select("id, wo, tagname")
    .eq("id", taskId)
    .maybeSingle();
  if (taskError) return toErrorResponse(taskError.message, 500);
  if (!task?.id) return toErrorResponse("Không tìm thấy hạng mục cần xóa.", 404);
  let campaign;
  try {
    campaign = await resolveWritableTaskCampaign({
      supabase,
      account: auth.account,
      taskId,
      requestedCampaignId: body.campaignId,
      expectedVersion: body.campaignVersion
    });
  } catch (error) {
    return toErrorResponse(error instanceof Error ? error.message : "Campaign không hợp lệ.", Number((error as { status?: number }).status) || 409);
  }

  const confirmationValue = normalizeText(task.wo) || task.id;
  if (normalizeText(body.confirmation) !== confirmationValue) {
    return toErrorResponse(`Hãy nhập chính xác mã WO “${confirmationValue}” để xác nhận xóa.`, 400);
  }

  const { data: progressRows, error: progressError } = await supabase
    .from("progress")
    .select("photo_path, photo_paths")
    .eq("task_id", taskId)
    .eq("campaign_id", campaign.id);
  if (progressError) return toErrorResponse(progressError.message, 500);

  const photoPaths = getStoragePhotoPaths(
    (progressRows ?? []) as ProgressPhotoRow[]
  );
  const { data: deletedTask, error: deleteError } = await supabase
    .from("tasks")
    .delete()
    .eq("id", taskId)
    .eq("campaign_id", campaign.id)
    .select("id")
    .maybeSingle();
  if (deleteError) return toErrorResponse(deleteError.message, 500);
  if (!deletedTask?.id) return toErrorResponse("Hạng mục đã được xóa trước đó.", 404);

  let photoCleanupWarning = "";
  for (let index = 0; index < photoPaths.length; index += 100) {
    const { error } = await supabase.storage
      .from(TASK_PHOTOS_BUCKET)
      .remove(photoPaths.slice(index, index + 100));
    if (error) {
      photoCleanupWarning = `Hạng mục đã xóa nhưng chưa dọn được một số ảnh: ${error.message}`;
      console.error("[tasks.delete.photoCleanup]", error);
      break;
    }
  }

  return NextResponse.json({
    ok: true,
    taskId,
    removedPhotos: photoPaths.length,
    warning: photoCleanupWarning || undefined
  });
};
