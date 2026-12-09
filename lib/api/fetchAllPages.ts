export interface PageResult {
  readonly data: readonly unknown[] | null;
  readonly error: { readonly message: string } | null;
  readonly count?: number | null;
}

/**
 * Đọc mọi trang (mỗi trang pageSize dòng). Trang đầu lấy kèm tổng số dòng, các trang còn lại
 * gọi song song thay vì lần lượt. Nếu trang cuối vẫn đầy (có dòng mới chen vào),
 * đọc tiếp tuần tự như cách cũ cho tới khi gặp trang thiếu.
 */
export const fetchAllPages = async (
  pageSize: number,
  fetchPage: (from: number, to: number, withCount: boolean) => PromiseLike<PageResult>
): Promise<{ readonly rows: unknown[]; readonly error: { readonly message: string } | null }> => {
  const first = await fetchPage(0, pageSize - 1, true);
  if (first.error) return { rows: [], error: first.error };
  const rows: unknown[] = [...(first.data ?? [])];
  if (rows.length < pageSize) return { rows, error: null };

  let page = 1;
  const pageCount =
    typeof first.count === "number" ? Math.ceil(first.count / pageSize) : 1;
  if (pageCount > 1) {
    const results = await Promise.all(
      Array.from({ length: pageCount - 1 }, (_, index) => {
        const from = (index + 1) * pageSize;
        return fetchPage(from, from + pageSize - 1, false);
      })
    );
    for (const result of results) {
      if (result.error) return { rows: [], error: result.error };
      rows.push(...(result.data ?? []));
    }
    const last = results[results.length - 1];
    if (!last.data || last.data.length < pageSize) return { rows, error: null };
    page = pageCount;
  }

  while (true) {
    const from = page * pageSize;
    const result = await fetchPage(from, from + pageSize - 1, false);
    if (result.error) return { rows: [], error: result.error };
    rows.push(...(result.data ?? []));
    if (!result.data || result.data.length < pageSize) break;
    page += 1;
  }
  return { rows, error: null };
};
