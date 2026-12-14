import crypto from "node:crypto";
import type { ExportCellValue } from "@/lib/excel/exporter";
import { ABNORMALITY_SHEET_HEADERS, ABNORMALITY_SHEET_NAME } from "@/lib/google/abnormalities";
import {
  readGoogleServiceAccountFromJson,
  readGoogleServiceAccountFromPath,
  readServerConfigFile
} from "@/lib/serverConfig";

const DEFAULT_SPREADSHEET_ID = "1wknfHCcrVVvc1p8mj91yXLlcVbO3vrJjDF3mulH5N1w";
const DEFAULT_SHEET_NAME = "DATA";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";
const PROGRESS_CLEAR_RANGE_PATTERN = /^N3:AF(\d+)$/;
const FULL_CLEAR_RANGE_PATTERN = /^A3:AG(\d+)$/;
const ABNORMALITY_CLEAR_RANGE_PATTERN = /^A1:P(\d+)$/;

const base64UrlEncode = (value: string): string =>
  Buffer.from(value)
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/g, "");

const normalizePrivateKey = (value: string): string => value.replace(/\\n/g, "\n");

const getServiceAccountCredential = async (): Promise<{
  readonly clientEmail: string;
  readonly privateKey: string;
}> => {
  const envClientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const envPrivateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY;
  if (envClientEmail && envPrivateKey) {
    return { clientEmail: envClientEmail, privateKey: envPrivateKey };
  }

  const jsonValue = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (jsonValue) {
    const credential = readGoogleServiceAccountFromJson(jsonValue);
    if (credential.client_email && credential.private_key) {
      return { clientEmail: credential.client_email, privateKey: credential.private_key };
    }
  }

  const jsonPath = process.env.GOOGLE_SERVICE_ACCOUNT_JSON_PATH;
  if (jsonPath) {
    const credential = await readGoogleServiceAccountFromPath(jsonPath);
    if (credential.client_email && credential.private_key) {
      return { clientEmail: credential.client_email, privateKey: credential.private_key };
    }
  }

  const credential = (await readServerConfigFile())?.googleServiceAccount;
  if (credential?.client_email && credential.private_key) {
    return { clientEmail: credential.client_email, privateKey: credential.private_key };
  }

  throw new Error(
    "Chưa cấu hình Google service account. Cần khai báo credential trong biến môi trường hoặc server config."
  );
};

const createJwt = (clientEmail: string, privateKey: string): string => {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: clientEmail,
      scope: SHEETS_SCOPE,
      aud: TOKEN_URL,
      exp: now + 3600,
      iat: now
    })
  );
  const unsignedToken = `${header}.${claim}`;
  const signature = crypto
    .createSign("RSA-SHA256")
    .update(unsignedToken)
    .sign(normalizePrivateKey(privateKey), "base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/g, "");
  return `${unsignedToken}.${signature}`;
};

const getAccessToken = async (): Promise<string> => {
  const { clientEmail, privateKey } = await getServiceAccountCredential();
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: createJwt(clientEmail, privateKey)
    })
  });
  const json = (await response.json()) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!response.ok || !json.access_token) {
    throw new Error(json.error_description || json.error || "Không lấy được Google access token.");
  }
  return json.access_token;
};

const getSpreadsheetId = (): string =>
  process.env.GOOGLE_SHEETS_SPREADSHEET_ID || DEFAULT_SPREADSHEET_ID;

const getSheetName = (): string =>
  process.env.GOOGLE_SHEETS_DATA_SHEET_NAME || DEFAULT_SHEET_NAME;

export const getAbnormalitySheetName = (): string =>
  process.env.GOOGLE_SHEETS_ABNORMALITY_SHEET_NAME || ABNORMALITY_SHEET_NAME;

const sheetRange = (range: string, sheetName = getSheetName()): string =>
  `'${sheetName.replaceAll("'", "''")}'!${range}`;

export const computeSheetChecksum = (
  values: readonly (readonly ExportCellValue[])[]
): string =>
  crypto.createHash("sha256").update(JSON.stringify(values)).digest("hex");

