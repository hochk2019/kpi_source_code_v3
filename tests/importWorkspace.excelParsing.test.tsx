import { describe, expect, it } from 'vitest';
import {
  ImportParseError,
  mapSheetRows,
  readImportWorkbook,
  validateImportFile,
} from '@/components/importWorkspace/importWizard/excelImportParsing';

import {
  IMPORT_TEMPLATE_EXAMPLE_ROW,
  IMPORT_TEMPLATE_GUIDE_ROWS,
  IMPORT_TEMPLATE_HEADERS,
} from '@/components/importWorkspace/importWizard/importTemplate';
import { toFileImportPayloadRow } from '@/components/importWorkspace/importWorkspaceApi';
import { mapRow } from '@/lib/importer.js';
import { normalizeName } from '@/lib/store.js';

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
  it('giữ đúng số dòng Excel khi có hàng trống giữa file (__excel_row_number từ parser)', () => {
    const mapped = mapSheetRows(
      [
        {
          'Số tờ khai': '10512345678',
          'Ngày đăng ký': '07/05/2026',
          MST: '0101234567',
          __excel_row_number: 2,
        },
        {
          'Số tờ khai': 'not-a-number',
          'Ngày đăng ký': '',
          MST: '0101234567',
          __excel_row_number: 4,
        },
      ],
      { autoAssignStaff: false },
    );
    expect(mapped.map((r) => r.source_row_number)).toEqual([2, 4]);
  });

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

  it('dòng ngày không đọc được vẫn gửi số tờ khai gốc, ngày rỗng (server báo invalid_date, không phải missing_so_tk)', () => {
    // 73051 = 01/01/2100: ngoài khoảng ô số được hiểu là ngày Excel (cng-q2t).
    const mapped = mapSheetRows(
      [
        { 'Số tờ khai': '905010000060', 'Ngày đăng ký': '73051', MST: '0900000101' },
        { 'Số tờ khai': ' 9050 2222 2221 ', 'Ngày đăng ký': 'không rõ' },
      ],
      { autoAssignStaff: false },
    );
    expect(mapped.map((r) => [r.so_tk_full, r.date, r.raw_date, r.source_row_number])).toEqual([
      ['905010000060', '', '73051', 2],
      ['9050 2222 2221', '', 'không rõ', 3],
    ]);
    expect(toFileImportPayloadRow(mapped[0])).toMatchObject({ so_tk: '905010000060', date: '', source_row_number: 2 });
  });

  it('J7: file Excel có cột Phân luồng giá trị Vàng ánh xạ ra phan_luong: Vàng', () => {
    const mapped = mapSheetRows(
      [{ 'Số tờ khai': '105123456780', 'Ngày đăng ký': '15/07/2026', 'Phân luồng': 'Vàng' }],
      { autoAssignStaff: false },
    );
    expect(mapped[0].phan_luong).toBe('Vàng');
  });

  it('N03: cột tổ trống không tự điền tổ hiện tại từ roster (để máy chủ đóng dấu theo ngày tờ)', () => {
    const staff = 'Nhan Vien Test';
    const memberMap = new Map([[normalizeName(staff), { name: staff, team: 'Tổ roster hiện tại' }]]);
    const excelRow = {
      'Số tờ khai': '10512345678',
      'Ngày đăng ký': '14/11/2026',
      'Nhân viên': staff,
      Tổ: '',
    };
    expect(
      mapRow(excelRow, { autoAssignStaff: false, memberMap }).team,
    ).toBe('Tổ roster hiện tại');
    expect(mapSheetRows([excelRow], { autoAssignStaff: false })[0].team ?? '').toBe('');
  });

  it('J8: file Excel không có cột Phân luồng không lỗi và phan_luong rỗng', () => {
    const mapped = mapSheetRows(
      [{ 'Số tờ khai': '105123456780', 'Ngày đăng ký': '15/07/2026' }],
      { autoAssignStaff: false },
    );
    expect(mapped[0].phan_luong ?? '').toBe('');
  });
});

describe('importTemplate', () => {
  it('J6: mẫu Excel tải về có cột cuối Phân luồng và mọi header ánh xạ đúng field qua mapRow', () => {
    expect(IMPORT_TEMPLATE_HEADERS.at(-1)).toBe('Phân luồng');
    expect(IMPORT_TEMPLATE_EXAMPLE_ROW).toHaveLength(IMPORT_TEMPLATE_HEADERS.length);
    const row: Record<string, string> = {};
    IMPORT_TEMPLATE_HEADERS.forEach((header, i) => {
      row[header] = IMPORT_TEMPLATE_EXAMPLE_ROW[i];
    });
    const mapped = mapRow(row, { autoAssignStaff: false }) as Record<string, unknown>;
    expect(mapped).toMatchObject({
      so_tk: '10512345678',
      so_tk_full: '105123456780',
      nhanh: '',
      date: '2026-07-15',
      ma_hq: '01PR',
      loai_hinh: 'A11',
      num_items: 5,
      mst: '0101234567',
      cong_ty: 'Công ty mẫu',
      agency: '',
      co_line_count: 0,
      so_luong_gp: 2,
      phan_luong: 'Xanh',
    });
  });

  it('sheet hướng dẫn ghi rõ định dạng ngày và số tờ khai', () => {
    expect(IMPORT_TEMPLATE_GUIDE_ROWS.length).toBe(4);
    const guide = IMPORT_TEMPLATE_GUIDE_ROWS.flat().join('\n');
    expect(guide).toContain('dd/mm/yyyy');
    expect(guide).toContain('12 chữ số');
    expect(guide).toContain('Văn bản (Text)');
  });
});
