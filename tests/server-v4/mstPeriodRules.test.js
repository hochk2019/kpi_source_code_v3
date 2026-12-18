import { describe, expect, it } from 'vitest';

import {
  containsDate,
  dayAfter,
  dayBefore,
  findOverlappingPairs,
  isRegistrableTaxCode,
  periodsOverlap,
  resolveAssignee,
  summarizeTaxCode,
} from '../../server-v4/src/modules/mst-assignments/mstPeriodRules.ts';

// mst-assignment-periods A1: luật giai đoạn gán MST dạng hàm thuần, không DB, không đồng hồ
// (design mục 3; bảng 3.1 cho resolveAssignee, bảng 3.2 cho summarizeTaxCode).
const period = (overrides = {}) => ({
  mst: '0101234567',
  effective_from: '',
  effective_to: '',
  person_import: '',
  person_export: '',
  team: '',
  ...overrides,
});

// Bối cảnh chung của bảng 3.1: P1, P2, P3 và danh sách nhân viên Tổ đội.
const P1 = period({
  effective_from: '2026-01-01', effective_to: '2026-06-30',
  person_import: 'Nguyễn Thị Hương', person_export: 'Trần Văn Minh', team: 'Tổ 1',
});
const P2 = period({
  effective_from: '2026-07-15', effective_to: '',
  person_import: 'Lê Thị Mai', person_export: '', team: 'Tổ 2',
});
const P3 = period({
  effective_from: '2026-05-01', effective_to: '',
  person_import: 'Phạm Quốc Bảo', person_export: '', team: 'Tổ 2',
});
const roster = [
  { full_name: 'Nguyễn Thị Hương', team_name: 'Tổ 1' },
  { full_name: 'Trần Văn Minh', team_name: 'Tổ 3' },
  { full_name: 'Lê Thị Mai', team_name: 'Tổ 2' },
];

describe('resolveAssignee (bảng 3.1)', () => {
  const run = (periods, declaredAt, isExport, members = roster) =>
    resolveAssignee(periods, members, { declaredAt, isExport });

  it('dòng 1: ngày đầu giai đoạn P1, tờ khai nhập → người nhập của P1', () => {
    expect(run([P1, P2], '2026-01-01', false)).toEqual({ staff: 'Nguyễn Thị Hương', team: 'Tổ 1', reason: 'ok' });
  });

  it('dòng 2: ngày cuối giai đoạn P1 vẫn thuộc P1 (biên trên khép kín)', () => {
    expect(run([P1, P2], '2026-06-30', false)).toEqual({ staff: 'Nguyễn Thị Hương', team: 'Tổ 1', reason: 'ok' });
  });

  it('dòng 3: tờ khai xuất → người xuất, tổ lấy theo danh sách Tổ đội chứ không theo giai đoạn', () => {
    expect(run([P1, P2], '2026-03-10', true)).toEqual({ staff: 'Trần Văn Minh', team: 'Tổ 3', reason: 'ok' });
  });

  it('dòng 4: ngày rơi vào khe hở giữa P1 và P2 → no_period', () => {
    expect(run([P1, P2], '2026-07-01', false)).toEqual({ staff: '', team: '', reason: 'no_period' });
  });

  it('dòng 5: ngày trước cả giai đoạn đầu tiên → no_period', () => {
    expect(run([P1, P2], '2025-12-31', false)).toEqual({ staff: '', team: '', reason: 'no_period' });
  });

  it('dòng 6: ngày đầu giai đoạn P2 → người nhập của P2', () => {
    expect(run([P1, P2], '2026-07-15', false)).toEqual({ staff: 'Lê Thị Mai', team: 'Tổ 2', reason: 'ok' });
  });

  it('dòng 7: giai đoạn không ngày kết thúc vẫn khớp ngày rất xa trong tương lai', () => {
    expect(run([P1, P2], '2031-01-01', false)).toEqual({ staff: 'Lê Thị Mai', team: 'Tổ 2', reason: 'ok' });
  });

  it('dòng 8: giai đoạn khớp nhưng người xuất đang trống → no_person', () => {
    expect(run([P1, P2], '2026-08-01', true)).toEqual({ staff: '', team: '', reason: 'no_person' });
  });

  it('dòng 9: ngày khai trống → no_date', () => {
    expect(run([P1, P2], '', false)).toEqual({ staff: '', team: '', reason: 'no_date' });
  });

  it('dòng 10: ngày khai dạng ISO đầy đủ chỉ lấy 10 ký tự đầu', () => {
    expect(run([P1, P2], '2026-03-10T08:00:00.000Z', false)).toEqual({ staff: 'Nguyễn Thị Hương', team: 'Tổ 1', reason: 'ok' });
  });

  it('dòng 11: MST chưa có giai đoạn nào → unknown_mst', () => {
    expect(run([], '2026-03-10', false)).toEqual({ staff: '', team: '', reason: 'unknown_mst' });
  });

  it('dòng 12: giai đoạn không biên khớp mọi ngày; người không có trong danh sách thì tổ lấy theo giai đoạn', () => {
    const mo = period({ person_import: 'Đỗ Thị Lan', person_export: 'Vũ Đức Thắng', team: 'Tổ 3' });
    expect(run([mo], '2019-05-05', true)).toEqual({ staff: 'Vũ Đức Thắng', team: 'Tổ 3', reason: 'ok' });
  });

  it('dòng 13: hai giai đoạn cùng chứa ngày thì giai đoạn bắt đầu muộn hơn thắng', () => {
    expect(run([P1, P3], '2026-06-01', false)).toEqual({ staff: 'Phạm Quốc Bảo', team: 'Tổ 2', reason: 'ok' });
  });

  it('dòng 14: so tên với danh sách không phân biệt dấu và hoa thường; tên trả về theo đúng giai đoạn', () => {
    const members = [{ full_name: 'nguyen thi huong', team_name: 'Tổ 9' }];
    expect(run([P1], '2026-02-02', false, members)).toEqual({ staff: 'Nguyễn Thị Hương', team: 'Tổ 9', reason: 'ok' });
  });
});

