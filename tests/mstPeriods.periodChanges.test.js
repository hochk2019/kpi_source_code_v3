import { describe, expect, it } from 'vitest';

import {
  dayBefore,
  buildHandoverChanges,
  buildEditChange,
  buildEndChange,
  buildDeleteChange,
} from '@/components/mst-periods/model/periodChanges.js';

// Dòng máy chủ trả về (đủ 8 trường theo phép chiếu MST_ROW_PROJECTION_SQL).
const storedRow = (overrides = {}) => ({
  mst: '0101234567',
  company: 'Công ty Playwright',
  person_import: 'Nguyễn Thị Hương',
  person_export: 'Trần Văn Minh',
  team: 'Tổ 1',
  effective_from: '2026-01-01',
  effective_to: '',
  status: 'Đã gán nhân viên',
  ...overrides,
});

const handoverInput = (overrides = {}) => ({
  mst: '0101234567',
  company: 'Công ty Playwright',
  from: '2026-07-01',
  person_import: 'Lê Thị Mai',
  person_export: 'Phạm Quốc Bảo',
  team: 'Tổ 2',
  ...overrides,
});

const WIRE_FIELDS = ['company', 'effective_from', 'effective_to', 'mst', 'person_export', 'person_import', 'status', 'team'];

describe('dayBefore', () => {
  it('lùi một ngày trong cùng tháng', () => {
    expect(dayBefore('2026-07-15')).toBe('2026-07-14');
  });

  it('qua ranh năm: 2026-01-01 → 2025-12-31', () => {
    expect(dayBefore('2026-01-01')).toBe('2025-12-31');
  });

  it('qua ranh tháng: 2026-03-01 → 2026-02-28', () => {
    expect(dayBefore('2026-03-01')).toBe('2026-02-28');
  });
});

