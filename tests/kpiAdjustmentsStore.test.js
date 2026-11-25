import { describe, expect, it, vi } from 'vitest';

import {
  KPI_ADJUSTMENTS_KEY,
  KPI_ADJUSTMENT_SETTINGS_KEY,
  createKpiAdjustmentStore,
} from '@/lib/kpiAdjustments.js';
import { V4WriteError } from '@/lib/v4WriteRequest.js';

// đổi có chủ đích: v4-save-paths 5.11. Store không còn ghi shared-sync (setItem): phiếu đi qua `adjustmentsApi`,
// cài đặt đi qua `saveSettingsRemote`, cache chỉ đổi bằng dữ liệu máy chủ trả về sau khi API thành công.
const serverRecord = (body, extra = {}) => ({
  ...body, id: 'adj-srv-1', status: 'pending', version: 1, createdBy: 'srv.creator', updatedBy: 'srv.creator', history: [], ...extra,
});

function createAdjustmentHarness(initialState = {}, { withApi = true } = {}) {
  const storage = new Map(Object.entries(initialState));
  const pushAuditLog = vi.fn();
  const saveSettingsRemote = vi.fn(async () => null);
  const adjustmentsApi = {
    create: vi.fn(async (payload) => serverRecord(payload)),
    update: vi.fn(async (id, payload) => serverRecord(payload, { id, version: (payload.expectedVersion ?? 1) + 1 })),
    changeStatus: vi.fn(async (id, { status }) => ({ ...JSON.parse(storage.get(KPI_ADJUSTMENTS_KEY)).find((item) => item.id === id), status, version: 3 })),
    remove: vi.fn(async (id) => ({ deleted: true, id })),
  };

  const store = createKpiAdjustmentStore({
    getItem: (key) => storage.get(key) ?? null,
    pushAuditLog,
    normalizeStr: (value) => String(value ?? '').trim(),
    normalizeMST: (value) => String(value ?? '').trim(),
    roundAdjustmentPoint: (value, precision = 2) => {
      if (!Number.isFinite(value)) return value;
      const factor = 10 ** precision;
      return Math.round(value * factor) / factor;
    },
    saveSettingsRemote,
    updateCachedItem: (key, value) => storage.set(key, typeof value === 'string' ? value : JSON.stringify(value)),
    adjustmentsApi: withApi ? adjustmentsApi : null,
  });

  return {
    adjustmentsApi,
    getStoredJson: (key) => storage.get(key),
    readCachedList: () => JSON.parse(storage.get(KPI_ADJUSTMENTS_KEY) ?? '[]'),
    pushAuditLog,
    saveSettingsRemote,
    store,
  };
}

const SEED = {
  id: 'adj-seed-1', category: 'support_misc', month: '2026-11', status: 'pending', staffName: 'Lan', teamName: 'Team 1',
  quantity: 1, unitPoints: 2, totalPoints: 2, note: 'Ghi chú gốc', createdBy: 'nv.lan', version: 2, history: [],
};
const seeded = () => ({ [KPI_ADJUSTMENTS_KEY]: JSON.stringify([SEED]) });
const NEW_ENTRY = { category: 'support_misc', month: '2026-11', staffName: 'Lan', teamName: 'Team 1', quantity: 1, unitPoints: 2, note: 'Mới' };
const STAFF = { actor: 'nv.lan', permissions: { adjustSubmit: true } };
const LEAD = { actor: 'tp.minh', permissions: { adjustSubmit: true, adjustApprove: true } };

