import { officialEcus } from './fixtures/officialEcus.ts';
import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import { MANAGER_ROLE, getPermissionTemplate } from '../../packages/domain/src/accountRoles.js';
import { buildV4App } from '../../server-v4/src/index.ts';
import { declarationsModule } from '../../server-v4/src/modules/declarations/declarations.module.ts';
import { DeclarationsFileImportService } from '../../server-v4/src/modules/declarations/declarationsFileImportService.ts';
import { DeclarationsImportService } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';
import { ImportSnapshotCache } from '../../server-v4/src/modules/declarations/declarationsImportSnapshotCache.ts';

const ACTOR = {
  username: 'sync-user',
  permissions: { syncManage: true, importUpload: true },
};

const DELETED_A = '10512345671';
const DELETED_B = '10512345672';
const KEY_A = `${DELETED_A}_1`;
const KEY_B = `${DELETED_B}_1`;

const ECUS_COMMIT = '/api/v4/declarations/imports/ecus-commit';
const FILE_COMMIT = '/api/v4/declarations/imports/file-commit';
const TEST_CSRF_TOKEN = 'test-csrf-token';

function rawRow(soTk: string) {
  return {
    so_tk: soTk, phan_luong: 'Xanh',
    nhanh: '1',
    date: '2026-05-08',
    mst: '0100000001',
    loai_hinh: 'A11',
  };
}

function createHarness(options: { withRunner?: boolean } = {}) {
  const deleted = new Set([KEY_A, KEY_B]);
  const commitImportedDeclarations = vi.fn(async () => {});
  const store = {
    readEcusSyncConfig: vi.fn(async () => null),
    commitImportedDeclarations,
  };
  const repository = {
    listDeclarationsByKeys: vi.fn(async () => []),
    listDeclarations: vi.fn(async () => []),
    listDeclarationsBySoTk: vi.fn(async () => []),
    coerceDeclarationRecord: (row: unknown) => row,
    listDeletedDeclarationKeys: vi.fn(async (keys: string[]) => keys.filter((key) => deleted.has(key))),
  };
  let fetchCount = 0;
  const runner = options.withRunner
    ? {
        fetch: vi.fn(async (range: { from?: string; to?: string }) => {
          fetchCount += 1;
          return {
            rawRows: [rawRow(DELETED_A), rawRow(DELETED_B)],
            fetched: 2,
            limited: false,
            range,
          };
        }),
        fetchInventory: vi.fn(async () => []),
        fetchOperators: vi.fn(async () => []),
      }
    : null;
  const importService = new DeclarationsImportService(
    repository as never,
    store as never,
    { ...runner, ...officialEcus('2026-05-08', '0100000001') } as never,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    new ImportSnapshotCache(),
  );
  const fileImportService = new DeclarationsFileImportService(importService, store as never);
  return {
    importService,
    repository,
    fileImportService,
    store,
    getFetchCount: () => fetchCount,
  };
}

function sentKeys(store: { commitImportedDeclarations: ReturnType<typeof vi.fn> }): string[] {
  const entries = store.commitImportedDeclarations.mock.calls[0]?.[0]?.entries ?? [];
  return entries.map((entry: { key: string }) => entry.key);
}

