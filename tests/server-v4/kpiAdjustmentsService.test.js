import { describe, expect, it, vi } from 'vitest';

import { KpiAdjustmentsService } from '../../server-v4/src/modules/kpi-adjustments/kpiAdjustmentsService.ts';
import { createDefaultAdjustmentSettings } from '../../server-v4/src/modules/kpi-adjustments/kpiAdjustmentsStore.ts';

// v4-save-paths 5.6: đổi trạng thái riêng (KT-01), xóa mềm (QĐ-01, QĐ-02), chặn tự duyệt (QĐ-03), expectedVersion.
const actor = (username, permissions) => ({
  username, role: 'staff', name: username, permissions, memberId: null, memberName: null, teamId: null, teamName: null,
});
const STAFF = actor('nv.lan', { adjustSubmit: true });
const OTHER_STAFF = actor('nv.hoa', { adjustSubmit: true });
const LEAD = actor('tp.minh', { adjustSubmit: true, adjustApprove: true });

function seed(overrides = {}) {
  return {
    id: 'adj-1', category: 'support_misc', month: '2026-11', status: 'pending', staffName: 'Lan', teamName: 'Team 1',
    quantity: 1, unitPoints: 2, totalPoints: 2, references: [], note: 'Ghi chú gốc',
    createdAt: '2026-11-24T02:00:00.000Z', createdBy: 'nv.lan', updatedAt: '2026-11-24T02:00:00.000Z', updatedBy: 'nv.lan',
    history: [], version: 2, ...overrides,
  };
}

function createStore(initial = []) {
  const rows = new Map(initial.map((row) => [row.id, structuredClone(row)]));
  return {
    rows,
    readAdjustmentById: vi.fn(async (id) => {
      const row = rows.get(id);
      return row && !row.deletedAt ? structuredClone(row) : null;
    }),
    createAdjustment: vi.fn(async (record) => {
      rows.set(record.id, structuredClone(record));
      return structuredClone(record);
    }),
    updateAdjustment: vi.fn(async (record) => {
      const current = rows.get(record.id);
      if (!current || current.deletedAt || (current.version ?? 1) !== record.version - 1) throw new Error('version_conflict');
      rows.set(record.id, structuredClone(record));
      return structuredClone(record);
    }),
    softDeleteAdjustment: vi.fn(async (input) => {
      const current = rows.get(input.id);
      if (!current || current.deletedAt || (current.version ?? 1) !== input.expectedVersion) throw new Error('version_conflict');
      rows.set(input.id, { ...current, deletedAt: input.deletedAt, deletedBy: input.actor, version: input.expectedVersion + 1 });
      return { id: input.id, deletedAt: input.deletedAt, deletedBy: input.actor, version: input.expectedVersion + 1 };
    }),
    readSettings: vi.fn(async () => createDefaultAdjustmentSettings()),
    writeSettings: vi.fn(async (settings) => settings),
  };
}

const createService = (store) => new KpiAdjustmentsService({ listAdjustments: async () => [] }, store);

