import * as XLSX from "xlsx";
import { buildExportSheetValues, DATA_BASE_HEADERS, type ExportCellValue } from "@/lib/excel/exporter";
import type { AppData } from "@/types/domain";

interface ZipEntry {
  readonly path: string;
  readonly data: Uint8Array;
}

const MIME_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const BASE_COLUMN_COUNT = DATA_BASE_HEADERS.length;
const METRIC_COLUMN_COUNT = 6;
const ZIP_DOS_DATE = 0x5c21;
const textEncoder = new TextEncoder();

export const EXCEL_EXPORT_MIME_TYPE = MIME_TYPE;

const encodeText = (value: string): Uint8Array => textEncoder.encode(value);

const xmlEscape = (value: string | number): string =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const createCrcTable = (): Uint32Array => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
};

const CRC_TABLE = createCrcTable();

const crc32 = (data: Uint8Array): number => {
  let crc = 0xffffffff;
  data.forEach((byte) => {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  });
  return (crc ^ 0xffffffff) >>> 0;
};

const writeUint16 = (view: DataView, offset: number, value: number): void => {
  view.setUint16(offset, value, true);
};

const writeUint32 = (view: DataView, offset: number, value: number): void => {
  view.setUint32(offset, value, true);
};

const concatBytes = (chunks: readonly Uint8Array[]): Uint8Array => {
  const length = chunks.reduce((total, chunk) => total + chunk.length, 0);
  const result = new Uint8Array(length);
  let offset = 0;
  chunks.forEach((chunk) => {
    result.set(chunk, offset);
    offset += chunk.length;
  });
  return result;
};

const buildZip = (entries: readonly ZipEntry[]): Uint8Array => {
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let localOffset = 0;

  entries.forEach((entry) => {
    const fileName = encodeText(entry.path);
    const checksum = crc32(entry.data);
    const localHeader = new Uint8Array(30);
    const localView = new DataView(localHeader.buffer);
    writeUint32(localView, 0, 0x04034b50);
    writeUint16(localView, 4, 20);
    writeUint16(localView, 6, 0);
    writeUint16(localView, 8, 0);
    writeUint16(localView, 12, ZIP_DOS_DATE);
    writeUint32(localView, 14, checksum);
    writeUint32(localView, 18, entry.data.length);
    writeUint32(localView, 22, entry.data.length);
    writeUint16(localView, 26, fileName.length);
    localChunks.push(localHeader, fileName, entry.data);

    const centralHeader = new Uint8Array(46);
    const centralView = new DataView(centralHeader.buffer);
    writeUint32(centralView, 0, 0x02014b50);
    writeUint16(centralView, 4, 20);
    writeUint16(centralView, 6, 20);
    writeUint16(centralView, 14, ZIP_DOS_DATE);
    writeUint32(centralView, 16, checksum);
    writeUint32(centralView, 20, entry.data.length);
    writeUint32(centralView, 24, entry.data.length);
    writeUint16(centralView, 28, fileName.length);
    writeUint32(centralView, 42, localOffset);
    centralChunks.push(centralHeader, fileName);

    localOffset += localHeader.length + fileName.length + entry.data.length;
  });

  const centralDirectory = concatBytes(centralChunks);
  const endRecord = new Uint8Array(22);
  const endView = new DataView(endRecord.buffer);
  writeUint32(endView, 0, 0x06054b50);
  writeUint16(endView, 8, entries.length);
  writeUint16(endView, 10, entries.length);
  writeUint32(endView, 12, centralDirectory.length);
  writeUint32(endView, 16, localOffset);
  return concatBytes([...localChunks, centralDirectory, endRecord]);
};

