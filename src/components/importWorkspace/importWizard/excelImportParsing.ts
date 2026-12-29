import {
  EXCEL_ROW_NUMBER_KEY,
  parseDataImporterWorkbook,
} from '@/components/dataImporter/dataImporterWorkbookParser';
import {
  ACCEPTED_IMPORT_EXTENSIONS,
  MAX_IMPORT_FILE_SIZE_BYTES,
  MAX_IMPORT_ROWS,
} from '@/components/dataImporter/dataImporterConfig';
import { ensureLicenseFields } from '@/components/dataImporter/dataImporterLicenseUtils';
import { detectDateOrder, mapRow, pickRawDate, pickRawDeclarationNumber } from '@/lib/importer.js';
import { loadRules } from '@/lib/rules.js';
import { mapHQAgenciesByMST } from '@/lib/store.js';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy } from '../importWorkspaceFormat';
import type { MappedImportRow } from '../importWorkspaceTypes';
import type { ImportUiError } from './importWizardMachine';

/** Đọc và ánh xạ file Excel cho wizard nhập liệu (design: importWizard/excelImportParsing.ts). */

export interface ParsedWorkbook {
  fileName: string;
  fileSize: number;
  sheetName: string;
  sheetRows: Record<string, unknown>[];
}

export interface ReadImportWorkbookDeps {
  parse?: (buf: ArrayBuffer) => Promise<{ sheetName: string; rows: unknown[] }>;
}

/** Lỗi parse mang sẵn `ImportUiError` để wizard dispatch `FILE_REJECTED`. */
export class ImportParseError extends Error {
  readonly uiError: ImportUiError;

  constructor(uiError: ImportUiError) {
    super(uiError.message);
    this.name = 'ImportParseError';
    this.uiError = uiError;
  }
}

function parseError(code: string, message: string): ImportUiError {
  return { stage: 'parse', code, message };
}

export function validateImportFile(file: { name: string; size: number }): ImportUiError | null {
  const name = String(file?.name ?? '').toLowerCase();
  if (!ACCEPTED_IMPORT_EXTENSIONS.some((ext: string) => name.endsWith(ext))) {
    return parseError('file_type', IMPORT_COPY.errors.fileType);
  }
  if (file.size > MAX_IMPORT_FILE_SIZE_BYTES) {
    const maxMb = String(MAX_IMPORT_FILE_SIZE_BYTES / (1024 * 1024));
    return parseError('file_too_large', formatCopy(IMPORT_COPY.errors.fileTooLarge, { maxMb }));
  }
  if (file.size === 0) {
    return parseError('file_empty', IMPORT_COPY.errors.fileEmpty);
  }
  return null;
}

function readBuffer(file: File): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') return file.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error('read_failed'));
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.readAsArrayBuffer(file);
  });
}

export async function readImportWorkbook(
  file: File,
  deps: ReadImportWorkbookDeps = {},
): Promise<ParsedWorkbook> {
  const invalid = validateImportFile(file);
  if (invalid) throw new ImportParseError(invalid);

  const parse = deps.parse ?? ((buf: ArrayBuffer) => parseDataImporterWorkbook(buf));
  let workbook: { sheetName?: string; rows?: unknown[] } | null | undefined;
  try {
    workbook = await parse(await readBuffer(file));
  } catch {
    throw new ImportParseError(parseError('file_read', IMPORT_COPY.errors.fileRead));
  }

  if (!workbook?.sheetName) {
    throw new ImportParseError(parseError('no_sheet', IMPORT_COPY.errors.noSheet));
  }
  const rows = Array.isArray(workbook.rows) ? workbook.rows : [];
  if (rows.length === 0) {
    throw new ImportParseError(parseError('no_rows', IMPORT_COPY.errors.noRows));
  }
  if (rows.length > MAX_IMPORT_ROWS) {
    throw new ImportParseError(
      parseError(
        'too_many_rows',
        formatCopy(IMPORT_COPY.errors.tooManyRows, { rows: rows.length, maxRows: MAX_IMPORT_ROWS }),
      ),
    );
  }

  return {
    fileName: file.name,
    fileSize: file.size,
    sheetName: workbook.sheetName,
    sheetRows: rows as Record<string, unknown>[],
  };
}

/**
 * Cùng pipeline map dòng Excel như trước đây (luồng DataImporter cũ đã gỡ), nhưng không chặn file khi có dòng sai ngày và
 * không lọc dòng thiếu `so_tk`/`date`; server báo lỗi theo `source_row_number` (dòng 1 là header).
 */
export function mapSheetRows(
  sheetRows: Record<string, unknown>[],
  opts: { autoAssignStaff: boolean },
): MappedImportRow[] {
  const rules = loadRules();
  const excludeCodes = Array.isArray(rules?.license?.exclude?.codes) ? rules.license.exclude.codes : [];
  const preferMonthFirst = detectDateOrder(sheetRows) === 'mdy';
  const agencyMap = mapHQAgenciesByMST();

  return sheetRows.map((raw, index) => {
    // mapRow trả null khi thiếu số tờ khai hoặc ngày không đọc được: vẫn gửi số tờ khai gốc (ngày rỗng)
    // để server báo đúng lỗi (invalid_date / invalid_so_tk), không báo nhầm "Thiếu số tờ khai".
    const mapped = ensureLicenseFields(
      mapRow(raw, {
        autoAssignStaff: opts.autoAssignStaff,
        rules,
        licenseExcludes: excludeCodes,
        preferMonthFirst,
        agencyMap,
        // Giữ tên công ty từ danh mục, nhưng để máy chủ xác định bên thuê theo ngày khai.
        fillAgencyFromMst: false,
      }) ?? {
        so_tk_full: pickRawDeclarationNumber(raw),
        date: '',
        raw_date: pickRawDate(raw),
      },
    );
    const excelRow = Number((raw as Record<string, unknown>)[EXCEL_ROW_NUMBER_KEY]);
    const source_row_number =
      Number.isInteger(excelRow) && excelRow > 0 ? excelRow : index + 2;
    return { ...mapped, source_row_number } as MappedImportRow;
  });
}