describe('KpiAdjustmentsService.changeStatus', () => {
  it('chặn người tạo tự duyệt, kể cả khác chữ hoa/thường', async () => {
    const store = createStore([seed({ createdBy: 'TP.Minh' })]);
    await expect(createService(store).changeStatus(LEAD, 'adj-1', { status: 'approved' })).rejects.toMatchObject({
      statusCode: 403, code: 'self_approval_forbidden', message: 'Bạn không thể tự duyệt điểm KPI do mình tạo.',
    });
    expect(store.updateAdjustment).not.toHaveBeenCalled();
  });

  it('từ chối kèm lý do: ghi chú gốc giữ nguyên, lý do nằm trong lịch sử, phiên bản tăng 1', async () => {
    const store = createStore([seed()]);
    const result = await createService(store).changeStatus(LEAD, 'adj-1', { status: 'rejected', reason: 'Thiếu chứng từ', expectedVersion: 2 });

    expect(result).toMatchObject({ status: 'rejected', note: 'Ghi chú gốc', version: 3, rejectedBy: 'tp.minh', createdBy: 'nv.lan' });
    expect(result.history.at(-1)).toMatchObject({ action: 'status.rejected', detail: 'Thiếu chứng từ', actor: 'tp.minh' });
    expect(store.rows.get('adj-1').version).toBe(3);
  });

  it('trạng thái không đổi thì không ghi', async () => {
    const store = createStore([seed({ status: 'approved', approvedBy: 'tp.hoa' })]);
    const result = await createService(store).changeStatus(LEAD, 'adj-1', { status: 'approved' });
    expect(result.status).toBe('approved');
    expect(store.updateAdjustment).not.toHaveBeenCalled();
  });

  it('expectedVersion cũ: 409', async () => {
    const store = createStore([seed()]);
    await expect(createService(store).changeStatus(LEAD, 'adj-1', { status: 'approved', expectedVersion: 1 })).rejects.toMatchObject({
      statusCode: 409, code: 'version_conflict',
    });
    expect(store.updateAdjustment).not.toHaveBeenCalled();
  });

  it('không có quyền duyệt: 403', async () => {
    const store = createStore([seed()]);
    await expect(createService(store).changeStatus(OTHER_STAFF, 'adj-1', { status: 'rejected' })).rejects.toMatchObject({
      statusCode: 403, code: 'forbidden', message: 'Bạn không có quyền duyệt điểm KPI bổ sung.',
    });
  });

  it('phiếu không có hoặc đã xóa: 404', async () => {
    const store = createStore([seed({ deletedAt: '2026-11-24T03:00:00.000Z' })]);
    await expect(createService(store).changeStatus(LEAD, 'adj-1', { status: 'approved' })).rejects.toMatchObject({ statusCode: 404, code: 'not_found' });
    await expect(createService(store).changeStatus(LEAD, 'khong-co', { status: 'approved' })).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('KpiAdjustmentsService.deleteAdjustment', () => {
  const FORBIDDEN = { statusCode: 403, code: 'delete_forbidden', message: 'Bạn chỉ được xóa phiếu do mình tạo khi phiếu còn chờ duyệt.' };

  it('người tạo xóa phiếu của mình khi còn chờ duyệt', async () => {
    const store = createStore([seed()]);
    const result = await createService(store).deleteAdjustment(STAFF, 'adj-1', { expectedVersion: 2 });

    expect(result).toMatchObject({ id: 'adj-1', deletedBy: 'nv.lan', version: 3 });
    const input = store.softDeleteAdjustment.mock.calls[0][0];
    expect(input).toMatchObject({ id: 'adj-1', actor: 'nv.lan', expectedVersion: 2 });
    expect(input.historyEntry).toMatchObject({ action: 'delete', actor: 'nv.lan' });
    expect(input.deletedAt).toBe(input.historyEntry.ts);
  });

  it('người tạo không xóa được phiếu đã duyệt', async () => {
    const store = createStore([seed({ status: 'approved' })]);
    await expect(createService(store).deleteAdjustment(STAFF, 'adj-1', {})).rejects.toMatchObject(FORBIDDEN);
    expect(store.softDeleteAdjustment).not.toHaveBeenCalled();
  });

  it('nhân viên không xóa được phiếu của người khác', async () => {
    const store = createStore([seed()]);
    await expect(createService(store).deleteAdjustment(OTHER_STAFF, 'adj-1', {})).rejects.toMatchObject(FORBIDDEN);
  });

  it('người có quyền duyệt xóa được phiếu đã duyệt của người khác', async () => {
    const store = createStore([seed({ status: 'approved' })]);
    await expect(createService(store).deleteAdjustment(LEAD, 'adj-1', {})).resolves.toMatchObject({ id: 'adj-1', deletedBy: 'tp.minh' });
  });

  it('expectedVersion cũ: 409; store báo lệch phiên bản: 409', async () => {
    const store = createStore([seed()]);
    await expect(createService(store).deleteAdjustment(LEAD, 'adj-1', { expectedVersion: 1 })).rejects.toMatchObject({ statusCode: 409 });
    store.softDeleteAdjustment.mockRejectedValueOnce(new Error('version_conflict'));
    await expect(createService(store).deleteAdjustment(LEAD, 'adj-1', {})).rejects.toMatchObject({ statusCode: 409, code: 'version_conflict' });
  });
});

describe('KpiAdjustmentsService tạo và sửa', () => {
  it('tạo phiếu lưu người tạo', async () => {
    const store = createStore();
    const result = await createService(store).createAdjustment(STAFF, { category: 'support_misc', month: '2026-11', quantity: 1, unitPoints: 2 });
    expect(result).toMatchObject({ createdBy: 'nv.lan', updatedBy: 'nv.lan', status: 'pending', version: 1 });
    expect(store.createAdjustment.mock.calls[0][0].history[0]).toMatchObject({ action: 'create', actor: 'nv.lan' });
    expect(store.createAdjustment.mock.calls[0][0].history[0].ts).toBeTruthy();
  });

  it('người duyệt sửa phiếu đã duyệt của chính mình (trạng thái không đổi) không bị chặn', async () => {
    const store = createStore([seed({ status: 'approved', createdBy: 'tp.minh', approvedBy: 'tp.hoa', approvedAt: '2026-11-24T02:30:00.000Z' })]);
    const result = await createService(store).updateAdjustment(LEAD, 'adj-1', { status: 'approved', note: 'Sửa ghi chú' });
    expect(result).toMatchObject({ status: 'approved', note: 'Sửa ghi chú', version: 3, createdBy: 'tp.minh' });
  });

  it('PATCH đổi sang duyệt phiếu do mình tạo vẫn bị chặn', async () => {
    const store = createStore([seed({ createdBy: 'tp.minh' })]);
    await expect(createService(store).updateAdjustment(LEAD, 'adj-1', { status: 'approved' })).rejects.toMatchObject({
      statusCode: 403, message: 'Bạn không thể tự duyệt điểm KPI do mình tạo.',
    });
  });

  it('PATCH với expectedVersion cũ: 409', async () => {
    const store = createStore([seed()]);
    await expect(createService(store).updateAdjustment(STAFF, 'adj-1', { note: 'x', expectedVersion: 1 })).rejects.toMatchObject({
      statusCode: 409, code: 'version_conflict',
    });
    expect(store.updateAdjustment).not.toHaveBeenCalled();
  });

  it('PATCH từ chối không lấy ghi chú làm lý do từ chối', async () => {
    const store = createStore([seed()]);
    const result = await createService(store).updateAdjustment(LEAD, 'adj-1', { status: 'rejected', note: 'Ghi chú mới' });
    expect(result.note).toBe('Ghi chú mới');
    expect(result.history.find((entry) => entry.action === 'status.rejected').detail).toBe('');
  });
});

describe('KpiAdjustmentsService kiểm loại điểm (lỗi có sẵn, lộ ra khi client gọi API)', () => {
  // Cài đặt trên máy chủ chỉ chứa các loại đã được chỉnh; loại chưa chỉnh vẫn là loại hợp lệ.
  const withSettings = () => {
    const store = createStore();
    store.readSettings.mockResolvedValue({
      ...createDefaultAdjustmentSettings(),
      categories: { support_misc: { defaultMode: 'dynamic' } },
    });
    return store;
  };

  it('nhận loại điểm hợp lệ dù cài đặt chưa có mục cho loại đó', async () => {
    const result = await createService(withSettings()).createAdjustment(STAFF, { category: 'license_support', month: '2026-11', quantity: 2, unitPoints: 1 });
    expect(result).toMatchObject({ category: 'license_support', totalPoints: 2 });
  });

  it('vẫn từ chối loại điểm không tồn tại', async () => {
    await expect(
      createService(withSettings()).createAdjustment(STAFF, { category: 'loai_khong_co', month: '2026-11' }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'invalid_request', message: 'Loại điểm KPI "loai_khong_co" không hợp lệ.' });
    await expect(
      createService(createStore()).createAdjustment(STAFF, { category: 'loai_khong_co', month: '2026-11' }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'invalid_request' });
  });
});
