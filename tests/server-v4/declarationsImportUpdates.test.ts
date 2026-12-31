import { officialEcus } from './fixtures/officialEcus.ts';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import Database from 'better-sqlite3';
import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { DeclarationsImportJobService } from '../../server-v4/src/modules/declarations/declarationsImportJobService.ts';
import { DeclarationsImportService } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';
import { DeclarationsRepository } from '../../server-v4/src/modules/declarations/DeclarationsRepository.ts';
import { replaceCanonicalSqliteDeclarationRows } from '../../server-v4/src/modules/declarations/sqliteDeclarationRowsTable.ts';
import { SqliteDeclarationsImportJobStore } from '../../server-v4/src/modules/declarations/sqliteDeclarationsImportJobStore.ts';
import { SqliteDeclarationsStore } from '../../server-v4/src/modules/declarations/sqliteDeclarationsStore.ts';
import { SqliteBusinessSnapshotReader } from '../../server-v4/src/persistence/sqliteBusinessSnapshotReader.ts';
import {
  buildDeclarationImportPlan,
  type DeclarationImportPlanDeps,
} from '../../server-v4/src/modules/declarations/declarationsImportPlan.ts';
import { mapImportedDeclaration } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';
import {
  buildImportUpdateSummary,
  MAX_IMPORT_UPDATE_DETAILS,
} from '../../server-v4/src/modules/declarations/declarationsImportUpdates.ts';

type Existing = Record<string, unknown> & { key: string };

const BASE11 = '10865541563';

function makeDeps(existing: Existing[] = []): DeclarationImportPlanDeps {
  return {
    store: { readEcusSyncConfig: async () => null } as unknown as DeclarationImportPlanDeps['store'],
    repository: {
      listDeclarationsByKeys: async (keys: string[]) => existing.filter((row) => keys.includes(row.key)),
      listDeclarations: async () => existing,
      coerceDeclarationRecord: (row: unknown) => row,
    } as unknown as DeclarationImportPlanDeps['repository'],
  };
}

const raw = (soTk: string, extra: Record<string, unknown> = {}) => ({
  so_tk: soTk,
  nhanh: 'HN',
  date: '2026-05-08',
  mst: '0100000001',
  ten_dn: 'Cong ty A',
  ...extra,
});

const existingFrom = (input: Record<string, unknown>, extra: Record<string, unknown> = {}): Existing => ({
  ...(mapImportedDeclaration(input) as unknown as Existing),
  updated_at: '2026-05-01T00:00:00.000Z',
  ...extra,
});

async function summarize(existing: Existing[], rawRows: unknown[]) {
  const plan = await buildDeclarationImportPlan(makeDeps(existing), { rawRows });
  return { plan, summary: buildImportUpdateSummary(plan.commitEntries) };
}

