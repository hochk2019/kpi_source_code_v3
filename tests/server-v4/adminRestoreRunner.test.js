import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// admin-area-upgrade C2 (design 8.3-8.5): restoreRunner — 8 buoc cua 8.4 qua pool gia
// mo phong metadata PostgreSQL va ghi lai moi cau SQL. Khong chay khoi phuc that nao.
// Gia tri mong doi lay tu bang test tasks.md C2.

import { writeBackupBuffer } from '../../server-v4/src/modules/admin/backup/backupFormat.ts';
import { createBackupLock } from '../../server-v4/src/modules/admin/backup/backupWriter.ts';
import { createMaintenanceFlag } from '../../server-v4/src/modules/admin/backup/maintenance.ts';
import { createRestoreRunner } from '../../server-v4/src/modules/admin/backup/restoreRunner.ts';

const PASSWORD = 'dung-mat-khau';
const ACCOUNT = { username: 'admin', passwordHash: bcrypt.hashSync(PASSWORD, 4) };
const BACKUP_ID = 'kpi-20261214-070000-manual.kpibak';

let tempDir;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpibak-restore-'));
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// harness
// ---------------------------------------------------------------------------

const DEFAULT_FILE_TABLES = [
  { name: 'teams', rawText: '[{"id":1,"name":"To 1"}]', rowCount: 1 },
  { name: 'team_members', rawText: '[{"id":"m1","team_id":1}]', rowCount: 1 },
  {
    name: 'config_documents',
    rawText: '[{"config_key":"backup_settings_v1","document":{"directory":"C:/old","enabled":true,"time":"05:00","keep":14}}]',
    rowCount: 1,
  },
  { name: 'auth_accounts', rawText: '[{"username":"admin","status":"active"}]', rowCount: 1 },
  { name: 'system_events', rawText: '[{"id":1,"area":"backup"}]', rowCount: 1 },
];

function writeBackupFile({ id = BACKUP_ID, schemaVersion = 28, tables = DEFAULT_FILE_TABLES } = {}) {
  const buffer = writeBackupBuffer({
    createdAt: new Date(2026, 11, 14, 7, 0, 0).toISOString(),
    kind: 'manual',
    actor: 'admin',
    schemaVersion,
    tables,
  });
  fs.writeFileSync(path.join(tempDir, id), buffer);
}

const COLUMNS = {
  teams: [
    { column_name: 'id', is_generated: 'NEVER', identity_generation: null, column_default: "nextval('teams_id_seq'::regclass)" },
    { column_name: 'name', is_generated: 'NEVER', identity_generation: null, column_default: null },
  ],
  team_members: [
    { column_name: 'id', is_generated: 'NEVER', identity_generation: null, column_default: null },
    { column_name: 'team_id', is_generated: 'NEVER', identity_generation: null, column_default: null },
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
    { column_name: 'created_at', is_generated: 'NEVER', identity_generation: null, column_default: null },
    { column_name: 'expires_at', is_generated: 'NEVER', identity_generation: null, column_default: null },
  ],
  system_events: [
    { column_name: 'id', is_generated: 'NEVER', identity_generation: null, column_default: "nextval('system_events_id_seq'::regclass)" },
    { column_name: 'area', is_generated: 'NEVER', identity_generation: null, column_default: null },
  ],
  import_jobs: [{ column_name: 'id', is_generated: 'NEVER', identity_generation: null, column_default: null }],
};

