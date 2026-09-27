import { describe, expect, it } from "vitest";
import {
  calculateCumulativeMetrics,
  calculateMetrics,
  formatPercent,
  getTaskCumulativeProgress,
  getTaskCumulativePercent,
  getTaskPercent,
  getTaskReportingProgress,
  mergeProgressFields,
  normalizePercent,
  requiresProgressRegressionConfirmation,
  roundPercentToOneDecimal
} from "@/lib/progress";
import type { AppData, ProgressRecord, Task } from "@/types/domain";

describe("normalizePercent", () => {
  it("định dạng phần trăm dashboard với một chữ số thập phân", () => {
    expect(roundPercentToOneDecimal(97.45)).toBe(97.5);
    expect(formatPercent(97.45)).toBe("97.5%");
    expect(formatPercent(100)).toBe("100.0%");
  });

  it("normalizes to an integer from 0 to 100", () => {
    expect(normalizePercent(0)).toBe(0);
    expect(normalizePercent(12)).toBe(12);
    expect(normalizePercent(13)).toBe(13);
    expect(normalizePercent(37.4)).toBe(37);
    expect(normalizePercent(37.5)).toBe(38);
    expect(normalizePercent(-5)).toBe(0);
    expect(normalizePercent(110)).toBe(100);
    expect(normalizePercent(100)).toBe(100);
  });

  it("handles non-number values", () => {
    expect(normalizePercent("75")).toBe(75);
    expect(normalizePercent(null)).toBe(0);
    expect(normalizePercent(undefined)).toBe(0);
    expect(normalizePercent("abc")).toBe(0);
  });
});

describe("mergeProgressFields", () => {
  const previous = {
    percent: 10,
    note: "Ghi chú A",
    photoPaths: ["photo-a.jpg"]
  } as const;

  it("chỉ thay ghi chú và giữ nguyên tiến độ, ảnh", () => {
    expect(
      mergeProgressFields(
        previous,
        { percent: 0, note: "Ghi chú B", photoPaths: [] },
        ["note"]
      )
    ).toEqual({
      percent: 10,
      note: "Ghi chú B",
      photoPaths: ["photo-a.jpg"]
    });
  });

  it("chỉ thay tiến độ và giữ nguyên ghi chú, ảnh", () => {
    expect(
      mergeProgressFields(
        previous,
        { percent: 25, note: "", photoPaths: [] },
        ["percent"]
      )
    ).toEqual({
      percent: 25,
      note: "Ghi chú A",
      photoPaths: ["photo-a.jpg"]
    });
  });
});

describe("progress regression confirmation", () => {
  it("requires an explicit confirmation only when percent is intentionally reduced", () => {
    expect(requiresProgressRegressionConfirmation(100, 0, ["percent"])).toBe(true);
    expect(requiresProgressRegressionConfirmation(75, 50, ["percent", "note"])).toBe(true);
    expect(requiresProgressRegressionConfirmation(100, 100, ["percent"])).toBe(false);
    expect(requiresProgressRegressionConfirmation(100, 0, ["note"])).toBe(false);
    expect(requiresProgressRegressionConfirmation(undefined, 0, ["percent"])).toBe(false);
  });
});

describe("getTaskPercent", () => {
  const record: ProgressRecord = {
    taskId: "task-1",
    userId: "user-1",
    reportDate: "2025-08-22",
    percent: 37,
    note: "",
    submittedAt: "2025-08-22T05:00:00.000Z"
  };

  it("returns percent for the matching task and report date", () => {
    expect(getTaskPercent([record], "task-1", "2025-08-22")).toBe(37);
  });

  it("returns 0 when no report exists", () => {
    expect(getTaskPercent([record], "task-2", "2025-08-22")).toBe(0);
    expect(getTaskPercent([record], "task-1", "2025-08-23")).toBe(0);
  });

  it("uses the latest submission when report ownership changed", () => {
    const replacement: ProgressRecord = {
      ...record,
      userId: "user-2",
      percent: 75,
      submittedBy: "leader-1",
      submittedAt: "2025-08-22T06:00:00.000Z"
    };
    expect(getTaskPercent([record, replacement], "task-1", "2025-08-22")).toBe(75);
  });
});

