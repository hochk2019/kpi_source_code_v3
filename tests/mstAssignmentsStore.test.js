import { describe, expect, it, vi } from 'vitest';

import {
  MST_ASSIGNMENT_STATUS,
  buildMstChanges,
  createMSTAssignmentStore,
} from '@/lib/mstAssignments.js';
import { createMstAssignmentsFakeServer } from './helpers/mstAssignmentsFakeServer.js';

function createHarness(initialRows = []) {
  const storage = new Map();
  const auditLogs = [];

  const normalizeStr = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
  const normalizeName = (value) => normalizeStr(value).toLowerCase();
  const normalizeMST = (value) => String(value ?? '').replace(/\D/g, '');
  const safeParse = (json, fallback) => {
    try {
      const value = JSON.parse(json);
      return value ?? fallback;
    } catch {
      return fallback;
    }
  };
  const toISODate = (value) => {
    const text = normalizeStr(value);
    if (!text) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;

    const slashMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
    if (slashMatch) {
      return `${slashMatch[3]}-${slashMatch[2]}-${slashMatch[1]}`;
    }

    const parsed = new Date(text);
    if (Number.isNaN(parsed.getTime())) return '';
    return parsed.toISOString().slice(0, 10);
  };
  const pickFirstValue = (source, keys, fallback) => {
    const record = source && typeof source === 'object' ? source : {};
    for (const key of keys) {
      if (!(key in record)) continue;
      const value = record[key];
      if (value !== undefined && value !== null && `${value}`.trim() !== '') {
        return value;
      }
    }
    return fallback;
  };
  // v4-save-paths 8.16: store gửi lô thay đổi tới API gán MST (máy chủ giả) và chỉ ghi cache bằng dữ liệu máy chủ trả về.
  const server = createMstAssignmentsFakeServer({ initial: initialRows });
  storage.set('mst_rows_v2', JSON.stringify(server.state.rows));
  const getItem = (key) => (storage.has(key) ? storage.get(key) : null);
  const updateCachedItem = vi.fn((key, value) => {
    storage.set(key, typeof value === 'string' ? value : JSON.stringify(value));
  });
  const refreshSharedKeys = vi.fn(async (keys) => {
    for (const key of keys) storage.set(key, JSON.stringify(key === 'mst_history_v1' ? server.state.history : server.state.rows));
  });
  const pushAuditLog = (entry) => {
    auditLogs.unshift(entry);
  };
  const mstApi = server.createApi();
  vi.spyOn(mstApi, 'saveMstChanges');

  return {
    auditLogs,
    getItem,
    mstApi,
    refreshSharedKeys,
    server,
    storage,
    updateCachedItem,
    store: createMSTAssignmentStore({
      getItem,
      updateCachedItem,
      refreshSharedKeys,
      mstApi,
      pushAuditLog,
      normalizeStr,
      normalizeMST,
      normalizeName,
      toISODate,
      pickFirstValue,
      safeParse,
    }),
  };
}

const row = (overrides = {}) => ({
  mst: '0101234567', company: 'ACME', person_import: 'Trần A', person_export: 'Lê B', team: 'Team 1',
  effective_from: '2024-09-01', effective_to: '', status: MST_ASSIGNMENT_STATUS.ASSIGNED, ...overrides,
});
const KEY_A = '0101234567__2024-09-01__';

describe('buildMstChanges', () => {
  it('thêm, sửa, xóa: mỗi dòng đổi một thay đổi; sửa và xóa kèm dòng gốc', () => {
    const kept = row({ mst: '0100000001' });
    const edited = row({ mst: '0100000002' });
    const removed = row({ mst: '0100000003' });
    const added = row({ mst: '0100000004' });
    const changes = buildMstChanges([kept, edited, removed], [kept, { ...edited, person_import: 'Bảo' }, added]);

    expect(changes).toEqual([
      { op: 'delete', key: { mst: '0100000003', effective_from: '2024-09-01', effective_to: '' }, expected: removed },
      { op: 'update', key: { mst: '0100000002', effective_from: '2024-09-01', effective_to: '' }, expected: edited, row: { ...edited, person_import: 'Bảo' } },
      { op: 'create', row: added },
    ]);
  });

  it('không đổi gì: lô rỗng; trường thừa của giao diện (Đại lý HQ) không được gửi', () => {
    expect(buildMstChanges([row()], [{ ...row(), agency: 'Đại lý 1', agents: ['Đại lý 1'] }])).toEqual([]);
    const [change] = buildMstChanges([], [{ ...row(), agency: 'Đại lý 1' }]);
    expect(Object.keys(change.row)).toEqual(['mst', 'company', 'person_import', 'person_export', 'team', 'effective_from', 'effective_to', 'status']);
  });

  it('đổi ngày hiệu lực (đổi khóa): xóa dòng cũ và tạo dòng mới', () => {
    const changes = buildMstChanges([row()], [row({ effective_to: '2024-12-31' })]);
    expect(changes.map((change) => change.op)).toEqual(['delete', 'create']);
  });
});

