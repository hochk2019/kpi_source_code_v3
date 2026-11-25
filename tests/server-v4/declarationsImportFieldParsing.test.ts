import { describe, expect, it } from 'vitest';
import {
  checkImportDeclarationNumber,
  describeDateSerialConversion,
  formatInvalidSoTkMessage,
  formatSoTkNormalizedMessage,
  toImportIsoDate,
} from '../../server-v4/src/modules/declarations/declarationsImportFieldParsing.ts';
import { EXCEL_SERIAL_DATE_CASES } from '../helpers/excelSerialDateCases.js';

describe('toImportIsoDate', () => {
  it.each([
    ['05/07/2026', undefined, '2026-07-05'],
    ['2026-07-05', undefined, '2026-07-05'],
    ['05/07/2026 08:30', undefined, '2026-07-05'],
    ['7/15/26', { preferMonthFirst: true }, '2026-07-15'],
    ['29/02/2028', undefined, '2028-02-29'],
    ['31/02/2026', undefined, ''],
    ['2026-13-05', undefined, ''],
    ['45843', undefined, ''],
    ['Jul 5 2026', undefined, '2026-07-05'],
    ['', undefined, ''],
  ])('%s → %s', (input, options, expected) => {
    expect(toImportIsoDate(input, options)).toBe(expected);
  });

  it('rejects serial numbers, null and keeps the UTC day of a Date', () => {
    expect(toImportIsoDate(45843)).toBe('');
    expect(toImportIsoDate(null)).toBe('');
    expect(toImportIsoDate(new Date(Date.UTC(2026, 6, 5)))).toBe('2026-07-05');
  });
});

describe('toImportIsoDate with acceptExcelSerial (Nguồn Excel, cng-q2t)', () => {
  it.each(EXCEL_SERIAL_DATE_CASES)('%s → %s', (input, expected) => {
    expect(toImportIsoDate(input, { acceptExcelSerial: true })).toBe(expected);
  });

  it('still parses text dates and keeps serials rejected without the option (ECUS)', () => {
    expect(toImportIsoDate('05/07/2026', { acceptExcelSerial: true })).toBe('2026-07-05');
    expect(toImportIsoDate(46208)).toBe('');
    expect(toImportIsoDate('46208')).toBe('');
  });
});

describe('describeDateSerialConversion', () => {
  it('formats the warning with the raw value and dd/mm/yyyy', () => {
    expect(describeDateSerialConversion('46208', '2026-07-05')).toBe('Ô ngày dạng số 46208 đã được hiểu là 05/07/2026.');
    expect(describeDateSerialConversion(46208.5, '2026-07-05')).toBe('Ô ngày dạng số 46208.5 đã được hiểu là 05/07/2026.');
  });

  it('returns null for text dates, out-of-range serials and mismatched dates', () => {
    expect(describeDateSerialConversion('05/07/2026', '2026-07-05')).toBeNull();
    expect(describeDateSerialConversion('73051', '')).toBeNull();
    expect(describeDateSerialConversion('46208', '2026-07-06')).toBeNull();
  });
});

describe('checkImportDeclarationNumber', () => {
  it.each([
    ['105123456780', { ok: true, value: '105123456780', normalized: false }],
    ['10512345678', { ok: true, value: '10512345678', normalized: false }],
    [' 105123456780 ', { ok: true, value: '105123456780', normalized: false }],
    [105123456780, { ok: true, value: '105123456780', normalized: false }],
    ['105 123 456 780', { ok: true, value: '105123456780', normalized: true }],
    ['105.123.456.780', { ok: true, value: '105123456780', normalized: true }],
    ['105-123456-780', { ok: true, value: '105123456780', normalized: true }],
    ['1.05123E+11', { ok: false }],
    ['3051234567', { ok: false }],
    ['1051234567801', { ok: false }],
    ['TK105123456780', { ok: false }],
    ['', { ok: false }],
    [null, { ok: false }],
  ])('%s', (input, expected) => {
    expect(checkImportDeclarationNumber(input)).toEqual(expected);
  });
});

describe('so_tk messages', () => {
  it('formats invalid and normalized messages with the raw value', () => {
    expect(formatInvalidSoTkMessage('1.05123E+11')).toBe(
      'Số tờ khai "1.05123E+11" không hợp lệ (cần 11 hoặc 12 chữ số, không có chữ hoặc dạng số mũ).',
    );
    expect(formatSoTkNormalizedMessage('105 123 456 780', '105123456780')).toBe(
      'Số tờ khai "105 123 456 780" đã được chuyển thành 105123456780.',
    );
  });

  it('clips raw values longer than 40 characters', () => {
    const message = formatInvalidSoTkMessage('x'.repeat(50));
    expect(message).toContain(`${'x'.repeat(40)}…`);
    expect(message).not.toContain('x'.repeat(41));
  });
});
