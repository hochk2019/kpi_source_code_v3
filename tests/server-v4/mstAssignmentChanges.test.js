import { describe, expect, it } from 'vitest';

import {
  buildHistoryEvents,
  defaultStatus,
  makeRowKey,
  normalizePersonName,
  planChanges,
  resolveMembers,
  validateChanges,
} from '../../server-v4/src/modules/mst-assignments/mstAssignmentChanges.ts';

// v4-save-paths 8.3: luật ghi lô thay đổi gán MST dưới dạng hàm thuần (design C.1, C.4).
const row = (overrides = {}) => ({
  mst: '0101234567', company: 'Công ty A', person_import: 'Phương', person_export: 'Hạnh', team: 'Team 1',
  effective_from: '2026-01-01', effective_to: '', status: 'Đã gán nhân viên', ...overrides,
});
const stored = (id, overrides = {}) => ({ id, ...row(overrides) });
const caught = (run) => {
  try {
    run();
  } catch (error) {
    return { status: error.statusCode, code: error.code, message: error.message, details: error.details };
  }
  return null;
};

describe('normalizePersonName, makeRowKey, defaultStatus', () => {
  it('so tên không phân biệt dấu, hoa thường, khoảng trắng thừa', () => {
    expect(normalizePersonName('  Nguyễn   Văn Đạt ')).toBe('nguyen van dat');
    expect(normalizePersonName('PHƯƠNG')).toBe(normalizePersonName('phuong'));
    expect(normalizePersonName(null)).toBe('');
  });

  it('khóa dòng = MST + ngày bắt đầu + ngày kết thúc', () => {
    expect(makeRowKey(row())).toBe('0101234567__2026-01-01__');
    expect(makeRowKey(row({ effective_to: '2026-12-31' }))).toBe('0101234567__2026-01-01__2026-12-31');
  });

  it('trạng thái rỗng tự đặt theo số người phụ trách; trạng thái đã nhập giữ nguyên', () => {
    expect(defaultStatus(row({ status: '' }))).toBe('Đã gán nhân viên');
    expect(defaultStatus(row({ status: '', person_export: '' }))).toBe('Chưa gán nhân viên');
    expect(defaultStatus(row({ status: 'Tạm dừng' }))).toBe('Tạm dừng');
  });
});

describe('validateChanges', () => {
  it('ngày kết thúc trước ngày bắt đầu: 400, câu có MST, kèm vị trí dòng', () => {
    const bad = row({ effective_from: '2026-05-01', effective_to: '2026-04-30' });
    expect(caught(() => validateChanges([{ op: 'create', row: row() }, { op: 'create', row: bad }]))).toEqual({
      status: 400, code: 'invalid_request',
      message: 'Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu (MST 0101234567).',
      details: { index: 1, mst: '0101234567', effective_from: '2026-05-01', effective_to: '2026-04-30' },
    });
  });

  it('hai thay đổi cùng khóa đích: 409, ngày hiện dạng dd/mm/yyyy, rỗng là không giới hạn', () => {
    const result = caught(() => validateChanges([
      { op: 'create', row: row() },
      { op: 'update', key: row({ effective_from: '2025-01-01' }), expected: row({ effective_from: '2025-01-01' }), row: row({ person_import: 'Bảo' }) },
    ]));
    expect(result).toMatchObject({ status: 409, code: 'mst_row_conflict', message: 'MST 0101234567 với ngày áp dụng 01/01/2026–không giới hạn trùng với dòng khác.', details: { index: 1 } });
  });

  it('lô hợp lệ không ném lỗi; xóa và tạo lại cùng khóa trong một lô được phép', () => {
    expect(() => validateChanges([
      { op: 'delete', key: row(), expected: row() },
      { op: 'create', row: row({ person_import: 'Bảo' }) },
      { op: 'create', row: row({ mst: '0107654321' }) },
    ])).not.toThrow();
  });
});

