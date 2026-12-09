import type { ProgressRecord } from "@/types/domain";

/**
 * Chỉ mục tra cứu progress, lập một lần cho mỗi mảng progress.
 *
 * Trước đây mỗi lần tính % một task lại quét (và sao chép) toàn bộ mảng progress,
 * nên các vòng người × ngày × task tốn O(task × progress). Chỉ mục giữ nguyên thứ tự
 * gốc của bản ghi trong từng nhóm, để kết quả chọn bản ghi giống hệt cách cũ
 * (sort ổn định: bản ghi đứng trước thắng khi hòa).
 *
 * Mảng progress trong state là bất biến; nếu có nơi đẩy thêm phần tử vào cùng mảng,
 * độ dài thay đổi sẽ làm chỉ mục được lập lại.
 */
interface ProgressIndex {
  readonly length: number;
  readonly byTask: Map<string, ProgressRecord[]>;
  readonly byUser: Map<string, ProgressRecord[]>;
  readonly byUserDate: Map<string, ProgressRecord[]>;
}

const cache = new WeakMap<readonly ProgressRecord[], ProgressIndex>();

const userDateKey = (userId: string, reportDate: string): string =>
  `${userId}\u0000${reportDate}`;

const append = (
  map: Map<string, ProgressRecord[]>,
  key: string,
  record: ProgressRecord
): void => {
  const list = map.get(key);
  if (list) list.push(record);
  else map.set(key, [record]);
};

const getIndex = (progress: readonly ProgressRecord[]): ProgressIndex => {
  const cached = cache.get(progress);
  if (cached && cached.length === progress.length) return cached;

  const byTask = new Map<string, ProgressRecord[]>();
  const byUser = new Map<string, ProgressRecord[]>();
  const byUserDate = new Map<string, ProgressRecord[]>();
  for (const record of progress) {
    append(byTask, record.taskId, record);
    append(byUser, record.userId, record);
    append(byUserDate, userDateKey(record.userId, record.reportDate), record);
  }
  const index: ProgressIndex = { length: progress.length, byTask, byUser, byUserDate };
  cache.set(progress, index);
  return index;
};

const EMPTY: readonly ProgressRecord[] = [];

/** Bản ghi của một task, theo thứ tự gốc trong mảng progress. */
export const getProgressForTask = (
  progress: readonly ProgressRecord[],
  taskId: string
): readonly ProgressRecord[] => getIndex(progress).byTask.get(taskId) ?? EMPTY;

/** Bản ghi của một người, theo thứ tự gốc trong mảng progress. */
export const getProgressForUser = (
  progress: readonly ProgressRecord[],
  userId: string
): readonly ProgressRecord[] => getIndex(progress).byUser.get(userId) ?? EMPTY;

/** Bản ghi của một người trong một ngày báo cáo, theo thứ tự gốc. */
export const getProgressForUserDate = (
  progress: readonly ProgressRecord[],
  userId: string,
  reportDate: string
): readonly ProgressRecord[] =>
  getIndex(progress).byUserDate.get(userDateKey(userId, reportDate)) ?? EMPTY;
