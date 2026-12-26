import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  BACKUP_LARGE_IMPORT_MAX_BYTES,
  BACKUP_UPLOAD_MAX_BYTES,
  backupByteLimitStatus,
  writeBackupBuffer,
} from '../../server-v4/src/modules/admin/backup/backupFormat.ts';
import { createBackupLock } from '../../server-v4/src/modules/admin/backup/backupWriter.ts';
import { createMaintenanceFlag } from '../../server-v4/src/modules/admin/backup/maintenance.ts';
import { createRestoreRunner } from '../../server-v4/src/modules/admin/backup/restoreRunner.ts';
import { adminModule } from '../../server-v4/src/modules/admin/admin.module.ts';
import { buildAdminRouter } from '../../server-v4/src/modules/admin/adminRoutes.ts';

const AUTH = 'kpi_session=tok-test';
const MIB = 1024 * 1024;

let tempDir;

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpibak-v06-'));
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function sampleBuffer(schemaVersion = 28) {
  return writeBackupBuffer({
    createdAt: new Date(2026, 11, 25, 8, 0, 0).toISOString(),
    kind: 'manual',
    actor: 'admin',
    schemaVersion,
    tables: [{ name: 'teams', rawText: '[{"id":1}]', rowCount: 1 }],
  });
}

function createPoolStub() {
  const documents = new Map();
  documents.set('backup_settings_v1', { enabled: true, time: '03:00', keep: 14, directory: tempDir });
  async function answer(text, values = []) {
    if (/SELECT document FROM config_documents/i.test(text)) {
      const document = documents.get(values[0]);
      return { rows: document ? [{ document }] : [] };
    }
    return { rows: [] };
  }
  return {
    query: answer,
    async connect() {
      return { query: answer, release() {} };
    },
  };
}

function buildApp() {
  const pool = createPoolStub();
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
  return app;
}

describe('V06 — gioi han nhap ban sao luu', () => {
  it('cong bo gioi han 64 MiB va kenh nhap ban lon 200 MiB', () => {
    expect(BACKUP_UPLOAD_MAX_BYTES).toBe(64 * MIB);
    expect(BACKUP_LARGE_IMPORT_MAX_BYTES).toBe(200 * MIB);
  });

  it.each([
    [63 * MIB, 'ok'],
    [64 * MIB, 'ok'],
    [65 * MIB, 'too_large'],
  ])('metadata upload %s byte → %s', (sizeBytes, expected) => {
    expect(backupByteLimitStatus(sizeBytes, BACKUP_UPLOAD_MAX_BYTES)).toBe(expected);
  });

  it('route upload dung cung nguong 64 MiB nhu metadata 63/64/65', async () => {
    const source = fs.readFileSync(
      new URL('../../server-v4/src/modules/admin/backup/backupRoutes.ts', import.meta.url),
      'utf8',
    );
    expect(source).toContain('BACKUP_UPLOAD_MAX_BYTES');
    expect(source).toMatch(/limit:\s*['"]64mb['"]/);
    expect(backupByteLimitStatus(63 * MIB, BACKUP_UPLOAD_MAX_BYTES)).toBe('ok');
    expect(backupByteLimitStatus(64 * MIB, BACKUP_UPLOAD_MAX_BYTES)).toBe('ok');
    expect(backupByteLimitStatus(65 * MIB, BACKUP_UPLOAD_MAX_BYTES)).toBe('too_large');
  });

  it('GET /backups cong bo maxUploadBytes de giao dien hien truoc khi chon file', async () => {
    const app = buildApp();
    const res = await request(app).get('/api/v4/admin/backups').set('Cookie', AUTH);
    expect(res.status).toBe(200);
    expect(res.body.maxUploadBytes).toBe(64 * MIB);
    expect(res.body.largeImportMaxBytes).toBe(200 * MIB);
  });

  it('kenh nhap ban lon: file tren may chu hop le duoc luu, file hong bi tu choi', async () => {
    const app = buildApp();
    fs.writeFileSync(path.join(tempDir, 'ban-lon.kpibak'), sampleBuffer());
    const ok = await request(app)
      .post('/api/v4/admin/backups/import-server-file')
      .set('Cookie', AUTH)
      .send({ name: 'ban-lon.kpibak' });
    expect(ok.status).toBe(200);
    expect(ok.body.item.kind).toBe('upload');

    fs.writeFileSync(path.join(tempDir, 'hong.kpibak'), Buffer.from('khong-phai-backup'));
    const bad = await request(app)
      .post('/api/v4/admin/backups/import-server-file')
      .set('Cookie', AUTH)
      .send({ name: 'hong.kpibak' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('backup_invalid');
  });

  it('kenh nhap ban lon tu choi ten co duong dan va file vuot 200 MiB theo metadata', async () => {
    const app = buildApp();
    const traversal = await request(app)
      .post('/api/v4/admin/backups/import-server-file')
      .set('Cookie', AUTH)
      .send({ name: '../ban-lon.kpibak' });
    expect(traversal.status).toBe(400);

    expect(backupByteLimitStatus(200 * MIB, BACKUP_LARGE_IMPORT_MAX_BYTES)).toBe('ok');
    expect(backupByteLimitStatus(200 * MIB + 1, BACKUP_LARGE_IMPORT_MAX_BYTES)).toBe('too_large');
  });
});
