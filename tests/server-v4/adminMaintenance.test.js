import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

// admin-area-upgrade C2 (design 8.5): co bao tri trong RAM + guard chan moi yeu cau ghi
// (tru GET/HEAD/OPTIONS va hai route khoi phuc) voi 503 maintenance.

import {
  createMaintenanceFlag,
  createMaintenanceWriteGuard,
  MAINTENANCE_MESSAGE,
} from '../../server-v4/src/modules/admin/backup/maintenance.ts';

function buildApp(flag) {
  const app = express();
  app.use(express.json());
  app.use(createMaintenanceWriteGuard(flag));
  const reached = (req, res) => res.json({ ok: true, reached: `${req.method} ${req.path}` });
  app.post('/api/v4/declarations/bulk', reached);
  app.get('/api/v4/declarations/page', reached);
  app.post('/api/v4/admin/backups/:id/restore', reached);
  app.post('/api/v4/admin/backups/undo-restore', reached);
  app.post('/api/v4/admin/backups', reached);
  return app;
}

describe('C2 — maintenance flag', () => {
  it('mac dinh tat; bat/tat duoc', () => {
    const flag = createMaintenanceFlag();
    expect(flag.isOn()).toBe(false);
    flag.turnOn();
    expect(flag.isOn()).toBe(true);
    flag.turnOff();
    expect(flag.isOn()).toBe(false);
  });
});

describe('C2 — maintenanceWriteGuard (design 8.5)', () => {
  it('bao tri bat: POST /api/v4/declarations/bulk → 503 maintenance dung cau 8.5', async () => {
    const flag = createMaintenanceFlag();
    flag.turnOn();
    const res = await request(buildApp(flag)).post('/api/v4/declarations/bulk').send({});
    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      ok: false,
      error: {
        code: 'maintenance',
        message: 'Hệ thống đang khôi phục dữ liệu, tạm thời chưa lưu được. Thử lại sau ít phút.',
      },
    });
    expect(MAINTENANCE_MESSAGE).toBe('Hệ thống đang khôi phục dữ liệu, tạm thời chưa lưu được. Thử lại sau ít phút.');
  });

  it('bao tri bat: GET /api/v4/declarations/page → toi handler', async () => {
    const flag = createMaintenanceFlag();
    flag.turnOn();
    const res = await request(buildApp(flag)).get('/api/v4/declarations/page');
    expect(res.status).toBe(200);
    expect(res.body.reached).toBe('GET /api/v4/declarations/page');
  });

  it('bao tri bat: hai route khoi phuc van toi handler', async () => {
    const flag = createMaintenanceFlag();
    flag.turnOn();
    const app = buildApp(flag);
    const restore = await request(app).post('/api/v4/admin/backups/kpi-20261215-091607-manual.kpibak/restore').send({});
    expect(restore.status).toBe(200);
    const undo = await request(app).post('/api/v4/admin/backups/undo-restore').send({});
    expect(undo.status).toBe(200);
  });

  it('bao tri bat: POST /api/v4/admin/backups (sao luu tay) bi chan', async () => {
    const flag = createMaintenanceFlag();
    flag.turnOn();
    const res = await request(buildApp(flag)).post('/api/v4/admin/backups').send({});
    expect(res.status).toBe(503);
  });

  it('bao tri tat: POST di qua binh thuong', async () => {
    const res = await request(buildApp(createMaintenanceFlag())).post('/api/v4/declarations/bulk').send({});
    expect(res.status).toBe(200);
  });
});

// ---------------------------------------------------------------------------
// wiring trong build-v4-app (design 7.3/8.5)
// ---------------------------------------------------------------------------

describe('C2 — build-v4-app wiring maintenance guard', () => {
  async function importBuild() {
    const module = await import('../../server-v4/src/index.ts');
    return module.buildV4App;
  }

  function fakeSchedule() {
    return { ready: Promise.resolve(), stop() {}, reload() {}, async runAutoNow() { return { status: 'busy' }; } };
  }

  it('postgres mode: co bao tri bat → POST /api/v4/declarations/bulk tra 503 maintenance', async () => {
    const buildV4App = await importBuild();
    const flag = createMaintenanceFlag();
    const app = buildV4App({
      persistenceMode: 'postgres',
      postgresUrl: 'postgres://kpi:test@127.0.0.1:1/kpi_test',
      admin: { backupSchedule: fakeSchedule(), maintenance: flag },
    });
    flag.turnOn();
    const res = await request(app).post('/api/v4/declarations/bulk').send({});
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('maintenance');
    await app.locals.runtimePersistenceDispose();
  });

  it('sqlite mode: khong cai guard (co bat cung khong tra 503)', async () => {
    const buildV4App = await importBuild();
    const flag = createMaintenanceFlag();
    const app = buildV4App({
      persistenceMode: 'sqlite-dual-write',
      admin: { backupSchedule: fakeSchedule(), maintenance: flag },
    });
    flag.turnOn();
    const res = await request(app).post('/api/v4/declarations/bulk').send({});
    expect(res.status).not.toBe(503);
    await app.locals.runtimePersistenceDispose();
  });
});