describe("cumulative progress", () => {
  const createTask = (id: string): Task => ({
    id,
    stt: 1,
    taskName: `Task ${id}`,
    wo: `WO-${id}`,
    tagname: `TAG-${id}`,
    nhom: "TB Đo lường",
    donVi: "UTILITY",
    section: "A",
    duration: "1 day",
    priority: 2,
    startDate: "2025-08-20",
    finishDate: "2025-08-21",
    resourceName: "AMLL_NGUYEN VAN A",
    nhomTruong: "NGUYEN THANH HAI",
    assignedTo: null,
    isCancelled: false,
    cancelReason: ""
  });

  const progress: ProgressRecord[] = [
    {
      taskId: "task-1",
      userId: "user-1",
      reportDate: "2025-08-20",
      percent: 25,
      note: ""
    },
    {
      taskId: "task-1",
      userId: "user-1",
      reportDate: "2025-08-23",
      percent: 100,
      note: ""
    },
    {
      taskId: "task-2",
      userId: "user-2",
      reportDate: "2025-08-24",
      percent: 50,
      note: ""
    }
  ];

  it("lấy mức của ngày báo cáo mới nhất mà không giới hạn ngày", () => {
    expect(getTaskCumulativePercent(progress, "task-1")).toBe(100);
    expect(getTaskCumulativePercent(progress, "task-2")).toBe(50);
  });

  it("giữ tiến độ lũy kế khi ngày báo cáo chuyển sang ngày mới", () => {
    expect(getTaskCumulativePercent(progress, "task-1", "2025-08-22")).toBe(25);
    expect(getTaskCumulativePercent(progress, "task-1", "2025-08-23")).toBe(100);

    expect(getTaskReportingProgress(progress, "task-1", "2025-08-22")).toMatchObject({
      reportDate: "2025-08-22",
      percent: 25,
      note: ""
    });
    expect(getTaskCumulativeProgress(progress, "task-1", "2025-08-19")).toBeNull();
  });

  it("ghi nhận bản sửa giảm tiến độ về 0%", () => {
    const records: ProgressRecord[] = [
      {
        taskId: "task-1",
        userId: "user-1",
        reportDate: "2025-08-21",
        percent: 100,
        note: "Đã hoàn thành",
        photoPath: "old-photo.jpg"
      },
      {
        taskId: "task-1",
        userId: "user-1",
        reportDate: "2025-08-22",
        percent: 0,
        note: "Kiểm tra lại hiện trường"
      }
    ];

    expect(getTaskReportingProgress(records, "task-1", "2025-08-22")).toEqual({
      taskId: "task-1",
      userId: "user-1",
      reportDate: "2025-08-22",
      percent: 0,
      note: "Kiểm tra lại hiện trường",
      photoPath: undefined,
      photoPaths: undefined,
      submittedAt: undefined,
      submittedBy: undefined
    });
    expect(getTaskCumulativePercent(records, "task-1")).toBe(0);
  });

  it("dùng lần gửi mới nhất khi cùng ngày có nhiều bản ghi", () => {
    const records: ProgressRecord[] = [
      {
        taskId: "task-1",
        userId: "user-1",
        reportDate: "2025-08-22",
        percent: 10,
        note: "Số liệu sai",
        submittedAt: "2025-08-22T05:00:00.000Z"
      },
      {
        taskId: "task-1",
        userId: "user-1",
        reportDate: "2025-08-22",
        percent: 0,
        note: "Đã sửa về 0%",
        submittedAt: "2025-08-22T06:00:00.000Z"
      }
    ];

    expect(getTaskCumulativeProgress(records, "task-1")).toMatchObject({
      percent: 0,
      note: "Đã sửa về 0%"
    });
  });

  it("tính KPI Tổng quan từ toàn bộ lịch sử và chỉ dùng ngày hiện tại cho trễ hạn", () => {
    const data: AppData = {
      accounts: [],
      profiles: [],
      tasks: [createTask("task-1"), createTask("task-2")],
      progress,
      dailySnapshots: [],
      offlineQueue: [],
      activeUserId: null
    };

    expect(calculateCumulativeMetrics(data, "2025-08-22")).toMatchObject({
      completed: 1,
      inProgress: 1,
      notStarted: 0,
      overdue: 1,
      overallPercent: 75
    });
  });

  it("không trả hạng mục hoàn thành về 0 khi KPI chuyển sang ngày mới", () => {
    const data: AppData = {
      accounts: [],
      profiles: [],
      tasks: [createTask("task-1")],
      progress: [{
        taskId: "task-1",
        userId: "user-1",
        reportDate: "2025-08-21",
        percent: 100,
        note: "Đã hoàn thành"
      }],
      dailySnapshots: [],
      offlineQueue: [],
      activeUserId: null
    };

    expect(calculateMetrics(data, "2025-08-22")).toMatchObject({
      completed: 1,
      inProgress: 0,
      notStarted: 0,
      overallPercent: 100
    });
  });
});