function createPoolStub({
  settingsDocument = { enabled: true, time: '03:00', keep: 14, directory: null },
  importRunning = false,
  systemEventsEmpty = false,
  failInsertAt = 0,
  sequence = { max: '1', lastValue: '1', isCalled: true },
  keptSessions = [
    { session_token: 'tok-admin', username: 'admin', created_at: 1, expires_at: 2 },
    { session_token: 'tok-ghost', username: 'ghost', created_at: 1, expires_at: 2 },
  ],
  activeAfterLoad = ['admin'],
  counts = {},
} = {}) {
  const statements = [];
  const documents = new Map();
  if (settingsDocument) {
    documents.set('backup_settings_v1', { ...settingsDocument });
  }
  let insertCount = 0;

  let snapshot = null;

  async function answer(text, values = []) {
    statements.push({ text, values });
    // Mo phong giao dich: ROLLBACK tra documents ve trang thai luc BEGIN.
    if (/^BEGIN$/i.test(text)) {
      snapshot = new Map([...documents].map(([key, value]) => [key, structuredClone(value)]));
      return { rows: [] };
    }
    if (/^ROLLBACK/i.test(text) && snapshot) {
      documents.clear();
      for (const [key, value] of snapshot) documents.set(key, value);
      return { rows: [] };
    }
    if (/^SELECT count\(\*\)::int AS n FROM "(\w+)"/i.test(text)) {
      const table = /FROM "(\w+)"/i.exec(text)[1];
      return { rows: [{ n: counts[table] ?? 0 }] };
    }
    if (/information_schema\.tables/i.test(text)) {
      const names = new Set([...Object.keys(COLUMNS), '_migrations', ...Object.keys(counts)]);
      return { rows: [...names].map((name) => ({ table_name: name })) };
    }
    if (/pg_constraint/i.test(text)) {
      return {
        rows: [
          { child: 'team_members', parent: 'teams' },
          { child: 'auth_sessions', parent: 'auth_accounts' },
        ],
      };
    }
    if (/information_schema\.columns/i.test(text)) {
      return {
        rows: Object.entries(COLUMNS).flatMap(([table, columns]) =>
          columns.map((column) => ({ table_name: table, ...column })),
        ),
      };
    }
    if (/SELECT EXISTS \(SELECT 1 FROM "system_events"/i.test(text)) {
      return { rows: [{ has_rows: !systemEventsEmpty }] };
    }
    if (/FROM import_jobs/i.test(text)) {
      return { rows: [{ n: importRunning ? 1 : 0 }] };
    }
    if (/FROM auth_sessions t/i.test(text)) {
      return { rows: [{ rows_text: JSON.stringify(keptSessions) }] };
    }
    if (/^SELECT document FROM config_documents WHERE config_key/i.test(text)) {
      const document = documents.get(values[0]);
      return { rows: document ? [{ document }] : [] };
    }
    if (/^INSERT INTO config_documents/i.test(text)) {
      documents.set(values[0], JSON.parse(values[1]));
      return { rows: [] };
    }
    if (/^DELETE FROM config_documents WHERE/i.test(text)) {
      documents.delete(values[0]);
      return { rows: [] };
    }
    if (/^DELETE FROM "config_documents"/i.test(text)) {
      documents.clear();
      return { rows: [] };
    }
    if (/pg_get_serial_sequence/i.test(text)) {
      const table = String(values[0]).replace(/"/g, '');
      return { rows: [{ seq: `public.${table}_id_seq` }] };
    }
    if (/last_value/i.test(text)) {
      return { rows: [{ max_value: sequence.max, last_value: sequence.lastValue, is_called: sequence.isCalled }] };
    }
    if (/^SELECT username FROM auth_accounts WHERE status = 'active'/i.test(text)) {
      return { rows: activeAfterLoad.map((username) => ({ username })) };
    }
    if (/^INSERT INTO "(\w+)" .*jsonb_populate_recordset/is.test(text)) {
      const table = /^INSERT INTO "(\w+)"/i.exec(text)[1];
      if (table !== 'auth_sessions') {
        insertCount += 1;
        if (insertCount === failInsertAt) {
          throw new Error('loi gia lap o lan INSERT thu hai');
        }
      }
      if (table === 'config_documents') {
        for (const row of JSON.parse(values[0])) {
          documents.set(row.config_key, row.document);
        }
      }
      return { rows: [] };
    }
    return { rows: [] };
  }

  return {
    statements,
    documents,
    query: answer,
    async connect() {
      return { query: answer, release() {} };
    },
  };
}

function createEventsStub() {
  const recorded = [];
  return {
    recorded,
    async record(event) {
      recorded.push(event);
    },
  };
}

function buildRunner(poolOptions = {}, { prerestoreFails = false, schemaVersion = 28 } = {}) {
  const pool = createPoolStub({
    ...poolOptions,
    settingsDocument:
      poolOptions.settingsDocument === undefined
        ? { enabled: true, time: '03:00', keep: 14, directory: tempDir }
        : poolOptions.settingsDocument,
  });
  const events = createEventsStub();
  const lock = createBackupLock();
  const maintenance = createMaintenanceFlag();
  const prerestoreCalls = [];
  const reloads = [];
  const runner = createRestoreRunner({
    pool,
    events,
    lock,
    maintenance,
    schemaVersion: async () => schemaVersion,
    runPrerestore: async (actor) => {
      prerestoreCalls.push({ actor, maintenanceOn: maintenance.isOn(), lockHeld: lock.isHeld() });
      if (prerestoreFails) {
        throw new Error('dia day');
      }
      return { id: 'kpi-20261215-100000-prerestore.kpibak' };
    },
    reloadBlockedIps: async () => {
      reloads.push(true);
    },
  });
  return { runner, pool, events, lock, maintenance, prerestoreCalls, reloads };
}

const sqlTexts = (pool) => pool.statements.map((statement) => statement.text);

// ---------------------------------------------------------------------------
// buoc 1-6: kiem tra truoc giao dich
// ---------------------------------------------------------------------------

describe('C2 — restore: buoc 1-4 tu choi som', () => {
  it('header schemaVersion 27, dang chay 28 → 409 backup_version dung cau 8.4 buoc 2; khong gi khac xay ra', async () => {
    writeBackupFile({ schemaVersion: 27 });
    const { runner, pool, events, maintenance, prerestoreCalls } = buildRunner();
    const outcome = await runner.restore({ backupId: BACKUP_ID, confirm: 'KHOI PHUC', password: PASSWORD, account: ACCOUNT });
    expect(outcome).toEqual({
      ok: false,
      status: 409,
      code: 'backup_version',
      message: 'Bản sao lưu này thuộc phiên bản cấu trúc dữ liệu khác nên không khôi phục trong ứng dụng được.',
    });
    expect(prerestoreCalls).toHaveLength(0);
    expect(events.recorded).toHaveLength(0);
    expect(maintenance.isOn()).toBe(false);
    expect(sqlTexts(pool).some((text) => /BEGIN|DELETE|INSERT/i.test(text))).toBe(false);
  });

  it('file 10 byte rac → 400 backup_invalid', async () => {
    fs.writeFileSync(path.join(tempDir, BACKUP_ID), Buffer.from('0123456789'));
    const { runner } = buildRunner();
    const outcome = await runner.restore({ backupId: BACKUP_ID, confirm: 'KHOI PHUC', password: PASSWORD, account: ACCOUNT });
    expect(outcome.status).toBe(400);
    expect(outcome.code).toBe('backup_invalid');
    expect(outcome.message).toBe('File này không phải bản sao lưu của hệ thống hoặc đã hỏng.');
  });

  it('file khong ton tai → 404 not_found', async () => {
    const { runner } = buildRunner();
    const outcome = await runner.restore({ backupId: BACKUP_ID, confirm: 'KHOI PHUC', password: PASSWORD, account: ACCOUNT });
    expect(outcome.status).toBe(404);
    expect(outcome.code).toBe('not_found');
  });

  it('confirm sai → 400 confirm_required dung cau', async () => {
    writeBackupFile();
    const { runner, prerestoreCalls } = buildRunner();
    const outcome = await runner.restore({ backupId: BACKUP_ID, confirm: 'khoi', password: PASSWORD, account: ACCOUNT });
    expect(outcome).toEqual({ ok: false, status: 400, code: 'confirm_required', message: 'Gõ KHOI PHUC để xác nhận.' });
    expect(prerestoreCalls).toHaveLength(0);
  });

  it("confirm 'KHOI PHUC', sai mat khau → 403 wrong_password; khong ghi ban sao luu nao", async () => {
    writeBackupFile();
    const { runner, prerestoreCalls, maintenance } = buildRunner();
    const outcome = await runner.restore({ backupId: BACKUP_ID, confirm: 'KHOI PHUC', password: 'sai', account: ACCOUNT });
    expect(outcome).toEqual({ ok: false, status: 403, code: 'wrong_password', message: 'Mật khẩu không đúng.' });
    expect(prerestoreCalls).toHaveLength(0);
    expect(maintenance.isOn()).toBe(false);
  });

  it('lot nhap dang running cap nhat 2 phut truoc → 409 import_running; khong sao luu, bao tri tat, lock nha', async () => {
    writeBackupFile();
    const { runner, prerestoreCalls, maintenance, lock, pool } = buildRunner({ importRunning: true });
    const outcome = await runner.restore({ backupId: BACKUP_ID, confirm: 'KHOI PHUC', password: PASSWORD, account: ACCOUNT });
    expect(outcome).toEqual({
      ok: false,
      status: 409,
      code: 'import_running',
      message: 'Đang có lượt nhập dữ liệu chạy. Đợi xong rồi khôi phục.',
    });
    const importQuery = sqlTexts(pool).find((text) => /FROM import_jobs/i.test(text));
    expect(importQuery).toMatch(/'queued'/);
    expect(importQuery).toMatch(/'running'/);
    expect(importQuery).toMatch(/15 minutes/);
    expect(prerestoreCalls).toHaveLength(0);
    expect(maintenance.isOn()).toBe(false);
    expect(lock.isHeld()).toBe(false);
  });

  it('dang co mot luot sao luu giu lock → 409 backup_busy', async () => {
    writeBackupFile();
    const { runner, lock, prerestoreCalls } = buildRunner();
    lock.tryAcquire();
    const outcome = await runner.restore({ backupId: BACKUP_ID, confirm: 'KHOI PHUC', password: PASSWORD, account: ACCOUNT });
    expect(outcome.status).toBe(409);
    expect(outcome.code).toBe('backup_busy');
    expect(prerestoreCalls).toHaveLength(0);
  });
});

describe('C2 — restore: buoc 5-6 bao tri + ban truoc khi khoi phuc', () => {
  it('ban prerestore loi → 500 prerestore_failed; khong DELETE nao; bao tri tat', async () => {
    writeBackupFile();
    const { runner, pool, maintenance, prerestoreCalls, lock } = buildRunner({}, { prerestoreFails: true });
    const outcome = await runner.restore({ backupId: BACKUP_ID, confirm: 'KHOI PHUC', password: PASSWORD, account: ACCOUNT });
    expect(outcome).toEqual({
      ok: false,
      status: 500,
      code: 'prerestore_failed',
      message: 'Không sao lưu được dữ liệu hiện tại nên chưa khôi phục gì cả.',
    });
    expect(prerestoreCalls).toEqual([{ actor: 'admin', maintenanceOn: true, lockHeld: true }]);
    expect(sqlTexts(pool).some((text) => /DELETE/i.test(text))).toBe(false);
    expect(maintenance.isOn()).toBe(false);
    expect(lock.isHeld()).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// buoc 7-8: mot giao dich, thu tu cau lenh, rollback, sequence, settings, sessions
// ---------------------------------------------------------------------------

function kindOf(text) {
  if (/^BEGIN/i.test(text)) return 'begin';
  if (/^COMMIT/i.test(text)) return 'commit';
  if (/^ROLLBACK/i.test(text)) return 'rollback';
  if (/^DELETE FROM "auth_sessions"/i.test(text)) return 'delete:auth_sessions';
  if (/^DELETE FROM "(\w+)"/i.test(text)) return `delete:${/^DELETE FROM "(\w+)"/i.exec(text)[1]}`;
  if (/^INSERT INTO "auth_sessions"/i.test(text)) return 'sessions';
  if (/^INSERT INTO "(\w+)"/i.test(text)) return `insert:${/^INSERT INTO "(\w+)"/i.exec(text)[1]}`;
  if (/pg_get_serial_sequence|last_value|nextval\(/i.test(text)) return 'sequence';
  if (/^INSERT INTO config_documents|^DELETE FROM config_documents WHERE/i.test(text)) return 'settings';
  return 'read';
}

async function restoreOk(harness, confirm = 'KHOI PHUC') {
  return harness.runner.restore({ backupId: BACKUP_ID, confirm, password: PASSWORD, account: ACCOUNT });
}

describe('C2 — restore thanh cong: thu tu cau lenh (design 8.4 buoc 7)', () => {
  it("confirm 'khoi phuc ' + dung mat khau → chap nhan", async () => {
    writeBackupFile();
    const harness = buildRunner();
    const outcome = await restoreOk(harness, 'khoi phuc ');
    expect(outcome).toEqual({ ok: true, restoredFrom: BACKUP_ID, undoId: 'kpi-20261215-100000-prerestore.kpibak' });
  });

  it('BEGIN, doc metadata, DELETE auth_sessions, DELETE con truoc cha, INSERT cha truoc con, sequence, settings, sessions, COMMIT; khong TRUNCATE/setval', async () => {
    writeBackupFile();
    const harness = buildRunner();
    const outcome = await restoreOk(harness);
    expect(outcome.ok).toBe(true);

    const texts = sqlTexts(harness.pool);
    const beginAt = texts.findIndex((text) => /^BEGIN/i.test(text));
    const commitAt = texts.findIndex((text) => /^COMMIT/i.test(text));
    expect(beginAt).toBeGreaterThanOrEqual(0);
    expect(commitAt).toBeGreaterThan(beginAt);
    expect(texts.filter((text) => /^BEGIN/i.test(text))).toHaveLength(1);

    const kinds = texts.slice(beginAt, commitAt + 1).map(kindOf);
    const compact = kinds.filter((kind, index) => kind !== kinds[index - 1]);
    // system_events co du lieu → khong nam trong tap khoi phuc.
    expect(compact).toEqual([
      'begin',
      'read',
      'delete:auth_sessions',
      'delete:auth_accounts',
      'delete:config_documents',
      'delete:team_members',
      'delete:teams',
      'insert:teams',
      'insert:team_members',
      'insert:config_documents',
      'insert:auth_accounts',
      'sequence',
      'settings',
      'read',
      'sessions',
      'commit',
    ]);
    expect(texts.some((text) => /TRUNCATE|setval|ALTER SEQUENCE|GRANT/i.test(text))).toBe(false);
  });

  it('INSERT dung jsonb_populate_recordset voi $1 = raw text nguyen van cua dong bang', async () => {
    writeBackupFile();
    const harness = buildRunner();
    await restoreOk(harness);
    const insertTeams = harness.pool.statements.find((statement) => /^INSERT INTO "teams"/i.test(statement.text));
    expect(insertTeams.text).toBe(
      'INSERT INTO "teams" ("id", "name") SELECT "id", "name" FROM jsonb_populate_recordset(NULL::"teams", $1::jsonb)',
    );
    expect(insertTeams.values).toEqual(['[{"id":1,"name":"To 1"}]']);
  });

  it('sau commit: lastRestore luu, event backup/restored dung cau, nap lai danh sach may chan, bao tri tat', async () => {
    writeBackupFile();
    const harness = buildRunner();
    await restoreOk(harness);
    const settings = harness.pool.documents.get('backup_settings_v1');
    expect(settings.lastRestore).toMatchObject({
      backupId: BACKUP_ID,
      undoId: 'kpi-20261215-100000-prerestore.kpibak',
      actor: 'admin',
    });
    expect(typeof settings.lastRestore.at).toBe('string');
    expect(harness.events.recorded).toEqual([
      {
        area: 'backup',
        action: 'restored',
        actor: 'admin',
        subject: BACKUP_ID,
        summary: 'Khôi phục dữ liệu về bản 07:00 14/12/2026',
      },
    ]);
    expect(harness.reloads).toHaveLength(1);
    expect(harness.maintenance.isOn()).toBe(false);
    expect(harness.lock.isHeld()).toBe(false);
  });

  it("settings hien tai thang settings trong file (file: 'C:/old' 05:00) → document giu thu muc + gio hien tai va co lastRestore moi", async () => {
    // Bang test ghi 'D:/a'; o day thu muc hien tai la tempDir vi runner phai doc duoc file tu do.
    writeBackupFile();
    const harness = buildRunner();
    await restoreOk(harness);
    const settings = harness.pool.documents.get('backup_settings_v1');
    expect(settings.directory).toBe(tempDir);
    expect(settings.time).toBe('03:00');
    expect(settings.lastRestore.backupId).toBe(BACKUP_ID);
  });

  it('phien giu lai cua admin (active sau khi nap) va ghost (khong con) → chi phien admin duoc chen lai', async () => {
    writeBackupFile();
    const harness = buildRunner();
    await restoreOk(harness);
    const sessionsInsert = harness.pool.statements.find((statement) => /^INSERT INTO "auth_sessions"/i.test(statement.text));
    const rows = JSON.parse(sessionsInsert.values[0]);
    expect(rows.map((row) => row.session_token)).toEqual(['tok-admin']);
  });

  it('system_events dang rong → duoc nap tu file', async () => {
    writeBackupFile();
    const harness = buildRunner({ systemEventsEmpty: true });
    await restoreOk(harness);
    expect(sqlTexts(harness.pool).some((text) => /^INSERT INTO "system_events"/i.test(text))).toBe(true);
  });
});

describe('C2 — restore loi giua giao dich (design 8.4 buoc 7h)', () => {
  it('INSERT thu hai loi → ROLLBACK; event restore.failed; 500 restore_failed; bao tri tat', async () => {
    writeBackupFile();
    const harness = buildRunner({ failInsertAt: 2 });
    const outcome = await restoreOk(harness);
    expect(outcome).toEqual({
      ok: false,
      status: 500,
      code: 'restore_failed',
      message: 'Khôi phục lỗi nên dữ liệu được giữ nguyên như trước. Lý do: loi gia lap o lan INSERT thu hai',
    });
    const texts = sqlTexts(harness.pool);
    expect(texts.some((text) => /^ROLLBACK/i.test(text))).toBe(true);
    expect(texts.some((text) => /^COMMIT/i.test(text))).toBe(false);
    expect(harness.events.recorded).toEqual([
      {
        area: 'backup',
        action: 'restore.failed',
        actor: 'admin',
        subject: BACKUP_ID,
        summary: 'Khôi phục dữ liệu lỗi, dữ liệu giữ nguyên: loi gia lap o lan INSERT thu hai',
      },
    ]);
    expect(harness.pool.documents.get('backup_settings_v1').lastRestore ?? null).toBeNull();
    expect(harness.maintenance.isOn()).toBe(false);
    expect(harness.lock.isHeld()).toBe(false);
  });
});

describe('C2 — sequence khong dung setval (design 8.4 buoc 7f)', () => {
  const nextvalStatements = (harness) =>
    harness.pool.statements.filter((statement) => /nextval\(/i.test(statement.text));

  it('last_value 10, is_called true, max 10 → khong nextval', async () => {
    writeBackupFile();
    const harness = buildRunner({ sequence: { max: '10', lastValue: '10', isCalled: true } });
    await restoreOk(harness);
    expect(nextvalStatements(harness)).toHaveLength(0);
  });

  it('cung vay, max 25 → mot cau goi nextval 16 lan', async () => {
    writeBackupFile();
    const harness = buildRunner({ sequence: { max: '25', lastValue: '10', isCalled: true } });
    await restoreOk(harness);
    const statements = nextvalStatements(harness);
    expect(statements).toHaveLength(1);
    expect(statements[0].text).toBe(
      'SELECT count(*) FROM (SELECT nextval($1::regclass) FROM generate_series(1, 16)) s',
    );
    expect(statements[0].values).toEqual(['public.teams_id_seq']);
  });

  it('last_value 1, is_called false, max 3 → nextval 4 lan', async () => {
    writeBackupFile();
    const harness = buildRunner({ sequence: { max: '3', lastValue: '1', isCalled: false } });
    await restoreOk(harness);
    expect(nextvalStatements(harness)[0].text).toContain('generate_series(1, 4)');
  });

  it('bang rong sau khi nap (max null) → khong nextval', async () => {
    writeBackupFile();
    const harness = buildRunner({ sequence: { max: null, lastValue: '10', isCalled: true } });
    await restoreOk(harness);
    expect(nextvalStatements(harness)).toHaveLength(0);
  });

  it('can 5,000,001 → restore_unsupported, rollback', async () => {
    writeBackupFile();
    const harness = buildRunner({ sequence: { max: '5000010', lastValue: '10', isCalled: true } });
    const outcome = await restoreOk(harness);
    expect(outcome.ok).toBe(false);
    expect(outcome.status).toBe(500);
    expect(outcome.code).toBe('restore_unsupported');
    const texts = sqlTexts(harness.pool);
    expect(texts.some((text) => /^ROLLBACK/i.test(text))).toBe(true);
    expect(texts.some((text) => /^COMMIT/i.test(text))).toBe(false);
    expect(nextvalStatements(harness)).toHaveLength(0);
  });
});

describe('C2 — undo-restore (design 8.3)', () => {
  function writeUndoTarget() {
    writeBackupFile({ id: 'kpi-20261215-100000-prerestore.kpibak' });
  }

  function lastRestoreDocument() {
    return {
      enabled: true,
      time: '03:00',
      keep: 14,
      directory: tempDir,
      lastRestore: {
        at: '2026-12-15T03:00:00.000Z',
        backupId: BACKUP_ID,
        undoId: 'kpi-20261215-100000-prerestore.kpibak',
        actor: 'admin',
      },
    };
  }

  it('khong co lastRestore → 409 nothing_to_undo', async () => {
    const harness = buildRunner();
    const outcome = await harness.runner.undo({ account: ACCOUNT });
    expect(outcome.status).toBe(409);
    expect(outcome.code).toBe('nothing_to_undo');
  });

  it('dang co lot nhap chay → 409 import_running', async () => {
    writeUndoTarget();
    const harness = buildRunner({ importRunning: true, settingsDocument: lastRestoreDocument() });
    const outcome = await harness.runner.undo({ account: ACCOUNT });
    expect(outcome.status).toBe(409);
    expect(outcome.code).toBe('import_running');
  });

  it('thanh cong: khong can mat khau, nap undoId, xoa lastRestore, event restore.undone', async () => {
    writeUndoTarget();
    const harness = buildRunner({ settingsDocument: lastRestoreDocument() });
    const outcome = await harness.runner.undo({ account: { username: 'admin' } });
    expect(outcome.ok).toBe(true);
    expect(outcome.restoredFrom).toBe('kpi-20261215-100000-prerestore.kpibak');
    expect(harness.prerestoreCalls).toHaveLength(1);
    expect(harness.pool.documents.get('backup_settings_v1').lastRestore).toBeNull();
    expect(harness.events.recorded).toEqual([
      {
        area: 'backup',
        action: 'restore.undone',
        actor: 'admin',
        subject: 'kpi-20261215-100000-prerestore.kpibak',
        summary: 'Hoàn tác khôi phục',
      },
    ]);
  });
});

// ---------------------------------------------------------------------------
// routes (design 8.3): upload, restore-preview, restore, undo-restore qua HTTP
// ---------------------------------------------------------------------------

describe('C2 — routes khoi phuc qua HTTP', () => {
  async function buildHttpHarness({ permissions = { dataHealthManage: true }, poolOptions = {} } = {}) {
    const express = (await import('express')).default;
    const { adminModule } = await import('../../server-v4/src/modules/admin/admin.module.ts');
    const { buildAdminRouter } = await import('../../server-v4/src/modules/admin/adminRoutes.ts');
    const harness = buildRunner(poolOptions);
    const authStore = {
      async readSession(token) {
        return token === 'tok-test' ? { token, username: 'admin', expiresAt: Date.now() + 60000 } : null;
      },
      async deleteSession() {},
      async listAccounts() {
        return [{ ...ACCOUNT, name: 'Admin', status: 'active', permissions }];
      },
    };
    const app = express();
    app.use(express.json());
    app.use(
      '/api/v4/admin',
      buildAdminRouter(adminModule, {
        pool: harness.pool,
        authStore,
        events: harness.events,
        ports: { schemaVersion: async () => 28 },
        backup: { restore: harness.runner },
      }),
    );
    return { app, ...harness };
  }

  const AUTH = 'kpi_session=tok-test';
  const backupFiles = () => fs.readdirSync(tempDir).filter((name) => name.endsWith('.kpibak'));

  it('POST /admin/backups/undo-restore khong co lastRestore → 409 nothing_to_undo', async () => {
    const { app } = await buildHttpHarness();
    const res = await request(app).post('/api/v4/admin/backups/undo-restore').set('Cookie', AUTH);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('nothing_to_undo');
  });

  it('upload 10 byte rac → 400 backup_invalid; khong de lai file nao', async () => {
    const { app } = await buildHttpHarness();
    const res = await request(app)
      .post('/api/v4/admin/backups/upload')
      .set('Cookie', AUTH)
      .set('Content-Type', 'application/octet-stream')
      .send(Buffer.from('0123456789'));
    expect(res.status).toBe(400);
    expect(res.body.error).toEqual({
      code: 'backup_invalid',
      message: 'File này không phải bản sao lưu của hệ thống hoặc đã hỏng.',
    });
    expect(backupFiles()).toEqual([]);
  });

  it('upload file hop le → luu thanh kind upload, tra item', async () => {
    const { app } = await buildHttpHarness();
    const buffer = writeBackupBuffer({
      createdAt: new Date(2026, 11, 14, 7, 0, 0).toISOString(),
      kind: 'manual',
      actor: 'admin',
      schemaVersion: 28,
      tables: DEFAULT_FILE_TABLES,
    });
    const res = await request(app)
      .post('/api/v4/admin/backups/upload')
      .set('Cookie', AUTH)
      .set('Content-Type', 'application/octet-stream')
      .send(buffer);
    expect(res.status).toBe(200);
    expect(res.body.item.kind).toBe('upload');
    expect(res.body.item.restorable).toBe(true);
    expect(res.body.item.id).toMatch(/^kpi-\d{8}-\d{6}(?:\d{3})?-upload\.kpibak$/);
    expect(backupFiles()).toEqual([res.body.item.id]);
  });

  it('upload file khac schema version → 409 backup_version; khong de lai file', async () => {
    const { app } = await buildHttpHarness();
    const buffer = writeBackupBuffer({
      createdAt: new Date().toISOString(),
      kind: 'manual',
      actor: 'admin',
      schemaVersion: 27,
      tables: DEFAULT_FILE_TABLES,
    });
    const res = await request(app)
      .post('/api/v4/admin/backups/upload')
      .set('Cookie', AUTH)
      .set('Content-Type', 'application/octet-stream')
      .send(buffer);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('backup_version');
    expect(backupFiles()).toEqual([]);
  });

  it('restore voi id khong hop le → 400 invalid_request', async () => {
    const { app } = await buildHttpHarness();
    const res = await request(app)
      .post('/api/v4/admin/backups/..%2Fx/restore')
      .set('Cookie', AUTH)
      .send({ confirm: 'KHOI PHUC', password: PASSWORD });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('invalid_request');
  });

  it('restore sai mat khau → 403 wrong_password', async () => {
    writeBackupFile();
    const { app } = await buildHttpHarness();
    const res = await request(app)
      .post(`/api/v4/admin/backups/${BACKUP_ID}/restore`)
      .set('Cookie', AUTH)
      .send({ confirm: 'KHOI PHUC', password: 'sai' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('wrong_password');
  });

  it('restore thanh cong → { ok, restoredFrom, undoId }', async () => {
    writeBackupFile();
    const { app } = await buildHttpHarness();
    const res = await request(app)
      .post(`/api/v4/admin/backups/${BACKUP_ID}/restore`)
      .set('Cookie', AUTH)
      .send({ confirm: 'KHOI PHUC', password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, restoredFrom: BACKUP_ID, undoId: 'kpi-20261215-100000-prerestore.kpibak' });
  });

  it('auditView only → 403 o route khoi phuc', async () => {
    writeBackupFile();
    const { app } = await buildHttpHarness({ permissions: { auditView: true } });
    const res = await request(app)
      .post(`/api/v4/admin/backups/${BACKUP_ID}/restore`)
      .set('Cookie', AUTH)
      .send({ confirm: 'KHOI PHUC', password: PASSWORD });
    expect(res.status).toBe(403);
  });

  it('restore-preview: 7 dong dung nhan + thu tu, current tu count(*), after tu header; otherTablesDiffer', async () => {
    writeBackupFile({
      tables: [
        { name: 'declarations', rawText: '[]', rowCount: 100 },
        { name: 'auth_accounts', rawText: '[]', rowCount: 8 },
        { name: 'teams', rawText: '[]', rowCount: 3 },
        { name: 'import_jobs', rawText: '[]', rowCount: 5 },
        { name: 'hq_agencies', rawText: '[]', rowCount: 2 },
      ],
    });
    const { app } = await buildHttpHarness({
      poolOptions: { counts: { declarations: 101, auth_accounts: 9, teams: 3, import_jobs: 7, hq_agencies: 2 } },
    });
    const res = await request(app).post(`/api/v4/admin/backups/${BACKUP_ID}/restore-preview`).set('Cookie', AUTH);
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.valid).toBe(true);
    expect(res.body.reason).toBeNull();
    expect(res.body.createdAt).toBe(new Date(2026, 11, 14, 7, 0, 0).toISOString());
    expect(res.body.rows).toEqual([
      { label: 'Tờ khai', current: 101, after: 100 },
      { label: 'Phiếu điểm', current: 0, after: 0 },
      { label: 'MST đã gán', current: 0, after: 0 },
      { label: 'Tài khoản', current: 9, after: 8 },
      { label: 'Nhân viên', current: 0, after: 0 },
      { label: 'Tổ', current: 3, after: 3 },
      { label: 'Bộ quy tắc KPI', current: 0, after: 0 },
    ]);
    // import_jobs 7 ≠ 5 → 1 bang khac lech; hq_agencies bang nhau.
    expect(res.body.otherTablesDiffer).toBe(1);
  });

  it('restore-preview file khac schema version → valid false voi ly do cua 8.4 buoc 2', async () => {
    writeBackupFile({ schemaVersion: 27 });
    const { app } = await buildHttpHarness();
    const res = await request(app).post(`/api/v4/admin/backups/${BACKUP_ID}/restore-preview`).set('Cookie', AUTH);
    expect(res.status).toBe(200);
    expect(res.body.valid).toBe(false);
    expect(res.body.reason).toBe('Bản sao lưu này thuộc phiên bản cấu trúc dữ liệu khác nên không khôi phục trong ứng dụng được.');
  });
});
