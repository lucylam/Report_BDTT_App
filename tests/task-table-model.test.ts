import { describe, expect, it } from "vitest";
import {
  buildTaskKpis,
  buildTaskRows,
  matchesTaskPlanDate
} from "@/components/admin/tasks/taskTableModel";
import {
  buildTaskColumnFilterOptions,
  getTaskColumnFilterCount,
  matchesTaskColumnFilters,
  normalizeTaskColumnSearch,
  type TaskColumnFilterRow
} from "@/components/tasks/taskColumnFilters";
import type { AppData, ProgressRecord, Task } from "@/types/domain";

const task: Task = {
  id: "task-1",
  stt: 1,
  taskName: "Trung tu thiết bị",
  wo: "100000200836",
  tagname: "04TT-2136",
  nhom: "DK-NHIET",
  donVi: "AMONIA",
  section: "4200",
  duration: "1.5 hrs",
  priority: 1,
  startDate: "2026-09-27",
  finishDate: "2026-09-27",
  resourceName: "LƯU QUANG LINH",
  nhomTruong: "NGUYỄN THANH HẢI",
  assignedTo: "linhlq",
  reporterId: "linhlq",
  isCancelled: false,
  cancelReason: ""
};

const progress = (
  reportDate: string,
  percent: number,
  submittedAt: string
): ProgressRecord => ({
  taskId: task.id,
  userId: "linhlq",
  reportDate,
  percent,
  note: "",
  submittedAt
});

const makeData = (records: readonly ProgressRecord[]): AppData => ({
  accounts: [],
  profiles: [],
  tasks: [task],
  progress: [...records],
  dailySnapshots: [],
  offlineQueue: [],
  activeUserId: null
});

describe("WorkOrder cumulative progress", () => {
  it("lọc WO có khoảng Start/Finish bao gồm ngày kế hoạch", () => {
    const rangedTask = {
      ...task,
      startDate: "2026-09-20",
      finishDate: "2026-09-27"
    };

    expect(matchesTaskPlanDate(rangedTask, "")).toBe(true);
    expect(matchesTaskPlanDate(rangedTask, "2026-09-20")).toBe(true);
    expect(matchesTaskPlanDate(rangedTask, "2026-09-24")).toBe(true);
    expect(matchesTaskPlanDate(rangedTask, "2026-09-27")).toBe(true);
    expect(matchesTaskPlanDate(rangedTask, "2026-09-28")).toBe(false);
  });

  it("đọc mức tiến độ của ngày mới nhất giống dashboard", () => {
    const rows = buildTaskRows(makeData([
      progress("2026-09-20", 0, "2026-09-20T01:00:00.000Z"),
      progress("2026-09-22", 100, "2026-09-20T01:09:00.000Z")
    ]));

    expect(rows[0]).toMatchObject({ percent: 100, status: "completed" });
    expect(rows[0].progress?.reportDate).toBe("2026-09-22");
    expect(buildTaskKpis(rows)).toMatchObject({
      completed: 1,
      inProgress: 0,
      notStarted: 0
    });
  });

  it("đếm riêng hạng mục phát sinh", () => {
    const rows = buildTaskRows({
      ...makeData([]),
      tasks: [task, { ...task, id: "task-ad-hoc", taskSource: "ad_hoc" }]
    });

    expect(buildTaskKpis(rows)).toMatchObject({ total: 2, adHoc: 1 });
  });

  it("loại hạng mục hủy khỏi tổng và tỷ lệ KPI", () => {
    const rows = buildTaskRows({
      ...makeData([]),
      tasks: [task, { ...task, id: "task-cancelled", isCancelled: true }]
    });

    expect(buildTaskKpis(rows)).toMatchObject({
      total: 1,
      notStarted: 1,
      cancelled: 1
    });
  });

  it("ưu tiên bản ghi của ngày mới nhất khi tiến độ bị giảm", () => {
    const rows = buildTaskRows(makeData([
      progress("2026-09-21", 75, "2026-09-20T01:00:00.000Z"),
      progress("2026-09-22", 0, "2026-09-20T02:00:00.000Z")
    ]));

    expect(rows[0].progress?.reportDate).toBe("2026-09-22");
    expect(rows[0]).toMatchObject({ percent: 0, status: "notStarted" });
  });
});

describe("Task column filters", () => {
  const firstRow: TaskColumnFilterRow = {
    task,
    percent: 25,
    status: "inProgress"
  };
  const secondRow: TaskColumnFilterRow = {
    task: {
      ...task,
      id: "task-2",
      tagname: "04TT-2200",
      section: "4300",
      resourceName: "NGUYỄN VĂN AN"
    },
    percent: 100,
    status: "completed"
  };

  it("cho phép chọn nhiều giá trị trong một cột và kết hợp nhiều cột", () => {
    const sectionFilters = { section: ["4200", "4300"] };
    expect(matchesTaskColumnFilters(firstRow, sectionFilters)).toBe(true);
    expect(matchesTaskColumnFilters(secondRow, sectionFilters)).toBe(true);

    const combinedFilters = {
      ...sectionFilters,
      status: ["completed"]
    };
    expect(matchesTaskColumnFilters(firstRow, combinedFilters)).toBe(false);
    expect(matchesTaskColumnFilters(secondRow, combinedFilters)).toBe(true);
    expect(getTaskColumnFilterCount(combinedFilters)).toBe(2);
  });

  it("tạo danh sách giá trị duy nhất với nhãn dễ đọc", () => {
    const options = buildTaskColumnFilterOptions(
      [firstRow, { ...firstRow, task: { ...task, id: "task-copy" } }, secondRow],
      "tag"
    );

    expect(options).toHaveLength(2);
    expect(options.map((option) => option.label)).toContain("04TT-2136 · WO 100000200836");
  });

  it("tìm kiếm không phân biệt dấu tiếng Việt", () => {
    expect(normalizeTaskColumnSearch("Nguyễn Văn An")).toBe("nguyen van an");
    expect(normalizeTaskColumnSearch("Đơn vị")).toBe("don vi");
  });
});
