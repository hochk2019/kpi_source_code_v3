import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { writeBackupBuffer } from '../../server-v4/src/modules/admin/backup/backupFormat.ts';
import { createBackupLock } from '../../server-v4/src/modules/admin/backup/backupWriter.ts';
import { createMaintenanceFlag } from '../../server-v4/src/modules/admin/backup/maintenance.ts';
import { createRestoreRunner } from '../../server-v4/src/modules/admin/backup/restoreRunner.ts';

const PASSWORD = 'dung-mat-khau';
const ACCOUNT = { username: 'admin', passwordHash: bcrypt.hashSync(PASSWORD, 4) };
const BACKUP_ID = 'kpi-20261214-070000-manual.kpibak';
const PREVIOUS_LAST_RESTORE = {
  at: '2026-12-13T03:00:00.000Z',
  backupId: 'kpi-20261213-030000-auto.kpibak',
  undoId: 'kpi-20261213-031000-prerestore.kpibak',
  actor: 'admin',
};

let tempDir;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpibak-v02-'));
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const FILE_TABLES = [
  { name: 'teams', rawText: '[{"id":1,"name":"To 1"}]', rowCount: 1 },
  { name: 'config_documents', rawText: '[]', rowCount: 0 },
  { name: 'auth_accounts', rawText: '[{"username":"admin","status":"active"}]', rowCount: 1 },
];

function writeBackupFile() {
  const buffer = writeBackupBuffer({
    createdAt: new Date(2026, 11, 14, 7, 0, 0).toISOString(),
    kind: 'manual',
    actor: 'admin',
    schemaVersion: 28,
    tables: FILE_TABLES,
  });
  fs.writeFileSync(path.join(tempDir, BACKUP_ID), buffer);
}

const COLUMNS = {
  teams: [
    { column_name: 'id', is_generated: 'NEVER', identity_generation: null, column_default: null },
    { column_name: 'name', is_generated: 'NEVER', identity_generation: null, column_default: null },
  ],
  config_documents: [
    { column_name: 'config_key', is_generated: 'NEVER', identity_generation: null, column_default: null },
    { column_name: 'document', is_generated: 'NEVER', identity_generation: null, column_default: null },
  ],
  auth_accounts: [
    { column_name: 'username', is_generated: 'NEVER', identity_generation: null, column_default: null },
    { column_name: 'status', is_generated: 'NEVER', identity_generation: null, column_default: null },
  ],
  auth_sessions: [
    { column_name: 'session_token', is_generated: 'NEVER', identity_generation: null, column_default: null },
    { column_name: 'username', is_generated: 'NEVER', identity_generation: null, column_default: null },
  ],
};

