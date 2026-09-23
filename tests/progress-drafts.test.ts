import { describe, expect, it } from "vitest";
import {
  buildWorkerProgressReviewItems,
  getChangedWorkerProgressFields,
  isSameProgressUpdate,
  isSameWorkerProgressUpdate,
  mergeWorkerProgressUpdates,
  mergeProgressWithDrafts
} from "@/components/worker/progressDrafts";
import type { ProgressRecord, Task } from "@/types/domain";

const task: Task = {
  id: "task-1",
  stt: 1,
  taskName: "Bảo dưỡng van",
  wo: "10001",
  tagname: "04FV-1001",
  nhom: "DK-VALVE",
  donVi: "AMONIA",
  section: "4100",
  duration: "2 hrs",
  priority: 1,
  startDate: "2025-08-22",
  finishDate: "2025-08-22",
  resourceName: "NGUYỄN VĂN A",
  nhomTruong: "NGUYỄN VĂN B",
  assignedTo: "worker-1",
  isCancelled: false,
  cancelReason: ""
};

const committedProgress: readonly ProgressRecord[] = [
  {
    taskId: "task-1",
    userId: "worker-1",
    reportDate: "2025-08-22",
    percent: 25,
    note: "old note",
    photoPath: "old-photo",
    submittedAt: "2025-08-22T08:00:00+07:00"
  },
  {
    taskId: "task-2",
    userId: "worker-1",
    reportDate: "2025-08-22",
    percent: 0,
    note: ""
  }
];

describe("progress drafts", () => {
  it("merge bản nháp vào progress hiển thị mà không sửa record đã commit", () => {
    const merged = mergeProgressWithDrafts(
      committedProgress,
      {
        "task-1": {
          percent: 75,
          note: "draft note",
          photoPath: undefined,
          modifiedFields: ["percent", "note"]
        }
      },
      "worker-1",
      "2025-08-22"
    );

    expect(committedProgress[0]?.percent).toBe(25);
    expect(merged).toHaveLength(2);
    expect(merged.find((record) => record.taskId === "task-1")).toMatchObject({
      taskId: "task-1",
      userId: "worker-1",
      reportDate: "2025-08-22",
      percent: 75,
      note: "draft note"
    });
  });

  it("so sánh draft với progress đã commit để biết khi nào cần gửi", () => {
    expect(
      isSameProgressUpdate(committedProgress[0] ?? null, {
        percent: 25,
        note: "old note",
        photoPath: "old-photo",
        modifiedFields: ["percent"]
      })
    ).toBe(true);

    expect(
      isSameProgressUpdate(committedProgress[0] ?? null, {
        percent: 50,
        note: "old note",
        photoPath: "old-photo",
        modifiedFields: ["percent"]
      })
    ).toBe(false);
  });

  it("so sánh hai bản nháp để không xóa nhầm thay đổi mới", () => {
    expect(
      isSameWorkerProgressUpdate(
        { percent: 50, note: "A", modifiedFields: ["percent"] },
        {
          percent: 50,
          note: "A",
          photoPath: undefined,
          modifiedFields: ["percent"]
        }
      )
    ).toBe(true);

    expect(
      isSameWorkerProgressUpdate(
        { percent: 50, note: "A", modifiedFields: ["percent"] },
        { percent: 50, note: "B", modifiedFields: ["note"] }
      )
    ).toBe(false);
  });

  it("gộp các trường đã sửa qua nhiều thao tác mà không đánh dấu trường khác", () => {
    expect(
      mergeWorkerProgressUpdates(
        { percent: 50, note: "A", modifiedFields: ["percent"] },
        { percent: 50, note: "B", modifiedFields: ["note"] }
      )
    ).toEqual({
      percent: 50,
      note: "B",
      modifiedFields: ["percent", "note"]
    });
  });

  it("loại trường đã sửa rồi trả về giá trị cũ khỏi payload", () => {
    expect(
      getChangedWorkerProgressFields(committedProgress[0] ?? null, {
        percent: 25,
        note: "ghi chú mới",
        photoPath: "old-photo",
        modifiedFields: ["percent", "note"]
      })
    ).toEqual(["note"]);
  });

  it("tạo danh sách kiểm tra đúng các trường thực sự sẽ cập nhật", () => {
    const items = buildWorkerProgressReviewItems(
      [task],
      committedProgress,
      {
        "task-1": {
          percent: 50,
          note: "old note",
          photoPath: "old-photo",
          modifiedFields: ["percent"]
        }
      },
      "2025-08-22"
    );

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      task: { id: "task-1", tagname: "04FV-1001" },
      previous: { percent: 25 },
      update: { percent: 50 },
      modifiedFields: ["percent"]
    });
  });
});