export const readDataSheetValues = async (
  range = "A2:AG",
  options?: {
    readonly sheetName: string;
    readonly unformatted?: boolean;
    readonly allowMissingSheet?: boolean;
  }
): Promise<readonly (readonly ExportCellValue[])[]> => {
  if (!/^[A-Z]+\d+:[A-Z]+(?:\d+)?$/.test(range)) {
    throw new Error("Phạm vi đọc Google Sheet không hợp lệ.");
  }
  const accessToken = await getAccessToken();
  const target = encodeURIComponent(sheetRange(range, options?.sheetName));
  const renderOptions = options?.unformatted
    ? "&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER"
    : "";
  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${getSpreadsheetId()}/values/${target}?majorDimension=ROWS${renderOptions}`,
    { headers: { authorization: `Bearer ${accessToken}` }, cache: "no-store" }
  );
  const payload = (await response.json()) as {
    values?: ExportCellValue[][];
    error?: { message?: string };
  };
  if (!response.ok) {
    if (options?.allowMissingSheet && response.status === 400) return [];
    throw new Error(payload.error?.message || `Không đọc được tab Google Sheet “${options?.sheetName || getSheetName()}”.`);
  }
  return payload.values ?? [];
};

const writeValues = async (
  values: readonly (readonly ExportCellValue[])[],
  clearRange: string,
  updateRange: string,
  sheetName = getSheetName()
): Promise<{ readonly updatedRows: number; readonly updatedColumns: number }> => {
  const accessToken = await getAccessToken();
  const headers = {
    authorization: `Bearer ${accessToken}`,
    "content-type": "application/json"
  };
  const encodedUpdateRange = encodeURIComponent(sheetRange(updateRange, sheetName));
  const updateResponse = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${getSpreadsheetId()}/values/${encodedUpdateRange}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      headers,
      body: JSON.stringify({ majorDimension: "ROWS", values })
    }
  );
  const payload = (await updateResponse.json()) as {
    updatedRows?: number;
    updatedColumns?: number;
    error?: { message?: string };
  };
  if (!updateResponse.ok) {
    throw new Error(payload.error?.message || `Không ghi được tab Google Sheet “${sheetName}”.`);
  }

  const clearMatch = clearRange.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/);
  const startRow = clearMatch ? Number(clearMatch[2]) : 0;
  const oldLastRow = clearMatch ? Number(clearMatch[4]) : 0;
  const newLastRow = startRow + values.length - 1;
  if (clearMatch && oldLastRow > newLastRow) {
    const trailingRange = `${clearMatch[1]}${newLastRow + 1}:${clearMatch[3]}${oldLastRow}`;
    const encodedTrailingRange = encodeURIComponent(sheetRange(trailingRange, sheetName));
    const clearResponse = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${getSpreadsheetId()}/values/${encodedTrailingRange}:clear`,
      { method: "POST", headers, body: "{}" }
    );
    if (!clearResponse.ok) {
      throw new Error(
        `Đã ghi dữ liệu mới nhưng chưa xóa được các dòng thừa: ${await clearResponse.text()}`
      );
    }
  }
  return {
    updatedRows: payload.updatedRows ?? values.length,
    updatedColumns: payload.updatedColumns ?? values[0]?.length ?? 0
  };
};

const ensureSheetExists = async (sheetName: string): Promise<void> => {
  const accessToken = await getAccessToken();
  const headers = {
    authorization: `Bearer ${accessToken}`,
    "content-type": "application/json"
  };
  const metadataResponse = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${getSpreadsheetId()}?fields=sheets.properties.title`,
    { headers, cache: "no-store" }
  );
  const metadata = (await metadataResponse.json()) as {
    sheets?: { properties?: { title?: string } }[];
    error?: { message?: string };
  };
  if (!metadataResponse.ok) {
    throw new Error(metadata.error?.message || "Không đọc được danh sách tab Google Sheet.");
  }
  if (metadata.sheets?.some((sheet) => sheet.properties?.title === sheetName)) return;
  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${getSpreadsheetId()}:batchUpdate`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({ requests: [{ addSheet: { properties: { title: sheetName } } }] })
    }
  );
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new Error(payload.error?.message || `Không tạo được tab “${sheetName}”.`);
  }
};

