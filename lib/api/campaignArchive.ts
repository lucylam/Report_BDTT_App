import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import * as XLSX from "xlsx";

export const BDTT_ARCHIVE_BUCKET = "bdtt-archives";
const TASK_PHOTO_BUCKET = "task-photos";
const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const PAGE_SIZE = 1000;

interface ArchiveFile {
  readonly path: string;
  readonly checksum: string;
  readonly size: number;
}

export interface CampaignArchiveResult {
  readonly revision: number;
  readonly manifestPath: string;
  readonly snapshotPath: string;
  readonly workbookPath: string;
  readonly checksum: string;
  readonly recordCounts: Record<string, number>;
  readonly uploadedPaths: readonly string[];
}

const sha256 = (bytes: Uint8Array | Buffer | string): string =>
  createHash("sha256").update(bytes).digest("hex");

const listAll = async (
  supabase: SupabaseClient,
  table: string,
  campaignId: string,
  orderColumn = "id"
): Promise<Record<string, unknown>[]> => {
  const rows: Record<string, unknown>[] = [];
  let page = 0;
  while (true) {
    const query = supabase
      .from(table)
      .select("*")
      .eq("campaign_id", campaignId)
      .order(orderColumn, { ascending: true });
    const { data, error } = await query.range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as Record<string, unknown>[]));
    if (!data || data.length < PAGE_SIZE) break;
    page += 1;
  }
  return rows;
};
const safeSheetName = (value: string): string => value.slice(0, 31);

