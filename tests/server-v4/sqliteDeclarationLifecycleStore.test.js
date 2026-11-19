import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';

import { writeDeclarationRowsSnapshot } from '@kpi/backend-shared/persistence';
import { SqliteDeclarationLifecycleStore } from '../../server-v4/src/modules/declarations/sqliteDeclarationLifecycleStore.ts';
import { SqliteDeclarationsStore } from '../../server-v4/src/modules/declarations/sqliteDeclarationsStore.ts';
import { readCanonicalSqliteDeclarationRows } from '../../server-v4/src/modules/declarations/sqliteDeclarationRowsTable.ts';

const tempFiles = [];
const actor = { id: 'u1', username: 'admin', role: 'admin' };

afterEach(() => {
  while (tempFiles.length > 0) {
    const file = tempFiles.pop();
    if (file && fs.existsSync(file)) {
      fs.unlinkSync(file);
    }
  }
});

function createDb() {
  const dbFile = path.join(
    os.tmpdir(),
    `server-v4-lifecycle-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.sqlite`,
  );
  const db = new Database(dbFile);
  db.exec('CREATE TABLE kv_store (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  writeDeclarationRowsSnapshot(db, [
    { declaration_id: 'd1', so_tk: 'TK-1', nhanh: 'CN1', mst: '0101', company: 'A' },
    { declaration_id: 'd2', so_tk: 'TK-2', nhanh: 'CN1', mst: '0202', company: 'B' },
  ]);
  db.close();
  tempFiles.push(dbFile);
  return dbFile;
}

function readLog(dbFile) {
  const db = new Database(dbFile);
  const row = db.prepare("SELECT value FROM kv_store WHERE key = 'decl_deleted_log_v1'").get();
  db.close();
  return row ? JSON.parse(row.value) : [];
}

const target = (soTk, nhanh = 'CN1') => ({ key: `${soTk}_${nhanh}`, soTk, nhanh });