describe('planChanges', () => {
  const current = () => [stored('a1'), stored('a2', { mst: '0107654321', company: 'Công ty B' })];

  it('tạo, sửa, xóa: trả đúng ba nhóm kèm mã dòng', () => {
    const plan = planChanges(current(), [
      { op: 'create', row: row({ mst: '0100000003' }) },
      { op: 'update', key: row(), expected: row(), row: row({ person_import: 'Bảo' }) },
      { op: 'delete', key: row({ mst: '0107654321' }), expected: row({ mst: '0107654321', company: 'Công ty B' }) },
    ]);
    expect(plan.inserts.map((entry) => entry.row.mst)).toEqual(['0100000003']);
    expect(plan.updates).toEqual([{ id: 'a1', before: row(), row: row({ person_import: 'Bảo' }) }]);
    expect(plan.deletes).toEqual([{ id: 'a2', before: row({ mst: '0107654321', company: 'Công ty B' }) }]);
  });

  it('tạo dòng đã có: 409 mst_row_conflict', () => {
    expect(caught(() => planChanges(current(), [{ op: 'create', row: row({ person_import: 'Khác' }) }]))).toMatchObject({
      status: 409, code: 'mst_row_conflict', details: { index: 0, mst: '0101234567' },
    });
  });

  it('sửa hoặc xóa dòng không còn: 404 kèm câu hướng dẫn tải lại', () => {
    const missing = row({ effective_from: '2024-01-01', effective_to: '2024-12-31' });
    expect(caught(() => planChanges(current(), [{ op: 'delete', key: missing, expected: missing }]))).toEqual({
      status: 404, code: 'mst_row_not_found',
      message: 'Không tìm thấy bản ghi gốc của MST 0101234567 (01/01/2024–31/12/2024). Hãy tải lại trang trước khi cập nhật.',
      details: { index: 0, mst: '0101234567', effective_from: '2024-01-01', effective_to: '2024-12-31' },
    });
  });

  it('người khác đã sửa trước (khác expected ở bất kỳ trường nào): 409 mst_row_stale', () => {
    const stale = { op: 'update', key: row(), expected: row({ person_export: 'Hương' }), row: row({ person_import: 'Bảo' }) };
    expect(caught(() => planChanges(current(), [stale]))).toMatchObject({
      status: 409, code: 'mst_row_stale', message: 'Dòng MST 0101234567 đã được người khác chỉnh sửa. Vui lòng tải lại trang và thử lại.',
    });
    const spaced = { op: 'update', key: row(), expected: row({ company: '  Công ty A ' }), row: row({ person_import: 'Bảo' }) };
    expect(() => planChanges(current(), [spaced])).not.toThrow();
  });

  it('đổi khóa sang khóa của dòng khác: 409; đổi sang khóa trống: được', () => {
    const both = [stored('a1'), stored('a2', { effective_from: '2027-01-01' })];
    const clash = { op: 'update', key: row(), expected: row(), row: row({ effective_from: '2027-01-01' }) };
    expect(caught(() => planChanges(both, [clash]))).toMatchObject({ status: 409, code: 'mst_row_conflict' });
    const free = { op: 'update', key: row(), expected: row(), row: row({ effective_to: '2026-12-31' }) };
    expect(planChanges(both, [free]).updates[0]).toMatchObject({ id: 'a1', row: { effective_to: '2026-12-31' } });
  });

  it('xóa rồi tạo lại cùng khóa trong một lô: xóa dòng cũ, chèn dòng mới', () => {
    const plan = planChanges(current(), [{ op: 'delete', key: row(), expected: row() }, { op: 'create', row: row({ person_import: 'Bảo' }) }]);
    expect(plan.deletes.map((entry) => entry.id)).toEqual(['a1']);
    expect(plan.inserts).toHaveLength(1);
  });
});

