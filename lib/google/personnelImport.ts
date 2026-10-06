import type { ExportCellValue } from "@/lib/excel/exporter";
import type { OrgRole } from "@/types/domain";

export const PERSONNEL_SHEET_NAME = "NHAN_SU";

export const PERSONNEL_SHEET_HEADERS = [
  "Mã đợt",
  "Mã nhân viên",
  "Username",
  "Họ tên",
  "Resource",
  "Mã nhóm",
  "Tên nhóm",
  "Mã phân nhóm",
  "Tên phân nhóm",
  "Vai trò",
  "Phạm vi quản lý",
  "Có thể báo cáo",
  "Kích hoạt"
] as const;

export interface PersonnelSheetRow {
  readonly rowNumber: number;
  readonly campaignCode: string;
  readonly employeeCode: string;
  readonly username: string;
  readonly fullName: string;
  readonly resourceName: string;
  readonly groupCode: string;
  readonly groupName: string;
  readonly subgroupCode: string;
  readonly subgroupName: string;
  readonly roleCode: OrgRole;
  readonly scopeCodes: readonly string[];
  readonly canReport: boolean;
  readonly isActive: boolean;
}

export interface PersonnelSheetParseResult {
  readonly rows: readonly PersonnelSheetRow[];
  readonly errors: readonly string[];
}

const ROLE_VALUES = new Set<OrgRole>([
  "toTruong",
  "nhomTruong",
  "nhomPho",
  "pnt",
  "member",
  "supervisor",
  "placeholder"
]);

const text = (value: ExportCellValue | undefined): string =>
  value === null || value === undefined ? "" : String(value).trim();

const normalizeHeader = (value: ExportCellValue | undefined): string =>
  text(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");

const HEADER_KEYS = PERSONNEL_SHEET_HEADERS.map(normalizeHeader);

const parseBoolean = (value: ExportCellValue | undefined, fallback: boolean): boolean | null => {
  const normalized = normalizeHeader(value);
  if (!normalized) return fallback;
  if (["1", "true", "yes", "y", "co", "x", "active", "kichhoat"].includes(normalized)) return true;
  if (["0", "false", "no", "n", "khong", "inactive", "ngung"].includes(normalized)) return false;
  return null;
};

const createHeaderMap = (header: readonly ExportCellValue[]): Map<string, number> => {
  const result = new Map<string, number>();
  header.forEach((value, index) => result.set(normalizeHeader(value), index));
  return result;
};

export const parsePersonnelSheet = (
  values: readonly (readonly ExportCellValue[])[],
  expectedCampaignCode: string
): PersonnelSheetParseResult => {
  if (values.length === 0) {
    return { rows: [], errors: [`Tab ${PERSONNEL_SHEET_NAME} chưa có dữ liệu.`] };
  }

  const headerMap = createHeaderMap(values[0] ?? []);
  const missingHeaders = PERSONNEL_SHEET_HEADERS.filter((_, index) => !headerMap.has(HEADER_KEYS[index]));
  if (missingHeaders.length > 0) {
    return {
      rows: [],
      errors: [`Thiếu cột bắt buộc: ${missingHeaders.join(", ")}.`]
    };
  }

  const cell = (row: readonly ExportCellValue[], headerIndex: number): ExportCellValue | undefined =>
    row[headerMap.get(HEADER_KEYS[headerIndex]) ?? -1];
  const rows: PersonnelSheetRow[] = [];
  const errors: string[] = [];

  values.slice(1).forEach((row, index) => {
    const rowNumber = index + 2;
    if (row.every((value) => !text(value))) return;

    const campaignCode = text(cell(row, 0)).toUpperCase();
    const employeeCode = text(cell(row, 1));
    const username = text(cell(row, 2)).toLowerCase();
    const fullName = text(cell(row, 3));
    const resourceName = text(cell(row, 4));
    const groupCode = text(cell(row, 5)).toUpperCase();
    const groupName = text(cell(row, 6));
    const subgroupCode = text(cell(row, 7)).toUpperCase();
    const subgroupName = text(cell(row, 8));
    const roleValue = text(cell(row, 9)) as OrgRole;
    const scopeCodes = text(cell(row, 10))
      .split(/[,;|]/)
      .map((value) => value.trim().toUpperCase())
      .filter(Boolean);
    const canReport = parseBoolean(cell(row, 11), false);
    const isActive = parseBoolean(cell(row, 12), true);

    if (campaignCode !== expectedCampaignCode.toUpperCase()) {
      errors.push(`Dòng ${rowNumber}: mã đợt phải là ${expectedCampaignCode}.`);
    }
    if (!employeeCode) errors.push(`Dòng ${rowNumber}: thiếu mã nhân viên.`);
    if (!fullName) errors.push(`Dòng ${rowNumber}: thiếu họ tên.`);
    if (!groupCode || !groupName) errors.push(`Dòng ${rowNumber}: thiếu mã hoặc tên nhóm.`);
    if (!ROLE_VALUES.has(roleValue)) errors.push(`Dòng ${rowNumber}: vai trò “${roleValue || "trống"}” không hợp lệ.`);
    if (subgroupCode && !subgroupName) errors.push(`Dòng ${rowNumber}: có mã phân nhóm nhưng thiếu tên phân nhóm.`);
    if (!subgroupCode && subgroupName) errors.push(`Dòng ${rowNumber}: có tên phân nhóm nhưng thiếu mã phân nhóm.`);
    if (canReport === null) errors.push(`Dòng ${rowNumber}: giá trị “Có thể báo cáo” không hợp lệ.`);
    if (isActive === null) errors.push(`Dòng ${rowNumber}: giá trị “Kích hoạt” không hợp lệ.`);
    if (canReport && !username) errors.push(`Dòng ${rowNumber}: người có thể báo cáo phải có username.`);

    rows.push({
      rowNumber,
      campaignCode,
      employeeCode,
      username,
      fullName,
      resourceName,
      groupCode,
      groupName,
      subgroupCode,
      subgroupName,
      roleCode: ROLE_VALUES.has(roleValue) ? roleValue : "member",
      scopeCodes: [...new Set(scopeCodes)],
      canReport: Boolean(canReport),
      isActive: Boolean(isActive)
    });
  });

  const duplicateValues = (
    label: string,
    getValue: (row: PersonnelSheetRow) => string
  ): void => {
    const occurrences = new Map<string, number[]>();
    rows.forEach((row) => {
      const value = getValue(row).toLowerCase();
      if (!value) return;
      occurrences.set(value, [...(occurrences.get(value) ?? []), row.rowNumber]);
    });
    occurrences.forEach((rowNumbers, value) => {
      if (rowNumbers.length > 1) {
        errors.push(`${label} “${value}” bị trùng ở các dòng ${rowNumbers.join(", ")}.`);
      }
    });
  };
  duplicateValues("Mã nhân viên", (row) => row.employeeCode);
  duplicateValues("Username", (row) => row.username);

  return { rows, errors };
};