describe('buildImportUpdateSummary', () => {
  it('reports ECUS-changed fields with before/after, one entry per alias group, no technical fields', async () => {
    const { summary } = await summarize([existingFrom(raw(BASE11))], [raw(BASE11, { ten_dn: 'Cong ty B' })]);
    expect(summary.updatesCount).toBe(1);
    expect(summary.updatesTruncated).toBe(false);
    expect(summary.updates[0]).toMatchObject({
      key: `${BASE11}_HN`,
      soTk: BASE11,
      nhanh: 'HN',
      reason: 'source_changed',
      inBatch: false,
    });
    expect(summary.updates[0].fields).toEqual([{ field: 'cong_ty', before: 'Cong ty A', after: 'Cong ty B' }]);
  });

  it('classifies suffix promotion on a reviewed declaration as suffix_promoted', async () => {
    const existing = existingFrom(raw(BASE11), { reviewed: true });
    const { summary } = await summarize([existing], [raw(`${BASE11}2`, { ten_dn: 'Khac' })]);
    expect(summary.updates).toHaveLength(1);
    const detail = summary.updates[0];
    expect(detail.reason).toBe('suffix_promoted');
    expect(detail.soTk).toBe(`${BASE11}2`);
    expect(detail.fields).toEqual(
      expect.arrayContaining([
        { field: 'so_tk_full', before: BASE11, after: `${BASE11}2` },
        { field: 'so_tk_suffix', before: '', after: '2' },
      ]),
    );
    expect(detail.fields.map((f) => f.field)).not.toContain('cong_ty');
  });

  it('classifies a manual field filled from blank as filled_blank', async () => {
    const { summary } = await summarize([existingFrom(raw(BASE11))], [raw(BASE11, { nhan_vien: 'Lan' })]);
    expect(summary.updates[0].reason).toBe('filled_blank');
    expect(summary.updates[0].fields).toEqual([{ field: 'nhan_vien', before: '', after: 'Lan' }]);
  });

  it('flags merges of a key already written in the same batch as inBatch', async () => {
    // Hai dòng cùng khóa, cùng hậu tố nhưng khác nội dung trong một lô: dòng sau merge chồng
    // lên dòng trước → cập nhật thứ hai phải đánh dấu inBatch. (Q3 chỉ loại dòng hậu tố thấp hơn,
    // không loại dòng cùng hậu tố.)
    const { summary } = await summarize([], [raw(BASE11), raw(BASE11, { ten_dn: 'Khac' })]);
    expect(summary.updatesCount).toBe(1);
    expect(summary.updates[0]).toMatchObject({ inBatch: true });
    const withExisting = await summarize(
      [existingFrom(raw(BASE11))],
      [raw(BASE11, { ten_dn: 'B' }), raw(BASE11, { ten_dn: 'C' })],
    );
    expect(withExisting.summary.updates.map((u) => u.inBatch)).toEqual([false, true]);
  });

  it('caps details at the limit and sets updatesTruncated', async () => {
    const existing = Array.from({ length: 5 }, (_, i) => existingFrom(raw(`1086554156${i}`)));
    const rows = existing.map((_, i) => raw(`1086554156${i}`, { ten_dn: 'Moi' }));
    const plan = await buildDeclarationImportPlan(makeDeps(existing), { rawRows: rows });
    const summary = buildImportUpdateSummary(plan.commitEntries, 3);
    expect(summary).toMatchObject({ updatesCount: 5, updatesTruncated: true });
    expect(summary.updates).toHaveLength(3);
    expect(MAX_IMPORT_UPDATE_DETAILS).toBe(500);
  });

  /**
   * updatesCount luôn bằng plan.updated; mỗi trường báo cáo có before ≠ after.
   * **Validates: Requirements 4.4, 4.7**
   */
  it('property: updatesCount = plan.updated and every reported field changed', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(
          fc.record({ id: fc.integer({ min: 0, max: 4 }), company: fc.constantFrom('A', 'B'), staff: fc.constantFrom('', 'Lan') }),
          { maxLength: 10 },
        ),
        fc.array(fc.record({ id: fc.integer({ min: 0, max: 4 }), reviewed: fc.boolean() }), { maxLength: 5 }),
        async (rows, seeds) => {
          const existing = seeds
            .map((s) => existingFrom(raw(`1086554156${s.id}`), { reviewed: s.reviewed }))
            .filter((row, i, all) => all.findIndex((o) => o.key === row.key) === i);
          const rawRows = rows.map((r) => raw(`1086554156${r.id}`, { ten_dn: r.company, nhan_vien: r.staff }));
          const { plan, summary } = await summarize(existing, rawRows);
          expect(summary.updatesCount).toBe(plan.updated);
          for (const update of summary.updates) {
            for (const change of update.fields) {
              expect(JSON.stringify(change.before)).not.toBe(JSON.stringify(change.after));
              expect(['updated_at', 'source_row_number', 'id', 'key']).not.toContain(change.field);
            }
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});

const TEMP_DIRECTORIES: string[] = [];
afterEach(() => {
  while (TEMP_DIRECTORIES.length > 0) {
    fs.rmSync(TEMP_DIRECTORIES.pop() as string, { force: true, recursive: true });
  }
});

function createSqliteHarness() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'import-updates-'));
  TEMP_DIRECTORIES.push(directory);
  const dbFile = path.join(directory, 'storage.sqlite');
  fs.copyFileSync(path.resolve('data/storage.sqlite'), dbFile);
  const database = new Database(dbFile);
  replaceCanonicalSqliteDeclarationRows(database, []);
  database.close();
  const importService = new DeclarationsImportService(
    new DeclarationsRepository(new SqliteBusinessSnapshotReader(dbFile)),
    new SqliteDeclarationsStore(dbFile),
    officialEcus('2026-05-08', '0100000001') as never,
  );
  return { importService, jobService: new DeclarationsImportJobService(importService, new SqliteDeclarationsImportJobStore(dbFile)) };
}

async function waitForJob(jobService: DeclarationsImportJobService, actor: Parameters<DeclarationsImportJobService['readJobForActor']>[0], id: string) {
  for (let i = 0; i < 100; i += 1) {
    const job = await jobService.readJobForActor(actor, id);
    if (job && (job.status === 'completed' || job.status === 'failed')) return job;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error('job did not finish');
}

describe('ECUS async job keeps update details (SQLite stores)', () => {
  const admin = { username: 'admin', permissions: { syncManage: true } };

  it('stores updates in the job result, serves them in detail, strips them from the list', async () => {
    const { importService, jobService } = createSqliteHarness();
    await importService.commitEcusImport(admin, { rawRows: [raw(BASE11, { num_items: 1 })] });

    const created = await jobService.createCommitJob(admin, { rawRows: [raw(BASE11, { num_items: 2 })] });
    const job = await waitForJob(jobService, admin, created.id);

    expect(job.status).toBe('completed');
    expect(job.result).toMatchObject({ updated: 1, updatesCount: 1, updatesTruncated: false });
    expect(job.result?.updates?.[0]).toMatchObject({ key: `${BASE11}_HN`, reason: 'source_changed', inBatch: false });
    expect(job.result?.updates?.[0].fields).toEqual([{ field: 'num_items', before: 1, after: 2 }]);

    const list = await jobService.listJobsForActor(admin);
    expect(list.jobs[0].result).not.toHaveProperty('updates');
    expect(list.jobs[0].result?.updatesCount).toBe(1);
  });
});