describe('kpiAdjustments store factory', () => {
  it('returns builtin defaults when no settings are stored', () => {
    const { store } = createAdjustmentHarness();

    const settings = store.getKpiAdjustmentSettings();

    expect(settings.autoApprove.enabled).toBe(false);
    expect(settings.categories.tax_refund_customer).toEqual(
      expect.objectContaining({
        extraUnitPoints: 0.5,
      }),
    );
  });

  it('persists normalized settings through the settings API and caches them', async () => {
    const { getStoredJson, pushAuditLog, saveSettingsRemote, store } = createAdjustmentHarness();

    const result = await store.saveKpiAdjustmentSettings(
      {
        categories: {
          support_fixed: { defaultUnit: 0.25 },
          tax_refund_customer: { extraUnitPoints: 0.75 },
        },
        autoApprove: { enabled: true, note: '  Duyet nhanh  ' },
      },
      { actor: 'lead', permissions: { adjustApprove: true } },
    );

    expect(result.categories.support_fixed).toEqual(expect.objectContaining({ defaultUnit: 0.25 }));
    expect(result.categories.tax_refund_customer).toEqual(expect.objectContaining({ extraUnitPoints: 0.75 }));
    expect(result.autoApprove).toEqual(expect.objectContaining({ enabled: true, note: 'Duyet nhanh', updatedBy: 'lead' }));
    expect(JSON.parse(getStoredJson(KPI_ADJUSTMENT_SETTINGS_KEY))).toEqual(
      expect.objectContaining({ autoApprove: expect.objectContaining({ enabled: true, note: 'Duyet nhanh' }) }),
    );
    expect(saveSettingsRemote).toHaveBeenCalledTimes(1);
    expect(pushAuditLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'kpi.adjustment.defaults' }));
  });

  it('máy chủ tự duyệt: store dùng trạng thái máy chủ trả về và chỉ gom phiếu đã duyệt theo tháng', async () => {
    const { adjustmentsApi, readCachedList, store } = createAdjustmentHarness();
    adjustmentsApi.create.mockImplementation(async (payload) =>
      serverRecord(payload, {
        status: 'approved', approvedBy: 'manager', approvedAt: '2026-03-02T00:00:00.000Z',
        history: [{ action: 'status.approved', actor: 'manager', detail: 'Duyệt tự động', timestamp: '2026-03-02T00:00:00.000Z' }],
      }));

    const entry = await store.saveKpiAdjustment(
      { month: '2026-03', category: 'support_fixed', staffName: 'Lan', quantity: 4, note: 'Bo sung ho tro' },
      { actor: 'staff', permissions: { adjustSubmit: true } },
    );

    expect(adjustmentsApi.create.mock.calls[0][0]).not.toHaveProperty('status');
    expect(entry.status).toBe('approved');
    expect(entry.approvedBy).toBe('manager');
    expect(entry.totalPoints).toBe(0.2);
    expect(entry.history[0].ts).toBe('2026-03-02T00:00:00.000Z');

    const grouped = store.mapAdjustmentsByMonth(store.getKpiAdjustments());
    expect(grouped.get('2026-03')).toEqual([expect.objectContaining({ id: entry.id })]);
    expect(readCachedList()).toHaveLength(1);
  });
});

