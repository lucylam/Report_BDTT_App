import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { createDemoData } from "@/lib/demoData";
import {
  buildExportHeaders,
  buildExportRows,
  buildFullDataSheetRangeValues
} from "@/lib/excel/exporter";
import { buildStyledExportWorkbookBytes } from "@/lib/excel/styledWorkbook";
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

  it("includes progress reported after Finish in the synced sheet totals", () => {
    const demo = createDemoData();
    const task = {
      ...demo.tasks[0],
      id: "task-reported-after-finish",
      startDate: "2026-09-24",
      finishDate: "2026-09-24"
    };
    const result = buildFullDataSheetRangeValues({
      ...demo,
      tasks: [task],
      progress: [{
        taskId: task.id,
        userId: "worker-1",
        reportDate: "2026-09-29",
        percent: 100,
        note: "",
        submittedAt: "2026-09-28T10:26:31.000Z"
      }]
    });
    const row = result.values[0];

    expect(row[14]).toBe(1);
    expect(row[15]).toBe("=MAX(N3:O3)");
    expect(row[16]).toBe("=P3");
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

describe("Excel export formatting", () => {
  it("matches the import workbook column order, colors and Calibri typography", () => {
    const demo = createDemoData();
    const task = {
      ...demo.tasks[0],
      startDate: "2026-09-20",
      finishDate: "2026-09-21"
    };
    const data = {
      ...demo,
      tasks: [task],
      progress: [{
        taskId: task.id,
        userId: "worker-1",
        reportDate: "2026-09-20",
        percent: 50 as const,
        note: "Đang thực hiện",
        submittedAt: "2026-09-20T04:00:00.000Z"
      }]
    };
    const rows = buildExportRows(data);
    const bytes = buildStyledExportWorkbookBytes(data);
    const workbook = XLSX.read(bytes, { type: "array", cellStyles: true });
    const worksheet = workbook.Sheets.DATA;
    const headers = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
      header: 1,
      range: 1,
      raw: true
    })[0];

    expect(headers).toEqual(buildExportHeaders(data).map((header, index) =>
      index >= 13 && /^\d+$/.test(header) ? Number(header) : header
    ));
    expect(worksheet.A1?.v).toBe("BẢNG TIẾN ĐỘ BDTT 2026");
    expect(worksheet["!merges"]).toContainEqual({
      s: { c: 0, r: 0 },
      e: { c: 12, r: 0 }
    });
    expect(worksheet["!autofilter"]?.ref).toBe(`A2:${XLSX.utils.encode_col(headers.length - 1)}3`);
    expect(worksheet.A2?.s?.fgColor?.rgb).toBe("FFC000");
    expect(worksheet.N2?.s?.fgColor?.rgb).toBe("00B050");
    expect(worksheet.A3?.s?.fgColor?.rgb).toBe("FCE4D6");
    expect(worksheet.N3?.s?.fgColor?.rgb).toBe("E2F0D9");
    expect(worksheet.J3?.z).toBe("dd-mm-yy");
    expect(rows[0]["Ghi chú"]).toBe("Đang thực hiện");
    expect(rows[0]["Ghi chú"]).not.toContain("Người báo cáo:");
    const noteCell = XLSX.utils.encode_cell({
      c: headers.indexOf("Ghi chú"),
      r: 2
    });
    expect(worksheet[noteCell]?.v).toBe("Đang thực hiện");
    expect(new TextDecoder().decode(bytes)).toContain('<name val="Calibri"/>');
  });
});