describe('summarizeTaxCode (bảng 3.2, today = 2026-11-28)', () => {
  const TODAY = '2026-11-28';

  it('dòng 1: P1 và P3 chồng lấn → conflict, current và latest là P3', () => {
    const result = summarizeTaxCode([P1, P3], TODAY);
    expect(result.state).toBe('conflict');
    expect(result.missing).toBeNull();
    expect(result.current).toEqual(P3);
    expect(result.latest).toEqual(P3);
  });

  it('dòng 2: một giai đoạn không biên, chưa có ai phụ trách → pending, current là chính giai đoạn đó', () => {
    const mo = period({});
    const result = summarizeTaxCode([mo], TODAY);
    expect(result.state).toBe('pending');
    expect(result.missing).toBeNull();
    expect(result.current).toEqual(mo);
    expect(result.latest).toEqual(mo);
  });

  it('dòng 3: không có giai đoạn nào → pending, current và latest đều null', () => {
    const result = summarizeTaxCode([], TODAY);
    expect(result.state).toBe('pending');
    expect(result.missing).toBeNull();
    expect(result.current).toBeNull();
    expect(result.latest).toBeNull();
  });

  it('dòng 4: chỉ có P1 đã kết thúc trước hôm nay → expired, current null, latest là P1', () => {
    const result = summarizeTaxCode([P1], TODAY);
    expect(result.state).toBe('expired');
    expect(result.missing).toBeNull();
    expect(result.current).toBeNull();
    expect(result.latest).toEqual(P1);
  });

  it('dòng 5: giai đoạn hiện tại P2 thiếu người xuất → partial, missing = export', () => {
    const result = summarizeTaxCode([P1, P2], TODAY);
    expect(result.state).toBe('partial');
    expect(result.missing).toBe('export');
    expect(result.current).toEqual(P2);
    expect(result.latest).toEqual(P2);
  });

  it('dòng 6: giai đoạn đang chạy đủ cả hai người → assigned', () => {
    const mo = period({ effective_from: '2026-01-01', effective_to: '', person_import: 'Nguyễn Thị Hương', person_export: 'Trần Văn Minh', team: 'Tổ 1' });
    const result = summarizeTaxCode([mo], TODAY);
    expect(result.state).toBe('assigned');
    expect(result.missing).toBeNull();
    expect(result.current).toEqual(mo);
    expect(result.latest).toEqual(mo);
  });

  it('dòng 7: giai đoạn duy nhất bắt đầu trong tương lai → expired, current null, latest là giai đoạn đó', () => {
    const tuongLai = period({ effective_from: '2026-12-01', effective_to: '', person_import: 'Lê Thị Mai', person_export: 'Trần Văn Minh', team: 'Tổ 2' });
    const result = summarizeTaxCode([tuongLai], TODAY);
    expect(result.state).toBe('expired');
    expect(result.missing).toBeNull();
    expect(result.current).toBeNull();
    expect(result.latest).toEqual(tuongLai);
  });
});

