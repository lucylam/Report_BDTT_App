import { describe, expect, it } from "vitest";
import {
  getTaskCumulativeProgress,
  getTaskProgress
} from "@/lib/progress";
import {
  hasSubmittedAnyReport,
  hasSubmittedReportForDate
} from "@/lib/reportingPersonnel";
import type { ProgressRecord, Task } from "@/types/domain";

// Cách tính cũ (quét toàn mảng), giữ lại để so kết quả với bản dùng chỉ mục.
const oldTaskProgress = (
  progress: readonly ProgressRecord[],
  taskId: string,
  reportDate: string
): ProgressRecord | null =>
  [...progress]
    .filter((record) => record.taskId === taskId && record.reportDate === reportDate)
    .sort((left, right) => (right.submittedAt ?? "").localeCompare(left.submittedAt ?? ""))[0] ??
  null;

const oldCumulativeProgress = (
  progress: readonly ProgressRecord[],
  taskId: string,
  throughReportDate?: string
): ProgressRecord | null =>
  progress
    .filter(
      (record) =>
        record.taskId === taskId &&
        (!throughReportDate || record.reportDate <= throughReportDate)
    )
    .sort((left, right) => {
      const reportDateDelta = right.reportDate.localeCompare(left.reportDate);
      if (reportDateDelta !== 0) return reportDateDelta;
      return (right.submittedAt ?? "").localeCompare(left.submittedAt ?? "");
    })[0] ?? null;

// Sinh dữ liệu giả có chủ ý trùng ngày, trùng giờ gửi, thiếu submittedAt.
const createRandomProgress = (seed: number, count: number): ProgressRecord[] => {
  let state = seed;
  const next = (max: number): number => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state % max;
  };
  return Array.from({ length: count }, (_, index) => {
    const hasSubmittedAt = next(5) !== 0;
    return {
      taskId: `task-${next(15)}`,
      userId: `user-${next(6)}`,
      reportDate: `2026-12-0${1 + next(6)}`,
      percent: [0, 25, 50, 75, 100][next(5)],
      note: `n${index}`,
      photoPaths: [],
      submittedAt: hasSubmittedAt ? `2026-12-01T0${next(3)}:00:00Z` : undefined
    } as unknown as ProgressRecord;
  });
};

const dates = ["2026-12-01", "2026-12-03", "2026-12-06", "2026-12-09"];

describe("chỉ mục progress cho ra kết quả như cách quét cũ", () => {
  for (const seed of [1, 7, 42, 2026]) {
    it(`dữ liệu ngẫu nhiên seed ${seed}`, () => {
      const progress = createRandomProgress(seed, 400);
      for (let taskIndex = 0; taskIndex < 16; taskIndex += 1) {
        const taskId = `task-${taskIndex}`;
        for (const date of dates) {
          expect(getTaskProgress(progress, taskId, date)).toBe(
            oldTaskProgress(progress, taskId, date)
          );
          expect(getTaskCumulativeProgress(progress, taskId, date)).toBe(
            oldCumulativeProgress(progress, taskId, date)
          );
        }
        expect(getTaskCumulativeProgress(progress, taskId)).toBe(
          oldCumulativeProgress(progress, taskId)
        );
      }
    });
  }

  it("báo cáo theo người/ngày khớp cách quét cũ", () => {
    const progress = createRandomProgress(99, 300);
    const activeTasks = [{ id: "task-1" }, { id: "task-4" }, { id: "task-9" }] as Task[];
    const taskIds = new Set(activeTasks.map((task) => task.id));
    for (let userIndex = 0; userIndex < 7; userIndex += 1) {
      const profileId = `user-${userIndex}`;
      expect(hasSubmittedAnyReport({ activeTasks, progress, profileId })).toBe(
        progress.some((record) => record.userId === profileId && taskIds.has(record.taskId))
      );
      for (const reportDate of dates) {
        expect(hasSubmittedReportForDate({ activeTasks, progress, profileId, reportDate })).toBe(
          progress.some(
            (record) =>
              record.userId === profileId &&
              record.reportDate === reportDate &&
              taskIds.has(record.taskId)
          )
        );
      }
    }
  });

  it("lập lại chỉ mục khi mảng bị thêm phần tử", () => {
    const progress = createRandomProgress(5, 20);
    expect(getTaskProgress(progress, "task-new", "2026-12-01")).toBeNull();
    const added = { ...progress[0], taskId: "task-new", reportDate: "2026-12-01" };
    progress.push(added);
    expect(getTaskProgress(progress, "task-new", "2026-12-01")).toBe(added);
  });
});
