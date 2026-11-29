import { describe, expect, it, vi } from 'vitest';

import { MstAssignmentsRepository } from '../../server-v4/src/modules/mst-assignments/MstAssignmentsRepository.ts';
import { MstAssignmentsService } from '../../server-v4/src/modules/mst-assignments/mstAssignmentsService.ts';

// v4-save-paths 8.11: quyền và luồng ghi gán MST ở tầng service (store và bộ đọc giả).
const row = (overrides = {}) => ({
  mst: '0101234567', company: 'Công ty A', person_import: 'Phương', person_export: 'Hạnh', team: 'Team 1',
  effective_from: '2026-01-01', effective_to: '', status: 'Đã gán nhân viên', ...overrides,
});
const actor = (username, permissions = {}) => ({ username, role: 'staff', name: username, permissions, memberId: null, memberName: null, teamId: null, teamName: null });
const LEAD = actor('lead', { mstEdit: true });
const ADMIN = actor('admin', { accountManage: true });
const STAFF = actor('staff', {});
const HISTORY = [
  { id: 'mst-evt-2', mst: '0107654321', field: 'person_import', from: '', to: 'Bảo', actor: 'admin', timestamp: '2026-11-24T03:11:00.000Z', rowKey: '0107654321____', type: 'create' },
  { id: 'mst-evt-1', mst: '0101234567', field: 'person_import', from: 'A', to: 'B', actor: 'admin', timestamp: '2026-11-24T03:10:00.000Z', rowKey: '0101234567__2026-01-01__', type: 'update' },
];

function createService({ withHistory = true } = {}) {
  const store = {
    applyChanges: vi.fn(async () => ({ created: 1, updated: 0, deleted: 0, historyCount: 3, rows: [row()] })),
    syncCompanyNames: vi.fn(async () => ({ updated: 2, rows: [row({ company: 'Tên mới' })] })),
  };
  const reader = { readMstAssignmentRows: vi.fn(async () => []), ...(withHistory ? { readHistoryEntries: vi.fn(async () => HISTORY) } : {}) };
  const repository = { listAssignments: vi.fn(async () => []), resolveAssignment: vi.fn(async () => null) };
  return { store, reader, service: new MstAssignmentsService(repository, store, reader) };
}
const failure = async (promise) => promise.then(() => null, (error) => ({ status: error.statusCode, code: error.code, message: error.message }));

describe('MstAssignmentsService.applyChanges', () => {
  const body = { changes: [{ op: 'create', row: row({ mst: '0101-234 567', status: '' }) }] };

  it('chưa đăng nhập: 401; thiếu quyền: 403; store không bị gọi', async () => {
    const { service, store } = createService();
    expect(await failure(service.applyChanges(null, body))).toEqual({ status: 401, code: 'auth_required', message: 'Bạn cần đăng nhập để thao tác gán MST.' });
    expect(await failure(service.applyChanges(STAFF, body))).toEqual({ status: 403, code: 'forbidden', message: 'Bạn không có quyền cập nhật gán MST.' });
    expect(store.applyChanges).not.toHaveBeenCalled();
  });

  it('người có quyền gán MST hoặc quản lý tài khoản: ghi với tên người thao tác, dữ liệu đã chuẩn hóa', async () => {
    const { service, store } = createService();
    const result = await service.applyChanges(LEAD, body);

    expect(result).toEqual({ created: 1, updated: 0, deleted: 0, historyCount: 3, rows: [row()] });
    const input = store.applyChanges.mock.calls[0][0];
    expect(input.actor).toBe('lead');
    expect(input.changes).toEqual([{ op: 'create', row: row({ status: '' }) }]);
    expect(new Date(input.now).toISOString()).toBe(input.now);

    await service.applyChanges(ADMIN, body);
    expect(store.applyChanges.mock.calls[1][0].actor).toBe('admin');
  });

  it('dữ liệu sai khung: 400 kèm câu tiếng Việt; ngày kết thúc trước ngày bắt đầu: 400', async () => {
    const { service, store } = createService();
    expect(await failure(service.applyChanges(LEAD, { changes: [] }))).toEqual({ status: 400, code: 'invalid_request', message: 'Không có thay đổi để lưu.' });
    expect(await failure(service.applyChanges(LEAD, { changes: [{ op: 'create', row: row({ mst: 'abc' }) }] }))).toMatchObject({ status: 400, message: 'MST không hợp lệ.' });
    expect(await failure(service.applyChanges(LEAD, {}))).toMatchObject({ status: 400, code: 'invalid_request' });
    const reversed = { changes: [{ op: 'create', row: row({ effective_from: '2026-05-01', effective_to: '2026-04-30' }) }] };
    expect(await failure(service.applyChanges(LEAD, reversed))).toMatchObject({ status: 400, message: 'Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu (MST 0101234567).' });
    expect(store.applyChanges).not.toHaveBeenCalled();
  });
});

