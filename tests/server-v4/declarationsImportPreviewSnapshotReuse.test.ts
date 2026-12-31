import { officialEcus } from './fixtures/officialEcus.ts';
import { describe, expect, it, vi } from 'vitest';

import { DeclarationsHttpError } from '../../server-v4/src/modules/declarations/declarationsService.ts';
import { DeclarationsImportService } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';
import { computeRawRowsHash } from '../../server-v4/src/modules/declarations/declarationsImportPreviewPayload.ts';
import { ImportSnapshotCache } from '../../server-v4/src/modules/declarations/declarationsImportSnapshotCache.ts';

const ACTOR = {
  username: 'sync-user',
  permissions: { syncManage: true },
};

const rangeA = { from: '2026-01-01', to: '2026-01-31' };
const rangeB = { from: '2026-02-01', to: '2026-02-28' };

function ecusRow(soTk: string) {
  return {
    so_tk: soTk,
    phan_luong: 'Xanh', ngay_dang_ky: '2026-01-15',
    loai_hinh: 'A11',
    mst: '0100000001',
    cong_ty: 'Công ty A',
    muc_hang: 1,
    license_count: 0,
    license_codes: '',
    co_count_num: 0,
    ma_hq: '03',
    ten_hq: 'HQ',
  };
}

function createHarness(rows: unknown[] = [ecusRow('10865541563')], options: { limited?: boolean } = {}) {
  let fetchCount = 0;
  const rawRows = rows;
  const runner = {
    ...officialEcus('2026-01-15', '0100000001'),
    fetch: vi.fn(async (range, opts) => {
      fetchCount += 1;
      const limit = opts?.limit;
      const limited =
        options.limited ?? (typeof limit === 'number' && limit >= 0 && rawRows.length > limit);
      const rowsOut = limited && typeof limit === 'number' ? rawRows.slice(0, limit) : rawRows;
      return {
        rawRows: rowsOut,
        fetched: rawRows.length,
        limited,
        range,
      };
    }),
    fetchInventory: vi.fn(async () => []),
    fetchOperators: vi.fn(async () => []),
  };
  const commitImportedDeclarations = vi.fn(async () => {});
  const store = {
    readEcusSyncConfig: vi.fn(async () => null),
    commitImportedDeclarations,
  };
  const repository = {
    listDeclarationsByKeys: vi.fn(async () => []),
    listDeclarations: vi.fn(async () => []),
    coerceDeclarationRecord: (row: unknown) => row,
  };
  const snapshotCache = new ImportSnapshotCache();
  const importService = new DeclarationsImportService(
    repository,
    store,
    runner,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    snapshotCache,
  );
  return { importService, runner, store, getFetchCount: () => fetchCount, snapshotCache };
}

describe('preview snapshot reuse (S2)', () => {
  it('1 — preview rồi commit cùng hash/range/bộ lọc', async () => {
    const rows = [ecusRow('10865541563')];
    const { importService, getFetchCount, store } = createHarness(rows);

    const preview = await importService.previewEcusImport(ACTOR, { rangeInput: rangeA });
    const result = await importService.commitEcusImport(ACTOR, {
      rangeInput: rangeA,
      previewHash: preview.previewHash,
    });

    expect(getFetchCount()).toBe(1);
    expect(result.usedPreviewSnapshot).toBe(true);
    expect(store.commitImportedDeclarations.mock.calls[0][0].entries.length).toBe(preview.rows.length);
  });

  it('2 — previewHash đúng nhưng cache rỗng', async () => {
    const rows = [ecusRow('10865541564')];
    const hash = computeRawRowsHash(rows);
    const { importService, getFetchCount } = createHarness(rows);

    const result = await importService.commitEcusImport(ACTOR, {
      rangeInput: rangeA,
      previewHash: hash,
    });

    expect(getFetchCount()).toBe(1);
    expect(result.usedPreviewSnapshot).toBe(false);
  });

  it('3 — cache rỗng và hash không khớp ECUS', async () => {
    const { importService } = createHarness([ecusRow('10865541565')]);

    try {
      await importService.commitEcusImport(ACTOR, {
        rangeInput: rangeA,
        previewHash: 'stale-hash',
      });
      expect.fail('expected preview_stale');
    } catch (error) {
      expect(error).toBeInstanceOf(DeclarationsHttpError);
      expect(error).toMatchObject({ statusCode: 409, code: 'preview_stale' });
    }
  });

  it('4 — preview range A, commit range B cùng hash', async () => {
    const rows = [ecusRow('10865541566')];
    const { importService, getFetchCount } = createHarness(rows);
    const preview = await importService.previewEcusImport(ACTOR, { rangeInput: rangeA });

    await importService.commitEcusImport(ACTOR, {
      rangeInput: rangeB,
      previewHash: preview.previewHash,
    });

    expect(getFetchCount()).toBe(2);
  });

  it('5 — preview limited không lưu snapshot', async () => {
    const rows = [ecusRow('10865541567'), ecusRow('10865541568')];
    const { importService, getFetchCount } = createHarness(rows, { limited: true });
    const preview = await importService.previewEcusImport(ACTOR, { rangeInput: rangeA }, { limit: 1 });
    expect(preview.limited).toBe(true);

    await importService.commitEcusImport(ACTOR, { rangeInput: rangeA });

    expect(getFetchCount()).toBe(2);
  });

  it('6 — commit thành công xóa snapshot; commit lần hai gọi fetch', async () => {
    const rows = [ecusRow('10865541569')];
    const { importService, getFetchCount } = createHarness(rows);
    const preview = await importService.previewEcusImport(ACTOR, { rangeInput: rangeA });

    await importService.commitEcusImport(ACTOR, {
      rangeInput: rangeA,
      previewHash: preview.previewHash,
    });
    expect(getFetchCount()).toBe(1);

    await importService.commitEcusImport(ACTOR, {
      rangeInput: rangeA,
      previewHash: preview.previewHash,
    });
    expect(getFetchCount()).toBe(2);
  });

  it('7 — store lỗi lần đầu, thử lại không fetch thêm', async () => {
    const rows = [ecusRow('10865541570')];
    const { importService, getFetchCount, store } = createHarness(rows);
    const preview = await importService.previewEcusImport(ACTOR, { rangeInput: rangeA });

    store.commitImportedDeclarations.mockRejectedValueOnce(new Error('db down'));
    await expect(
      importService.commitEcusImport(ACTOR, {
        rangeInput: rangeA,
        previewHash: preview.previewHash,
      }),
    ).rejects.toThrow('db down');

    store.commitImportedDeclarations.mockResolvedValueOnce(undefined);
    await importService.commitEcusImport(ACTOR, {
      rangeInput: rangeA,
      previewHash: preview.previewHash,
    });

    expect(getFetchCount()).toBe(1);
  });

  it('8 — commit không previewHash sau preview vẫn fetch', async () => {
    const { importService, getFetchCount } = createHarness([ecusRow('10865541571')]);
    await importService.previewEcusImport(ACTOR, { rangeInput: rangeA });
    const result = await importService.commitEcusImport(ACTOR, { rangeInput: rangeA });

    expect(getFetchCount()).toBe(2);
    expect(result.usedPreviewSnapshot).toBe(false);
  });

  it('9 — commit mang rawRows không gọi fetch', async () => {
    const rows = [ecusRow('10865541572')];
    const { importService, runner } = createHarness(rows);
    await importService.commitEcusImport(ACTOR, {
      rawRows: rows,
      rangeInput: rangeA,
      previewHash: computeRawRowsHash(rows),
    });
    expect(runner.fetch).not.toHaveBeenCalled();
  });
});