describe('buildHandoverChanges', () => {
  it('H1: chưa có giai đoạn nào → chỉ tạo F..(trống), status rỗng', () => {
    const result = buildHandoverChanges([], handoverInput());

    expect(result).toEqual({
      ok: true,
      changes: [
        {
          op: 'create',
          row: {
            mst: '0101234567',
            company: 'Công ty Playwright',
            person_import: 'Lê Thị Mai',
            person_export: 'Phạm Quốc Bảo',
            team: 'Tổ 2',
            effective_from: '2026-07-01',
            effective_to: '',
            status: '',
          },
        },
      ],
    });
  });

  it('H1 với F rỗng (từ đầu): tạo giai đoạn (trống)..(trống)', () => {
    const result = buildHandoverChanges([], handoverInput({ from: '' }));

    expect(result.ok).toBe(true);
    expect(result.changes).toHaveLength(1);
    expect(result.changes[0]).toMatchObject({ op: 'create' });
    expect(result.changes[0].row).toMatchObject({ effective_from: '', effective_to: '', status: '' });
  });

  it('M01: MST mới từ 01/01 đến hết 31/01 gửi đúng ngày cuối, không để trống', () => {
    const result = buildHandoverChanges([], handoverInput({ from: '2026-01-01', to: '2026-01-31' }));

    expect(result.ok).toBe(true);
    expect(result.changes).toHaveLength(1);
    expect(result.changes[0].row).toMatchObject({
      effective_from: '2026-01-01',
      effective_to: '2026-01-31',
    });
  });

  it('M01: giai đoạn 01–31/01 không chồng giai đoạn bắt đầu 01/02', () => {
    const later = storedRow({ effective_from: '2026-02-01', effective_to: '' });
    const result = buildHandoverChanges([later], handoverInput({ from: '2026-01-01', to: '2026-01-31' }));

    expect(result.ok).toBe(true);
    expect(result.changes).toHaveLength(1);
    expect(result.changes[0]).toMatchObject({ op: 'create' });
    expect(result.changes[0].row.effective_to).toBe('2026-01-31');
  });

  it('M01: ngày cuối chồng giai đoạn đang lưu thì từ chối', () => {
    const stored = storedRow({ effective_from: '2026-01-15', effective_to: '2026-02-15' });
    const result = buildHandoverChanges([stored], handoverInput({ from: '2026-01-01', to: '2026-01-31' }));

    expect(result.ok).toBe(false);
    expect(result.reason).toBe('period_overlap');
  });

  it('H2: giai đoạn đang chạy bắt đầu trước F → đóng giai đoạn cũ ngày trước F rồi tạo giai đoạn mới', () => {
    const stored = storedRow();
    const result = buildHandoverChanges([stored], handoverInput());

    expect(result.ok).toBe(true);
    expect(result.changes).toEqual([
      {
        op: 'update',
        key: { mst: '0101234567', effective_from: '2026-01-01', effective_to: '' },
        expected: stored,
        row: { ...stored, effective_to: '2026-06-30', status: '' },
      },
      {
        op: 'create',
        row: {
          mst: '0101234567',
          company: 'Công ty Playwright',
          person_import: 'Lê Thị Mai',
          person_export: 'Phạm Quốc Bảo',
          team: 'Tổ 2',
          effective_from: '2026-07-01',
          effective_to: '',
          status: '',
        },
      },
    ]);
  });

  it('H2 chi tiết: update kèm key/expected đúng dòng máy chủ (đủ 8 trường, không thừa trường), status ghi là rỗng', () => {
    const stored = storedRow({ origin: 'import', id: 'server-id-1', declarations: { total: 3 } });
    const result = buildHandoverChanges([stored], handoverInput());

    expect(result.ok).toBe(true);
    const [update, create] = result.changes;
    expect(Object.keys(update.expected).sort()).toEqual(WIRE_FIELDS);
    expect(update.expected).toEqual({
      mst: '0101234567',
      company: 'Công ty Playwright',
      person_import: 'Nguyễn Thị Hương',
      person_export: 'Trần Văn Minh',
      team: 'Tổ 1',
      effective_from: '2026-01-01',
      effective_to: '',
      status: 'Đã gán nhân viên',
    });
    expect(Object.keys(update.key).sort()).toEqual(['effective_from', 'effective_to', 'mst']);
    expect(update.row.effective_to).toBe('2026-06-30');
    expect(update.row.status).toBe('');
    expect(create.row.status).toBe('');
    expect(Object.keys(update.row).sort()).toEqual(WIRE_FIELDS);
    expect(Object.keys(create.row).sort()).toEqual(WIRE_FIELDS);
  });

  it('H2 với giai đoạn đang chạy từ đầu (from rỗng): vẫn đóng và tạo mới', () => {
    const stored = storedRow({ effective_from: '', effective_to: '' });
    const result = buildHandoverChanges([stored], handoverInput());

    expect(result.ok).toBe(true);
    expect(result.changes.map((change) => change.op)).toEqual(['update', 'create']);
    expect(result.changes[0].key).toEqual({ mst: '0101234567', effective_from: '', effective_to: '' });
    expect(result.changes[0].row.effective_to).toBe('2026-06-30');
  });

  it('H3: giai đoạn cùng ngày bắt đầu F, chưa có người → cập nhật tại chỗ người và tổ', () => {
    const stored = storedRow({
      person_import: '',
      person_export: '',
      team: '',
      effective_from: '2026-07-01',
      status: 'Chưa gán nhân viên',
    });
    const result = buildHandoverChanges([stored], handoverInput());

    expect(result).toEqual({
      ok: true,
      changes: [
        {
          op: 'update',
          key: { mst: '0101234567', effective_from: '2026-07-01', effective_to: '' },
          expected: stored,
          row: {
            mst: '0101234567',
            company: 'Công ty Playwright',
            person_import: 'Lê Thị Mai',
            person_export: 'Phạm Quốc Bảo',
            team: 'Tổ 2',
            effective_from: '2026-07-01',
            effective_to: '',
            status: '',
          },
        },
      ],
    });
  });

  it('H3 với F rỗng: giai đoạn từ đầu chưa có người vẫn cập nhật tại chỗ', () => {
    const stored = storedRow({
      person_import: '',
      person_export: '',
      team: '',
      effective_from: '',
      effective_to: '',
      status: 'Chưa gán nhân viên',
    });
    const result = buildHandoverChanges([stored], handoverInput({ from: '' }));

    expect(result.ok).toBe(true);
    expect(result.changes).toHaveLength(1);
    expect(result.changes[0].op).toBe('update');
    expect(result.changes[0].key).toEqual({ mst: '0101234567', effective_from: '', effective_to: '' });
    expect(result.changes[0].row.person_import).toBe('Lê Thị Mai');
  });

  it('M02: gán MST chờ Từ đầu lưu tên doanh nghiệp đã sửa', () => {
    const stored = storedRow({
      company: 'Công ty cũ',
      person_import: '',
      person_export: '',
      team: '',
      effective_from: '',
      effective_to: '',
      status: 'Chưa gán nhân viên',
    });
    const result = buildHandoverChanges([stored], handoverInput({
      from: '',
      company: 'Công ty mới',
      person_import: 'An',
      person_export: '',
      team: 'Tổ 1',
    }));

    expect(result.ok).toBe(true);
    expect(result.changes).toHaveLength(1);
    expect(result.changes[0].row.company).toBe('Công ty mới');
    expect(result.changes[0].row.person_import).toBe('An');
  });

  it('M02: chỉ sửa nhân viên thì giữ tên doanh nghiệp đang lưu', () => {
    const stored = storedRow({
      company: 'Công ty Playwright',
      person_import: '',
      person_export: '',
      team: '',
      effective_from: '',
      effective_to: '',
      status: 'Chưa gán nhân viên',
    });
    const result = buildHandoverChanges([stored], handoverInput({
      from: '',
      company: 'Công ty Playwright',
      person_import: 'An',
      person_export: '',
      team: 'Tổ 1',
    }));

    expect(result.ok).toBe(true);
    expect(result.changes[0].row.company).toBe('Công ty Playwright');
    expect(result.changes[0].row.person_import).toBe('An');
  });

  it('H4: giai đoạn cùng ngày bắt đầu F đã có người → từ chối same_start', () => {
    const stored = storedRow({ effective_from: '2026-07-01' });
    const result = buildHandoverChanges([stored], handoverInput());

    expect(result).toEqual({
      ok: false,
      reason: 'same_start',
      message: 'Giai đoạn hiện tại cũng bắt đầu ngày 01/07/2026. Muốn đổi người của cả giai đoạn, dùng Sửa giai đoạn.',
    });
  });

  it('H5: có giai đoạn bắt đầu sau F → từ chối later_period_exists kèm ngày giai đoạn đó', () => {
    const stored = storedRow({ effective_from: '2026-09-01' });
    const result = buildHandoverChanges([stored], handoverInput());

    expect(result).toEqual({
      ok: false,
      reason: 'later_period_exists',
      message: 'Đã có giai đoạn bắt đầu ngày 01/09/2026, sau ngày chuyển giao. Sửa hoặc xóa giai đoạn đó trước.',
    });
  });

  it('H5: nhiều giai đoạn sau F → báo giai đoạn gần nhất sau F', () => {
    const later = storedRow({ mst: '0101234567', effective_from: '2026-12-01' });
    const nearest = storedRow({ effective_from: '2026-08-15', effective_to: '2026-11-30' });
    const result = buildHandoverChanges([later, nearest], handoverInput());

    expect(result.ok).toBe(false);
    expect(result.reason).toBe('later_period_exists');
    expect(result.message).toBe('Đã có giai đoạn bắt đầu ngày 15/08/2026, sau ngày chuyển giao. Sửa hoặc xóa giai đoạn đó trước.');
  });

  it('H6: chỉ có giai đoạn đã kết thúc trước F → chỉ tạo mới, không đụng giai đoạn cũ', () => {
    const stored = storedRow({ effective_from: '2026-01-01', effective_to: '2026-03-31' });
    const result = buildHandoverChanges([stored], handoverInput());

    expect(result.ok).toBe(true);
    expect(result.changes).toHaveLength(1);
    expect(result.changes[0]).toMatchObject({ op: 'create' });
    expect(result.changes[0].row).toMatchObject({ effective_from: '2026-07-01', effective_to: '', status: '' });
  });

  it('H7: F nằm trong giai đoạn đã kết thúc, không có giai đoạn sau → đóng giai đoạn đó rồi tạo mới', () => {
    const stored = storedRow({ effective_from: '2026-01-01', effective_to: '2026-12-31' });
    const result = buildHandoverChanges([stored], handoverInput());

    expect(result.ok).toBe(true);
    expect(result.changes.map((change) => change.op)).toEqual(['update', 'create']);
    expect(result.changes[0].key).toEqual({ mst: '0101234567', effective_from: '2026-01-01', effective_to: '2026-12-31' });
    expect(result.changes[0].expected).toEqual(stored);
    expect(result.changes[0].row.effective_to).toBe('2026-06-30');
    expect(result.changes[0].row.status).toBe('');
    expect(result.changes[1].row.effective_from).toBe('2026-07-01');
  });

  it('H7 biên: F bằng đúng ngày kết thúc giai đoạn cũ vẫn tính nằm trong', () => {
    const stored = storedRow({ effective_from: '2026-01-01', effective_to: '2026-07-01' });
    const result = buildHandoverChanges([stored], handoverInput());

    expect(result.ok).toBe(true);
    expect(result.changes.map((change) => change.op)).toEqual(['update', 'create']);
    expect(result.changes[0].row.effective_to).toBe('2026-06-30');
  });

  it('H8: đã có giai đoạn (không khớp H3) mà F rỗng → từ chối from_required', () => {
    const stored = storedRow();
    const result = buildHandoverChanges([stored], handoverInput({ from: '' }));

    expect(result).toEqual({
      ok: false,
      reason: 'from_required',
      message: 'Chọn ngày bắt đầu áp dụng.',
    });
  });

  it('H8 thắng cả khi có giai đoạn từ đầu đã có người (không ra same_start với ngày rỗng)', () => {
    const stored = storedRow({ effective_from: '', effective_to: '' });
    const result = buildHandoverChanges([stored], handoverInput({ from: '' }));

    expect(result).toEqual({
      ok: false,
      reason: 'from_required',
      message: 'Chọn ngày bắt đầu áp dụng.',
    });
  });

  it('H9: cả hai người phụ trách rỗng → từ chối no_person kể cả khi chưa có giai đoạn nào', () => {
    const result = buildHandoverChanges([], handoverInput({ person_import: '', person_export: '' }));

    expect(result).toEqual({
      ok: false,
      reason: 'no_person',
      message: 'Chọn ít nhất một người phụ trách.',
    });
  });

  it('H9 là kiểm tra đầu vào: thắng cả xung đột cấu trúc (later_period_exists)', () => {
    const later = storedRow({ effective_from: '2026-09-01' });
    const result = buildHandoverChanges([later], handoverInput({ person_import: '', person_export: '' }));

    expect(result).toEqual({
      ok: false,
      reason: 'no_person',
      message: 'Chọn ít nhất một người phụ trách.',
    });
  });

  it('chỉ cần một người phụ trách (xuất rỗng) vẫn tạo được', () => {
    const result = buildHandoverChanges([], handoverInput({ person_export: '' }));

    expect(result.ok).toBe(true);
    expect(result.changes[0].row.person_export).toBe('');
    expect(result.changes[0].row.person_import).toBe('Lê Thị Mai');
  });
});

