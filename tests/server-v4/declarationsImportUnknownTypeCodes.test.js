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
    cong_ty: 'Công ty thử',
    loai_hinh: 'A11',
    ...overrides,
  };
}

function ruleSetWithGroups(codesByGroup) {
  const groups = {};
  for (const [key, codes] of Object.entries(codesByGroup)) {
    groups[key] = { key, title: key, description: '', codes, base: 1, perItem: 0, tierMode: 'per_item', tiers: [] };
  }
  return {
    id: 'rule-test',
    name: 'Rule test',
    description: '',
    applyFrom: '',
    updatedAt: '2026-01-01T00:00:00.000Z',
    groups,
    license: { points: 0, perLine: 0 },
    bonuses: {},
  };
}

function licenseRulesReturning(ruleSet) {
  return { load: vi.fn(async () => ({ ruleSet, stamp: 'rule-test@2026', applyFrom: '', timeline: [] })) };
}

function createHarness({ licenseRules } = {}) {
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
  const importService = new DeclarationsImportService(repository, store, officialEcus('2026-02-14', '0999000012'), undefined, undefined, licenseRules);
  const fileImportService = new DeclarationsFileImportService(importService, store, undefined, undefined, undefined, licenseRules);
  return { store, repository, importService, fileImportService };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('unknownTypeCodes in import commit results (spec unknown-type-codes R2.3)', () => {
  it('file commit with an E54 row returns unknownTypeCodes with that code and count', async () => {
    const licenseRules = licenseRulesReturning(ruleSetWithGroups({ group3: ['A11', 'A12'] }));
    const { fileImportService } = createHarness({ licenseRules });

    const result = await fileImportService.commitFileImport(ACTOR, {
      rows: [rawRow({ loai_hinh: 'E54' }), rawRow({ so_tk: '10512345672', loai_hinh: 'A11' })],
      fileName: 'tk.xlsx',
    });

    expect(Array.isArray(result.unknownTypeCodes)).toBe(true);
    expect(result.unknownTypeCodes).toHaveLength(1);
    expect(result.unknownTypeCodes[0]).toMatchObject({ code: 'E54', count: 1 });
  });

  it('file commit counts repeated rows of the same unknown code', async () => {
    const licenseRules = licenseRulesReturning(ruleSetWithGroups({ group3: ['A11'] }));
    const { fileImportService } = createHarness({ licenseRules });

    const result = await fileImportService.commitFileImport(ACTOR, {
      rows: [
        rawRow({ loai_hinh: 'E54' }),
        rawRow({ so_tk: '10512345672', loai_hinh: 'E54' }),
        rawRow({ so_tk: '10512345673', loai_hinh: 'e54' }),
      ],
      fileName: 'tk.xlsx',
    });

    expect(result.unknownTypeCodes).toHaveLength(1);
    expect(result.unknownTypeCodes[0]).toMatchObject({ code: 'E54', count: 3 });
  });

  it('file commit of only known codes returns an empty list', async () => {
    const licenseRules = licenseRulesReturning(ruleSetWithGroups({ group3: ['A11'] }));
    const { fileImportService } = createHarness({ licenseRules });

    const result = await fileImportService.commitFileImport(ACTOR, { rows: [rawRow()], fileName: 'tk.xlsx' });

    expect(result.unknownTypeCodes).toEqual([]);
  });

  it('ecus commit with an E54 row returns unknownTypeCodes', async () => {
    const licenseRules = licenseRulesReturning(ruleSetWithGroups({ group3: ['A11'] }));
    const { importService } = createHarness({ licenseRules });

    const result = await importService.commitEcusImport(ACTOR, {
      rawRows: [rawRow({ loai_hinh: 'E54' })],
    });

    expect(result.unknownTypeCodes).toHaveLength(1);
    expect(result.unknownTypeCodes[0]).toMatchObject({ code: 'E54', count: 1 });
  });

  it('a failing classifier returns an empty list and the commit still succeeds', async () => {
    const licenseRules = { load: vi.fn(async () => { throw new Error('rules database down'); }) };
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const warnLog = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { fileImportService, store } = createHarness({ licenseRules });

    const result = await fileImportService.commitFileImport(ACTOR, { rows: [rawRow({ loai_hinh: 'E54' })], fileName: 'tk.xlsx' });

    expect(result).toMatchObject({ imported: 1 });
    expect(result.unknownTypeCodes).toEqual([]);
    expect(store.commitImportedDeclarations).toHaveBeenCalledTimes(1);
    const logged = [...errorLog.mock.calls, ...warnLog.mock.calls].flat().some(
      (entry) => typeof entry === 'string' && entry.includes('[unknown-type-codes]'),
    );
    expect(logged).toBe(true);
  });

  it('commit without a licenseRules port returns an empty list', async () => {
    const { fileImportService } = createHarness();

    const result = await fileImportService.commitFileImport(ACTOR, { rows: [rawRow({ loai_hinh: 'E54' })], fileName: 'tk.xlsx' });

    expect(result.unknownTypeCodes).toEqual([]);
  });
});
