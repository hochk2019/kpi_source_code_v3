import { officialEcus } from './fixtures/officialEcus.ts';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import Database from 'better-sqlite3';
import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';

import { DeclarationsImportService } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';
import { DeclarationsRepository } from '../../server-v4/src/modules/declarations/DeclarationsRepository.ts';
import { SqliteDeclarationsStore } from '../../server-v4/src/modules/declarations/sqliteDeclarationsStore.ts';
import {
  readCanonicalSqliteDeclarationRows,
  replaceCanonicalSqliteDeclarationRows,
} from '../../server-v4/src/modules/declarations/sqliteDeclarationRowsTable.ts';
import { SqliteBusinessSnapshotReader } from '../../server-v4/src/persistence/sqliteBusinessSnapshotReader.ts';

const TEMP_DIRECTORIES: string[] = [];
const ACTOR = { username: 'suffix-merge-test', permissions: { syncManage: true } };
const BASE11 = '10865541563';
const BRANCH = 'HN';
const KEY = `${BASE11}_${BRANCH}`;
type Suffix = '0' | '2';

const singleVersionDeclarationArb = fc.uniqueArray(
  fc.tuple(
    fc.integer({ min: 10_000_000_000, max: 99_999_999_999 }).map(String),
    fc.constantFrom<Suffix>('0', '2'),
    fc.constantFrom('HN', 'HCM'),
  ),
  {
    minLength: 1,
    maxLength: 4,
    selector: ([base11, _suffix, branch]) => `${base11}_${branch}`,
  },
);

const declarationVersionSuffixesArb = fc.uniqueArray(
  fc.integer({ min: 0, max: 20 }),
  { minLength: 2, maxLength: 6 },
);

afterEach(() => {
  while (TEMP_DIRECTORIES.length > 0) {
    const directory = TEMP_DIRECTORIES.pop();
    if (directory) {
      fs.rmSync(directory, { force: true, recursive: true });
    }
  }
});

describe('ECUS declaration suffix merge reproduction', () => {
  it('keeps the greatest suffix across sequential ECUS imports (scenario B)', async () => {
    const harness = createImportHarness();

    await harness.service.commitEcusImport(ACTOR, { rawRows: [rawDeclaration('0')] });
    await harness.service.commitEcusImport(ACTOR, { rawRows: [rawDeclaration('2')] });

    expect(readRow(harness.dbFile)).toMatchObject({
      so_tk_full: `${BASE11}2`,
      so_tk_suffix: '2',
    });
    expect(readRows(harness.dbFile)).toHaveLength(1);
  });

  it('keeps the greatest suffix when both versions arrive in one batch (scenario C)', async () => {
    const harness = createImportHarness();

    await harness.service.commitEcusImport(ACTOR, {
      rawRows: [rawDeclaration('0', { num_items: 1 })],
    });
    const summary = await harness.service.commitEcusImport(ACTOR, {
      rawRows: [rawDeclaration('0', { num_items: 2 }), rawDeclaration('2', { num_items: 2 })],
    });

    expect(summary).toMatchObject({ fetched: 2, imported: 0, updated: 1, skipped: 1, reviewLocked: 0 });
    expect(readRow(harness.dbFile)).toMatchObject({
      so_tk_full: `${BASE11}2`,
      so_tk_suffix: '2',
    });
    expect(readRows(harness.dbFile)).toHaveLength(1);
  });
});