describe('buildEditChange', () => {
  it('sửa hợp lệ: một update, key/expected theo dòng đang lưu, row là 8 trường sau sửa với status rỗng', () => {
    const stored = storedRow();
    const next = { ...stored, person_import: 'Lê Thị Mai', effective_to: '2026-12-31' };
    const result = buildEditChange(stored, next);

    expect(result).toEqual({
      ok: true,
      changes: [
        {
          op: 'update',
          key: { mst: '0101234567', effective_from: '2026-01-01', effective_to: '' },
          expected: stored,
          row: { ...next, status: '' },
        },
      ],
    });
  });

  it('đổi cả ngày bắt đầu: key vẫn theo ngày đang lưu', () => {
    const stored = storedRow();
    const next = { ...stored, effective_from: '2026-02-01', effective_to: '2026-12-31' };
    const result = buildEditChange(stored, next);

    expect(result.ok).toBe(true);
    expect(result.changes[0].key).toEqual({ mst: '0101234567', effective_from: '2026-01-01', effective_to: '' });
    expect(result.changes[0].row.effective_from).toBe('2026-02-01');
  });

  it('ngày kết thúc trước ngày bắt đầu → từ chối', () => {
    const stored = storedRow();
    const next = { ...stored, effective_from: '2026-01-01', effective_to: '2025-12-31' };
    const result = buildEditChange(stored, next);

    expect(result).toEqual({
      ok: false,
      reason: 'end_before_start',
      message: 'Ngày kết thúc phải từ ngày bắt đầu trở đi.',
    });
  });

  it('ngày kết thúc bằng ngày bắt đầu vẫn hợp lệ', () => {
    const stored = storedRow();
    const next = { ...stored, effective_from: '2026-01-01', effective_to: '2026-01-01' };
    const result = buildEditChange(stored, next);

    expect(result.ok).toBe(true);
  });

  it('trường thừa (origin, declarations) không được gửi trong row', () => {
    const stored = storedRow();
    const next = { ...stored, effective_to: '2026-12-31', origin: 'manual', declarations: { total: 2 } };
    const result = buildEditChange(stored, next);

    expect(result.ok).toBe(true);
    expect(Object.keys(result.changes[0].row).sort()).toEqual(WIRE_FIELDS);
  });
});

