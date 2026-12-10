/** Đọc quỹ phép dán từ Excel (màn Danh mục & quỹ phép). */

export interface ParsedBalance {
  readonly employeeId: string;
  readonly year: number;
  readonly phepDuocNghi: number;
  readonly startMonth: string;
  readonly tonPhepDau: number;
  readonly tonGioNbDau: number;
  readonly note: string;
}

const parseNumber = (value: string | undefined): number | null => {
  const text = (value ?? "").trim().replace(",", ".");
  if (!text) return null;
  const num = Number(text);
  return Number.isFinite(num) ? num : null;
};

/** "3/2027", "03-2027", "2027-03" → "2027-03". */
const parseMonth = (value: string | undefined, year: number): string | null => {
  const text = (value ?? "").trim();
  let match = /^(\d{4})-(\d{1,2})$/.exec(text);
  if (match) return `${match[1]}-${match[2].padStart(2, "0")}`;
  match = /^(\d{1,2})[/.-](\d{4})$/.exec(text);
  if (match) return `${match[2]}-${match[1].padStart(2, "0")}`;
  match = /^(\d{1,2})$/.exec(text);
  if (match) return `${year}-${match[1].padStart(2, "0")}`;
  return null;
};

/** Dán từ Excel: Mã NV · Phép được nghỉ · Tháng bắt đầu · Tồn phép đầu · Tồn giờ NB đầu · Ghi chú. */
export const parseBalancePaste = (
  text: string,
  year: number
): { readonly rows: ParsedBalance[]; readonly errors: string[] } => {
  const rows: ParsedBalance[] = [];
  const errors: string[] = [];
  text
    .replace(/\r/g, "")
    .split("\n")
    .forEach((line, index) => {
      if (!line.trim()) return;
      const raw = line.split("\t");
      // Bỏ cột Họ tên nếu dán lại từ mẫu (cột 2 là chữ).
      const cols = raw.length > 2 && raw[1].trim() && parseNumber(raw[1]) === null ? [raw[0], ...raw.slice(2)] : raw;
      const employeeId = (cols[0] ?? "").trim().padStart(6, "0");
      if (!/^\d{6}$/.test(employeeId)) {
        if (index > 0) errors.push(`Dòng ${index + 1}: mã NV "${cols[0] ?? ""}" không hợp lệ`);
        return;
      }
      const phep = parseNumber(cols[1]);
      const start = parseMonth(cols[2], year);
      const tonPhep = parseNumber(cols[3]);
      const tonGio = parseNumber(cols[4]);
      if (phep === null || start === null || tonPhep === null || tonGio === null || !start.startsWith(`${year}-`)) {
        errors.push(`Dòng ${index + 1} (${employeeId}): thiếu số hoặc tháng bắt đầu không thuộc năm ${year}`);
        return;
      }
      rows.push({
        employeeId,
        year,
        phepDuocNghi: phep,
        startMonth: start,
        tonPhepDau: tonPhep,
        tonGioNbDau: tonGio,
        note: (cols[5] ?? "").trim()
      });
    });
  return { rows, errors };
};