describe('MstAssignmentsService.syncCompanyNames', () => {
  it('kiểm quyền như ghi gán MST; gọi store với tên người thao tác', async () => {
    const { service, store } = createService();
    const body = { items: [{ mst: '0101-234567', company: ' Tên mới ' }] };
    expect(await failure(service.syncCompanyNames(STAFF, body))).toMatchObject({ status: 403 });
    expect(await failure(service.syncCompanyNames(LEAD, { items: [] }))).toMatchObject({ status: 400, code: 'invalid_request' });

    expect(await service.syncCompanyNames(LEAD, body)).toEqual({ updated: 2, rows: [row({ company: 'Tên mới' })] });
    expect(store.syncCompanyNames).toHaveBeenCalledWith({ items: [{ mst: '0101234567', company: 'Tên mới' }], actor: 'lead' });
  });
});

describe('MstAssignmentsService.listHistory', () => {
  it('đã đăng nhập là đọc được (không cần quyền ghi); lọc theo MST; chưa đăng nhập 401', async () => {
    const { service, reader } = createService();
    expect(await failure(service.listHistory(null, {}))).toMatchObject({ status: 401 });
    expect(await service.listHistory(STAFF, {})).toEqual({ history: HISTORY });
    expect(reader.readHistoryEntries).toHaveBeenCalledWith(500);
    expect(await service.listHistory(STAFF, { mst: '0101-234567' })).toEqual({ history: [HISTORY[1]] });
    expect(await service.listHistory(STAFF, { limit: '1' })).toEqual({ history: [HISTORY[0]] });
  });

  it('bộ đọc không có lịch sử (chế độ lưu dự phòng): danh sách rỗng', async () => {
    const { service } = createService({ withHistory: false });
    expect(await service.listHistory(STAFF, {})).toEqual({ history: [] });
  });
});

// mst-assignment-periods A4 (design 4.2): /resolve đi theo luật giai đoạn — roster chưa có nên tổ lấy theo giai đoạn.
describe('MstAssignmentsService.resolveAssignment (mst-assignment-periods A4)', () => {
  const ENDED_ROW = {
    mst: '0999000011', company: 'Công ty Test', person_import: 'Nguyễn Thị Hương', person_export: 'Trần Văn Minh',
    team: 'Tổ 1', effective_from: '2026-01-01', effective_to: '2026-06-30', status: 'assigned',
  };
  const createResolveService = (rows) => {
    const reader = { readMstAssignmentRows: vi.fn(async () => rows) };
    return new MstAssignmentsService(new MstAssignmentsRepository(reader));
  };

  it('ngày nằm trong một giai đoạn đã kết thúc: trả về giai đoạn đó, assignee.reason ok, mặc định hướng import', async () => {
    const service = createResolveService([ENDED_ROW]);

    const result = await service.resolveAssignment({ mst: '0999000011', date: '2026-03-10' });

    expect(result).toEqual({
      assignment: ENDED_ROW,
      assignee: { staff: 'Nguyễn Thị Hương', team: 'Tổ 1', reason: 'ok' },
    });
  });

  it('ngày sau một giai đoạn đã kết thúc, không có giai đoạn khác: assignment null, assignee.reason no_period', async () => {
    const service = createResolveService([ENDED_ROW]);

    const result = await service.resolveAssignment({ mst: '0999000011', date: '2026-07-15' });

    expect(result).toEqual({
      assignment: null,
      assignee: { staff: '', team: '', reason: 'no_period' },
    });
  });

  it('direction export trên giai đoạn không có người export: assignee.staff rỗng, reason no_person', async () => {
    const service = createResolveService([{ ...ENDED_ROW, person_export: '' }]);

    const result = await service.resolveAssignment({ mst: '0999000011', date: '2026-03-10', direction: 'export' });

    expect(result.assignment).toEqual({ ...ENDED_ROW, person_export: '' });
    expect(result.assignee).toEqual({ staff: '', team: '', reason: 'no_person' });
  });

  it('direction export trên giai đoạn có người export: lấy người export', async () => {
    const service = createResolveService([ENDED_ROW]);

    const result = await service.resolveAssignment({ mst: '0999000011', date: '2026-03-10', direction: 'export' });

    expect(result.assignee).toEqual({ staff: 'Trần Văn Minh', team: 'Tổ 1', reason: 'ok' });
  });
});