describe('buildEndChange', () => {
  it('kết thúc hợp lệ: một update chỉ đổi effective_to, status rỗng', () => {
    const stored = storedRow();
    const result = buildEndChange(stored, '2026-06-30');

    expect(result).toEqual({
      ok: true,
      changes: [
        {
          op: 'update',
          key: { mst: '0101234567', effective_from: '2026-01-01', effective_to: '' },
          expected: stored,
          row: { ...stored, effective_to: '2026-06-30', status: '' },
        },
      ],
    });
  });

  it('ngày kết thúc để trống → từ chối vì không có ngày kết thúc', () => {
    const stored = storedRow({ effective_from: '2026-01-01' });
    const result = buildEndChange(stored, '');

    expect(result).toEqual({
      ok: false,
      reason: 'end_required',
      message: 'Chọn ngày kết thúc.',
    });
  });

  it('ngày kết thúc trước ngày bắt đầu → từ chối', () => {
    const stored = storedRow({ effective_from: '2026-01-01' });
    const result = buildEndChange(stored, '2025-12-31');

    expect(result).toEqual({
      ok: false,
      reason: 'end_before_start',
      message: 'Ngày kết thúc phải từ ngày bắt đầu trở đi.',
    });
  });

  it('ngày kết thúc bằng ngày bắt đầu vẫn hợp lệ', () => {
    const stored = storedRow({ effective_from: '2026-01-01' });
    const result = buildEndChange(stored, '2026-01-01');

    expect(result.ok).toBe(true);
  });
});

describe('buildDeleteChange', () => {
  it('một delete kèm key/expected đúng dòng đang lưu', () => {
    const stored = storedRow({ effective_to: '2026-06-30', origin: 'import' });
    const result = buildDeleteChange(stored);

    expect(result).toEqual({
      ok: true,
      changes: [
        {
          op: 'delete',
          key: { mst: '0101234567', effective_from: '2026-01-01', effective_to: '2026-06-30' },
          expected: {
            mst: '0101234567',
            company: 'Công ty Playwright',
            person_import: 'Nguyễn Thị Hương',
            person_export: 'Trần Văn Minh',
            team: 'Tổ 1',
            effective_from: '2026-01-01',
            effective_to: '2026-06-30',
            status: 'Đã gán nhân viên',
          },
        },
      ],
    });
  });
});
