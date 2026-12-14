// admin-area-upgrade B3 — machineBlockGuard (design 7.3).
// Set IP bi chan trong RAM, nap luc khoi dong + nap lai sau block/unblock va moi 60s.
// Request tu IP bi chan → 403 machine_blocked voi cau nguyen van; khong query DB tren request path.

import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';

import { createMachineBlockGuard } from '../../server-v4/src/modules/admin/access/machineBlockGuard.ts';

const BLOCKED_MESSAGE = 'Máy này đã bị chặn truy cập hệ thống KPI. Liên hệ quản trị viên.';

function makePool(blockedIps) {
  const calls = [];
  return {
    calls,
    blockedIps,
    async query(text) {
      calls.push(`${text}`);
      if (`${text}`.includes('access_machines')) {
        return { rows: this.blockedIps.map((ip) => ({ ip })) };
      }
      return { rows: [] };
    },
  };
}

function buildApp(guard) {
  const app = express();
  app.use(guard.middleware);
  app.get('/api/v4/anything', (_req, res) => res.json({ ok: true }));
  app.get('/api/v4/health', (_req, res) => res.json({ ok: true }));
  return app;
}

describe('machineBlockGuard (design 7.3)', () => {
  it('request tu IP bi chan → 403 machine_blocked voi cau nguyen van, moi path', async () => {
    const pool = makePool(['192.168.1.15']);
    const guard = createMachineBlockGuard({ pool, autoStart: false });
    await guard.ready;
    const app = buildApp(guard);

    for (const path of ['/api/v4/anything', '/api/v4/health']) {
      const response = await request(app).get(path).set('X-Forwarded-For', '192.168.1.15');
      expect(response.status).toBe(403);
      expect(response.body).toEqual({
        ok: false,
        error: { code: 'machine_blocked', message: BLOCKED_MESSAGE },
      });
    }
  });

  it('IP khong bi chan di qua binh thuong', async () => {
    const pool = makePool(['192.168.1.15']);
    const guard = createMachineBlockGuard({ pool, autoStart: false });
    await guard.ready;
    const app = buildApp(guard);

    const response = await request(app).get('/api/v4/anything').set('X-Forwarded-For', '192.168.1.21');
    expect(response.status).toBe(200);
  });

  it('khong query DB tren request path — chi query luc nap/n nap lai', async () => {
    const pool = makePool([]);
    const guard = createMachineBlockGuard({ pool, autoStart: false });
    await guard.ready;
    const app = buildApp(guard);
    const callsAfterLoad = pool.calls.length;

    await request(app).get('/api/v4/anything').set('X-Forwarded-For', '192.168.1.21');
    await request(app).get('/api/v4/anything').set('X-Forwarded-For', '192.168.1.15');

    expect(pool.calls.length).toBe(callsAfterLoad);
  });

  it('reload() nap lai danh sach — IP vua bi chan bi tu choi ngay', async () => {
    const pool = makePool([]);
    const guard = createMachineBlockGuard({ pool, autoStart: false });
    await guard.ready;
    const app = buildApp(guard);

    const before = await request(app).get('/api/v4/anything').set('X-Forwarded-For', '192.168.1.15');
    expect(before.status).toBe(200);

    pool.blockedIps.push('192.168.1.15');
    await guard.reload();

    const after = await request(app).get('/api/v4/anything').set('X-Forwarded-For', '192.168.1.15');
    expect(after.status).toBe(403);
    expect(after.body.error.code).toBe('machine_blocked');
  });

  it('loi khi nap khong lam sap server — middleware van cho qua khi chua co du lieu', async () => {
    const failingPool = {
      async query() {
        throw new Error('db down');
      },
    };
    const guard = createMachineBlockGuard({ pool: failingPool, autoStart: false });
    await guard.ready;
    const app = buildApp(guard);

    const response = await request(app).get('/api/v4/anything').set('X-Forwarded-For', '192.168.1.15');
    expect(response.status).toBe(200);
  });
});