describe('planChanges — chồng ngày giai đoạn (mst-assignment-periods A3)', () => {
  // Dòng đang lưu của MST 0999000011: S1 = 2026-01-01..2026-06-30, S2 = 2026-07-01..'' (bảng test của A3).
  const periodRow = (overrides = {}) => ({
    mst: '0999000011', company: 'Công ty X', person_import: 'Hương', person_export: 'Minh', team: 'Tổ 1',
    effective_from: '2026-01-01', effective_to: '2026-06-30', status: 'Đã gán nhân viên', ...overrides,
  });
  const storedPeriod = (id, overrides = {}) => ({ id, ...periodRow(overrides) });
  const s1 = () => storedPeriod('s1');
  const s2 = () => storedPeriod('s2', { effective_from: '2026-07-01', effective_to: '' });
  const storedPair = () => [s1(), s2()];
  const updateOf = (storedRow, next) => ({ op: 'update', key: storedRow, expected: storedRow, row: next });

  it('tạo giai đoạn chồng với giai đoạn đang lưu: 409 mst_period_overlap, câu có MST và ngày hai đầu', () => {
    const result = caught(() => planChanges(storedPair(), [
      { op: 'create', row: periodRow({ effective_from: '2026-06-01', effective_to: '2026-06-15' }) },
    ]));
    expect(result).toMatchObject({ status: 409, code: 'mst_period_overlap' });
    expect(result.message).toContain('0999000011');
    expect(result.message).toContain('01/06/2026');
    expect(result.message).toContain('01/01/2026');
  });

  it('tạo giai đoạn trước mọi giai đoạn đang lưu: không chồng, kế hoạch có 1 insert', () => {
    const plan = planChanges(storedPair(), [
      { op: 'create', row: periodRow({ effective_from: '2025-01-01', effective_to: '2025-12-31' }) },
    ]);
    expect(plan.inserts).toHaveLength(1);
  });

  it('sửa ngày kết thúc của S1 chồng sang S2: 409 mst_period_overlap', () => {
    const result = caught(() => planChanges(storedPair(), [
      updateOf(s1(), periodRow({ effective_to: '2026-07-01' })),
    ]));
    expect(result).toMatchObject({ status: 409, code: 'mst_period_overlap' });
  });

  it('dời S2 sang 01/08 và tạo giai đoạn tháng 7 ở giữa: không chồng, 1 update + 1 insert', () => {
    const plan = planChanges(storedPair(), [
      updateOf(s2(), periodRow({ effective_from: '2026-08-01', effective_to: '' })),
      { op: 'create', row: periodRow({ effective_from: '2026-07-01', effective_to: '2026-07-31' }) },
    ]);
    expect(plan.updates).toHaveLength(1);
    expect(plan.inserts).toHaveLength(1);
  });

  it('chuyển giao bên trong S1 (kết thúc 31/03, tạo 01/04..30/06): không chồng, 1 update + 1 insert', () => {
    const plan = planChanges(storedPair(), [
      updateOf(s1(), periodRow({ effective_to: '2026-03-31' })),
      { op: 'create', row: periodRow({ effective_from: '2026-04-01', effective_to: '2026-06-30' }) },
    ]);
    expect(plan.updates).toHaveLength(1);
    expect(plan.inserts).toHaveLength(1);
  });

  it('xóa S2 rồi tạo lại cùng khoảng trong một lô: không chồng, 1 delete + 1 insert', () => {
    const plan = planChanges(storedPair(), [
      { op: 'delete', key: s2(), expected: s2() },
      { op: 'create', row: periodRow({ effective_from: '2026-07-01', effective_to: '' }) },
    ]);
    expect(plan.deletes).toHaveLength(1);
    expect(plan.inserts).toHaveLength(1);
  });

  it('dòng đang lưu đã chồng nhau sẵn: sửa chỉ người phụ trách (không đổi ngày) vẫn được, 1 update (R4.4)', () => {
    const overlapping = [s1(), storedPeriod('x', { effective_from: '2026-03-01', effective_to: '' })];
    const plan = planChanges(overlapping, [
      updateOf(s1(), periodRow({ person_import: 'Bảo' })),
    ]);
    expect(plan.updates).toHaveLength(1);
  });

  it('dòng đang lưu đã chồng nhau sẵn: sửa ngày của S1 mà vẫn chồng thì 409 mst_period_overlap', () => {
    const overlapping = [s1(), storedPeriod('x', { effective_from: '2026-03-01', effective_to: '' })];
    const result = caught(() => planChanges(overlapping, [
      updateOf(s1(), periodRow({ effective_to: '2026-12-31' })),
    ]));
    expect(result).toMatchObject({ status: 409, code: 'mst_period_overlap' });
  });
});

