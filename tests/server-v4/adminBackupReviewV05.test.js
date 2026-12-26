import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { writeBackupBuffer } from '../../server-v4/src/modules/admin/backup/backupFormat.ts';
import {
  listBackupItems,
  resolveBackupDirectory,
} from '../../server-v4/src/modules/admin/backup/backupStore.ts';
import { createBackupLock } from '../../server-v4/src/modules/admin/backup/backupWriter.ts';
import { createMaintenanceFlag } from '../../server-v4/src/modules/admin/backup/maintenance.ts';
import { createRestoreRunner } from '../../server-v4/src/modules/admin/backup/restoreRunner.ts';
import { adminModule } from '../../server-v4/src/modules/admin/admin.module.ts';
import { buildAdminRouter } from '../../server-v4/src/modules/admin/adminRoutes.ts';

const AUTH = 'kpi_session=tok-test';
const BACKUP_ID = 'kpi-20261225-030000000-manual.kpibak';

let volumeDir;
let outsideDir;
let ephemeralDir;
const envBackup = {};

function rememberEnv(keys) {
  for (const key of keys) {
    envBackup[key] = process.env[key];
  }
}

function restoreEnv() {
  for (const [key, value] of Object.entries(envBackup)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

function dockerEnv() {
  process.env.KPI_DOCKER = '1';
  process.env.KPI_BACKUP_DIR = volumeDir;
}

function writeSampleBackup(dir, id = BACKUP_ID) {
  const buffer = writeBackupBuffer({
    createdAt: new Date(2026, 11, 25, 3, 0, 0).toISOString(),
    kind: 'manual',
    actor: 'admin',
    schemaVersion: 28,
    tables: [{ name: 'teams', rawText: '[{"id":1,"name":"To 1"}]', rowCount: 1 }],
  });
  fs.writeFileSync(path.join(dir, id), buffer);
}

function makeDirLink(target, linkPath) {
  fs.symlinkSync(target, linkPath, process.platform === 'win32' ? 'junction' : 'dir');
}

function createPoolStub(settingsDocument) {
  const documents = new Map();
  documents.set('backup_settings_v1', { ...settingsDocument });
  async function answer(text, values = []) {
    if (/SELECT document FROM config_documents/i.test(text)) {
      const document = documents.get(values[0]);
      return { rows: document ? [{ document }] : [] };
    }
    if (/INSERT INTO config_documents/i.test(text)) {
      documents.set(values[0], JSON.parse(values[1]));
      return { rows: [] };
    }
    if (/information_schema\.tables/i.test(text)) {
      return { rows: [{ table_name: 'teams' }] };
    }
    if (/SELECT count\(\*\)::int AS n FROM/i.test(text)) {
      return { rows: [{ n: 1 }] };
    }
    return { rows: [] };
  }
  return {
    documents,
    query: answer,
    async connect() {
      return { query: answer, release() {} };
    },
  };
}

function buildApp(settingsDocument) {
  const pool = createPoolStub(settingsDocument);
  const restore = createRestoreRunner({
    pool,
    events: { async record() {} },
    lock: createBackupLock(),
    maintenance: createMaintenanceFlag(),
    schemaVersion: async () => 28,
    runPrerestore: async () => ({ id: 'kpi-20261225-100000000-prerestore.kpibak' }),
  });
  const app = express();
  app.use(express.json());
  app.use(
    '/api/v4/admin',
    buildAdminRouter(adminModule, {
      pool,
      authStore: {
        async readSession(token) {
          return token === 'tok-test' ? { token, username: 'lan.dt', expiresAt: Date.now() + 60000 } : null;
        },
        async deleteSession() {},
        async listAccounts() {
          return [{ username: 'lan.dt', name: 'Lan DT', status: 'active', permissions: { dataHealthManage: true } }];
        },
      },
      events: { async record() {} },
      ports: { schemaVersion: async () => 28 },
      backup: { restore },
    }),
  );
  return { app, pool };
}

beforeEach(() => {
  rememberEnv(['KPI_DOCKER', 'KPI_BACKUP_DIR']);
  volumeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpibak-vol-'));
  outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpibak-out-'));
  ephemeralDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpibak-tmp-'));
});

afterEach(() => {
  restoreEnv();
  fs.rmSync(volumeDir, { recursive: true, force: true });
  fs.rmSync(outsideDir, { recursive: true, force: true });
  fs.rmSync(ephemeralDir, { recursive: true, force: true });
});

describe('V05 — Docker chi cho thu muc tren o luu tru da gan', () => {
  it('Docker: settings.directory tro thu muc tam ngoai volume thi van doc volume', () => {
    dockerEnv();
    expect(
      resolveBackupDirectory({ directory: ephemeralDir }, process.env, '/cwd'),
    ).toBe(path.resolve(volumeDir));
  });

  it('Docker: PUT thu muc ngoai volume bi tu choi, khong ghi settings', async () => {
    dockerEnv();
    const { app, pool } = buildApp({
      enabled: true,
      time: '03:00',
      keep: 14,
      directory: volumeDir,
    });
    const res = await request(app)
      .put('/api/v4/admin/backups/settings')
      .set('Cookie', AUTH)
      .send({ enabled: true, time: '03:00', keep: 14, directory: ephemeralDir });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('directory_outside_volume');
    expect(pool.documents.get('backup_settings_v1').directory).toBe(volumeDir);
  });

  it('Docker: symlink trong volume tro ra ngoai bi tu choi', async () => {
    dockerEnv();
    const linkPath = path.join(volumeDir, 'thoat-ra-ngoai');
    makeDirLink(outsideDir, linkPath);
    const { app } = buildApp({
      enabled: true,
      time: '03:00',
      keep: 14,
      directory: null,
    });
    const res = await request(app)
      .put('/api/v4/admin/backups/settings')
      .set('Cookie', AUTH)
      .send({ enabled: true, time: '03:00', keep: 14, directory: linkPath });
    expect(res.status).toBe(400);
    expect(['directory_outside_volume', 'directory_not_writable']).toContain(res.body.error.code);
    expect(resolveBackupDirectory({ directory: linkPath }, process.env, '/cwd')).toBe(path.resolve(volumeDir));
  });

  it('Docker: thu muc con nam trong volume duoc chap nhan', async () => {
    dockerEnv();
    const nested = path.join(volumeDir, 'ca-dem');
    fs.mkdirSync(nested);
    const { app, pool } = buildApp({
      enabled: true,
      time: '03:00',
      keep: 14,
      directory: null,
    });
    const res = await request(app)
      .put('/api/v4/admin/backups/settings')
      .set('Cookie', AUTH)
      .send({ enabled: true, time: '03:00', keep: 14, directory: nested });
    expect(res.status).toBe(200);
    expect(pool.documents.get('backup_settings_v1').directory).toBe(nested);
    expect(resolveBackupDirectory({ directory: nested }, process.env, '/cwd')).toBe(path.resolve(nested));
  });

  it('tao lai may chu: ban tren volume van liet ke va xem truoc khoi phuc duoc', async () => {
    dockerEnv();
    writeSampleBackup(volumeDir);
    const settingsAfterRecreate = {
      enabled: true,
      time: '03:00',
      keep: 14,
      directory: ephemeralDir,
    };
    const directory = resolveBackupDirectory(settingsAfterRecreate, process.env, '/cwd');
    expect(directory).toBe(path.resolve(volumeDir));
    const items = listBackupItems(directory, 28);
    expect(items.map((item) => item.id)).toContain(BACKUP_ID);
    expect(items.find((item) => item.id === BACKUP_ID)?.restorable).toBe(true);

    const { app } = buildApp(settingsAfterRecreate);
    const listed = await request(app).get('/api/v4/admin/backups').set('Cookie', AUTH);
    expect(listed.status).toBe(200);
    expect(listed.body.items.map((item) => item.id)).toContain(BACKUP_ID);
    expect(listed.body.directoryLocked).toBe(true);
    expect(listed.body.volumeDirectory).toBe(path.resolve(volumeDir));

    const preview = await request(app)
      .post(`/api/v4/admin/backups/${BACKUP_ID}/restore-preview`)
      .set('Cookie', AUTH);
    expect(preview.status).toBe(200);
    expect(preview.body.ok).toBe(true);
    expect(preview.body.valid).toBe(true);
  });

  it('khong chay Docker: van cho chon thu muc ngoai KPI_BACKUP_DIR', () => {
    delete process.env.KPI_DOCKER;
    process.env.KPI_BACKUP_DIR = volumeDir;
    expect(resolveBackupDirectory({ directory: ephemeralDir }, process.env, '/cwd')).toBe(ephemeralDir);
  });
});