// mst-assignment-periods A4 (design 4.3): /history?mst= đọc theo MST ngay trong SQL khi bộ đọc hỗ trợ.
describe('MstAssignmentsService.listHistory theo MST (mst-assignment-periods A4)', () => {
  const createHistoryService = () => {
    const reader = {
      readMstAssignmentRows: vi.fn(async () => []),
      readHistoryEntries: vi.fn(async () => HISTORY),
      readHistoryEntriesForTaxCode: vi.fn(async () => [HISTORY[1]]),
    };
    const repository = { listAssignments: vi.fn(async () => []), resolveAssignment: vi.fn(async () => null) };
    return { reader, service: new MstAssignmentsService(repository, undefined, reader) };
  };

  it('có mst và bộ đọc hỗ trợ: gọi readHistoryEntriesForTaxCode với MST đã chuẩn hóa, không gọi readHistoryEntries', async () => {
    const { service, reader } = createHistoryService();

    expect(await service.listHistory(STAFF, { mst: '0999000011' })).toEqual({ history: [HISTORY[1]] });
    expect(reader.readHistoryEntriesForTaxCode).toHaveBeenCalledWith('0999000011', 500);
    expect(reader.readHistoryEntries).not.toHaveBeenCalled();

    await service.listHistory(STAFF, { mst: '0101-234567', limit: '20' });
    expect(reader.readHistoryEntriesForTaxCode).toHaveBeenLastCalledWith('0101234567', 20);
  });

  it('không có mst: vẫn gọi readHistoryEntries như cũ, không gọi readHistoryEntriesForTaxCode', async () => {
    const { service, reader } = createHistoryService();

    expect(await service.listHistory(STAFF, {})).toEqual({ history: HISTORY });
    expect(reader.readHistoryEntries).toHaveBeenCalledWith(500);
    expect(reader.readHistoryEntriesForTaxCode).not.toHaveBeenCalled();
  });
});

describe('MstAssignmentsService.discover', () => {
  const candidates = [
    { mst: '0999000012', company: 'Công ty mới' },
    { mst: '9999999999998', company: 'Công ty dùng thử' },
    { mst: 'abc', company: 'Công ty sai mã' },
  ];
  const rows = [row({ mst: '0999000012', company: 'Công ty mới', person_import: '', person_export: '', team: '', effective_from: '', effective_to: '', status: 'Chưa gán nhân viên' })];

  function createDiscoveryService({ withReader = true } = {}) {
    const store = {
      registerDiscoveredTaxCodes: vi.fn(async () => ({ added: ['0999000012'], rows })),
    };
    const periodsReader = {
      readDiscoveredTaxCodes: vi.fn(async () => candidates.map((entry) => ({ ...entry }))),
    };
    const repository = { listAssignments: vi.fn(async () => []), resolveAssignment: vi.fn(async () => null) };
    const service = new MstAssignmentsService(repository, store, undefined, {
      ...(withReader ? { periodsReader } : {}),
    });
    return { service, store, periodsReader };
  }

  it('dryRun reports valid and invalid candidates without calling the store or returning rows', async () => {
    const { service, store, periodsReader } = createDiscoveryService();

    const result = await service.discover(LEAD, { dryRun: true });

    expect(result).toEqual({ found: 1, added: 0, skippedInvalid: 2, dryRun: true });
    expect(result).not.toHaveProperty('rows');
    expect(periodsReader.readDiscoveredTaxCodes).toHaveBeenCalledTimes(1);
    expect(store.registerDiscoveredTaxCodes).not.toHaveBeenCalled();
  });

  it('requires manage permission before scanning or registering', async () => {
    const { service, store, periodsReader } = createDiscoveryService();

    expect(await failure(service.discover(STAFF, { dryRun: true }))).toEqual({
      status: 403,
      code: 'forbidden',
      message: 'Bạn không có quyền cập nhật gán MST.',
    });
    expect(periodsReader.readDiscoveredTaxCodes).not.toHaveBeenCalled();
    expect(store.registerDiscoveredTaxCodes).not.toHaveBeenCalled();
  });

  it('registers valid candidates with source scan as the signed-in actor and returns refreshed rows', async () => {
    const { service, store } = createDiscoveryService();

    const result = await service.discover(LEAD, {});

    expect(store.registerDiscoveredTaxCodes).toHaveBeenCalledWith({
      items: [{ mst: '0999000012', company: 'Công ty mới' }],
      actor: 'lead',
      source: 'scan',
      now: expect.any(String),
    });
    expect(result).toEqual({ found: 1, added: 1, skippedInvalid: 2, dryRun: false, rows });
  });

  it('returns 501 when the PostgreSQL discovery reader is unavailable', async () => {
    const { service } = createDiscoveryService({ withReader: false });

    expect(await failure(service.discover(LEAD, {}))).toEqual({
      status: 501,
      code: 'not_supported',
      message: 'Chức năng này cần cơ sở dữ liệu PostgreSQL.',
    });
  });
});