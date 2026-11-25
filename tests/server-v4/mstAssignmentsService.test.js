import { describe, expect, it, vi } from 'vitest';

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