describe('ECUS declaration suffix merge preservation', () => {
  it('preserves the observed result when suffix 2 is processed before suffix 0 (scenario A)', async () => {
    const harness = createImportHarness();

    const summary = await harness.service.commitEcusImport(ACTOR, {
      rawRows: [rawDeclaration('2'), rawDeclaration('0')],
    });

    expect(summary).toMatchObject({ imported: 1, updated: 0, skipped: 1, reviewLocked: 0 });
    expect(readRow(harness.dbFile)).toMatchObject({
      key: KEY,
      so_tk: BASE11,
      so_tk_full: `${BASE11}2`,
      so_tk_suffix: '2',
    });
    expect(readRows(harness.dbFile)).toHaveLength(1);
  });

  it('derives the suffix from digits when a formatted declaration number is imported first', async () => {
    const harness = createImportHarness();
    const formattedNumber = `${BASE11.slice(0, 3)}-${BASE11.slice(3, 8)} ${BASE11.slice(8)}2`;

    await harness.service.commitEcusImport(ACTOR, {
      rawRows: [rawDeclaration('2', { so_tk: formattedNumber })],
    });

    expect(readRow(harness.dbFile)).toMatchObject({
      key: KEY,
      so_tk: BASE11,
      so_tk_full: formattedNumber,
      so_tk_suffix: '2',
    });
  });

  it('preserves observed single-version records and import summaries across generated declarations', async () => {
    await fc.assert(
      fc.asyncProperty(singleVersionDeclarationArb, async (declarations) => {
        const harness = createImportHarness();
        const rawRows = declarations.map(([base11, suffix, branch]) =>
          rawDeclarationFor(base11, suffix, { nhanh: branch }),
        );

        const summary = await harness.service.commitEcusImport(ACTOR, { rawRows });
        const rows = readRows(harness.dbFile);

        expect(summary).toMatchObject({
          fetched: rawRows.length,
          imported: rawRows.length,
          updated: 0,
          skipped: 0,
          reviewLocked: 0,
        });
        expect(rows).toHaveLength(rawRows.length);
        for (const [base11, suffix, branch] of declarations) {
          expect(rows).toContainEqual(expect.objectContaining({
            key: `${base11}_${branch}`,
            so_tk: base11,
            so_tk_full: `${base11}${suffix}`,
            so_tk_suffix: suffix,
          }));
        }
      }),
      { numRuns: 20 },
    );
  });

  it('keeps the argmax suffix and argmax-record business fields for randomly ordered versions (Q3)', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 10_000_000_000, max: 99_999_999_999 }).map(String),
        fc.constantFrom('HN', 'HCM'),
        declarationVersionSuffixesArb,
        async (base11, branch, suffixes) => {
          const harness = createImportHarness();
          const initialAgency = `Initial Agency ${base11}`;
          const initialStaff = `Initial Staff ${base11}`;
          const initialTeam = `Initial Team ${base11}`;
          const initialLicenses = ['GP01', 'GP02'];
          const rawRows = suffixes.map((suffix, index) => rawDeclarationFor(base11, String(suffix), {
            nhanh: branch,
            agency: index === 0 ? initialAgency : `Incoming Agency ${index}`,
            license_codes: index === 0 ? initialLicenses : [`GP${index + 10}`],
            nhan_vien: index === 0 ? initialStaff : `Incoming Staff ${index}`,
            team: index === 0 ? initialTeam : `Incoming Team ${index}`,
          }));

          await harness.service.commitEcusImport(ACTOR, { rawRows });

          const rows = readRows(harness.dbFile);
          const greatestSuffix = String(Math.max(...suffixes));
          // Q3: chi dong suffix cao nhat trong batch duoc xu ly; cac dong con lai bi thay the
          // nen truong nghiep vu lay tu dong suffix cao nhat (khong phai dong dau tien).
          const argmaxIndex = suffixes.indexOf(Math.max(...suffixes));
          const agency = argmaxIndex === 0 ? initialAgency : `Incoming Agency ${argmaxIndex}`;
          const licenses = argmaxIndex === 0 ? initialLicenses : [`GP${argmaxIndex + 10}`];
          const staff = argmaxIndex === 0 ? initialStaff : `Incoming Staff ${argmaxIndex}`;
          const team = argmaxIndex === 0 ? initialTeam : `Incoming Team ${argmaxIndex}`;
          expect(rows).toHaveLength(1);
          expect(rows[0]).toMatchObject({
            key: `${base11}_${branch}`,
            so_tk: base11,
            so_tk_full: `${base11}${greatestSuffix}`,
            so_tk_suffix: greatestSuffix,
            agency,
            agency_text: agency,
            dai_ly: agency,
            licenseCodes: licenses,
            licenseSourceCodes: licenses,
            licenses: licenses.length,
            nhan_vien: staff,
            staff_name_snapshot: staff,
            team,
            team_name_snapshot: team,
          });
        },
      ),
      { numRuns: 20 },
    );
  });

  it('preserves observed scenario-A behavior for generated greatest-suffix-first versions', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 10_000_000_000, max: 99_999_999_999 }).map(String),
        fc.constantFrom('HN', 'HCM'),
        declarationVersionSuffixesArb,
        async (base11, branch, suffixes) => {
          const harness = createImportHarness();
          const greatestSuffix = Math.max(...suffixes);
          const orderedSuffixes = [greatestSuffix, ...suffixes.filter((suffix) => suffix !== greatestSuffix)];
          const initialAgency = `Initial Agency ${base11}`;
          const initialStaff = `Initial Staff ${base11}`;
          const initialTeam = `Initial Team ${base11}`;
          const initialLicenses = ['GP01', 'GP02'];
          const rawRows = orderedSuffixes.map((suffix, index) => rawDeclarationFor(base11, String(suffix), {
            nhanh: branch,
            agency: index === 0 ? initialAgency : `Incoming Agency ${index}`,
            license_codes: index === 0 ? initialLicenses : [`GP${index + 10}`],
            nhan_vien: index === 0 ? initialStaff : `Incoming Staff ${index}`,
            team: index === 0 ? initialTeam : `Incoming Team ${index}`,
          }));

          const summary = await harness.service.commitEcusImport(ACTOR, { rawRows });
          const rows = readRows(harness.dbFile);

          expect(summary).toMatchObject({
            fetched: rawRows.length,
            imported: 1,
            updated: 0,
            skipped: rawRows.length - 1,
            reviewLocked: 0,
          });
          expect(rows).toEqual([
            expect.objectContaining({
              key: `${base11}_${branch}`,
              so_tk: base11,
              so_tk_full: `${base11}${greatestSuffix}`,
              so_tk_suffix: String(greatestSuffix),
              agency: initialAgency,
              agency_text: initialAgency,
              dai_ly: initialAgency,
              licenseCodes: initialLicenses,
              nhan_vien: initialStaff,
              staff_name_snapshot: initialStaff,
              team: initialTeam,
              team_name_snapshot: initialTeam,
            }),
          ]);
        },
      ),
      { numRuns: 20 },
    );
  });

  it('preserves reviewed business fields when the same declaration version is encountered again', async () => {
    const harness = createImportHarness();
    await harness.service.commitEcusImport(ACTOR, {
      rawRows: [rawDeclaration('2', {
        agency: 'Original Agency',
        license_codes: ['GP01', 'GP02'],
        nhan_vien: 'Original Staff',
        team: 'Original Team',
      })],
    });
    replaceRows(harness.dbFile, readRows(harness.dbFile).map((row) => (
      row.key === KEY
        ? {
            ...row,
            reviewed: true,
            reviewed_at: '2026-05-31T10:00:00.000Z',
          }
        : row
    )));

    const summary = await harness.service.commitEcusImport(ACTOR, {
      rawRows: [rawDeclaration('2', {
        agency: 'Incoming Agency',
        license_codes: ['GP99'],
        nhan_vien: 'Incoming Staff',
        team: 'Incoming Team',
      })],
    });

    expect(summary).toMatchObject({ imported: 0, updated: 0, skipped: 0, reviewLocked: 1 });
    expect(readRow(harness.dbFile)).toMatchObject({
      agency: 'Original Agency',
      agency_text: 'Original Agency',
      dai_ly: 'Original Agency',
      licenseCodes: ['GP01', 'GP02'],
      nhan_vien: 'Original Staff',
      reviewed: true,
      reviewed_at: '2026-05-31T10:00:00.000Z',
      staff_name_snapshot: 'Original Staff',
      team: 'Original Team',
      team_name_snapshot: 'Original Team',
    });
  });

  it('promotes the reviewed identity version while preserving review-locked business fields', async () => {
    const harness = createImportHarness();
    await harness.service.commitEcusImport(ACTOR, {
      rawRows: [rawDeclaration('0', {
        agency: 'Original Agency',
        license_codes: ['GP01', 'GP02'],
        nhan_vien: 'Original Staff',
        team: 'Original Team',
      })],
    });
    replaceRows(harness.dbFile, readRows(harness.dbFile).map((row) => (
      row.key === KEY
        ? {
            ...row,
            reviewed: true,
            reviewed_at: '2026-05-31T10:00:00.000Z',
          }
        : row
    )));

    const summary = await harness.service.commitEcusImport(ACTOR, {
      rawRows: [rawDeclaration('2', {
        agency: 'Incoming Agency',
        license_codes: ['GP99'],
        nhan_vien: 'Incoming Staff',
        team: 'Incoming Team',
      })],
    });

    expect(summary).toMatchObject({ imported: 0, updated: 1, skipped: 0, reviewLocked: 0 });
    expect(readRow(harness.dbFile)).toMatchObject({
      agency: 'Original Agency',
      agency_text: 'Original Agency',
      dai_ly: 'Original Agency',
      licenseCodes: ['GP01', 'GP02'],
      nhan_vien: 'Original Staff',
      reviewed: true,
      reviewed_at: '2026-05-31T10:00:00.000Z',
      so_tk_full: `${BASE11}2`,
      so_tk_suffix: '2',
      staff_name_snapshot: 'Original Staff',
      team: 'Original Team',
      team_name_snapshot: 'Original Team',
    });
  });

  it('preserves the observed MST include and exclude filtering behavior', async () => {
    const harness = createImportHarness();
    const includedMst = '0101234567';
    const excludedMst = '0107654321';

    const summary = await harness.service.commitEcusImport(ACTOR, {
      excludeTaxCodes: [excludedMst],
      includeTaxCodes: [includedMst, excludedMst],
      rawRows: [
        rawDeclarationFor(BASE11, '0', { mst: includedMst }),
        rawDeclarationFor('10865541564', '0', { mst: excludedMst }),
      ],
    });

    expect(summary).toMatchObject({ fetched: 2, imported: 1, updated: 0, skipped: 1, reviewLocked: 0 });
    expect(readRows(harness.dbFile)).toEqual([
      expect.objectContaining({ key: KEY, mst: includedMst, so_tk_full: `${BASE11}0` }),
    ]);
  });

  it('maps generated Excel-formatted and ECUS-digit declaration numbers to the same canonical key in either order', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 10_000_000_000, max: 99_999_999_999 }).map(String),
        fc.constantFrom<Suffix>('0', '2'),
        fc.constantFrom('HN', 'HCM'),
        async (base11, suffix, branch) => {
          const excelRaw = rawDeclarationFor(base11, suffix, {
            nhanh: branch,
            so_tk: `${base11.slice(0, 3)}-${base11.slice(3, 8)} ${base11.slice(8)}${suffix}`,
          });
          const ecusRaw = rawDeclarationFor(base11, suffix, { nhanh: branch });

          for (const rawRows of [[excelRaw, ecusRaw], [ecusRaw, excelRaw]]) {
            const harness = createImportHarness();
            const summary = await harness.service.commitEcusImport(ACTOR, { rawRows });
            const rows = readRows(harness.dbFile);

            expect(summary).toMatchObject({ imported: 1, updated: 0, skipped: 1, reviewLocked: 0 });
            expect(rows).toEqual([
              expect.objectContaining({
                key: `${base11}_${branch}`,
                so_tk: base11,
                so_tk_suffix: suffix,
              }),
            ]);
          }
        },
      ),
      { numRuns: 20 },
    );
  });
});