describe('resolveMembers', () => {
  const members = [
    { id: 'm-phuong', team_id: 't-1', team_name: 'Team 1', full_name: 'Phương' },
    { id: 'm-hanh', team_id: 't-1', team_name: 'Team 1', full_name: 'Hạnh' },
    { id: 'm-phuong-2', team_id: 't-2', team_name: 'Team 2', full_name: 'phuong' },
  ];

  it('khớp tên với nhân viên Tổ đội; người đứng trước theo thứ tự tổ thắng; tổ theo tên tổ đã nhập', () => {
    expect(resolveMembers(row({ person_import: 'PHUONG', person_export: ' hạnh ' }), members)).toEqual({
      import_member_id: 'm-phuong', export_member_id: 'm-hanh', team_id: 't-1',
    });
  });

  it('tên không có trong Tổ đội: khóa ngoại rỗng (tên đã nhập vẫn được lưu ở cột tên)', () => {
    expect(resolveMembers(row({ person_import: 'Người ngoài', person_export: '', team: 'Tổ lạ' }), members)).toEqual({
      import_member_id: null, export_member_id: null, team_id: null,
    });
  });
});

describe('buildHistoryEvents', () => {
  const NOW = '2026-11-24T03:10:00.000Z';
  const brief = (events) => events.map((event) => [event.eventType, event.payload.field, event.payload.from, event.payload.to, event.payload.rowKey]);

  it('dòng mới: create cho mỗi trường theo dõi có giá trị', () => {
    const events = buildHistoryEvents({ inserts: [{ row: row({ person_export: '' }) }], updates: [], deletes: [] }, 'admin', NOW);
    expect(brief(events)).toEqual([
      ['create', 'person_import', '', 'Phương', '0101234567__2026-01-01__'],
      ['create', 'effective_from', '', '2026-01-01', '0101234567__2026-01-01__'],
    ]);
    expect(events[0]).toMatchObject({ taxCode: '0101234567', actor: 'admin', occurredAt: NOW, payload: { mst: '0101234567' } });
  });

  it('sửa cùng khóa: update cho mỗi trường đổi; đổi tên công ty không ghi lịch sử', () => {
    const plan = { inserts: [], deletes: [], updates: [{ id: 'a1', before: row(), row: row({ person_import: 'Bảo', company: 'Tên mới' }) }] };
    const events = buildHistoryEvents(plan, 'admin', NOW);
    expect(brief(events)).toEqual([['update', 'person_import', 'Phương', 'Bảo', '0101234567__2026-01-01__']]);
    expect(events[0].assignmentId).toBe('a1');
  });

  it('sửa đổi khóa: delete theo khóa cũ rồi create theo khóa mới', () => {
    const plan = { inserts: [], deletes: [], updates: [{ id: 'a1', before: row(), row: row({ effective_to: '2026-12-31' }) }] };
    const events = buildHistoryEvents(plan, 'admin', NOW);
    expect(events.map((event) => event.eventType)).toEqual(['delete', 'delete', 'delete', 'create', 'create', 'create', 'create']);
    expect(events.filter((event) => event.eventType === 'delete').every((event) => event.payload.rowKey === '0101234567__2026-01-01__')).toBe(true);
    expect(events.filter((event) => event.eventType === 'create').every((event) => event.payload.rowKey === '0101234567__2026-01-01__2026-12-31')).toBe(true);
  });

  it('xóa: delete cho mỗi trường có giá trị', () => {
    const events = buildHistoryEvents({ inserts: [], updates: [], deletes: [{ id: 'a1', before: row() }] }, 'admin', NOW);
    expect(brief(events)).toEqual([
      ['delete', 'person_import', 'Phương', '', '0101234567__2026-01-01__'],
      ['delete', 'person_export', 'Hạnh', '', '0101234567__2026-01-01__'],
      ['delete', 'effective_from', '2026-01-01', '', '0101234567__2026-01-01__'],
    ]);
  });
});
