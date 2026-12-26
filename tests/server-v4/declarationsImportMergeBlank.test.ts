import { describe, expect, it } from 'vitest';
import {
  mapImportedDeclaration,
  mergeDeclarationRows,
} from '../../server-v4/src/modules/declarations/declarationsImportService.ts';

// QĐ-2 A: nguồn nhập sau thắng; giá trị rỗng/0 không ghi đè giá trị đang có (task 3.3).
const SO_TK = '105123456780';
const map = (input: Record<string, unknown>) =>
  mapImportedDeclaration({ so_tk: SO_TK, date: '2026-07-05', ...input }) as Record<string, unknown>;
const ecusExisting = () => map({ mst: '0101234567', cong_ty: 'Cty ECUS', loai_hinh: 'A11', muc_hang: 7 });

describe('mergeDeclarationRows keeps existing values against blank/zero incoming values', () => {
  it('does not overwrite MST, company, customs type or item count with blanks', () => {
    const result = mergeDeclarationRows(ecusExisting(), map({ mst: '', cong_ty: '', loai_hinh: '', num_items: 0 }));
    expect(result.row).toMatchObject({ mst: '0101234567', cong_ty: 'Cty ECUS', loai_hinh: 'A11', num_items: 7 });
    expect(result.changed).toBe(false);
  });

  it('keeps the export flag when the incoming row has no customs type (6.1: B11 → Excel thiếu cột Loại hình)', () => {
    const existing = map({ loai_hinh: 'B11', cong_ty: 'Cty ECUS' });
    expect(existing.is_export).toBe(true);
    const blank = mergeDeclarationRows(existing, map({ loai_hinh: '', nhan_vien: 'Lan' }));
    expect(blank.row).toMatchObject({ loai_hinh: 'B11', is_export: true, isExport: true, nhan_vien: 'Lan' });
    expect(blank.changedFields).not.toContain('is_export');
    const retyped = mergeDeclarationRows(existing, map({ loai_hinh: 'A11' }));
    expect(retyped.row).toMatchObject({ loai_hinh: 'A11', is_export: false });
  });

  it('lets non-empty incoming values win (later source wins)', () => {
    const result = mergeDeclarationRows(ecusExisting(), map({ cong_ty: 'Cty Excel', num_items: 3 }));
    expect(result.row).toMatchObject({ cong_ty: 'Cty Excel', num_items: 3, mst: '0101234567', loai_hinh: 'A11' });
    expect(result.changed).toBe(true);
  });

  it('updates the declaration date from the later source', () => {
    const result = mergeDeclarationRows(ecusExisting(), map({ date: '2026-07-06' }));
    expect(result.row.date).toBe('2026-07-06');
  });

  it('keeps review-locked records unchanged', () => {
    const existing = { ...ecusExisting(), reviewed: true };
    const result = mergeDeclarationRows(existing, map({ cong_ty: 'X' }));
    expect(result.locked).toBe(true);
    expect(result.row.cong_ty).toBe('Cty ECUS');
  });

  it('reviewed: fills only blank source fields, never overwrites existing values (Lan 2026-12-13, cng-p1w3)', () => {
    const existing = { ...map({ mst: '0101234567', cong_ty: 'Cty ECUS' }), reviewed: true };
    const incoming = map({
      mst: '0109999999',
      cong_ty: 'Cty khac',
      loai_hinh: 'B11',
      muc_hang: 4,
      ma_hq: '01B1',
      ten_hq: 'HQ CK Nội Bài',
      co_line_count: 2,
      co_codes: ['B05'],
    });
    const result = mergeDeclarationRows(existing, incoming);
    expect(result.locked).toBe(true);
    expect(result.changed).toBe(true);
    expect(result.filledReviewed).toBe(true);
    expect(result.row).toMatchObject({
      mst: '0101234567',
      cong_ty: 'Cty ECUS',
      loai_hinh: 'B11',
      is_export: true,
      num_items: 4,
      ma_hq: '01B1',
      ten_hq: 'HQ CK Nội Bài',
      has_co: true,
      co_line_count: 2,
      co_codes: ['B05'],
    });
    expect(result.changedFields).not.toContain('mst');
    expect(result.changedFields).not.toContain('cong_ty');
  });

  it('reviewed: never fills staff, team, agency or licences even when blank', () => {
    const existing = { ...map({ mst: '0101234567' }), reviewed: true };
    const result = mergeDeclarationRows(
      existing,
      map({ mst: '0101234567', nhan_vien: 'Lan', team: 'Tổ 1', agency: 'Dai ly A', license_codes: 'GP1' }),
    );
    expect(result.row).toMatchObject({ nhan_vien: '', team: '', agency: '', licenses: 0, licenseCodes: [] });
    expect(result.changed).toBe(false);
    expect(result.filledReviewed).toBeFalsy();
  });

  it('keeps C/O fields when the incoming row has no C/O data, but takes new C/O data', () => {
    const existing = map({ co_line_count: 3, co_codes: ['B05'] });
    expect(existing).toMatchObject({ has_co: true, co: 'Có', co_line_count: 3, co_codes: ['B05'] });

    const blank = mergeDeclarationRows(existing, map({ co_line_count: 0, has_co: false, co_codes: [] }));
    expect(blank.row).toMatchObject({ has_co: true, co: 'Có', co_line_count: 3, co_codes: ['B05'] });
    expect(blank.changed).toBe(false);

    const next = mergeDeclarationRows(existing, map({ co_line_count: 2, co_codes: ['B07'] }));
    expect(next.row).toMatchObject({ has_co: true, co_line_count: 2, co_codes: ['B07'] });
  });

  it('treats a missing stored field as equal to an empty incoming value (cng-uj0)', () => {
    // Reader PostgreSQL không trả `co`, `co_codes`; file không có cột C/O cho `co: ''`, `co_codes: []`.
    const { co: _co, co_codes: _coCodes, ...stored } = ecusExisting();
    const same = mergeDeclarationRows(stored, ecusExisting());
    expect(same.changedFields).toEqual([]);
    expect(same.changed).toBe(false);

    const missingCount = mergeDeclarationRows({ ...stored, has_co: undefined, co_line_count: undefined }, ecusExisting());
    expect(missingCount.changed).toBe(false);
  });

  it('keeps existing license codes when the incoming row has none', () => {
    const existing = map({ license_codes: 'GP1,GP2' });
    const result = mergeDeclarationRows(existing, map({ license_codes: [] }));
    expect(result.row).toMatchObject({ licenseCodes: ['GP1', 'GP2'], licenses: 2 });
    expect(result.changed).toBe(false);
  });
});

describe('mergeDeclarationRows — đại lý alias đồng bộ (N02)', () => {
  it('điền trống đồng bộ agency, dai_ly và agency_text (PG ưu tiên agency_text)', () => {
    const existing = map({ agency: '', agency_text: '', dai_ly: '' });
    const result = mergeDeclarationRows(existing, map({ agency: 'ABC' }));
    expect(result.row).toMatchObject({ agency: 'ABC', agency_text: 'ABC', dai_ly: 'ABC' });
    expect(result.changed).toBe(true);
  });

  it('nhập lại cùng giá trị không phát sinh thay đổi', () => {
    const existing = map({ agency: 'ABC' });
    const result = mergeDeclarationRows(existing, map({ agency: 'ABC' }));
    expect(result.changed).toBe(false);
  });

  it('coi dai_ly đang có là đại lý hiện hữu, không ghi đè từ nguồn', () => {
    const existing = { ...map({}), agency: '', agency_text: '', dai_ly: 'Giữ đại lý' };
    const result = mergeDeclarationRows(existing, map({ agency: 'Mới' }));
    expect(result.changed).toBe(false);
    expect(result.row).toMatchObject({ dai_ly: 'Giữ đại lý', agency_text: '', agency: '' });
  });
});