function createImportHarness() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ecus-suffix-merge-'));
  TEMP_DIRECTORIES.push(directory);
  const dbFile = path.join(directory, 'storage.sqlite');
  fs.copyFileSync(path.resolve('data/storage.sqlite'), dbFile);

  const database = new Database(dbFile);
  replaceCanonicalSqliteDeclarationRows(database, []);
  database.close();

  const reader = new SqliteBusinessSnapshotReader(dbFile);
  return {
    dbFile,
    service: new DeclarationsImportService(
      new DeclarationsRepository(reader),
      new SqliteDeclarationsStore(dbFile),
      officialEcus('2026-05-31', '0101234567', Array.from({ length: 21 }, (_, n) => String(n))) as never,
    ),
  };
}

function rawDeclaration(suffix: Suffix, overrides: Record<string, unknown> = {}) {
  return rawDeclarationFor(BASE11, suffix, overrides);
}

function rawDeclarationFor(base11: string, suffix: string, overrides: Record<string, unknown> = {}) {
  return {
    so_tk: `${base11}${suffix}`,
    nhanh: BRANCH,
    date: '2026-05-31',
    mst: '0101234567',
    cong_ty: 'Suffix Merge Co',
    loai_hinh: 'A11',
    num_items: 1,
    ...overrides,
  };
}

function readRows(dbFile: string) {
  const database = new Database(dbFile, { readonly: true });
  try {
    return readCanonicalSqliteDeclarationRows(database);
  } finally {
    database.close();
  }
}

function replaceRows(dbFile: string, rows: ReturnType<typeof readRows>) {
  const database = new Database(dbFile);
  try {
    replaceCanonicalSqliteDeclarationRows(database, rows);
  } finally {
    database.close();
  }
}

function readRow(dbFile: string) {
  return readRows(dbFile).find((row) => row.key === KEY);
}