const writeProgressModeHeader = async (): Promise<void> => {
  const accessToken = await getAccessToken();
  const target = encodeURIComponent(sheetRange("AG2"));
  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${getSpreadsheetId()}/values/${target}?valueInputOption=RAW`,
    {
      method: "PUT",
      headers: {
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/json"
      },
      body: JSON.stringify({ majorDimension: "ROWS", values: [["Chế độ tiến độ"]] })
    }
  );
  if (!response.ok) {
    throw new Error("Không cập nhật được tiêu đề cột AG trên Google Sheet DATA.");
  }
};

export const syncDataSheetValues = async (
  values: readonly (readonly ExportCellValue[])[],
  options: { readonly clearRange?: string; readonly updateRange?: string }
): Promise<{ readonly updatedRows: number; readonly updatedColumns: number }> => {
  if (values.length === 0 || values[0]?.length === 0) {
    throw new Error("Không có dữ liệu để ghi Google Sheet.");
  }
  const clearRange = options.clearRange ?? "";
  const match = clearRange.match(PROGRESS_CLEAR_RANGE_PATTERN);
  if (!match || Number(match[1]) < 3 || options.updateRange !== "N3") {
    throw new Error("Google Sheet sync bị chặn: vùng tiến độ phải nằm trong N3:AF.");
  }
  return writeValues(values, clearRange, "N3");
};

export const syncFullDataSheetValues = async (
  values: readonly (readonly ExportCellValue[])[],
  options: { readonly clearRange?: string; readonly updateRange?: string }
): Promise<{ readonly updatedRows: number; readonly updatedColumns: number }> => {
  if (values.length === 0 || values[0]?.length !== 33) {
    throw new Error("Snapshot Google Sheet phải có ít nhất một dòng và đúng 33 cột A:AG.");
  }
  const clearRange = options.clearRange ?? "";
  const match = clearRange.match(FULL_CLEAR_RANGE_PATTERN);
  if (!match || Number(match[1]) < 3 || options.updateRange !== "A3") {
    throw new Error("Google Sheet sync bị chặn: snapshot chỉ được ghi trong A3:AG.");
  }
  await writeProgressModeHeader();
  return writeValues(values, clearRange, "A3");
};

export const syncAbnormalitySheetValues = async (
  values: readonly (readonly ExportCellValue[])[],
  options: { readonly clearRange?: string; readonly updateRange?: string; readonly sheetName?: string }
): Promise<{ readonly updatedRows: number; readonly updatedColumns: number }> => {
  if (values.length === 0 || values.some((row) => row.length !== ABNORMALITY_SHEET_HEADERS.length)) {
    throw new Error(`Snapshot bất thường phải có đúng ${ABNORMALITY_SHEET_HEADERS.length} cột A:P.`);
  }
  const clearRange = options.clearRange ?? "";
  const match = clearRange.match(ABNORMALITY_CLEAR_RANGE_PATTERN);
  if (!match || Number(match[1]) < 1 || options.updateRange !== "A1") {
    throw new Error("Google Sheet sync bị chặn: dữ liệu bất thường chỉ được ghi trong A1:P.");
  }
  const sheetName = options.sheetName || getAbnormalitySheetName();
  await ensureSheetExists(sheetName);
  return writeValues(values, clearRange, "A1", sheetName);
};

// ---------- Cổng Xưởng · báo cáo tuần chuyển tiếp (GĐ1T): CHỈ ĐỌC sheet của từng đội ----------
// Hàm mới, không dùng lại token đọc/ghi của BDTT: xin token scope spreadsheets.readonly.
const SHEETS_READONLY_SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly";

const getReadonlyAccessToken = async (): Promise<string> => {
  const { clientEmail, privateKey } = await getServiceAccountCredential();
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64UrlEncode(
    JSON.stringify({ iss: clientEmail, scope: SHEETS_READONLY_SCOPE, aud: TOKEN_URL, exp: now + 3600, iat: now })
  );
  const unsigned = `${header}.${claim}`;
  const signature = crypto
    .createSign("RSA-SHA256")
    .update(unsigned)
    .sign(normalizePrivateKey(privateKey), "base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/g, "");
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`
    })
  });
  const json = (await response.json()) as { access_token?: string; error?: string; error_description?: string };
  if (!response.ok || !json.access_token) {
    throw new Error(json.error_description || json.error || "Không lấy được Google access token.");
  }
  return json.access_token;
};

