import { describe, expect, it, vi } from 'vitest';

import { IMPORT_COLUMN_IDS } from '../../packages/domain/src/importColumnIds.js';
import {
  UiPreferencesService,
  applyLayoutSensitiveDefaults,
  applySensitiveColumnDefaults,
  normalizeImportColumns,
} from '../../server-v4/src/modules/ui-preferences/uiPreferencesService.ts';

const ADMIN = { username: 'admin', role: 'admin' };
const STAFF = { username: 'nv.lan', role: 'staff' };
const SENSITIVE = ['status', 'history', 'update'];

function createService() {
  const docs = new Map();
  const store = {
    readLayout: vi.fn(async (key) => docs.get(key) ?? null),
    writeImportColumns: vi.fn(async (key, columns) => {
      const layout = { ...(docs.get(key) ?? {}), importData: { columns } };
      docs.set(key, layout);
      return { layout, updatedAt: '2026-11-24T03:10:00.000Z' };
    }),
  };
  return { service: new UiPreferencesService(store), store };
}

const savedColumns = (store) => store.writeImportColumns.mock.calls.at(-1)[1];

describe('UiPreferencesService.saveImportColumns', () => {
  it('chuẩn hóa: bỏ mã lạ, bỏ trùng, làm tròn và kẹp độ rộng, version 2', async () => {
    const { service, store } = createService();
    await service.saveImportColumns(ADMIN, { hidden: ['agency', 'agency', 'xyz'], widths: { mst: 50, company: 140.4, xyz: 100 } });
    expect(savedColumns(store)).toEqual({ hidden: ['agency'], version: 2, widths: { mst: 80, company: 140 } });

    await service.saveImportColumns(ADMIN, { hidden: ['agency'], widths: { mst: 5000 } });
    expect(savedColumns(store).widths).toEqual({ mst: 4000 });
  });

  it('ẩn hết cột dữ liệu: 400 at_least_one_column, không ghi', async () => {
    const { service, store } = createService();
    await expect(service.saveImportColumns(ADMIN, { hidden: [...IMPORT_COLUMN_IDS] })).rejects.toMatchObject({
      status: 400,
      code: 'at_least_one_column',
      message: 'Cần giữ lại ít nhất một cột dữ liệu hiển thị.',
    });
    expect(store.writeImportColumns).not.toHaveBeenCalled();
  });

  it('staff bỏ ẩn cột nhạy cảm: 403; giữ ẩn đủ ba cột thì lưu được', async () => {
    const { service, store } = createService();
    await expect(service.saveImportColumns(STAFF, { hidden: ['agency'] })).rejects.toMatchObject({
      status: 403,
      code: 'forbidden',
      message: 'Chỉ tài khoản admin mới được thay đổi hiển thị của mục này.',
    });
    expect(store.writeImportColumns).not.toHaveBeenCalled();

    await service.saveImportColumns(STAFF, { hidden: ['agency', ...SENSITIVE] });
    expect(store.writeImportColumns).toHaveBeenCalledWith('nv.lan', expect.objectContaining({ hidden: ['agency', ...SENSITIVE] }), 'nv.lan');
  });

  it('admin được bỏ ẩn cột Trạng thái', async () => {
    const { service, store } = createService();
    await service.saveImportColumns(ADMIN, { hidden: ['history', 'update'] });
    expect(savedColumns(store).hidden).toEqual(['history', 'update']);
  });

  it('chưa đăng nhập: 401; hidden là chuỗi: 400 invalid_request với câu tiếng Việt', async () => {
    const { service } = createService();
    await expect(service.saveImportColumns(null, { hidden: [] })).rejects.toMatchObject({
      status: 401,
      code: 'auth_required',
      message: 'Bạn cần đăng nhập để lưu cấu hình cột.',
    });
    await expect(service.saveImportColumns(ADMIN, { hidden: 'agency' })).rejects.toMatchObject({
      status: 400,
      code: 'invalid_request',
      message: 'Danh sách cột ẩn không hợp lệ.',
    });
  });

  it('Admin và admin dùng cùng khóa tài khoản', async () => {
    const { service, store } = createService();
    await service.saveImportColumns({ username: 'Admin', role: 'admin' }, { hidden: ['agency'] });
    await service.saveImportColumns(ADMIN, { hidden: ['mst'] });
    expect(store.writeImportColumns.mock.calls.map((call) => call[0])).toEqual(['admin', 'admin']);
  });
});

describe('UiPreferencesService.getImportColumns', () => {
  it('trả tài liệu đã lưu; staff luôn thấy ba cột nhạy cảm bị ẩn; chưa lưu thì {}', async () => {
    const { service, store } = createService();
    store.readLayout.mockResolvedValueOnce({ other: 1, importData: { columns: { hidden: ['agency'], version: 2, widths: {} } } });
    await expect(service.getImportColumns(STAFF)).resolves.toEqual({
      other: 1,
      importData: { columns: { hidden: ['agency', ...SENSITIVE], version: 2, widths: {} } },
    });
    await expect(service.getImportColumns(ADMIN)).resolves.toEqual({});
    await expect(service.getImportColumns(undefined)).rejects.toMatchObject({ status: 401 });
  });
});

describe('hàm thuần', () => {
  it('normalizeImportColumns chịu đầu vào rỗng', () => {
    expect(normalizeImportColumns({})).toEqual({ hidden: [], version: 2, widths: {} });
  });

  it('applySensitiveColumnDefaults chỉ thêm khi không phải admin', () => {
    const columns = { hidden: ['agency'], version: 2, widths: {} };
    expect(applySensitiveColumnDefaults(columns, true)).toBe(columns);
    expect(applySensitiveColumnDefaults(columns, false).hidden).toEqual(['agency', ...SENSITIVE]);
    expect(applyLayoutSensitiveDefaults({ x: 1 }, false)).toEqual({ x: 1 });
  });
});