const readStoredZipEntries = (archive: Uint8Array): ZipEntry[] => {
  const entries: ZipEntry[] = [];
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const decoder = new TextDecoder();
  let offset = 0;
  while (offset + 30 <= archive.byteLength && view.getUint32(offset, true) === 0x04034b50) {
    const compressionMethod = view.getUint16(offset + 8, true);
    if (compressionMethod !== 0) {
      throw new Error("Workbook template must use stored ZIP entries.");
    }
    const compressedSize = view.getUint32(offset + 18, true);
    const fileNameLength = view.getUint16(offset + 26, true);
    const extraLength = view.getUint16(offset + 28, true);
    const fileNameStart = offset + 30;
    const dataStart = fileNameStart + fileNameLength + extraLength;
    const dataEnd = dataStart + compressedSize;
    entries.push({
      path: decoder.decode(archive.subarray(fileNameStart, fileNameStart + fileNameLength)),
      data: archive.slice(dataStart, dataEnd)
    });
    offset = dataEnd;
  }
  return entries;
};

const columnLetter = (columnIndex: number): string => {
  let dividend = columnIndex;
  let result = "";
  while (dividend > 0) {
    const modulo = (dividend - 1) % 26;
    result = String.fromCharCode(65 + modulo) + result;
    dividend = Math.floor((dividend - modulo) / 26);
  }
  return result;
};

const inlineStringCell = (
  address: string,
  value: string,
  styleId: number
): string => {
  if (!value) return `<c r="${address}" s="${styleId}"/>`;
  const preserve = /^\s|\s$/.test(value) ? ' xml:space="preserve"' : "";
  return `<c r="${address}" s="${styleId}" t="inlineStr"><is><t${preserve}>${xmlEscape(value)}</t></is></c>`;
};

const numberCell = (address: string, value: number, styleId: number): string =>
  `<c r="${address}" s="${styleId}"><v>${value}</v></c>`;

const isIsoDate = (value: ExportCellValue): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

