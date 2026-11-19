import { describe, expect, it } from 'vitest';

import {
  digitsSuffix,
  mergeDeclarationRows,
  suffixDigit,
} from '../../server-v4/src/modules/declarations/declarationsImportService.ts';

const BASE11 = '10865541563';

describe('declaration suffix helpers', () => {
  // Validates: Requirements 2.2
  it('extracts suffixes from digits and compares multi-digit suffixes numerically', () => {
    expect(suffixDigit('108-65541 5632')).toBe(2);
    expect(digitsSuffix('108-65541 5632')).toBe('2');
    expect(suffixDigit('1234567890')).toBe(0);
    expect(digitsSuffix('1234567890')).toBe('');
    expect(suffixDigit(BASE11)).toBe(0);
    expect(digitsSuffix(BASE11)).toBe('');
    expect(suffixDigit(`${BASE11}10`)).toBe(10);
    expect(digitsSuffix(`${BASE11}10`)).toBe('10');
  });

  // Validates: Requirements 2.2, 2.3
  it('promotes only a strictly greater suffix and preserves the highest version', () => {
    const current = suffixRecord('2');
    const promoted = mergeDeclarationRows(current, suffixRecord('10'));
    const equal = mergeDeclarationRows(promoted.row, suffixRecord('10'));
    const lower = mergeDeclarationRows(promoted.row, suffixRecord('2'));

    expect(promoted).toMatchObject({
      changed: true,
      changedFields: ['so_tk_full', 'so_tk_suffix', 'declaration_no_raw'],
      row: expect.objectContaining({
        so_tk_full: `${BASE11}10`,
        so_tk_suffix: '10',
        declaration_no_raw: `${BASE11}10`,
      }),
    });
    expect(equal).toMatchObject({ changed: false, changedFields: [] });
    expect(lower).toMatchObject({ changed: false, changedFields: [] });
    expect(lower.row).toMatchObject({
      so_tk_full: `${BASE11}10`,
      so_tk_suffix: '10',
      declaration_no_raw: `${BASE11}10`,
    });
  });

  // Validates: Requirements 2.3, 2.5
  it('promotes a reviewed record identity without changing review-locked business fields (P2)', () => {
    const existing = {
      ...suffixRecord('0'),
      agency: 'Original Agency',
      agency_text: 'Original Agency',
      dai_ly: 'Original Agency',
      licenseCodes: ['GP01', 'GP02'],
      licenses: 2,
      nhan_vien: 'Original Staff',
      reviewed: true,
      reviewed_at: '2026-05-31T10:00:00.000Z',
      staff_name_snapshot: 'Original Staff',
      team: 'Original Team',
      team_name_snapshot: 'Original Team',
    };
    const incoming = {
      ...suffixRecord('2'),
      agency: 'Incoming Agency',
      agency_text: 'Incoming Agency',
      dai_ly: 'Incoming Agency',
      licenseCodes: ['GP99'],
      licenses: 1,
      nhan_vien: 'Incoming Staff',
      staff_name_snapshot: 'Incoming Staff',
      team: 'Incoming Team',
      team_name_snapshot: 'Incoming Team',
    };

    const result = mergeDeclarationRows(existing, incoming);

    expect(result).toMatchObject({
      changed: true,
      changedFields: ['so_tk_full', 'so_tk_suffix', 'declaration_no_raw'],
      locked: true,
      row: expect.objectContaining({
        agency: 'Original Agency',
        agency_text: 'Original Agency',
        dai_ly: 'Original Agency',
        licenseCodes: ['GP01', 'GP02'],
        licenses: 2,
        nhan_vien: 'Original Staff',
        reviewed: true,
        reviewed_at: '2026-05-31T10:00:00.000Z',
        so_tk_full: `${BASE11}2`,
        so_tk_suffix: '2',
        staff_name_snapshot: 'Original Staff',
        team: 'Original Team',
        team_name_snapshot: 'Original Team',
      }),
    });
  });
});

function suffixRecord(suffix: string) {
  return {
    declaration_no_raw: `${BASE11}${suffix}`,
    so_tk: BASE11,
    so_tk_full: `${BASE11}${suffix}`,
    so_tk_suffix: suffix,
  };
}
