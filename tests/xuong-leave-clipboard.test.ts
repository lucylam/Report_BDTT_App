import { describe, expect, it } from "vitest";
import { pasteGrid, tilesSelection } from "@/lib/xuong/leave/clipboard";

describe("Chép/dán bảng kế hoạch tháng", () => {
  it("tách văn bản Excel thành lưới, bỏ \\r và dòng trống cuối", () => {
    expect(pasteGrid("N\tĐ\t\r\nP\tH\r\n")).toEqual([
      ["N", "Đ", ""],
      ["P", "H"]
    ]);
  });

  it("chép 1 dòng, chọn 3 dòng cùng độ rộng → lặp lại", () => {
    const row = [["N", "N", "Đ", "Đ"]];
    expect(tilesSelection(row, { r0: 2, r1: 4, c0: 0, c1: 3 })).toBe(true);
  });

  it("vùng chọn đúng bằng hoặc nhỏ hơn bản chép → dán một lần từ ô đầu", () => {
    const row = [["N", "N", "Đ", "Đ"]];
    expect(tilesSelection(row, { r0: 0, r1: 0, c0: 0, c1: 3 })).toBe(false);
    expect(tilesSelection(row, { r0: 0, r1: 0, c0: 5, c1: 5 })).toBe(false);
  });

  it("vùng chọn không chia hết hoặc lưới lệch → không lặp", () => {
    expect(tilesSelection([["N", "Đ"]], { r0: 0, r1: 0, c0: 0, c1: 2 })).toBe(false);
    expect(tilesSelection([["N", "Đ"], ["P"]], { r0: 0, r1: 3, c0: 0, c1: 1 })).toBe(false);
  });
});
