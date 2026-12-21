import { describe, expect, it } from 'vitest';
import { fixMixedUpperCase } from '../packages/domain/src/companyNameCase.js';

describe('fixMixedUpperCase — tên công ty ECUS lỗi chữ hoa trộn', () => {
  it.each([
    ['CôNG TY TNHH SơN SAMHWA VINA', 'CÔNG TY TNHH SƠN SAMHWA VINA'],
    ['CôNG TY Cổ PHầN DT&C VINA', 'CÔNG TY CỔ PHẦN DT&C VINA'],
    ['CHI NHáNH - CôNG TY TNHH Gỗ CôNG NGHIệP HOPE VIệT NAM', 'CHI NHÁNH - CÔNG TY TNHH GỖ CÔNG NGHIỆP HOPE VIỆT NAM'],
    ['CôNG TY TNHH SXTM CHUWON TECH', 'CÔNG TY TNHH SXTM CHUWON TECH'],
  ])('%s', (input, expected) => {
    expect(fixMixedUpperCase(input)).toBe(expected);
  });

  it.each([
    'Công ty TNHH Em-Tech Việt Nam',
    'CÔNG TY TNHH KITVINA',
    'Chi nhánh công ty TNHH RIECKERMANN Việt Nam tại thành phố Hồ Chí Minh',
    'Công ty ở Hà Nội',
    '',
  ])('giữ nguyên tên đúng: %s', (input) => {
    expect(fixMixedUpperCase(input)).toBe(input);
  });

  it('giữ khoảng trắng và ký tự lạ, nhận giá trị rỗng', () => {
    expect(fixMixedUpperCase('  CôNG  TY\tA ')).toBe('  CÔNG  TY\tA ');
    expect(fixMixedUpperCase(null)).toBe('');
    expect(fixMixedUpperCase(undefined)).toBe('');
  });
});
