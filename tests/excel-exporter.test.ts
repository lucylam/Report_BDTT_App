import { describe, expect, it } from "vitest";
import { createDemoData } from "@/lib/demoData";
import {
  buildExportRows,
  buildFullDataSheetRangeValues
} from "@/lib/excel/exporter";
import { dateToExcelSerial } from "@/lib/date";

describe("Google Sheet export report dates", () => {
  it("đặt cột tiến độ theo Start/Finish và vẫn giữ snapshot A:AG", () => {
    const demo = createDemoData();
    const task = {
      ...demo.tasks[0],
      startDate: "2026-09-15",
      finishDate: "2026-09-25",
      progressMode: "continuous" as const
    };
    const result = buildFullDataSheetRangeValues({
      ...demo,
      tasks: [task],
      progress: []
    });
    const row = result.values[0];

    expect(row).toHaveLength(33);
    expect(row[24]).toBe("=MAX(N3:X3)");
    expect(row[25]).toBe("=Y3");
    expect(row[26]).toBe("=1-Z3");
    expect(row.slice(29, 32)).toEqual(["", "", ""]);
    expect(row[32]).toBe("0-100");
  });
});

describe("Excel export cumulative completion", () => {
  it("includes an actual report outside the plan range and uses it for Complete", () => {
    const demo = createDemoData();
    const task = {
      ...demo.tasks[0],
      id: "task-reported-before-plan",
      startDate: "2026-09-24",
      finishDate: "2026-09-24"
    };
    const rows = buildExportRows({
      ...demo,
      tasks: [task],
      progress: [{
        taskId: task.id,
        userId: "worker-1",
        reportDate: "2026-09-23",
        percent: 100,
        note: "",
        submittedAt: "2026-09-23T04:48:07.090Z"
      }]
    });

    expect(rows[0][String(dateToExcelSerial("2026-09-23"))]).toBe(1);
    expect(rows[0].Total).toBe(1);
    expect(rows[0]["%Complete"]).toBe(1);
    expect(rows[0]["Còn lại"]).toBe(0);
  });

  it("uses the latest cumulative correction and preserves an explicit zero", () => {
    const demo = createDemoData();
    const task = {
      ...demo.tasks[0],
      id: "task-corrected-to-zero",
      startDate: "2026-09-24",
      finishDate: "2026-09-25"
    };
    const rows = buildExportRows({
      ...demo,
      tasks: [task],
      progress: [
        {
          taskId: task.id,
          userId: "worker-1",
          reportDate: "2026-09-24",
          percent: 100,
          note: "",
          submittedAt: "2026-09-24T04:00:00.000Z"
        },
        {
          taskId: task.id,
          userId: "worker-1",
          reportDate: "2026-09-25",
          percent: 0,
          note: "Điều chỉnh lại tiến độ",
          submittedAt: "2026-09-25T04:00:00.000Z"
        }
      ]
    });

    expect(rows[0][String(dateToExcelSerial("2026-09-25"))]).toBe(0);
    expect(rows[0].Total).toBe(0);
    expect(rows[0]["%Complete"]).toBe(0);
    expect(rows[0]["Còn lại"]).toBe(1);
  });
});