describe('commit bỏ tờ khai đã xóa khi không khôi phục (lô G)', () => {
  it('từ chối khôi phục khi có thêm tờ bị xóa từ lúc xem trước, kể cả có lượt xem mới cùng dữ liệu nguồn', async () => {
    const { repository, importService, store } = createHarness({ withRunner: true });
    const rangeInput = { from: '2026-05-01', to: '2026-05-08' };
    repository.listDeletedDeclarationKeys.mockResolvedValueOnce([KEY_A]);
    const first = await importService.previewEcusImport(ACTOR, { rangeInput });
    const second = await importService.previewEcusImport(ACTOR, { rangeInput });
    await expect(importService.commitEcusImport(ACTOR, { rangeInput, previewHash: first.previewHash, restoreDeleted: true }))
      .rejects.toMatchObject({ code: 'preview_stale' });
    expect(store.commitImportedDeclarations).not.toHaveBeenCalled();
    expect(await importService.commitEcusImport(ACTOR, { rangeInput, previewHash: second.previewHash, restoreDeleted: true }))
      .toMatchObject({ restored: 2 });
  });

  it('tách số lượt cập nhật phụ thuộc khôi phục ra khỏi tổng lúc xem trước', async () => {
    const { importService } = createHarness();
    const rawRows = [{ ...rawRow(DELETED_A), cong_ty: 'A' }, { ...rawRow(DELETED_A), cong_ty: 'B' }];
    const { summary } = await importService.previewEcusImport(ACTOR, { rawRows });
    expect(summary).toMatchObject({ restored: 1, restoreUpdates: 1, toInsert: 1, toUpdate: 1 });
  });

  it('ECUS kiểm tra nhật ký lúc xem trước và ghi, nhận cả nhánh trống và không chặn nhánh khác', async () => {
    const { importService, repository, store } = createHarness();
    repository.listDeletedDeclarationKeys.mockImplementation(async (_keys: string[], includeHard?: boolean) =>
      includeHard ? [KEY_A, DELETED_B + '_'] : []);
    const rawRows = [rawRow(DELETED_A), { ...rawRow(DELETED_A), nhanh: '2' }, { ...rawRow(DELETED_B), nhanh: '' }];
    const preview = await importService.previewEcusImport(ACTOR, { rawRows });
    expect(preview.summary?.restored).toBe(2);
    expect(await importService.commitEcusImport(ACTOR, { rawRows })).toMatchObject({ imported: 1, deletedSkipped: 2 });
    expect(sentKeys(store)).toEqual([DELETED_A + '_2']);
    store.commitImportedDeclarations.mockClear();
    expect(await importService.commitEcusImport(ACTOR, { rawRows, restoreDeleted: true })).toMatchObject({ imported: 3, restored: 2 });
    expect(sentKeys(store)).toContain(DELETED_B + '_');
  });

  it('ECUS thiếu nhánh sẽ nhận ra tờ đã xóa có một nhánh duy nhất', async () => {
    const { importService, repository, store } = createHarness();
    repository.listDeletedDeclarationKeys.mockResolvedValue([KEY_A]);
    const rawRows = [{ ...rawRow(DELETED_A), nhanh: '' }];
    await importService.commitEcusImport(ACTOR, { rawRows });
    expect(sentKeys(store)).toEqual([]);
    store.commitImportedDeclarations.mockClear();
    await importService.commitEcusImport(ACTOR, { rawRows, restoreDeleted: true });
    expect(sentKeys(store)).toEqual([KEY_A]);
  });

  it('G7 — commit ECUS restoreDeleted false bỏ 2 dòng insert trùng tờ đã xóa mềm', async () => {
    const { importService, store } = createHarness();
    const result = await importService.commitEcusImport(ACTOR, {
      rawRows: [rawRow(DELETED_A), rawRow(DELETED_B)],
      restoreDeleted: false,
    });

    expect(sentKeys(store)).toEqual([]);
    expect(result.imported).toBe(0);
    expect(result.skipped).toBe(2);
    expect(result.deletedSkipped).toBe(2);
    expect(result.restored).toBe(0);
  });

  it('ECUS không gửi lựa chọn thì giữ nguyên tờ đã xóa, vẫn nhập tờ mới', async () => {
    const { importService, store } = createHarness();
    const result = await importService.commitEcusImport(ACTOR, {
      rawRows: [rawRow(DELETED_A), rawRow('10512345673')],
    });
    expect(sentKeys(store)).toEqual(['10512345673_1']);
    expect(result).toMatchObject({ imported: 1, updated: 0, deletedSkipped: 1, skipped: 1, restored: 0 });
  });

  it('không khôi phục cả khi dòng trùng sinh thêm lệnh cập nhật cho cùng tờ', async () => {
    const { importService, store } = createHarness();
    const result = await importService.commitEcusImport(ACTOR, {
      rawRows: [{ ...rawRow(DELETED_A), cong_ty: 'A' }, { ...rawRow(DELETED_A), cong_ty: 'B' }],
      restoreDeleted: false,
    });
    expect(sentKeys(store)).toEqual([]);
    expect(result).toMatchObject({ imported: 0, updated: 0, restored: 0, deletedSkipped: 1, skipped: 2 });
  });

  it('G8 — ECUS chỉ khôi phục khi đã chọn rõ ràng', async () => {
    const { importService, store } = createHarness();
    const result = await importService.commitEcusImport(ACTOR, {
      rawRows: [rawRow(DELETED_A), rawRow(DELETED_B)],
      restoreDeleted: true,
    });

    expect(sentKeys(store).sort()).toEqual([KEY_A, KEY_B].sort());
    expect(result.imported).toBe(2);
    expect(result.skipped).toBe(0);
    expect(result.deletedSkipped).toBe(0);
    expect(result.restored).toBe(2);
  });

  it('G9 — file-commit restoreDeleted false bỏ đúng 2 dòng đã xóa', async () => {
    const { fileImportService, store } = createHarness();
    const result = await fileImportService.commitFileImport(ACTOR, {
      rows: [rawRow(DELETED_A), rawRow(DELETED_B)],
      fileName: 'da-xoa.xlsx',
      restoreDeleted: false,
    });

    expect(sentKeys(store)).toEqual([]);
    expect(result.imported).toBe(0);
    expect(result.skipped).toBe(2);
    expect(result.deletedSkipped).toBe(2);
    expect(result.restored).toBe(0);
  });

  it.each([['', '02'], ['02', '']])('Excel nhận diện bản đã xóa khi nhánh lưu %j và nhánh file %j', async (oldBranch, fileBranch) => {
    const { fileImportService, repository, store } = createHarness();
    const originalKey = `${DELETED_A}_${oldBranch}`;
    repository.listDeletedDeclarationKeys.mockResolvedValue([originalKey]);
    const rows = [{ ...rawRow(DELETED_A), nhanh: fileBranch }];
    const preview = await fileImportService.previewFileImport(ACTOR, { rows });
    expect(preview.summary.restored).toBe(1);
    expect(preview.rows[0]).toMatchObject({ key: originalKey, nhanh: oldBranch, date: '2026-05-08' });
    const request = { rows, previewHash: preview.previewHash };
    expect(await fileImportService.commitFileImport(ACTOR, { ...request, restoreDeleted: false }))
      .toMatchObject({ deletedSkipped: 1, restored: 0, imported: 0 });
    expect(sentKeys(store)).toEqual([]);
    store.commitImportedDeclarations.mockClear();
    expect(await fileImportService.commitFileImport(ACTOR, { ...request, restoreDeleted: true }))
      .toMatchObject({ restored: 1, imported: 1 });
    expect(sentKeys(store)).toEqual([originalKey]);
    expect(repository.listDeletedDeclarationKeys).not.toHaveBeenCalledWith(expect.anything(), true);
  });

  it.each([[['01', '02'], ''], [['01'], '02'], [['', '03'], '02']])(
    'Excel báo đối chiếu khi có các nhánh đã xóa %j và file ghi %j', async (archiveBranches, branch) => {
      const { fileImportService, repository, store } = createHarness();
      repository.listDeletedDeclarationKeys.mockResolvedValue(archiveBranches.map(value => `${DELETED_A}_${value}`));
      const rows = [{ ...rawRow(DELETED_A), nhanh: branch }];
      const preview = await fileImportService.previewFileImport(ACTOR, { rows });
      expect(preview.summary).toMatchObject({ invalid: 1, toInsert: 0, restored: 0 });
      expect(preview.issues).toMatchObject([{ code: 'deleted_branch_conflict', severity: 'error', rowNumber: 1 }]);
      await fileImportService.commitFileImport(ACTOR, { rows, previewHash: preview.previewHash, restoreDeleted: true });
      expect(sentKeys(store)).toEqual([]);
    },
  );

  it('Excel phải xem lại khi nhánh của bản cần khôi phục thay đổi sau bản xem trước', async () => {
    const { fileImportService, repository, store } = createHarness();
    repository.listDeletedDeclarationKeys.mockResolvedValueOnce([DELETED_A + '_']).mockResolvedValueOnce([KEY_A]);
    const rows = [rawRow(DELETED_A)];
    const preview = await fileImportService.previewFileImport(ACTOR, { rows });
    await expect(fileImportService.commitFileImport(ACTOR, { rows, previewHash: preview.previewHash, restoreDeleted: true }))
      .rejects.toMatchObject({ code: 'preview_stale' });
    expect(store.commitImportedDeclarations).not.toHaveBeenCalled();
  });

  it('Excel không gộp hai nhánh nguồn khác nhau vào cùng một tờ đã xóa có nhánh trống', async () => {
    const { fileImportService, repository, store } = createHarness();
    repository.listDeletedDeclarationKeys.mockResolvedValue([DELETED_A + '_']);
    const rows = ['01', '02'].map(nhanh => ({ ...rawRow(DELETED_A), nhanh }));
    const preview = await fileImportService.previewFileImport(ACTOR, { rows });
    expect(preview.summary).toMatchObject({ invalid: 2, toInsert: 0, restored: 0 });
    await fileImportService.commitFileImport(ACTOR, { rows, previewHash: preview.previewHash, restoreDeleted: true });
    expect(sentKeys(store)).toEqual([]);
  });

  it('G10 — commit dùng ảnh chụp và restoreDeleted false vẫn dùng ảnh chụp, bỏ đúng 2 dòng', async () => {
    const { importService, store, getFetchCount } = createHarness({ withRunner: true });
    const range = { from: '2026-05-01', to: '2026-05-08' };
    const preview = await importService.previewEcusImport(ACTOR, { rangeInput: range });

    const result = await importService.commitEcusImport(ACTOR, {
      rangeInput: range,
      previewHash: preview.previewHash,
      restoreDeleted: false,
    });

    expect(getFetchCount()).toBe(1);
    expect(result.usedPreviewSnapshot).toBe(true);
    expect(sentKeys(store)).toEqual([]);
    expect(result.imported).toBe(0);
    expect(result.skipped).toBe(2);
    expect(result.deletedSkipped).toBe(2);
    expect(result.restored).toBe(0);
  });
});