describe('SqliteDeclarationLifecycleStore', () => {
  it('soft delete: done, then already, unknown key not_found', async () => {
    const dbFile = createDb();
    const store = new SqliteDeclarationLifecycleStore(dbFile);

    expect(await store.softDelete([target('TK-1')], actor, 'r')).toEqual([
      { key: 'TK-1_CN1', outcome: 'done' },
    ]);
    expect(await store.softDelete([target('TK-1'), target('NOPE')], actor, 'r')).toEqual([
      { key: 'TK-1_CN1', outcome: 'already' },
      { key: 'NOPE_CN1', outcome: 'not_found' },
    ]);

    const db = new Database(dbFile);
    const rows = readCanonicalSqliteDeclarationRows(db);
    db.close();
    expect(rows.find((row) => row.so_tk === 'TK-1').deleted_at).toBeTruthy();
    expect(rows.find((row) => row.so_tk === 'TK-2').deleted_at).toBeFalsy();

    const log = readLog(dbFile);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ so_tk: 'TK-1', nhanh: 'CN1', type: 'soft', deleted_by: 'admin' });
  });

  it('restore removes the delete log entry and clears deleted_at', async () => {
    const dbFile = createDb();
    const store = new SqliteDeclarationLifecycleStore(dbFile);
    await store.softDelete([target('TK-1'), target('TK-2')], actor, 'r');

    expect(await store.restore(['TK-1_CN1', 'TK-2_CN1', 'TK-3_CN1'], actor, 'r')).toEqual([
      { key: 'TK-1_CN1', outcome: 'done' },
      { key: 'TK-2_CN1', outcome: 'done' },
      { key: 'TK-3_CN1', outcome: 'not_found' },
    ]);
    expect(await store.restore(['TK-1_CN1'], actor, 'r')).toEqual([
      { key: 'TK-1_CN1', outcome: 'already' },
    ]);
    expect(readLog(dbFile)).toEqual([]);

    const deleted = await new SqliteDeclarationsStore(dbFile).listDeletedDeclarations();
    expect(deleted).toEqual([]);
  });

  it('hard delete removes the row and keeps a single hard log entry', async () => {
    const dbFile = createDb();
    const store = new SqliteDeclarationLifecycleStore(dbFile);
    await store.softDelete([target('TK-1')], actor, 'r');

    expect(await store.hardDelete(['TK-1_CN1', 'TK-9_CN1'], actor, 'r')).toEqual([
      { key: 'TK-1_CN1', outcome: 'done' },
      { key: 'TK-9_CN1', outcome: 'not_found' },
    ]);

    const db = new Database(dbFile);
    const rows = readCanonicalSqliteDeclarationRows(db);
    db.close();
    expect(rows.map((row) => row.so_tk)).toEqual(['TK-2']);

    const log = readLog(dbFile);
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ so_tk: 'TK-1', type: 'hard' });
  });

  it('readDuplicateReviewMarks returns {} when no document exists', async () => {
    const store = new SqliteDeclarationLifecycleStore(createDb());
    expect(await store.readDuplicateReviewMarks()).toEqual({});
  });

  it('resolveDuplicates delete group: patches keeper, marks reviewed, soft-deletes removeKeys, clears marks', async () => {
    const dbFile = createDb();
    const store = new SqliteDeclarationLifecycleStore(dbFile);
    await store.resolveDuplicates(
      [{ resolution: 'review', prefix: 'P', keys: ['TK-1_CN1', 'TK-2_CN1'], note: 'chờ' }],
      actor,
    );

    const result = await store.resolveDuplicates(
      [
        {
          resolution: 'delete',
          prefix: 'P',
          keeperKey: 'TK-1_CN1',
          removeKeys: ['TK-2_CN1'],
          keeperPatch: { nhan_vien: 'Lan', kpi: 9, reviewed: true },
        },
      ],
      actor,
    );

    expect(result).toEqual({ deleteGroups: 1, reviewGroups: 0, removed: 1, marked: 0, skippedReviewLocked: 0 });
    const db = new Database(dbFile);
    const rows = readCanonicalSqliteDeclarationRows(db);
    db.close();
    const keeper = rows.find((row) => row.so_tk === 'TK-1');
    expect(keeper.nhan_vien).toBe('Lan');
    expect(keeper.kpi).toBeUndefined();
    expect(keeper).toMatchObject({ reviewed: true, reviewed_by: 'admin' });
    expect(rows.find((row) => row.so_tk === 'TK-2').deleted_at).toBeTruthy();
    expect(readLog(dbFile)[0]).toMatchObject({ so_tk: 'TK-2', type: 'soft' });
    expect(await store.readDuplicateReviewMarks()).toEqual({});
  });

  it('resolveDuplicates review group writes marks per key', async () => {
    const store = new SqliteDeclarationLifecycleStore(createDb());
    const result = await store.resolveDuplicates(
      [{ resolution: 'review', prefix: 'P', keys: ['TK-1_CN1', 'TK-2_CN1'], note: 'Chờ xác minh' }],
      actor,
    );

    expect(result).toMatchObject({ reviewGroups: 1, marked: 2, removed: 0 });
    const marks = await store.readDuplicateReviewMarks();
    expect(Object.keys(marks)).toEqual(['TK-1_CN1', 'TK-2_CN1']);
    expect(marks['TK-1_CN1']).toMatchObject({ note: 'Chờ xác minh', actor: 'admin' });
    expect(marks['TK-1_CN1'].updatedAt).toBeTruthy();
  });

  it('resolveDuplicates is atomic: failure in the second group writes nothing', async () => {
    const dbFile = createDb();
    const store = new SqliteDeclarationLifecycleStore(dbFile);
    const setup = new Database(dbFile);
    setup.exec(
      "CREATE TRIGGER fail_marks BEFORE INSERT ON kv_store WHEN NEW.key = 'duplicate_review_marks_v1' " +
        "BEGIN SELECT RAISE(ABORT, 'boom'); END",
    );
    setup.close();

    await expect(
      store.resolveDuplicates(
        [
          { resolution: 'delete', prefix: 'P', keeperKey: 'TK-1_CN1', removeKeys: ['TK-2_CN1'] },
          { resolution: 'review', prefix: 'P2', keys: ['TK-1_CN1'], note: 'x' },
        ],
        actor,
      ),
    ).rejects.toThrow('boom');

    const db = new Database(dbFile);
    const rows = readCanonicalSqliteDeclarationRows(db);
    db.close();
    expect(rows.every((row) => !row.deleted_at)).toBe(true);
    expect(readLog(dbFile)).toEqual([]);
  });

  it('resolveDuplicates skips a delete group whose keeper is missing', async () => {
    const dbFile = createDb();
    const store = new SqliteDeclarationLifecycleStore(dbFile);
    const result = await store.resolveDuplicates(
      [{ resolution: 'delete', prefix: 'P', keeperKey: 'NOPE_CN1', removeKeys: ['TK-2_CN1'] }],
      actor,
    );
    expect(result).toMatchObject({ deleteGroups: 0, removed: 0 });
    expect(readLog(dbFile)).toEqual([]);
  });
});
