import type { ExportCellValue } from "@/lib/excel/exporter";
import type { BdttAbnormality, Profile, Task } from "@/types/domain";

export const ABNORMALITY_SHEET_NAME = "Bất thường";
export const ABNORMALITY_SHEET_HEADERS = [
  "Mã bất thường",
  "Tagname",
  "WorkOrder",
  "Hạng mục liên quan",
  "Tiêu đề",
  "Mô tả",
  "Vị trí",
  "Mức độ",
  "Trạng thái",
  "Người báo",
  "Thời gian báo",
  "Người phụ trách",
  "Kết quả xử lý",
  "Thời gian khắc phục",
  "Thời gian đóng",
  "Cập nhật lần cuối"
] as const;

export interface AbnormalitySheetStats {
  readonly total: number;
  readonly added: number;
  readonly changed: number;
  readonly removed: number;
}

const severityLabels: Readonly<Record<BdttAbnormality["severity"], string>> = {
  low: "Thấp",
  medium: "Trung bình",
  high: "Cao",
  critical: "Khẩn cấp"
};

const statusLabels: Readonly<Record<BdttAbnormality["status"], string>> = {
  new: "Mới",
  in_progress: "Đang xử lý",
  resolved: "Đã khắc phục",
  closed: "Đã đóng"
};

const formatTimestamp = (value: string | undefined): string => {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    })
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value])
  );
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}:${parts.second}`;
};

const profileName = (profile: Profile | undefined): string =>
  profile?.fullName || profile?.resourceName || profile?.username || "";

export const buildAbnormalitySheetValues = (
  abnormalities: readonly BdttAbnormality[],
  tasks: readonly Task[],
  profiles: readonly Profile[]
): ExportCellValue[][] => {
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
  const rows = [...abnormalities].sort(
    (left, right) => right.createdAt.localeCompare(left.createdAt) || left.id.localeCompare(right.id)
  );
  return [
    [...ABNORMALITY_SHEET_HEADERS],
    ...rows.map((item) => {
      const task = item.taskId ? taskById.get(item.taskId) : undefined;
      return [
        item.id,
        task?.tagname ?? "",
        task?.wo ?? "",
        task?.taskName ?? "",
        item.title,
        item.description,
        item.location,
        severityLabels[item.severity],
        statusLabels[item.status],
        profileName(profileById.get(item.reportedBy)),
        formatTimestamp(item.createdAt),
        profileName(item.assignedTo ? profileById.get(item.assignedTo) : undefined),
        item.resolutionNote,
        formatTimestamp(item.resolvedAt),
        formatTimestamp(item.closedAt),
        formatTimestamp(item.updatedAt)
      ];
    })
  ];
};

const normalizeRow = (row: readonly ExportCellValue[]): string[] =>
  Array.from({ length: ABNORMALITY_SHEET_HEADERS.length }, (_, index) =>
    row[index] == null ? "" : String(row[index]).trim()
  );

export const compareAbnormalitySheet = (
  currentRows: readonly (readonly ExportCellValue[])[],
  existingRows: readonly (readonly ExportCellValue[])[]
): AbnormalitySheetStats => {
  const currentData = currentRows.slice(1).map(normalizeRow);
  const existingData = existingRows.slice(1).map(normalizeRow);
  const existingById = new Map(existingData.filter((row) => row[0]).map((row) => [row[0], row]));
  const currentIds = new Set(currentData.map((row) => row[0]).filter(Boolean));
  let added = 0;
  let changed = 0;
  currentData.forEach((row) => {
    const previous = existingById.get(row[0]);
    if (!previous) added += 1;
    else if (JSON.stringify(previous) !== JSON.stringify(row)) changed += 1;
  });
  return {
    total: currentData.length,
    added,
    changed,
    removed: existingData.filter((row) => row[0] && !currentIds.has(row[0])).length
  };
};