describe('kpiAdjustments store: lệnh ghi đi qua API (v4-save-paths 5.11)', () => {
  it('tạo: cache nhận bản ghi máy chủ và trả bản ghi đó, nhật ký ghi sau khi thành công', async () => {
    const { adjustmentsApi, pushAuditLog, readCachedList, store } = createAdjustmentHarness(seeded());

    const saved = await store.saveKpiAdjustment(NEW_ENTRY, STAFF);

    expect(adjustmentsApi.create).toHaveBeenCalledTimes(1);
    expect(adjustmentsApi.update).not.toHaveBeenCalled();
    expect(saved).toMatchObject({ id: 'adj-srv-1', createdBy: 'srv.creator', version: 1, note: 'Mới' });
    expect(readCachedList().map((item) => item.id)).toEqual(['adj-srv-1', 'adj-seed-1']);
    expect(pushAuditLog).toHaveBeenCalledWith(expect.objectContaining({ action: 'kpi.adjustment.create', meta: expect.objectContaining({ id: 'adj-srv-1' }) }));
  });

  it('tạo lỗi: ném lại lỗi máy chủ, cache không đổi, không ghi nhật ký', async () => {
    const { adjustmentsApi, getStoredJson, pushAuditLog, store } = createAdjustmentHarness(seeded());
    const before = getStoredJson(KPI_ADJUSTMENTS_KEY);
    adjustmentsApi.create.mockRejectedValue(new V4WriteError(403, 'forbidden', 'Bạn không có quyền thao tác điểm KPI bổ sung.'));

    await expect(store.saveKpiAdjustment(NEW_ENTRY, STAFF)).rejects.toThrow('Bạn không có quyền thao tác điểm KPI bổ sung.');
    expect(getStoredJson(KPI_ADJUSTMENTS_KEY)).toBe(before);
    expect(pushAuditLog).not.toHaveBeenCalled();
  });

  it('sửa: gửi expectedVersion và trạng thái, thay bản ghi trong cache', async () => {
    const { adjustmentsApi, readCachedList, store } = createAdjustmentHarness(seeded());

    const saved = await store.saveKpiAdjustment({ ...SEED, note: 'Sửa ghi chú' }, STAFF);

    expect(adjustmentsApi.create).not.toHaveBeenCalled();
    const [id, payload] = adjustmentsApi.update.mock.calls[0];
    expect(id).toBe('adj-seed-1');
    expect(payload).toMatchObject({ expectedVersion: 2, status: 'pending', note: 'Sửa ghi chú' });
    expect(saved.version).toBe(3);
    expect(readCachedList()).toHaveLength(1);
    expect(readCachedList()[0]).toMatchObject({ id: 'adj-seed-1', note: 'Sửa ghi chú', version: 3 });
  });

  it('chỉ gửi totalPoints khi có quyền ghi đè tổng điểm', async () => {
    const { adjustmentsApi, store } = createAdjustmentHarness();

    await store.saveKpiAdjustment({ ...NEW_ENTRY, totalPoints: 99 }, STAFF);
    expect(adjustmentsApi.create.mock.calls[0][0]).not.toHaveProperty('totalPoints');

    await store.saveKpiAdjustment({ ...NEW_ENTRY, totalPoints: 99 }, { actor: 'admin', permissions: { adjustApprove: true, adjustOverridePoints: true } });
    expect(adjustmentsApi.create.mock.calls[1][0]).toMatchObject({ totalPoints: 99 });
  });

  it('không gửi trường ngoài danh sách nghiệp vụ', async () => {
    const { adjustmentsApi, store } = createAdjustmentHarness();
    await store.saveKpiAdjustment({ ...NEW_ENTRY, references: ['TK-1'] }, STAFF);
    const payload = adjustmentsApi.create.mock.calls[0][0];
    expect(payload).toMatchObject({ category: 'support_misc', month: '2026-11', staffName: 'Lan', teamName: 'Team 1', quantity: 1, unitPoints: 2, note: 'Mới', references: ['TK-1'] });
    for (const field of ['id', 'history', 'createdBy', 'createdAt', 'approvedBy', 'version', 'expectedVersion']) {
      expect(payload).not.toHaveProperty(field);
    }
  });

  it('từ chối: gửi lý do riêng và phiên bản đang có, cache theo máy chủ', async () => {
    const { adjustmentsApi, readCachedList, store } = createAdjustmentHarness(seeded());

    const result = await store.updateKpiAdjustmentStatus('adj-seed-1', 'rejected', { ...LEAD, note: 'Thiếu chứng từ' });

    expect(adjustmentsApi.changeStatus).toHaveBeenCalledWith('adj-seed-1', { status: 'rejected', reason: 'Thiếu chứng từ', expectedVersion: 2 });
    expect(result).toMatchObject({ status: 'rejected', note: 'Ghi chú gốc', version: 3 });
    expect(readCachedList()[0]).toMatchObject({ status: 'rejected', version: 3 });
  });

  it('đổi trạng thái lỗi: cache không đổi', async () => {
    const { adjustmentsApi, getStoredJson, store } = createAdjustmentHarness(seeded());
    const before = getStoredJson(KPI_ADJUSTMENTS_KEY);
    adjustmentsApi.changeStatus.mockRejectedValue(new V4WriteError(403, 'self_approval_forbidden', 'Bạn không thể tự duyệt điểm KPI do mình tạo.'));

    await expect(store.updateKpiAdjustmentStatus('adj-seed-1', 'approved', LEAD)).rejects.toThrow('Bạn không thể tự duyệt điểm KPI do mình tạo.');
    expect(getStoredJson(KPI_ADJUSTMENTS_KEY)).toBe(before);
  });

  it('không có quyền duyệt: chặn trước khi gửi (3.8)', async () => {
    const { adjustmentsApi, store } = createAdjustmentHarness(seeded());
    await expect(store.updateKpiAdjustmentStatus('adj-seed-1', 'approved', STAFF)).rejects.toThrow('Bạn không có quyền duyệt điểm KPI bổ sung');
    expect(adjustmentsApi.changeStatus).not.toHaveBeenCalled();
  });

  it('xóa thành công: phiếu ra khỏi cache sau khi máy chủ xác nhận', async () => {
    const { adjustmentsApi, readCachedList, store } = createAdjustmentHarness(seeded());

    await expect(store.removeKpiAdjustment('adj-seed-1', STAFF)).resolves.toBe(true);
    expect(adjustmentsApi.remove).toHaveBeenCalledWith('adj-seed-1', { expectedVersion: 2 });
    expect(readCachedList()).toEqual([]);
  });

  it('xóa lỗi: phiếu còn trong cache', async () => {
    const { adjustmentsApi, readCachedList, store } = createAdjustmentHarness(seeded());
    adjustmentsApi.remove.mockRejectedValue(new V4WriteError(409, 'version_conflict', 'Điểm KPI bổ sung đã được chỉnh sửa bởi người khác. Vui lòng tải lại và thử lại.'));

    await expect(store.removeKpiAdjustment('adj-seed-1', LEAD)).rejects.toThrow('đã được chỉnh sửa bởi người khác');
    expect(readCachedList()).toHaveLength(1);
  });

  it('xóa phiếu của người khác hoặc phiếu đã duyệt của mình: chặn trước khi gửi', async () => {
    const { adjustmentsApi, store } = createAdjustmentHarness({ [KPI_ADJUSTMENTS_KEY]: JSON.stringify([SEED, { ...SEED, id: 'adj-2', status: 'approved' }]) });
    const message = 'Bạn chỉ được xóa phiếu do mình tạo khi phiếu còn chờ duyệt.';

    await expect(store.removeKpiAdjustment('adj-seed-1', { actor: 'nv.hoa', permissions: { adjustSubmit: true } })).rejects.toThrow(message);
    await expect(store.removeKpiAdjustment('adj-2', STAFF)).rejects.toThrow(message);
    expect(adjustmentsApi.remove).not.toHaveBeenCalled();
  });

  it('thiếu adjustmentsApi: các hàm ghi báo chưa cấu hình', async () => {
    const { store } = createAdjustmentHarness(seeded(), { withApi: false });
    const message = 'adjustmentsApi chưa được cấu hình.';

    await expect(store.saveKpiAdjustment(NEW_ENTRY, STAFF)).rejects.toThrow(message);
    await expect(store.updateKpiAdjustmentStatus('adj-seed-1', 'approved', LEAD)).rejects.toThrow(message);
    await expect(store.removeKpiAdjustment('adj-seed-1', LEAD)).rejects.toThrow(message);
  });

  it('máy chủ trả dữ liệu thiếu mã phiếu: báo lỗi, không ghi cache', async () => {
    const { adjustmentsApi, getStoredJson, store } = createAdjustmentHarness(seeded());
    const before = getStoredJson(KPI_ADJUSTMENTS_KEY);
    adjustmentsApi.create.mockResolvedValue({ ok: true });

    await expect(store.saveKpiAdjustment(NEW_ENTRY, STAFF)).rejects.toThrow('Máy chủ không trả về phiếu đã lưu. Vui lòng tải lại trang.');
    expect(getStoredJson(KPI_ADJUSTMENTS_KEY)).toBe(before);
  });
});
