import { describe, expect, it } from 'vitest';

import { DEFAULT_ECUS_QUERY } from '../../server-v4/src/modules/declarations/ecusSyncConfig.ts';
import { mapImportedDeclaration } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';

// D3 (spec hq-office-stats R1): truy vấn ECUS mặc định phải mang mã/tên chi cục ra ngoài.
// Bằng chứng cột (progress.md D1 + D3): DTOKHAIMD.TEN_HQ đã được truy vấn live dùng;
// MA_HQ xuất hiện trong XML tờ khai và trong định nghĩa báo cáo ECUS (docs/samples/BaoCaoToKhai.csv, "a.MA_HQ").

describe('DEFAULT_ECUS_QUERY exposes customs office columns', () => {
  it('chọn MA_HQ/TEN_HQ từ nhánh join DTOKHAIMD với bí danh ma_hq/ten_hq', () => {
    expect(DEFAULT_ECUS_QUERY).toContain('md.MA_HQ');
    expect(DEFAULT_ECUS_QUERY).toContain('md.TEN_HQ');
    expect(DEFAULT_ECUS_QUERY).toMatch(/AS ma_hq/i);
    expect(DEFAULT_ECUS_QUERY).toMatch(/AS ten_hq/i);
  });

  it('dùng ISNULL mặc định chuỗi rỗng: join trượt không làm truy vấn trả NULL', () => {
    const maHqLine = DEFAULT_ECUS_QUERY.split('\n').find((line) => /AS ma_hq/i.test(line));
    expect(maHqLine).toMatch(/ISNULL/i);
  });

  it('danh sách cột SQL hợp lệ: co_count_num có dấu phẩy vì không còn là cột cuối', () => {
    // Bẫy chèn cột: co_count_num vốn là cột cuối trước FROM nên không có dấu phẩy;
    // thêm ma_hq/ten_hq sau nó mà quên dấu phẩy thì truy vấn thật vỡ cú pháp.
    expect(DEFAULT_ECUS_QUERY).toMatch(/AS co_count_num\s*,/);
    expect(DEFAULT_ECUS_QUERY).not.toMatch(/AS co_count_num\s*\n\s*ISNULL/);
  });

  it('mọi dòng cột của SELECT ngoài đều kết thúc đúng dấu phẩy (không chỉ co_count_num)', () => {
    // Bài học 2026-12-11 (Lan bắt trên test stack, SQL Server: "Incorrect syntax near 'AS'"):
    // kiểm riêng từng cột không đủ — ma_hq đứng giữa danh sách mà thiếu dấu phẩy vẫn qua được
    // test cũ. Cấu trúc đúng: mọi dòng cột NGOẠI TRỪ dòng cuối phải kết thúc bằng dấu phẩy,
    // dòng cuối (ngay trước FROM) KHÔNG được có dấu phẩy thừa.
    const lines = DEFAULT_ECUS_QUERY.split('\n');
    const fromIndex = lines.findIndex((line) => line.trim() === 'FROM base AS src');
    expect(fromIndex).toBeGreaterThan(0);
    const selectIndex = lines.findIndex((line, i) => line === 'SELECT' && lines[i - 1] === ')');
    expect(selectIndex).toBeGreaterThan(0);
    const columnLines = lines.slice(selectIndex + 1, fromIndex).filter((line) => line.trim() !== '');
    expect(columnLines.length).toBeGreaterThan(3);
    for (const line of columnLines.slice(0, -1)) {
      expect(line.trimEnd().endsWith(','), `dòng cột thiếu dấu phẩy cuối dòng: "${line}"`).toBe(true);
    }
    expect(
      columnLines[columnLines.length - 1].trimEnd().endsWith(','),
      `dòng cột cuối trước FROM không được có dấu phẩy thừa: "${columnLines[columnLines.length - 1]}"`,
    ).toBe(false);
  });
});

describe('đường đồng bộ ECUS mang office vào bản ghi (spec hq-office-stats R1)', () => {
  const syncRow = {
    so_tk: '105110557420',
    ngay_dang_ky: '2025-08-01',
    loai_hinh: 'E21',
    mst: '0101234567',
    cong_ty: 'Cty ECUS',
    muc_hang: 5,
    license_count: 0,
    license_codes: '',
    co_count_num: 0,
    ma_hq: '28NJ',
    ten_hq: 'CCHQHANAM',
  };

  it('dòng sync đủ cột (shape truy vấn mới) map vào ma_hq/ten_hq của bản ghi', () => {
    expect(mapImportedDeclaration(syncRow)).toMatchObject({
      ma_hq: '28NJ',
      ten_hq: 'CCHQHANAM',
      customs_office_code: '28NJ',
    });
  });

  it('dòng sync shape cũ (không có 2 cột) vẫn đồng bộ y hệt trước, office rỗng', () => {
    const { ma_hq: _a, ten_hq: _b, ...oldShape } = syncRow;
    const mapped = mapImportedDeclaration(oldShape);
    expect(mapped).not.toBeNull();
    expect(mapped).toMatchObject({ ma_hq: '', ten_hq: '' });
  });
});