const appendJsonSheet = (
  workbook: XLSX.WorkBook,
  name: string,
  rows: readonly Record<string, unknown>[]
): void => {
  const worksheet = rows.length > 0
    ? XLSX.utils.json_to_sheet([...rows])
    : XLSX.utils.aoa_to_sheet([["Không có dữ liệu"]]);
  XLSX.utils.book_append_sheet(workbook, worksheet, safeSheetName(name));
};
const buildArchiveWorkbook = (snapshot: Record<string, unknown>): Buffer => {
  const campaign = snapshot.campaign as Record<string, unknown>;
  const workbook = XLSX.utils.book_new();
  appendJsonSheet(workbook, "Tổng quan", [{
    "Mã đợt": campaign.code,
    "Tên đợt": campaign.name,
    Năm: campaign.campaign_year,
    "Ngày bắt đầu": campaign.start_date,
    "Ngày kết thúc": campaign.finish_date,
    "Trạng thái lúc xuất": campaign.status,
    "Thời điểm xuất": snapshot.exportedAt
  }]);
  appendJsonSheet(workbook, "WO", snapshot.tasks as Record<string, unknown>[]);
  appendJsonSheet(
    workbook,
    "Lịch sử báo cáo",
    (snapshot.progress as Record<string, unknown>[]).map((row) => ({
      "Task ID": row.task_id,
      "Ngày báo cáo": row.report_date,
      "%": row.percent,
      "Ghi chú": row.note,
      "Người báo cáo": row.user_id,
      "Người cập nhật": row.submitted_by,
      "Thời gian cập nhật": row.submitted_at,
      Ảnh: Array.isArray(row.photo_paths) ? row.photo_paths.join("\n") : row.photo_path
    }))
  );
  appendJsonSheet(workbook, "Nhân sự", snapshot.members as Record<string, unknown>[]);
  appendJsonSheet(workbook, "Bất thường", snapshot.abnormalities as Record<string, unknown>[]);
  appendJsonSheet(workbook, "Phản ánh dữ liệu", snapshot.dataIssues as Record<string, unknown>[]);
  appendJsonSheet(workbook, "Lịch sử import", [
    ...(snapshot.importBatches as Record<string, unknown>[]),
    ...(snapshot.syncRuns as Record<string, unknown>[])
  ]);
  appendJsonSheet(workbook, "Audit", snapshot.campaignEvents as Record<string, unknown>[]);
  return Buffer.from(XLSX.write(workbook, { type: "buffer", bookType: "xlsx", compression: true }));
};
const getExtension = (path: string): string => {
  const extension = path.split(".").pop()?.toLowerCase();
  return extension && /^[a-z0-9]{2,5}$/.test(extension) ? extension : "jpg";
};
const getPhotoContentType = (extension: string): string => {
  if (extension === "png") return "image/png";
  if (extension === "webp") return "image/webp";
  return "image/jpeg";
};
const collectBdttPhotoPaths = (
  progress: readonly Record<string, unknown>[],
  abnormalityPhotos: readonly Record<string, unknown>[]
): string[] => {
  const paths = new Set<string>();
  progress.forEach((row) => {
    const candidates = [
      ...(Array.isArray(row.photo_paths) ? row.photo_paths : []),
      row.photo_path
    ];
    candidates.forEach((candidate) => {
      if (typeof candidate !== "string") return;
      const path = candidate.trim();
      if (!path || path.startsWith("data:") || /^https?:\/\//i.test(path) || path.startsWith("am/")) return;
      paths.add(path);
    });
  });
  abnormalityPhotos.forEach((row) => {
    const path = typeof row.storage_path === "string" ? row.storage_path.trim() : "";
    if (path && !path.startsWith("am/")) paths.add(path);
  });
  return [...paths].sort();
};

const uploadFile = async (
  supabase: SupabaseClient,
  path: string,
  bytes: Uint8Array | Buffer | string,
  contentType: string
): Promise<ArchiveFile> => {
  const buffer = typeof bytes === "string" ? Buffer.from(bytes, "utf8") : Buffer.from(bytes);
  const { error } = await supabase.storage
    .from(BDTT_ARCHIVE_BUCKET)
    .upload(path, buffer, { contentType, upsert: true });
  if (error) throw new Error(error.message);
  return { path, checksum: sha256(buffer), size: buffer.byteLength };
};

export const buildAndUploadCampaignArchive = async ({
  supabase,
  campaignId
}: {
  readonly supabase: SupabaseClient;
  readonly campaignId: string;
}): Promise<CampaignArchiveResult> => {
  const { data: campaign, error: campaignError } = await supabase
    .from("bdtt_campaigns")
    .select("*")
    .eq("id", campaignId)
    .single();
  if (campaignError) throw new Error(campaignError.message);

  const { data: latestRevision, error: revisionError } = await supabase
    .from("bdtt_campaign_archive_revisions")
    .select("revision")
    .eq("campaign_id", campaignId)
    .order("revision", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (revisionError) throw new Error(revisionError.message);
  const revision = Number(latestRevision?.revision ?? 0) + 1;

  const [
    groups,
    subgroups,
    members,
    memberScopes,
    planPoints,
    scheduleEvents,
    campaignEvents,
    tasks,
    progress,
    dataIssues,
    taskEvents,
    abnormalities,
    syncRuns,
    importBatches,
    dailySnapshots,
    notifications,
    trialRuns
  ] = await Promise.all([
    listAll(supabase, "bdtt_campaign_groups", campaignId, "sort_order"),
    listAll(supabase, "bdtt_campaign_subgroups", campaignId, "sort_order"),
    listAll(supabase, "bdtt_campaign_members", campaignId, "full_name"),
    listAll(supabase, "bdtt_campaign_member_scopes", campaignId, "created_at"),
    listAll(supabase, "bdtt_campaign_plan_points", campaignId, "plan_date"),
    listAll(supabase, "bdtt_campaign_schedule_events", campaignId, "start_at"),
    listAll(supabase, "bdtt_campaign_events", campaignId, "created_at"),
    listAll(supabase, "tasks", campaignId, "stt"),
    listAll(supabase, "progress", campaignId, "report_date"),
    listAll(supabase, "data_issue_reports", campaignId, "created_at"),
    listAll(supabase, "bdtt_task_events", campaignId, "created_at"),
    listAll(supabase, "bdtt_abnormalities", campaignId, "created_at"),
    listAll(supabase, "google_sheet_sync_runs", campaignId, "created_at"),
    listAll(supabase, "import_batches", campaignId, "imported_at"),
    listAll(supabase, "daily_snapshots", campaignId, "snapshot_date"),
    listAll(supabase, "app_notifications", campaignId, "created_at"),
    listAll(supabase, "bdtt_trial_runs", campaignId, "created_at")
  ]);

  const abnormalityIds = abnormalities.map((row) => String(row.id));
  const abnormalityPhotos: Record<string, unknown>[] = [];
  for (let index = 0; index < abnormalityIds.length; index += 200) {
    const ids = abnormalityIds.slice(index, index + 200);
    if (ids.length === 0) continue;
    const { data, error } = await supabase
      .from("bdtt_abnormality_photos")
      .select("*")
      .in("abnormality_id", ids)
      .order("created_at");
    if (error) throw new Error(error.message);
    abnormalityPhotos.push(...((data ?? []) as Record<string, unknown>[]));
  }

  const snapshot = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    campaign,
    groups,
    subgroups,
    members,
    memberScopes,
    planPoints,
    scheduleEvents,
    campaignEvents,
    tasks,
    progress,
    dataIssues,
    taskEvents,
    abnormalities,
    abnormalityPhotos,
    syncRuns,
    importBatches,
    dailySnapshots,
    notifications,
    trialRuns
  };
  const snapshotText = JSON.stringify(snapshot, null, 2);
  const workbookBytes = buildArchiveWorkbook(snapshot);
  const safeCode = String(campaign.code).replace(/[^a-zA-Z0-9_-]+/g, "-");
  const prefix = `campaigns/${safeCode}/revisions/${revision}`;
  const uploadedPaths: string[] = [];
  try {
    const snapshotFile = await uploadFile(supabase, `${prefix}/snapshot.json`, snapshotText, "application/json");
    uploadedPaths.push(snapshotFile.path);
    const workbookFile = await uploadFile(supabase, `${prefix}/bao-cao.xlsx`, workbookBytes, XLSX_MIME);
    uploadedPaths.push(workbookFile.path);

  const photoFiles: Array<ArchiveFile & { readonly sourcePath: string }> = [];
  for (const sourcePath of collectBdttPhotoPaths(progress, abnormalityPhotos)) {
    const { data, error } = await supabase.storage.from(TASK_PHOTO_BUCKET).download(sourcePath);
    if (error || !data) throw new Error(`Không đọc được ảnh BDTT ${sourcePath}: ${error?.message ?? "không có dữ liệu"}`);
    const bytes = Buffer.from(await data.arrayBuffer());
    const checksum = sha256(bytes);
    const extension = getExtension(sourcePath);
    const fileName = `${checksum}.${extension}`;
    const photoPrefix = `campaigns/${safeCode}/photos`;
    const archivePath = `${photoPrefix}/${fileName}`;
    const { data: existingFiles, error: listError } = await supabase.storage
      .from(BDTT_ARCHIVE_BUCKET)
      .list(photoPrefix, { limit: 1, search: fileName });
    if (listError) throw new Error(listError.message);
    const exists = (existingFiles ?? []).some((item) => item.name === fileName);
    const file = exists
      ? { path: archivePath, checksum, size: bytes.byteLength }
      : await uploadFile(supabase, archivePath, bytes, getPhotoContentType(extension));
    if (!exists) uploadedPaths.push(file.path);
    photoFiles.push({ ...file, sourcePath });
  }

  const recordCounts = Object.fromEntries(
    Object.entries(snapshot)
      .filter(([, value]) => Array.isArray(value))
      .map(([key, value]) => [key, (value as unknown[]).length])
  );
  const manifest = {
    schemaVersion: 1,
    campaignId,
    campaignCode: campaign.code,
    revision,
    createdAt: new Date().toISOString(),
    recordCounts,
    files: { snapshot: snapshotFile, workbook: workbookFile, photos: photoFiles }
  };
  const manifestText = JSON.stringify(manifest, null, 2);
  const manifestFile = await uploadFile(supabase, `${prefix}/manifest.json`, manifestText, "application/json");
  uploadedPaths.push(manifestFile.path);

    return {
      revision,
      manifestPath: manifestFile.path,
      snapshotPath: snapshotFile.path,
      workbookPath: workbookFile.path,
      checksum: manifestFile.checksum,
      recordCounts,
      uploadedPaths
    };
  } catch (error) {
    if (uploadedPaths.length > 0) {
      await supabase.storage.from(BDTT_ARCHIVE_BUCKET).remove(uploadedPaths);
    }
    throw error;
  }
};
