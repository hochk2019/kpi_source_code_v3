import { describe, expect, it } from 'vitest';
import {
  ImportParseError,
  mapSheetRows,
  readImportWorkbook,
  validateImportFile,
} from '@/components/importWorkspace/importWizard/excelImportParsing';

import {
  IMPORT_TEMPLATE_EXAMPLE_ROW,
  IMPORT_TEMPLATE_HEADERS,
} from '@/components/importWorkspace/importWizard/importTemplate';
import { mapRow } from '@/lib/importer.js';

const MB = 1024 * 1024;

function fakeFile(name: string, size = 10): File {
  const file = new File([new Uint8Array(Math.min(size, 16))], name);
  Object.defineProperty(file, 'size', { value: size });
  Object.defineProperty(file, 'arrayBuffer', { value: async () => new ArrayBuffer(8) });
  return file;
}

async function codeOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    return error instanceof ImportParseError ? error.uiError.code : 'other';
  }
  return undefined;
}

describe('validateImportFile', () => {
  it('chấp nhận .xlsx/.xlsm hợp lệ', () => {
    expect(validateImportFile({ name: 'A.XLSX', size: 100 })).toBeNull();
    expect(validateImportFile({ name: 'a.xlsm', size: 100 })).toBeNull();
  });

  it('từ chối .xls, quá 5MB và file rỗng', () => {
    expect(validateImportFile({ name: 'a.xls', size: 100 })).toMatchObject({ stage: 'parse', code: 'file_type' });
    expect(validateImportFile({ name: 'a.xlsx', size: 6 * MB })).toMatchObject({ code: 'file_too_large' });
    expect(validateImportFile({ name: 'a.xlsx', size: 0 })).toMatchObject({ code: 'file_empty' });
  });
});

describe('readImportWorkbook', () => {
  it('trả sheet và dòng từ parser', async () => {
    const rows = [{ 'Số tờ khai': '1' }];
    const result = await readImportWorkbook(fakeFile('a.xlsx'), {
      parse: async () => ({ sheetName: 'S1', rows }),
    });
    expect(result).toMatchObject({ fileName: 'a.xlsx', sheetName: 'S1', sheetRows: rows });
  });

  it('báo no_sheet, no_rows, too_many_rows, file_read', async () => {
    const file = fakeFile('a.xlsx');
    expect(await codeOf(readImportWorkbook(file, { parse: async () => ({ sheetName: '', rows: [{}] }) }))).toBe('no_sheet');
    expect(await codeOf(readImportWorkbook(file, { parse: async () => ({ sheetName: 'S', rows: [] }) }))).toBe('no_rows');
    expect(
      await codeOf(
        readImportWorkbook(file, { parse: async () => ({ sheetName: 'S', rows: new Array(5001).fill({}) }) }),
      ),
    ).toBe('too_many_rows');
    expect(
      await codeOf(
        readImportWorkbook(file, {
          parse: async () => {
            throw new Error('boom');
          },
        }),
      ),
    ).toBe('file_read');
  });

  it('từ chối file sai đuôi trước khi parse', async () => {
    expect(await codeOf(readImportWorkbook(fakeFile('a.xls'), { parse: async () => ({ sheetName: 'S', rows: [{}] }) }))).toBe(
      'file_type',
    );
  });
});

describe('mapSheetRows', () => {
  it('giữ dòng thiếu so_tk và gán source_row_number = index + 2', () => {
    const mapped = mapSheetRows(
      [
        { 'Số tờ khai': '10512345678', 'Ngày đăng ký': '07/05/2026', MST: '0101234567' },
        { 'Công ty': 'Thiếu số tờ khai' },
      ],
      { autoAssignStaff: false },
    );
    expect(mapped).toHaveLength(2);
    expect(mapped.map((r) => r.source_row_number)).toEqual([2, 3]);
    expect(mapped[1].so_tk).toBeFalsy();
  });
});

describe('importTemplate', () => {
  it('mọi header mẫu ánh xạ đúng field qua mapRow', () => {
    expect(IMPORT_TEMPLATE_EXAMPLE_ROW).toHaveLength(IMPORT_TEMPLATE_HEADERS.length);
    const row: Record<string, string> = {};
    IMPORT_TEMPLATE_HEADERS.forEach((header, i) => {
      row[header] = IMPORT_TEMPLATE_EXAMPLE_ROW[i];
    });
    const mapped = mapRow(row, { autoAssignStaff: false }) as Record<string, unknown>;
    expect(mapped).toMatchObject({
      so_tk: '10512345678',
      nhanh: '1',
      date: '2026-05-07',
      ma_hq: '01PR',
      loai_hinh: 'A11',
      num_items: 5,
      mst: '0101234567',
      cong_ty: 'Công ty mẫu',
      agency: '',
      co_line_count: 0,
      so_luong_gp: 2,
    });
  });
});
