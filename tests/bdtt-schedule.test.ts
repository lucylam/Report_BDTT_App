import { describe, expect, it } from "vitest";
import { scheduleAreas, scheduleEvents, schedulePhases } from "@/lib/bdttSchedule";

describe("lịch dừng và khởi động Nhà máy", () => {
  it("dùng đúng phạm vi và ba giai đoạn trong Đính kèm 03", () => {
    const dates = scheduleEvents.map((event) => event.d).sort();

    expect(dates[0]).toBe("2026-09-19");
    expect(dates.at(-1)).toBe("2026-10-02");
    expect(schedulePhases.map((phase) => phase.key)).toEqual(["dung", "pssr", "khoidong"]);
    expect(scheduleAreas).toEqual(["Tổng thể", "Ammonia", "Urê", "Phụ trợ"]);
  });

  it("giữ đủ các mốc tổng thể để đối chiếu PDF", () => {
    expect(scheduleEvents).toEqual(expect.arrayContaining([
      expect.objectContaining({ p: "dung", x: "Tổng thể", d: "2026-09-19", h: "20:00" }),
      expect.objectContaining({ p: "pssr", x: "Tổng thể", d: "2026-09-26", h: "15:00" }),
      expect.objectContaining({ p: "khoidong", x: "Tổng thể", d: "2026-09-29", h: "13:00" })
    ]));
  });

  it("không còn dữ liệu của lịch cũ", () => {
    expect(scheduleEvents.some((event) => event.d < "2026-09-19")).toBe(false);
    expect(scheduleEvents.some((event) => event.x === ("Đường Gantt" as never))).toBe(false);
  });

  it("dùng các mốc PSSR cập nhật cho Phụ trợ, Ammonia và Urê", () => {
    const pssr = scheduleEvents.filter((event) => event.p === "pssr");

    expect(pssr).toEqual(expect.arrayContaining([
      expect.objectContaining({ x: "Phụ trợ", c: "Cụm 31000", d: "2026-09-26", h: "15:00" }),
      expect.objectContaining({ x: "Phụ trợ", c: "Cụm 20000", d: "2026-09-27", h: "10:00" }),
      expect.objectContaining({ x: "Phụ trợ", c: "Cụm 29000", d: "2026-09-28", h: "08:00" }),
      expect.objectContaining({ x: "Phụ trợ", c: "Cụm 41000 và 51000", d: "2026-09-28", h: "10:00" }),
      expect.objectContaining({ x: "Phụ trợ", c: "Cụm 21000 và 97000", d: "2026-09-28", h: "15:00" }),
      expect.objectContaining({ x: "Ammonia", c: "Cụm 700", d: "2026-09-29", h: "08:00" }),
      expect.objectContaining({ x: "Ammonia", c: "Cụm 200", d: "2026-09-29", h: "10:00" }),
      expect.objectContaining({ x: "Ammonia", c: "Cụm 300", d: "2026-09-29", h: "13:00" }),
      expect.objectContaining({ x: "Ammonia", c: "Cụm 500", d: "2026-09-29", h: "15:00" }),
      expect.objectContaining({ x: "Ammonia", c: "Cụm 400", d: "2026-09-30", h: "08:00" }),
      expect.objectContaining({ x: "Urê", c: "Cụm XLN - Đuốc - Nước rửa", d: "2026-09-28", h: "08:00" })
    ]));
    expect(pssr.some((event) => event.c === "Cụm 20000 và 40000")).toBe(false);
    expect(pssr.some((event) => event.c === "Hệ thống hơi và cụm 500")).toBe(false);
    expect(pssr.some((event) => event.c === "Cụm 300 và 400")).toBe(false);
  });
});