function createPoolStub({ failLastRestoreWrite = false } = {}) {
  const statements = [];
  const documents = new Map();
  documents.set('backup_settings_v1', {
    enabled: true,
    time: '03:00',
    keep: 14,
    directory: tempDir,
    lastRestore: { ...PREVIOUS_LAST_RESTORE },
  });
  let snapshot = null;
  let committed = false;

  async function answer(text, values = []) {
    statements.push({ text, values });
    if (/^BEGIN$/i.test(text)) {
      snapshot = new Map([...documents].map(([key, value]) => [key, structuredClone(value)]));
      committed = false;
      return { rows: [] };
    }
    if (/^COMMIT$/i.test(text)) {
      committed = true;
      snapshot = null;
      return { rows: [] };
    }
    if (/^ROLLBACK/i.test(text) && snapshot) {
      documents.clear();
      for (const [key, value] of snapshot) documents.set(key, value);
      committed = false;
      return { rows: [] };
    }
    if (/information_schema\.tables/i.test(text)) {
      return { rows: Object.keys(COLUMNS).map((name) => ({ table_name: name })) };
    }
    if (/pg_constraint/i.test(text)) {
      return { rows: [{ child: 'auth_sessions', parent: 'auth_accounts' }] };
    }
    if (/information_schema\.columns/i.test(text)) {
      return {
        rows: Object.entries(COLUMNS).flatMap(([table, columns]) =>
          columns.map((column) => ({ table_name: table, ...column })),
        ),
      };
    }
    if (/FROM import_jobs/i.test(text)) {
      return { rows: [{ n: 0 }] };
    }
    if (/FROM auth_sessions t/i.test(text)) {
      return { rows: [{ rows_text: '[]' }] };
    }
    if (/^SELECT document FROM config_documents WHERE config_key/i.test(text)) {
      const document = documents.get(values[0]);
      return { rows: document ? [{ document }] : [] };
    }
    if (/^INSERT INTO config_documents/i.test(text)) {
      const document = JSON.parse(values[1]);
      if (failLastRestoreWrite && document?.lastRestore?.backupId === BACKUP_ID) {
        throw new Error('ghi dau hoan tac loi');
      }
      documents.set(values[0], document);
      return { rows: [] };
    }
    if (/^DELETE FROM config_documents WHERE/i.test(text)) {
      documents.delete(values[0]);
      return { rows: [] };
    }
    if (/^SELECT username FROM auth_accounts WHERE status = 'active'/i.test(text)) {
      return { rows: [{ username: 'admin' }] };
    }
    return { rows: [] };
  }

  return {
    statements,
    documents,
    get committed() {
      return committed;
    },
    query: answer,
    async connect() {
      return { query: answer, release() {} };
    },
  };
}

function buildRunner(poolOptions = {}) {
  const pool = createPoolStub(poolOptions);
  const runner = createRestoreRunner({
    pool,
    events: { recorded: [], async record(event) { this.recorded.push(event); } },
    lock: createBackupLock(),
    maintenance: createMaintenanceFlag(),
    schemaVersion: async () => 28,
    runPrerestore: async () => ({ id: 'kpi-20261215-100000-prerestore.kpibak' }),
  });
  return { runner, pool };
}

describe('V02 — dau Hoan tac cung giao dich khoi phuc', () => {
  it('khoi phuc thanh cong: lastRestore duoc ghi truoc COMMIT', async () => {
    writeBackupFile();
    const { runner, pool } = buildRunner();
    const outcome = await runner.restore({
      backupId: BACKUP_ID,
      confirm: 'KHOI PHUC',
      password: PASSWORD,
      account: ACCOUNT,
    });
    expect(outcome.ok).toBe(true);

    const texts = pool.statements.map((statement) => statement.text);
    const commitAt = texts.findIndex((text) => /^COMMIT$/i.test(text));
    const markerAt = pool.statements.findIndex((statement) => {
      if (!/^INSERT INTO config_documents/i.test(statement.text)) return false;
      try {
        return JSON.parse(statement.values[1])?.lastRestore?.backupId === BACKUP_ID;
      } catch {
        return false;
      }
    });
    expect(commitAt).toBeGreaterThanOrEqual(0);
    expect(markerAt).toBeGreaterThanOrEqual(0);
    expect(markerAt).toBeLessThan(commitAt);
    expect(pool.documents.get('backup_settings_v1').lastRestore.backupId).toBe(BACKUP_ID);
    expect(pool.documents.get('backup_settings_v1').lastRestore.undoId).toBe('kpi-20261215-100000-prerestore.kpibak');
  });

  it('ghi dau Hoan tac loi: rollback, du lieu khong commit, lastRestore van la lan truoc', async () => {
    writeBackupFile();
    const { runner, pool } = buildRunner({ failLastRestoreWrite: true });
    const outcome = await runner.restore({
      backupId: BACKUP_ID,
      confirm: 'KHOI PHUC',
      password: PASSWORD,
      account: ACCOUNT,
    });

    expect(outcome.ok).toBe(false);
    expect(pool.committed).toBe(false);
    expect(pool.statements.some((statement) => /^ROLLBACK/i.test(statement.text))).toBe(true);
    expect(pool.documents.get('backup_settings_v1').lastRestore).toEqual(PREVIOUS_LAST_RESTORE);
  });
});
