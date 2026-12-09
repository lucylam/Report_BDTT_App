import { describe, expect, it } from "vitest";
import { fetchAllPages, type PageResult } from "@/lib/api/fetchAllPages";

const createSource = (total: number, options: { withCount?: boolean; growBy?: number } = {}) => {
  let rows = Array.from({ length: total }, (_, index) => index);
  const calls: { from: number; to: number; withCount: boolean }[] = [];
  let firstCall = true;
  const fetchPage = async (from: number, to: number, withCount: boolean): Promise<PageResult> => {
    calls.push({ from, to, withCount });
    const result: PageResult = {
      data: rows.slice(from, to + 1),
      error: null,
      count: withCount && options.withCount !== false ? rows.length : null
    };
    if (firstCall && options.growBy) {
      rows = [...rows, ...Array.from({ length: options.growBy }, (_, index) => total + index)];
    }
    firstCall = false;
    return result;
  };
  return { fetchPage, calls };
};

describe("fetchAllPages", () => {
  it("đọc đủ dòng, đúng thứ tự, các trang sau gọi song song", async () => {
    for (const total of [0, 5, 10, 11, 35, 40]) {
      const { fetchPage, calls } = createSource(total);
      const { rows, error } = await fetchAllPages(10, fetchPage);
      expect(error).toBeNull();
      expect(rows).toEqual(Array.from({ length: total }, (_, index) => index));
      expect(calls.filter((call) => call.withCount)).toHaveLength(1);
    }
  });

  it("không có tổng số dòng thì đọc tuần tự như cũ", async () => {
    const { fetchPage } = createSource(25, { withCount: false });
    const { rows } = await fetchAllPages(10, fetchPage);
    expect(rows).toHaveLength(25);
  });

  it("có dòng mới chen vào sau khi đếm thì đọc tiếp tới hết", async () => {
    const { fetchPage } = createSource(30, { growBy: 15 });
    const { rows } = await fetchAllPages(10, fetchPage);
    expect(rows).toHaveLength(45);
  });

  it("trả lỗi nếu một trang lỗi", async () => {
    const { rows, error } = await fetchAllPages(10, async (from) =>
      from === 20
        ? { data: null, error: { message: "boom" } }
        : { data: Array.from({ length: 10 }, () => 1), error: null, count: 40 }
    );
    expect(error?.message).toBe("boom");
    expect(rows).toEqual([]);
  });
});
