import { describe, expect, it } from 'vitest';
import { formatMstList, parseMstList } from '@/components/importWorkspace/settings/mstListCodec';

describe('parseMstList', () => {
  it('tách theo dấu phẩy, chấm phẩy, khoảng trắng và xuống dòng', () => {
    const r = parseMstList('0100109106, 0101234567\n0102345678;0103456789\t0104567890');
    expect(r.values).toEqual(['0100109106', '0101234567', '0102345678', '0103456789', '0104567890']);
    expect(r.invalid).toEqual([]);
  });

  it('chấp nhận MST 12 số của hộ kinh doanh hoặc cá nhân', () => {
    const r = parseMstList('017188000897');
    expect(r.values).toEqual(['017188000897']);
    expect(r.invalid).toEqual([]);
  });

  it('chấp nhận MST 13 số và bỏ ký tự "-"', () => {
    const r = parseMstList('0100109106-001 0100109106');
    expect(r.values).toEqual(['0100109106001', '0100109106']);
  });

  it('giá trị sai vào invalid, bỏ trùng, giữ thứ tự', () => {
    const r = parseMstList('abc 12345 0100109106 abc 0100109106 12345678901');
    expect(r.values).toEqual(['0100109106']);
    expect(r.invalid).toEqual(['abc', '12345', '12345678901']);
  });

  it.each([
    ['9999999999998', ['9999999999998'], []],
    ['0105817335-001 0105817335001', ['0105817335001'], []],
    ['700798384', [], ['700798384']],
    ['0105.817.335', ['0105817335'], []],
    ['abc 12345', [], ['abc', '12345']],
  ])('phân loại bằng classifyMst: %j', (text, values, invalid) => {
    expect(parseMstList(text)).toEqual({ values, invalid });
  });

  it('chuỗi rỗng hoặc chỉ dấu phân cách', () => {
    expect(parseMstList('')).toEqual({ values: [], invalid: [] });
    expect(parseMstList(' ,\n; - ')).toEqual({ values: [], invalid: [] });
  });
});

describe('formatMstList', () => {
  it('nối bằng xuống dòng và round-trip với parseMstList', () => {
    const values = ['0100109106', '0100109106001'];
    expect(formatMstList(values)).toBe('0100109106\n0100109106001');
    expect(parseMstList(formatMstList(values)).values).toEqual(values);
  });
});
