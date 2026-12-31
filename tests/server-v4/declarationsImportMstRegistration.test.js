import { officialEcus } from './fixtures/officialEcus.ts';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DeclarationsFileImportService } from '../../server-v4/src/modules/declarations/declarationsFileImportService.ts';
import { DeclarationsImportService } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';

const ACTOR = {
  username: 'importer',
  role: 'staff',
  name: 'Importer',
  permissions: { syncManage: true, importUpload: true },
  memberId: null,
  memberName: null,
  teamId: null,
  teamName: null,
};

function rawRow(overrides = {}) {
  return {
    so_tk: '10512345671', phan_luong: 'Xanh',
    date: '2026-02-14',
    mst: '0999000012',
    cong_ty: 'Công ty mới',
    loai_hinh: 'A11',
    ...overrides,
  };
}

function distinctRows() {
  return [
    rawRow({ so_tk: '10512345671' }),
    rawRow({ so_tk: '10512345672' }),
    rawRow({ so_tk: '10512345673', cong_ty: 'Công ty mới đổi tên' }),
    rawRow({ so_tk: '10512345674', mst: '0999000013', cong_ty: 'Công ty khác' }),
  ];
}

function createHarness({ port, licenseRules, licenseReconcile } = {}) {
  const store = {
    readEcusSyncConfig: vi.fn(async () => null),
    commitImportedDeclarations: vi.fn(async () => {}),
  };
  const repository = {
    listDeclarationsByKeys: vi.fn(async () => []),
    listDeclarations: vi.fn(async () => []),
    listDeclarationsBySoTk: vi.fn(async () => []),
    coerceDeclarationRecord: vi.fn((row) => row),
  };
  const runner = {
    async fetchReadiness(numbers) {
      const facts = await officialEcus('2026-02-14', '0999000012').fetchReadiness(numbers);
      return facts.map(fact => fact.number === '10512345674' ? { ...fact, mst: '0999000013' } : fact);
    },
  };
  const importService = new DeclarationsImportService(repository, store, runner, undefined, port, licenseRules, licenseReconcile);
  const fileImportService = new DeclarationsFileImportService(importService, store, undefined, port, licenseReconcile);
  return { store, repository, importService, fileImportService };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('MST registration after declaration import commits', () => {
  it('file commit reports two registrations and passes the distinct committed (mst, company) items with source file', async () => {
    const port = { register: vi.fn(async () => 2) };
    const { fileImportService, store } = createHarness({ port });

    const result = await fileImportService.commitFileImport(ACTOR, { rows: distinctRows(), fileName: 'mst.xlsx' });

    expect(result.mstRegistration).toEqual({ added: 2, failed: false });
    expect(store.commitImportedDeclarations).toHaveBeenCalledTimes(1);
    expect(port.register).toHaveBeenCalledWith(
      [
        { mst: '0999000012', company: 'Công ty mới' },
        { mst: '0999000012', company: 'Công ty mới đổi tên' },
        { mst: '0999000013', company: 'Công ty khác' },
      ],
      'importer',
      'file',
    );
  });

  it('file commit keeps the import result and reports a failed registration when the port rejects', async () => {
    const error = new Error('registration database down');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const port = { register: vi.fn(async () => { throw error; }) };
    const { fileImportService } = createHarness({ port });

    const result = await fileImportService.commitFileImport(ACTOR, { rows: [rawRow()] });

    expect(result).toMatchObject({ fetched: 1, imported: 1, updated: 0, skipped: 0, reviewLocked: 0 });
    expect(result.mstRegistration).toEqual({ added: 0, failed: true });
    expect(warn).toHaveBeenCalledWith('[mst-register]', error);
  });

  it('file commit without a discovery port reports no registration and no failure', async () => {
    const { fileImportService } = createHarness();

    const result = await fileImportService.commitFileImport(ACTOR, { rows: [rawRow()] });

    expect(result.mstRegistration).toEqual({ added: 0, failed: false });
  });

  it('ECUS commit registers with source ecus only after the declaration commit resolves', async () => {
    const events = [];
    let finishCommit = null;
    const port = {
      register: vi.fn(async () => {
        events.push('register');
        return 1;
      }),
    };
    const { importService, store } = createHarness({ port });
    store.commitImportedDeclarations.mockImplementation(() => {
      events.push('commit:start');
      return new Promise((resolve) => {
        finishCommit = () => {
          events.push('commit:resolve');
          resolve();
        };
      });
    });

    const pending = importService.commitEcusImport(ACTOR, { rawRows: [rawRow()] });
    await vi.waitFor(() => {
      expect(store.commitImportedDeclarations).toHaveBeenCalledTimes(1);
    });
    expect(port.register).not.toHaveBeenCalled();

    finishCommit();
    const result = await pending;

    expect(events).toEqual(['commit:start', 'commit:resolve', 'register']);
    expect(port.register).toHaveBeenCalledWith([{ mst: '0999000012', company: 'Công ty mới' }], 'importer', 'ecus');
    expect(result.mstRegistration).toEqual({ added: 1, failed: false });
  });
});

describe('license reconcile after declaration import commits (B3)', () => {
  const makeSummary = (overrides = {}) => ({
    checked: 3,
    changed: 3,
    stamped: 0,
    skippedNoSource: 0,
    skippedReviewed: 0,
    skippedManual: 0,
    skippedBeforeApplyFrom: 0,
    alreadyCurrent: 0,
    ruleStamp: 'rule-v2@2026-01-01',
    ruleSetName: 'Rule v2',
    failed: null,
    ...overrides,
  });
  const rows3 = () => ['10512345681', '10512345682', '10512345683'].map((so_tk) => rawRow({ so_tk, nhanh: 'HN' }));
  const keys3 = ['10512345681_HN', '10512345682_HN', '10512345683_HN'];
  const makeReconcilePort = (summary = makeSummary()) => ({ reconcileKeys: vi.fn(async () => summary) });

  it('ECUS commit calls reconcileKeys once with the three committed keys and returns the summary', async () => {
    const summary = makeSummary();
    const licenseReconcile = makeReconcilePort(summary);
    const { importService } = createHarness({ licenseReconcile });

    const result = await importService.commitEcusImport(ACTOR, { rawRows: rows3() });

    expect(licenseReconcile.reconcileKeys).toHaveBeenCalledTimes(1);
    expect(licenseReconcile.reconcileKeys).toHaveBeenCalledWith(keys3, { mode: 'import', actor: 'importer' });
    expect(result.licenseReconcile).toEqual(summary);
  });

  it('ECUS commit still succeeds when the reconcile summary carries failed', async () => {
    const summary = makeSummary({ failed: 'Máy chủ gặp lỗi khi đối chiếu giấy phép.' });
    const licenseReconcile = makeReconcilePort(summary);
    const { importService } = createHarness({ licenseReconcile });

    const result = await importService.commitEcusImport(ACTOR, { rawRows: rows3() });

    expect(result).toMatchObject({ imported: 3, updated: 0 });
    expect(result.licenseReconcile).toEqual(summary);
  });

  it('ECUS commit without the dependency returns licenseReconcile null', async () => {
    const { importService } = createHarness();

    const result = await importService.commitEcusImport(ACTOR, { rawRows: rows3() });

    expect(result.licenseReconcile).toBeNull();
  });

  it('ECUS commit still succeeds when reconcileKeys rejects unexpectedly', async () => {
    const error = new Error('reconcile store down');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const licenseReconcile = { reconcileKeys: vi.fn(async () => { throw error; }) };
    const { importService } = createHarness({ licenseReconcile });

    const result = await importService.commitEcusImport(ACTOR, { rawRows: rows3() });

    expect(result).toMatchObject({ imported: 3, updated: 0 });
    expect(result.licenseReconcile.failed).toBe('Máy chủ gặp lỗi khi đối chiếu giấy phép.');
  });

  it('file commit reconciles the committed keys and returns the summary', async () => {
    const summary = makeSummary();
    const licenseReconcile = makeReconcilePort(summary);
    const { fileImportService } = createHarness({ licenseReconcile });

    const result = await fileImportService.commitFileImport(ACTOR, { rows: rows3(), fileName: 'licenses.xlsx' });

    expect(licenseReconcile.reconcileKeys).toHaveBeenCalledTimes(1);
    expect(licenseReconcile.reconcileKeys).toHaveBeenCalledWith(keys3, { mode: 'import', actor: 'importer' });
    expect(result.licenseReconcile).toEqual(summary);
  });
});