const isoDateToExcelSerial = (value: string): number =>
  Math.floor((Date.parse(`${value}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000);

const getExportYear = (data: AppData): string =>
  data.tasks
    .flatMap((task) => [task.startDate, task.finishDate])
    .find((value) => /^\d{4}-\d{2}-\d{2}$/.test(value))
    ?.slice(0, 4) ?? String(new Date().getFullYear());

const getColumnStyle = (
  columnIndex: number,
  progressEndIndex: number,
  value: ExportCellValue
): number => {
  if (columnIndex < BASE_COLUMN_COUNT) {
    return (columnIndex === 9 || columnIndex === 10) && isIsoDate(value) ? 6 : 5;
  }
  if (columnIndex < progressEndIndex) return 7;
  if (columnIndex === progressEndIndex + 1 || columnIndex === progressEndIndex + 2) return 9;
  if (columnIndex === progressEndIndex + 4) return 11;
  return 10;
};

const getColumnWidth = (columnIndex: number, progressEndIndex: number): number => {
  const baseWidths = [9, 40, 18, 16, 12, 16, 14, 14, 12, 14, 14, 34, 26];
  if (columnIndex < BASE_COLUMN_COUNT) return baseWidths[columnIndex] ?? 14;
  if (columnIndex < progressEndIndex) return 9;
  return [12, 13, 12, 10, 32, 18][columnIndex - progressEndIndex] ?? 14;
};

const createWorksheetXml = (data: AppData): string => {
  const [headers = [], ...rows] = buildExportSheetValues(data);
  const progressEndIndex = Math.max(BASE_COLUMN_COUNT, headers.length - METRIC_COLUMN_COUNT);
  const lastColumn = columnLetter(Math.max(1, headers.length));
  const lastRow = Math.max(2, rows.length + 2);
  const title = `BẢNG TIẾN ĐỘ BDTT ${getExportYear(data)}`;
  const titleCells = [inlineStringCell("A1", title, 1)];
  for (let columnIndex = 1; columnIndex < BASE_COLUMN_COUNT; columnIndex += 1) {
    titleCells.push(inlineStringCell(`${columnLetter(columnIndex + 1)}1`, "", 1));
  }
  const headerCells = headers.map((header, columnIndex) => {
    const address = `${columnLetter(columnIndex + 1)}2`;
    if (columnIndex >= BASE_COLUMN_COUNT && columnIndex < progressEndIndex) {
      return numberCell(address, Number(header), 3);
    }
    return inlineStringCell(address, String(header), columnIndex < BASE_COLUMN_COUNT ? 2 : 4);
  });
  const bodyRows = rows.map((row, rowIndex) => {
    const excelRow = rowIndex + 3;
    const cells = headers.map((_, columnIndex) => {
      const address = `${columnLetter(columnIndex + 1)}${excelRow}`;
      const value = row[columnIndex] ?? "";
      const styleId = getColumnStyle(columnIndex, progressEndIndex, value);
      if ((columnIndex === 9 || columnIndex === 10) && isIsoDate(value)) {
        return numberCell(address, isoDateToExcelSerial(value), styleId);
      }
      return typeof value === "number"
        ? numberCell(address, value, styleId)
        : inlineStringCell(address, String(value), styleId);
    });
    return `<row r="${excelRow}" ht="20" customHeight="1">${cells.join("")}</row>`;
  });
  const columns = headers.map((_, columnIndex) => {
    const column = columnIndex + 1;
    return `<col min="${column}" max="${column}" width="${getColumnWidth(columnIndex, progressEndIndex)}" customWidth="1"/>`;
  });

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:${lastColumn}${lastRow}"/>
  <sheetViews><sheetView tabSelected="1" zoomScale="80" zoomScaleNormal="80" workbookViewId="0"><pane xSplit="13" ySplit="2" topLeftCell="N3" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${columns.join("")}</cols>
  <sheetData>
    <row r="1" ht="24" customHeight="1">${titleCells.join("")}</row>
    <row r="2" ht="24" customHeight="1">${headerCells.join("")}</row>
    ${bodyRows.join("")}
  </sheetData>
  <autoFilter ref="A2:${lastColumn}${lastRow}"/>
  <mergeCells count="1"><mergeCell ref="A1:M1"/></mergeCells>
  <pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
  <pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
};

const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2"><numFmt numFmtId="164" formatCode="d-mmm"/><numFmt numFmtId="165" formatCode="dd-mm-yy"/></numFmts>
  <fonts count="3">
    <font><sz val="12"/><color rgb="FF000000"/><name val="Calibri"/><family val="2"/></font>
    <font><b/><sz val="12"/><color rgb="FF000000"/><name val="Calibri"/><family val="2"/></font>
    <font><b/><sz val="14"/><color rgb="FF000000"/><name val="Calibri"/><family val="2"/></font>
  </fonts>
  <fills count="8">
    <fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFC000"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF00B050"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFCE4D6"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE2F0D9"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFB7B7B7"/></left><right style="thin"><color rgb="FFB7B7B7"/></right><top style="thin"><color rgb="FFB7B7B7"/></top><bottom style="thin"><color rgb="FFB7B7B7"/></bottom><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="12">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="1" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="165" fontId="0" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="9" fontId="0" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
  <dxfs count="0"/><tableStyles count="0" defaultTableStyle="TableStyleMedium9" defaultPivotStyle="PivotStyleMedium4"/>
</styleSheet>`;

export const buildStyledExportWorkbookBytes = (data: AppData): Uint8Array => {
  const worksheet = XLSX.utils.aoa_to_sheet([["DATA"]]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "DATA");
  const workbookArchive = XLSX.write(workbook, {
    type: "array",
    bookType: "xlsx",
    compression: false
  }) as ArrayBuffer | Uint8Array;
  const template = workbookArchive instanceof Uint8Array
    ? workbookArchive
    : new Uint8Array(workbookArchive);
  const entries = readStoredZipEntries(template).map((entry): ZipEntry => {
    if (entry.path === "xl/styles.xml") {
      return { ...entry, data: encodeText(stylesXml) };
    }
    if (entry.path === "xl/worksheets/sheet1.xml") {
      return { ...entry, data: encodeText(createWorksheetXml(data)) };
    }
    return entry;
  });
  return buildZip(entries);
};