/** Email tài khoản dịch vụ (để đội chia sẻ quyền Xem). Không trả khóa. */
export const getServiceAccountEmail = async (): Promise<string | null> => {
  try {
    return (await getServiceAccountCredential()).clientEmail;
  } catch {
    return null;
  }
};

export const isValidSpreadsheetId = (value: string): boolean => /^[A-Za-z0-9_-]{20,100}$/.test(value);

/** Lấy mã sheet từ link Google Sheet hoặc mã thuần. */
export const extractSpreadsheetId = (value: string): string | null => {
  const text = value.trim();
  const match = /\/spreadsheets\/d\/([A-Za-z0-9_-]+)/.exec(text);
  const id = match ? match[1] : text;
  return isValidSpreadsheetId(id) ? id : null;
};

/**
 * Đọc nhiều tab của một spreadsheet (giá trị thô: ngày là số seri). Tab không có trong sheet bị bỏ qua.
 * Trả về { tên tab: hàng[] }. Chỉ đọc, không ghi.
 */
export const readSpreadsheetTabsReadonly = async (
  spreadsheetId: string,
  tabNames: readonly string[]
): Promise<Record<string, ExportCellValue[][]>> => {
  if (!isValidSpreadsheetId(spreadsheetId)) throw new Error("Mã Google Sheet không hợp lệ.");
  const accessToken = await getReadonlyAccessToken();
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`;
  const metaResponse = await fetch(`${base}?fields=sheets.properties.title`, {
    headers: { authorization: `Bearer ${accessToken}` },
    cache: "no-store"
  });
  const meta = (await metaResponse.json()) as {
    sheets?: { properties?: { title?: string } }[];
    error?: { message?: string; status?: string };
  };
  if (!metaResponse.ok) {
    if (metaResponse.status === 403 || metaResponse.status === 404) {
      throw new Error("Không mở được Google Sheet: chưa chia sẻ quyền Xem cho tài khoản dịch vụ, hoặc sai mã sheet.");
    }
    throw new Error(meta.error?.message || "Không đọc được thông tin Google Sheet.");
  }
  const wanted = new Map(tabNames.map((name) => [name.toLowerCase(), name]));
  const titles = (meta.sheets ?? [])
    .map((sheet) => sheet.properties?.title ?? "")
    .filter((title) => wanted.has(title.trim().toLowerCase()));
  if (titles.length === 0) return {};
  const params = new URLSearchParams({
    majorDimension: "ROWS",
    valueRenderOption: "UNFORMATTED_VALUE",
    dateTimeRenderOption: "SERIAL_NUMBER"
  });
  for (const title of titles) params.append("ranges", `'${title.replaceAll("'", "''")}'!A1:AZ2000`);
  const response = await fetch(`${base}/values:batchGet?${params.toString()}`, {
    headers: { authorization: `Bearer ${accessToken}` },
    cache: "no-store"
  });
  const payload = (await response.json()) as {
    valueRanges?: { range?: string; values?: ExportCellValue[][] }[];
    error?: { message?: string };
  };
  if (!response.ok) throw new Error(payload.error?.message || "Không đọc được dữ liệu Google Sheet.");
  const out: Record<string, ExportCellValue[][]> = {};
  (payload.valueRanges ?? []).forEach((range, index) => {
    out[titles[index].trim()] = range.values ?? [];
  });
  return out;
};
