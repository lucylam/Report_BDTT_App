/** Chép / dán trên bảng kế hoạch tháng (thuần, không phụ thuộc DOM). */

export interface PasteRange {
  readonly r0: number;
  readonly r1: number;
  readonly c0: number;
  readonly c1: number;
}

/** Văn bản dán (từ bảng này hoặc Excel) → lưới ô. Bỏ \r và dòng trống cuối. */
export const pasteGrid = (text: string): string[][] =>
  text
    .replace(/\r/g, "")
    .replace(/\n$/, "")
    .split("\n")
    .map((line) => line.split("\t"));

/**
 * Vùng chọn là bội số (≥ 2 lần) của bản chép → dán lặp lại như Excel
 * (vd. chép 1 dòng, chọn 3 dòng). Bản chép 1 ô xử lý riêng.
 */
export const tilesSelection = (grid: readonly (readonly string[])[], range: PasteRange): boolean => {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  if (!h || !w || grid.some((line) => line.length !== w)) return false;
  const rows = range.r1 - range.r0 + 1;
  const cols = range.c1 - range.c0 + 1;
  return rows % h === 0 && cols % w === 0 && rows * cols > h * w;
};