describe('createMSTAssignmentStore', () => {
  it('upsertMSTRows không có thay đổi: không gọi máy chủ', async () => {
    const { store, mstApi, updateCachedItem } = createHarness([row()]);
    const result = await store.upsertMSTRows([row()], { actor: 'tester' });
    expect(result).toMatchObject({ ok: true, changed: 0 });
    expect(mstApi.saveMstChanges).not.toHaveBeenCalled();
    expect(updateCachedItem).not.toHaveBeenCalled();
  });

  it('upsertMSTRows thành công: gửi đúng dòng đổi, cache = danh sách máy chủ trả về, tải lại lịch sử', async () => {
    const { store, mstApi, server, storage, refreshSharedKeys, auditLogs } = createHarness([row(), row({ mst: '0107654321', company: 'Khác' })]);
    const next = [row({ person_import: 'Nguyễn Văn A' }), row({ mst: '0107654321', company: 'Khác' })];

    const result = await store.upsertMSTRows(next, { actor: 'tester', source: 'import', detail: 'Nhập Excel' });

    expect(mstApi.saveMstChanges).toHaveBeenCalledTimes(1);
    const payload = mstApi.saveMstChanges.mock.calls[0][0];
    expect(payload).toMatchObject({ source: 'import', detail: 'Nhập Excel' });
    expect(payload.changes).toEqual([{ op: 'update', key: { mst: '0101234567', effective_from: '2024-09-01', effective_to: '' }, expected: row(), row: row({ person_import: 'Nguyễn Văn A' }) }]);
    expect(result).toMatchObject({ ok: true, changed: 1 });
    expect(result.rows).toEqual(server.state.rows);
    expect(JSON.parse(storage.get('mst_rows_v2'))).toEqual(server.state.rows);
    expect(refreshSharedKeys).toHaveBeenCalledWith(['mst_history_v1']);
    expect(store.getMSTHistoryFor('0101234567', 10).some((entry) => entry.field === 'person_import' && entry.to === 'Nguyễn Văn A')).toBe(true);
    expect(auditLogs[0]).toMatchObject({ action: 'mst.save', actor: 'tester' });
  });

  it('upsertMSTRows máy chủ lỗi: ném câu của máy chủ, cache không đổi, không ghi nhật ký', async () => {
    const { store, server, storage, updateCachedItem, auditLogs } = createHarness([row()]);
    const before = storage.get('mst_rows_v2');
    server.state.failWith = { status: 403, code: 'forbidden', message: 'Bạn không có quyền cập nhật gán MST.' };

    await expect(store.upsertMSTRows([row({ person_import: 'Bảo' })], { actor: 'nv' })).rejects.toThrow('Bạn không có quyền cập nhật gán MST.');
    expect(storage.get('mst_rows_v2')).toBe(before);
    expect(updateCachedItem).not.toHaveBeenCalled();
    expect(auditLogs).toEqual([]);
  });

  it('upsertMSTRows với baseline lúc tải trang: dòng người khác vừa thêm không bị xóa', async () => {
    const mine = row();
    const theirs = row({ mst: '0109999999', company: 'Người khác thêm' });
    const { store, mstApi, server } = createHarness([mine, theirs]);

    await store.upsertMSTRows([row({ person_export: 'Hương' })], { actor: 'tester', baseline: [mine] });

    expect(mstApi.saveMstChanges.mock.calls[0][0].changes.map((change) => change.op)).toEqual(['update']);
    expect(server.state.rows.map((entry) => entry.mst)).toEqual(['0101234567', '0109999999']);
  });

  it('dòng trong cache có khoảng trắng thừa giữa các từ vẫn sửa được (gửi đúng giá trị máy chủ đang giữ)', async () => {
    const spaced = row({ company: 'ACME   Logistics' });
    const { store, mstApi, server } = createHarness([spaced]);

    const result = await store.saveMSTRow(row({ company: 'ACME   Logistics', person_import: 'Bảo' }), { actor: 'tester', originalKey: KEY_A });

    expect(result.ok).toBe(true);
    expect(mstApi.saveMstChanges.mock.calls[0][0].changes[0].expected.company).toBe('ACME   Logistics');
    expect(server.state.rows[0].person_import).toBe('Bảo');
  });

  it('saveMSTRow sửa một dòng: gửi một thay đổi kèm dòng gốc, trả khóa cũ và mới', async () => {
    const { store, mstApi, server } = createHarness([row({ person_export: '', team: '', status: MST_ASSIGNMENT_STATUS.PENDING })]);
    const next = row({ company: 'ACME Logistics', person_import: 'Nguyễn Văn A' });

    const result = await store.saveMSTRow(next, { actor: 'tester', originalKey: KEY_A });

    expect(result).toMatchObject({ ok: true, key: KEY_A, previousKey: KEY_A, row: next });
    expect(mstApi.saveMstChanges.mock.calls[0][0]).toMatchObject({ source: 'row', changes: [{ op: 'update', row: next }] });
    expect(store.getMSTMap()[0]).toMatchObject({ company: 'ACME Logistics', person_import: 'Nguyễn Văn A', status: MST_ASSIGNMENT_STATUS.ASSIGNED });
    expect(server.state.history.some((entry) => entry.field === 'person_export' && entry.to === 'Lê B')).toBe(true);

    const noChange = await store.saveMSTRow(next, { actor: 'tester', originalKey: KEY_A });
    expect(noChange).toMatchObject({ ok: false, reason: 'no-change' });
    expect(mstApi.saveMstChanges).toHaveBeenCalledTimes(1);
  });

  it('saveMSTRow thêm dòng mới và chỉ đổi tên công ty cũng được lưu', async () => {
    const { store, mstApi, server } = createHarness([row()]);

    const created = await store.saveMSTRow(row({ mst: '0107654321', company: 'Mới' }), { actor: 'tester' });
    expect(created).toMatchObject({ ok: true, key: '0107654321__2024-09-01__', previousKey: null });
    expect(mstApi.saveMstChanges.mock.calls[0][0].changes[0].op).toBe('create');

    const renamed = await store.saveMSTRow(row({ company: 'ACME đổi tên' }), { actor: 'tester', originalKey: KEY_A });
    expect(renamed.ok).toBe(true);
    expect(server.state.rows.find((entry) => entry.mst === '0101234567').company).toBe('ACME đổi tên');
  });

  it('saveMSTRow: lỗi theo dòng của máy chủ thành kết quả có lý do; lỗi khác thì ném', async () => {
    const { store, server, storage } = createHarness([row()]);
    const before = storage.get('mst_rows_v2');
    const attempt = () => store.saveMSTRow(row({ person_import: 'Bảo' }), { actor: 'tester', originalKey: KEY_A });

    // Người khác vừa sửa dòng này trên máy chủ: cache của trình duyệt này đã cũ.
    server.state.rows[0].person_export = 'Hương';
    expect(await attempt()).toMatchObject({ ok: false, reason: 'stale' });
    server.state.rows = [];
    expect(await attempt()).toMatchObject({ ok: false, reason: 'not-found' });
    server.state.failWith = { status: 409, code: 'mst_row_conflict', message: 'trùng' };
    expect(await attempt()).toMatchObject({ ok: false, reason: 'conflict' });
    server.state.failWith = { status: 400, code: 'invalid_request', message: 'Ngày phải theo dạng yyyy-mm-dd.' };
    expect(await attempt()).toMatchObject({ ok: false, reason: 'invalid', message: 'Ngày phải theo dạng yyyy-mm-dd.' });
    server.state.failWith = { status: 500, code: 'internal_error', message: 'Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau.' };
    await expect(attempt()).rejects.toThrow('Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau.');
    expect(storage.get('mst_rows_v2')).toBe(before);
  });

  describe('applyMstChanges', () => {
    const handoverChanges = () => [
      {
        op: 'update',
        key: { mst: '0101234567', effective_from: '2024-09-01', effective_to: '' },
        expected: row(),
        row: row({ effective_to: '2024-11-30' }),
      },
      {
        op: 'create',
        row: row({ person_import: 'Nguyễn Văn A', effective_from: '2024-12-01', effective_to: '' }),
      },
    ];

    it('gửi đúng lô thay đổi tới /batch, cache = danh sách máy chủ trả về, tải lại lịch sử', async () => {
      const { store, mstApi, server, storage, refreshSharedKeys } = createHarness([row()]);
      const changes = handoverChanges();

      const data = await store.applyMstChanges(changes, { source: 'row', detail: 'Chuyển giao MST 0101234567' });

      expect(mstApi.saveMstChanges).toHaveBeenCalledTimes(1);
      expect(mstApi.saveMstChanges.mock.calls[0][0]).toEqual({
        changes,
        source: 'row',
        detail: 'Chuyển giao MST 0101234567',
      });
      expect(Array.isArray(data.rows)).toBe(true);
      expect(JSON.parse(storage.get('mst_rows_v2'))).toEqual(server.state.rows);
      expect(server.state.rows.some((entry) => entry.effective_from === '2024-12-01')).toBe(true);
      expect(refreshSharedKeys).toHaveBeenCalledWith(['mst_history_v1']);
    });

    it('không truyền detail thì gửi detail undefined', async () => {
      const { store, mstApi } = createHarness([row()]);

      await store.applyMstChanges(handoverChanges(), { source: 'table' });

      expect(mstApi.saveMstChanges.mock.calls[0][0]).toEqual({ changes: handoverChanges(), source: 'table', detail: undefined });
    });

    it('máy chủ từ chối: ném lỗi máy chủ, cache không đổi', async () => {
      const { store, server, storage, updateCachedItem } = createHarness([row()]);
      const before = storage.get('mst_rows_v2');
      server.state.failWith = { status: 409, code: 'mst_row_stale', message: 'Dòng MST 0101234567 đã được người khác chỉnh sửa. Vui lòng tải lại trang và thử lại.' };

      await expect(store.applyMstChanges(handoverChanges(), { source: 'row' })).rejects.toMatchObject({
        code: 'mst_row_stale',
        message: 'Dòng MST 0101234567 đã được người khác chỉnh sửa. Vui lòng tải lại trang và thử lại.',
      });
      expect(storage.get('mst_rows_v2')).toBe(before);
      expect(updateCachedItem).not.toHaveBeenCalled();
    });

    it('máy chủ trả thiếu rows: ném lỗi, cache không đổi', async () => {
      const { store, mstApi, storage, updateCachedItem } = createHarness([row()]);
      const before = storage.get('mst_rows_v2');
      mstApi.saveMstChanges.mockImplementationOnce(async () => ({ created: 1 }));

      await expect(store.applyMstChanges(handoverChanges(), { source: 'row' })).rejects.toThrow('Máy chủ không trả về danh sách gán MST đã lưu. Vui lòng tải lại trang.');
      expect(storage.get('mst_rows_v2')).toBe(before);
      expect(updateCachedItem).not.toHaveBeenCalled();
    });
  });

  it('đọc gán MST không gửi lệnh nào và không còn chuyển đổi khóa cũ mst_rows_v1', () => {
    const { store, storage, mstApi, updateCachedItem } = createHarness([row()]);
    storage.set('mst_rows_v1', JSON.stringify([row({ mst: '0100000009' })]));
    expect(store.getMSTMap().map((entry) => entry.mst)).toEqual(['0101234567']);
    expect(mstApi.saveMstChanges).not.toHaveBeenCalled();
    expect(updateCachedItem).not.toHaveBeenCalled();
    expect(storage.has('mst_rows_v1')).toBe(true);
  });

  describe('getMSTFor theo R1', () => {
    const P1 = {
      mst: '2301158516',
      company: 'Future Logistics',
      person_import: 'Nguyễn Thị Hương',
      person_export: 'Trần Văn Minh',
      team: 'Tổ 1',
      effective_from: '2026-01-01',
      effective_to: '2026-06-30',
      status: MST_ASSIGNMENT_STATUS.ASSIGNED,
    };
    const P2 = {
      mst: '2301158516',
      company: 'Future Logistics',
      person_import: 'Lê Thị Mai',
      person_export: '',
      team: 'Tổ 2',
      effective_from: '2026-07-15',
      effective_to: '',
      status: MST_ASSIGNMENT_STATUS.PENDING,
    };

    it.each([
      ['2026-01-01', P1],
      ['2026-06-30', P1],
      ['2026-07-15', P2],
    ])('ngày %s nằm trong đúng một giai đoạn', (date, expected) => {
      const { store } = createHarness([P1, P2]);

      expect(store.getMSTFor('2301158516', date)).toEqual(expected);
    });

    it.each(['2026-07-01', '2025-12-31'])('ngày %s ngoài mọi giai đoạn → null, không fallback', (date) => {
      const { store } = createHarness([P1, P2]);

      expect(store.getMSTFor('2301158516', date)).toBeNull();
    });

    it.each([undefined, '', 'không-phải-ngày'])('không có ngày hợp lệ (%s) → null', (date) => {
      const { store } = createHarness([P1, P2]);

      expect(store.getMSTFor('2301158516', date)).toBeNull();
    });

    it('nhiều giai đoạn cũ chứa cùng một ngày: giai đoạn bắt đầu muộn nhất thắng', () => {
      const P3 = {
        ...P2,
        person_import: 'Phạm Quốc Bảo',
        effective_from: '2026-05-01',
      };
      const { store } = createHarness([P1, P3]);

      expect(store.getMSTFor('2301158516', '2026-06-01')).toEqual(P3);
    });

    it('ngày có giờ vẫn so theo 10 ký tự ngày đầu tiên', () => {
      const { store } = createHarness([P1, P2]);

      expect(store.getMSTFor('2301158516', '2026-03-10T08:00:00.000Z')).toEqual(P1);
    });
  });
});
