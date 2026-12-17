import { wrapLines } from "@/components/xuong/weekly/DirectorSheet";
import { chartPoints, columnOptions, plottedPoints } from "@/components/xuong/weekly/chartOptions";
import { validateBookInfo } from "@/lib/xuong/weekly/tasks";
import { createClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { handleTestApiRequest, TEST_DB_KEY, TEST_ROLE_KEY } from "@/lib/xuong/testStore";
import { composeXuongSnapshot, snapshotTeams, type WorkshopSource } from "@/lib/xuong/weekly/compute";
import { loadSentWeekNumbers } from "@/lib/xuong/weekly/server";
import type { WeeklyInfo, WeeklyRow } from "@/lib/xuong/weekly/types";

const teams = [
  { id: "tbdl", name: "Đo lường", shortName: "TBĐL" },
  { id: "tbch", name: "Chấp hành", shortName: "TBCH" }
];

const row = (v: WeeklyRow["v"]): WeeklyRow => ({ id: "r1", row: 1, v, pct: 23 });
const source = (unitId: string, status: WorkshopSource["status"], info: Partial<WeeklyInfo> = {}): WorkshopSource => ({
  unitId,
  status,
  sentAt: null,
  lateMinutes: null,
  stored: {
    issues: [],
    data: {
      info: {
        team: unitId, week: "2026-W50", cutoffDate: "2026-12-11",
        pmPlanned: 1330, pmDone: 790, cmTotal: 69, cmPassed: 66, cmFailed: 3, cmMonitoring: 0, cmCarry: 4,
        proposal: "", proposalToWorkshop: false, comment: "", ...info
      },
      year: [{ month: "2026-01", planned: 100, done: 100 }],
      sections: {
        pm_monthly: [], pm_backlog: [], adhoc: [], other: [], targets: [], specialty: [],
        corrective: [row({ result: "Chưa đạt", item_tag: "Tag A", status_note: "Thử lại" })],
        projects: [
          row({
            title: "Robot", to_workshop: "x", content: "Hạng mục", status_note: "Dòng 1\nDòng 2",
            milestone: "T12", photo_link: "https://example.org/image.jpg"
          }),
          row({ title: "Nội bộ" })
        ],
        next_week: [row({ content: "Kiểm tra", timing: "31/12/2026" })]
      }
    }
  }
});

describe("Gộp số liệu tuần Xưởng gửi GĐNM", () => {
  it("giữ đủ tuần và tháng trên trục, phân biệt 0 với kỳ trống", () => {
    const report = source("tbdl", "pending", { cmTotal: 0, cmPassed: 0, cmFailed: 0 });
    const { view } = composeXuongSnapshot("2026-W50", teams, [report], [], new Set());
    const weekly = chartPoints(view, "scdxMonth");
    expect(weekly.map((w) => w.label)).toEqual(["Tuần 49", "Tuần 50", "Tuần 51", "Tuần 52"]);
    expect(weekly[1]).toMatchObject({ a: 0, b: 0, pct: null });
    expect(weekly[2].a).toBeUndefined();
    expect(chartPoints(view, "bddkYear")).toHaveLength(12);
    expect(chartPoints(view, "scdxYear")[11].a).toBe(0);
    expect(chartPoints({ ...view, week: "2026-W53", month: "2027-01" }, "bddkMonth").map(p => p.label))
      .toEqual(["Tuần 53", "Tuần 1", "Tuần 2", "Tuần 3", "Tuần 4"]);
  });

  it("thu gọn hai đầu đồ thị, không nối qua kỳ thiếu và không làm mất kỳ báo 0", () => {
    const points = plottedPoints([
      { label: "T1" }, { label: "T2", a: 0, b: 0 }, { label: "T3" },
      { label: "T4", a: 31, b: 27, pct: 87.1 }, { label: "T5" }
    ]);
    expect(points.map(p => p.label)).toEqual(["T2", "T3", "T4"]);
    expect(plottedPoints([{ label: "T1" }])).toEqual([]);
    expect(columnOptions(points, "scdxYear").series).toMatchObject([
      { type: "bar", data: [0, null, 31] },
      { type: "bar", data: [0, null, 27] },
      { type: "line", data: [null, null, 87.1], yAxisIndex: 1, connectNulls: false }
    ]);
    expect(columnOptions(points, "bddkMonth").series).toHaveLength(1);
  });

  it("không mất dòng, ký tự cuối hoặc mã thiết bị dài khi xuống dòng trong PNG", () => {
    const tag = "X".repeat(150);
    const lines = wrapLines("Bơm số 1\r\n\n" + tag + "\nĐã xong", 12, (s) => s.length);
    expect(lines.every((s) => s.length <= 12)).toBe(true);
    expect(lines.slice(0, 2)).toEqual(["Bơm số 1", ""]);
    expect(lines.slice(2, -1).join("")).toBe(tag);
    expect(lines.at(-1)).toBe("Đã xong");
  });

  it("vẫn đối chiếu tổng tuần khi ô theo dõi để trống và không cộng chuyển tiếp", () => {
    const info = source("tbdl", "draft", { cmMonitoring: null }).stored!.data.info;
    expect(validateBookInfo(info)).toHaveLength(0);
    expect(validateBookInfo({ ...info, cmFailed: 2 })).toContainEqual(expect.objectContaining({ col: "scdx_tong" }));
  });

  it("lấy số SCĐX đã gửi, tách số dòng chưa đạt và tồn chuyển tiếp, lấy đủ ảnh, tiến độ và kế hoạch", () => {
    const report = composeXuongSnapshot("2026-W50", teams, [
      source("tbdl", "pending"), source("tbch", "draft", { cmTotal: 1000 })
    ], [], new Set(["2026-12-25"]));
    const { view } = report;
    expect(view.counted).toEqual(["tbdl"]);
    expect(view.workDaysLeft).toBe(13);
    expect(view.bddk).toMatchObject({ kh: 1330, th: 790, notDone: 540, pct: 59.4 });
    expect(view.scdx).toMatchObject({ total: 69, dat: 66, chuaDat: 3, theoDoi: 0, carry: 4, pct: 95.7 });
    expect(view.notOk).toHaveLength(1);
    expect(view.subline).toContain("3 SCĐX chưa đạt");
    expect(report.teams?.[0].notOk).toBe(3);
    expect(report.teams?.[1].bddkPct).toBeNull();
    expect(view.toXuong).toEqual([expect.objectContaining({
      title: "Robot", photoLink: "https://example.org/image.jpg", pct: 23, content: "Hạng mục",
      detail: "Dòng 1\nDòng 2", milestone: "T12"
    })]);
    expect(view.nextWeek).toEqual([{ unitId: "tbdl", row: row({ content: "Kiểm tra", timing: "31/12/2026" }) }]);
    expect(snapshotTeams({ view }, teams)[0].bddkPct).toBeNull();
  });

  it("cộng toàn bộ năm đến tuần chọn, kể cả tuần cũ của đội chưa gửi kỳ này, không cộng tồn chuyển tiếp", () => {
    const { view } = composeXuongSnapshot("2026-W50", teams, [source("tbdl", "approved")], [
      { unitId: "tbch", week: "2026-W01", info: { pmDone: 50, cmTotal: 3000, cmPassed: 2996 } },
      { unitId: "tbdl", week: "2026-W01", info: { pmDone: 40, cmTotal: 500, cmPassed: 500 } },
      { unitId: "tbdl", week: "2026-W49", info: { pmDone: 288, cmTotal: 39, cmPassed: 38 } },
      { unitId: "tbdl", week: "2026-W51", info: { pmDone: 810, cmTotal: 20, cmPassed: 0 } },
      { unitId: "tbdl", week: "2025-W52", info: { pmDone: 810, cmTotal: 20, cmPassed: 0 } }
    ], new Set());
    expect(view.scdxYear).toMatchObject({ total: 3608, dat: 3600, pct: 99.8, outstanding: 8, reportedWeeks: 3 });
    expect(view.scdxYear?.months.map((m) => m.thang)).toEqual(["2026-01", "2026-12"]);
    expect(view.scdxTrend.map((s) => s.total)).toEqual([39, 69]);
    expect(view.weeksInMonth.map((s) => s.done)).toEqual([288, 502]);
  });

  it("tuần ISO vắt năm được tính theo thứ Sáu, ngày làm việc theo mốc chốt sớm nhất", () => {
    const { view } = composeXuongSnapshot("2026-W53", teams, [
      source("tbdl", "pending", { cutoffDate: "2027-01-29" }),
      source("tbch", "approved", { cutoffDate: "2027-01-28" })
    ], [{ unitId: "tbch", week: "2026-W52", info: { pmDone: 120, cmTotal: 5, cmPassed: 4 } }], new Set());
    expect(view.workDaysLeft).toBe(1);
    expect(view.scdxYear?.months).toEqual([{ thang: "2027-01", total: 138, dat: 132, pct: 95.7 }]);
    expect(view.scdxTrend.map((s) => s.total)).toEqual([5, 138]);
  });

  it("truy vấn Supabase chỉ lấy chỉ tiêu các tuần đã gửi, ưu tiên bản chốt và bỏ qua ảnh", async () => {
    const query = vi.fn(async (url: string | URL | Request) => {
      const params = new URL(String(url)).searchParams;
      expect(params.get("select")).toContain("sent:snapshot->data->info");
      expect(params.get("select")).not.toContain("sections");
      expect(params.get("status")).toBe("in.(pending,approved)");
      expect(params.getAll("iso_week")).toEqual(["gte.2026-W01", "lt.2026-W50"]);
      return Response.json([{
        org_unit_id: "tbch", iso_week: "2026-W01", sent: { cmTotal: 10 }, synced: { cmTotal: 18 }
      }]);
    });
    const db = createClient("https://example.test", "dummy", { global: { fetch: query } });
    expect(await loadSentWeekNumbers(db, "2026-W50")).toMatchObject([{ unitId: "tbch", info: { cmTotal: 10 } }]);
    expect(query).toHaveBeenCalledTimes(1);
  });
});

describe("Bản chốt Xưởng trong Chế độ Test", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("sau khi duyệt, mọi vai xem cùng bản cố định dù đội đang sửa. Không báo lưu thành công khi hết chỗ", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-17T02:00:00Z"));
    const records = new Map<string, string>();
    const setItem = vi.fn((key: string, value: string) => { records.set(key, value); });
    vi.stubGlobal("window", { localStorage: { getItem: (k: string) => records.get(k) ?? null, setItem }, location: { origin: "https://example.test" } });
    const base = "/api/xuong/bao-cao-tuan";
    const team = { donVi: "tbdl", tuan: "2026-W51" };
    const request = async (role: string, endpoint: string, action?: string) => {
      records.set(TEST_ROLE_KEY, role);
      const result = await handleTestApiRequest(base + endpoint, action ? { method: "POST", body: JSON.stringify({ ...team, action }) } : undefined);
      return result!;
    };
    const get = async (role: string) => (await request(role, "/xuong?tuan=2026-W51")).json();
    expect((await request("ktv_tbdl", "/xuong?tuan=2026-W51")).status).toBe(403);
    expect((await request("dt_tbdl", "/hanh-dong", "submit")).ok).toBe(true);
    const original = await get("tong_hop");
    expect(original.view.counted).toEqual(["tbdl"]);
    expect((await request("qd", "/xuong", "duyet")).ok).toBe(true);
    expect((await request("dt_tbdl", "/hanh-dong", "reopen")).ok).toBe(true);
    for (const role of ["qd", "tong_hop", "dt_tbdl", "ktv_tbdl"]) {
      const current = await get(role);
      expect(current.view).toEqual(original.view);
      expect(current.teams).toEqual(original.teams);
    }
    const oldRecord = records.get(TEST_DB_KEY);
    setItem.mockImplementationOnce(() => { throw new Error("QuotaExceededError"); });
    expect((await request("qd", "/xuong", "tra_lai")).status).toBe(507);
    expect(records.get(TEST_DB_KEY)).toBe(oldRecord);
    expect((await request("qd", "/xuong", "tra_lai")).ok).toBe(true);
    expect((await get("qd")).view.counted).toEqual([]);
  });
});