describe('dayBefore, dayAfter', () => {
  it('dayBefore qua ranh giới tháng và năm', () => {
    expect(dayBefore('2026-03-01')).toBe('2026-02-28');
    expect(dayBefore('2026-01-01')).toBe('2025-12-31');
  });

  it('dayAfter qua năm nhuận', () => {
    expect(dayAfter('2024-02-28')).toBe('2024-02-29');
  });
});

describe('containsDate', () => {
  it('biên dưới và biên trên đều khép kín', () => {
    expect(containsDate(P1, '2026-01-01')).toBe(true);
    expect(containsDate(P1, '2026-06-30')).toBe(true);
  });

  it('ngoài hai phía của giai đoạn đều không chứa', () => {
    expect(containsDate(P1, '2025-12-31')).toBe(false);
    expect(containsDate(P1, '2026-07-01')).toBe(false);
  });

  it('giai đoạn không biên chứa ngày rất cũ và rất xa tương lai', () => {
    const mo = period({});
    expect(containsDate(mo, '1990-01-01')).toBe(true);
    expect(containsDate(mo, '2099-12-31')).toBe(true);
  });
});

describe('periodsOverlap', () => {
  const A = period({ effective_from: '2026-01-01', effective_to: '2026-06-30' });

  it('chạm nhau đúng một ngày biên vẫn tính là chồng lấn', () => {
    const B = period({ effective_from: '2026-06-30', effective_to: '' });
    expect(periodsOverlap(A, B)).toBe(true);
  });

  it('giai đoạn bắt đầu sau ngày kết thúc thì không chồng lấn', () => {
    const B = period({ effective_from: '2026-07-01', effective_to: '' });
    expect(periodsOverlap(A, B)).toBe(false);
  });

  it('giai đoạn không biên chồng lấn với bất kỳ giai đoạn nào, cả hai chiều tham số', () => {
    const mo = period({});
    expect(periodsOverlap(mo, A)).toBe(true);
    expect(periodsOverlap(A, mo)).toBe(true);
  });
});

describe('findOverlappingPairs', () => {
  it('không cặp nào chồng lấn → mảng rỗng', () => {
    expect(findOverlappingPairs([P1, P2])).toEqual([]);
  });

  it('ba giai đoạn với đúng một cặp chồng lấn → trả đúng cặp đó', () => {
    const a = period({ effective_from: '2026-01-01', effective_to: '2026-03-31' });
    const b = period({ effective_from: '2026-06-01', effective_to: '2026-06-30' });
    const c = period({ effective_from: '2026-03-15', effective_to: '2026-05-15' });
    expect(findOverlappingPairs([a, b, c])).toEqual([[a, c]]);
  });
});

describe('isRegistrableTaxCode', () => {
  it('MST 10, 12 hoặc 13 chữ số hợp lệ, trừ mã dùng thử của T4', () => {
    expect(isRegistrableTaxCode('0101234567')).toBe(true);
    expect(isRegistrableTaxCode('017188000897')).toBe(true);
    expect(isRegistrableTaxCode('0105817335001')).toBe(true);
    expect(isRegistrableTaxCode('9999999999998')).toBe(false);
  });

  it('độ dài khác 10/13 hoặc rỗng đều không hợp lệ', () => {
    expect(isRegistrableTaxCode('123')).toBe(false);
    expect(isRegistrableTaxCode('')).toBe(false);
    expect(isRegistrableTaxCode('01012345678')).toBe(false);
  });
});