describe('schema route restoreDeleted (lô G)', () => {
  it('G11 — restoreDeleted nhận boolean, giá trị khác thì 400', async () => {
    const deleted = new Set([KEY_A, KEY_B]);
    const commitImportedDeclarations = vi.fn(async () => {});
    const app = buildV4App({
      modules: [declarationsModule],
      declarations: { ecusImportRunner: officialEcus('2026-05-08', '0100000001') as never },
      persistence: {
        mode: 'postgres',
        sourceKind: 'relational-store',
        declarationsReader: {
          getSourceKind: () => 'relational-store',
          getHotPathKeys: () => [],
          getLegacyDbFile: () => null,
          readDeclarationRows: vi.fn(async () => []),
          readDeletedDeclarationKeys: vi.fn(async (keys: string[]) => keys.filter((key) => deleted.has(key))),
        },
        declarationsStore: {
          readEcusSyncConfig: vi.fn(async () => null),
          commitImportedDeclarations,
        },
        declarationsImportJobStore: {
          async writeJob() {},
          async readJob() {
            return null;
          },
          async listJobs() {
            return [];
          },
          async deleteJob() {},
        },
        authStore: createAuthStore(),
        dispose: async () => {},
      },
    });
    const headers = sessionHeaders('session-manager');
    const rows = [rawRow(DELETED_A), rawRow(DELETED_B)];

    const ecusBad = await request(app).post(ECUS_COMMIT).set(headers).send({ rawRows: rows, restoreDeleted: 'no' });
    expect(ecusBad.status).toBe(400);

    const fileBad = await request(app).post(FILE_COMMIT).set(headers).send({ rows, restoreDeleted: 1 });
    expect(fileBad.status).toBe(400);
    expect(commitImportedDeclarations).not.toHaveBeenCalled();

    const ecusOk = await request(app).post(ECUS_COMMIT).set(headers).send({ rawRows: rows, restoreDeleted: false });
    expect(ecusOk.status).toBe(200);
    expect(ecusOk.body.result).toMatchObject({ imported: 0, skipped: 2, deletedSkipped: 2, restored: 0 });

    const fileOk = await request(app).post(FILE_COMMIT).set(headers).send({ rows, restoreDeleted: true });
    expect(fileOk.status).toBe(200);
    expect(fileOk.body.result.deletedSkipped).toBe(0);
    expect(fileOk.body.result.restored).toBe(2);
  });
});

function createAuthStore() {
  const account = {
    username: 'manager',
    passwordHash: 'unused-for-route-tests',
    role: MANAGER_ROLE,
    name: 'manager',
    permissions: { ...getPermissionTemplate(MANAGER_ROLE), syncManage: true, importUpload: true },
    memberId: null,
    memberName: null,
    teamId: null,
    teamName: null,
    updatedAt: '2026-03-14T00:00:00.000Z',
  };
  return {
    async listAccounts() {
      return [account];
    },
    async saveAccounts() {},
    async readSession(token: string) {
      if (token !== 'session-manager') return null;
      return { token, username: 'manager', createdAt: Date.now(), expiresAt: Date.now() + 60_000 };
    },
    async createSession() {
      throw new Error('not used');
    },
    async deleteSession() {},
    async deleteSessionsForUser() {},
  };
}

function sessionHeaders(sessionToken: string) {
  return {
    Cookie: `kpi_session=${sessionToken}; kpi_csrf=${TEST_CSRF_TOKEN}`,
    'X-CSRF-Token': TEST_CSRF_TOKEN,
  };
}
