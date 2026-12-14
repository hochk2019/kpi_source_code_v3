// admin-area-upgrade B3 — test cho access/machineNames/tracker (bang test cua task).
// Vong 1: resolveMachineName theo design 7.1 — dns reverse 1500ms timeout,
// ten dau tien, phan truoc dau cham dau, viet hoa; loi → null; cache 24h ca loi.

import { describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

import { createMachineNameResolver } from '../../server-v4/src/modules/admin/access/machineNames.ts';
import { createAccessTracker } from '../../server-v4/src/modules/admin/access/accessTracker.ts';

describe('machineNames — resolveMachineName (design 7.1)', () => {
  it('reverse name KETOAN-02.congty.local → KETOAN-02 (phan truoc dau cham, viet hoa)', async () => {
    const resolver = createMachineNameResolver({
      reverse: async () => ['KETOAN-02.congty.local'],
    });

    expect(await resolver.resolveMachineName('10.0.0.5')).toBe('KETOAN-02');
  });

  it('ten viet thuong cung duoc viet hoa; mang rong → null', async () => {
    const lower = createMachineNameResolver({ reverse: async () => ['may-quay-03.congty.local'] });
    expect(await lower.resolveMachineName('10.0.0.6')).toBe('MAY-QUAY-03');

    const empty = createMachineNameResolver({ reverse: async () => [] });
    expect(await empty.resolveMachineName('10.0.0.7')).toBeNull();
  });

  it('lookup reject → null, va loi duoc cache (lookup khong duoc goi lan hai)', async () => {
    const reverse = vi.fn(async () => {
      throw new Error('ENOTFOUND');
    });
    const resolver = createMachineNameResolver({ reverse });

    expect(await resolver.resolveMachineName('10.0.0.8')).toBeNull();
    expect(await resolver.resolveMachineName('10.0.0.8')).toBeNull();
    expect(reverse).toHaveBeenCalledTimes(1);
  });

  it('lookup cham hon timeout → null (mo phong bang timeout nho, lookup 200ms)', async () => {
    const reverse = vi.fn(
      () => new Promise((resolve) => setTimeout(() => resolve(['slow-host.local']), 200)),
    );
    const resolver = createMachineNameResolver({ reverse, timeoutMs: 30 });

    expect(await resolver.resolveMachineName('10.0.0.9')).toBeNull();
    expect(reverse).toHaveBeenCalledTimes(1);
  });

  it('ket qua thanh cong cung duoc cache — lookup chi goi mot lan cho cung mot ip', async () => {
    const reverse = vi.fn(async () => ['cached-host.local']);
    const resolver = createMachineNameResolver({ reverse });

    expect(await resolver.resolveMachineName('10.0.0.10')).toBe('CACHED-HOST');
    expect(await resolver.resolveMachineName('10.0.0.10')).toBe('CACHED-HOST');
    expect(reverse).toHaveBeenCalledTimes(1);
  });

  it('timeout mac dinh la 1500ms va ttl cache mac dinh 24h (hang so design)', async () => {
    const resolver = createMachineNameResolver({ reverse: async () => [] });
    expect(resolver.timeoutMs).toBe(1500);
    expect(resolver.ttlMs).toBe(24 * 60 * 60 * 1000);
  });
});

// ─── Vong 2: accessTracker (design 7.3) ────────────────────────────────────

function makeFakePool(options) {
  const calls = [];
  return {
    calls,
    async query(text, values) {
      calls.push({ text: `${text}`, values: Array.isArray(values) ? values : [] });
      if (options?.failOnce && !options.failed) {
        options.failed = true;
        throw new Error('boom');
      }
      return { rows: [] };
    },
  };
}

function buildTrackerApp(tracker) {
  const app = express();
  app.use(tracker.middleware);
  app.get('/api/v4/health', (_req, res) => res.json({ ok: true }));
  app.get('/api/v4/anything', (_req, res) => res.json({ ok: true }));
  return app;
}

function dailyUpsertCalls(pool) {
  return pool.calls.filter((call) => call.text.includes('access_daily'));
}

function machineUpsertCalls(pool) {
  return pool.calls.filter(
    (call) => call.text.includes('access_machines') && call.text.includes('INSERT'),
  );
}

describe('accessTracker (design 7.3)', () => {
  it('3 hit tu .15 + 1 hit tu .21: khong query truoc flush; flush upsert hits 3/1; touchSessions nhan token da thay', async () => {
    const pool = makeFakePool();
    const authStore = { touchSessions: vi.fn(async () => {}) };
    const tracker = createAccessTracker({ pool, authStore, autoStart: false });
    const app = buildTrackerApp(tracker);

    for (let index = 0; index < 3; index += 1) {
      await request(app)
        .get('/api/v4/anything')
        .set('X-Forwarded-For', '192.168.1.15')
        .set('Cookie', 'kpi_session=token-a');
    }
    await request(app)
      .get('/api/v4/anything')
      .set('X-Forwarded-For', '192.168.1.21')
      .set('Cookie', 'kpi_session=token-b');

    expect(pool.calls).toHaveLength(0);
    expect(authStore.touchSessions).not.toHaveBeenCalled();

    await tracker.flush();

    const daily = dailyUpsertCalls(pool);
    expect(daily).toHaveLength(1);
    const values = daily[0].values.flat();
    expect(values).toContain(3);
    expect(values).toContain(1);
    expect(values).toContain('192.168.1.15');
    expect(values).toContain('192.168.1.21');

    expect(machineUpsertCalls(pool).length).toBeGreaterThanOrEqual(1);

    expect(authStore.touchSessions).toHaveBeenCalledTimes(1);
    const seen = authStore.touchSessions.mock.calls[0][0];
    expect(seen.map((entry) => entry.token).sort()).toEqual(['token-a', 'token-b']);
    expect(seen.every((entry) => Number.isFinite(entry.at))).toBe(true);
  });

  it('request /api/v4/health khong duoc dem', async () => {
    const pool = makeFakePool();
    const authStore = { touchSessions: vi.fn(async () => {}) };
    const tracker = createAccessTracker({ pool, authStore, autoStart: false });
    const app = buildTrackerApp(tracker);

    await request(app).get('/api/v4/health').set('X-Forwarded-For', '192.168.1.15');
    await tracker.flush();

    expect(pool.calls).toHaveLength(0);
    expect(authStore.touchSessions).not.toHaveBeenCalled();
  });

  it('flush loi mot lan: du lieu giu nguyen, flush sau cong don hits cu va moi', async () => {
    const failControl = { failOnce: true, failed: false };
    const pool = makeFakePool(failControl);
    const authStore = { touchSessions: vi.fn(async () => {}) };
    const tracker = createAccessTracker({ pool, authStore, autoStart: false });
    const app = buildTrackerApp(tracker);

    for (let index = 0; index < 3; index += 1) {
      await request(app).get('/api/v4/anything').set('X-Forwarded-For', '192.168.1.15');
    }

    await expect(tracker.flush()).rejects.toThrow();

    await request(app).get('/api/v4/anything').set('X-Forwarded-For', '192.168.1.15');
    await tracker.flush();

    const daily = dailyUpsertCalls(pool);
    expect(daily).toHaveLength(1);
    const values = daily[0].values.flat();
    expect(values).toContain(4);
  });

  it('request khong thuoc /api/ khong duoc dem', async () => {
    const pool = makeFakePool();
    const authStore = { touchSessions: vi.fn(async () => {}) };
    const tracker = createAccessTracker({ pool, authStore, autoStart: false });
    const app = express();
    app.use(tracker.middleware);
    app.get('/not-api', (_req, res) => res.json({ ok: true }));

    await request(app).get('/not-api').set('X-Forwarded-For', '192.168.1.15');
    await tracker.flush();

    expect(pool.calls).toHaveLength(0);
  });
});

describe('build-v4-app wiring (design 7.3, not-allowed cua B3)', () => {
  async function importBuild() {
    const module = await import('../../server-v4/src/index.ts');
    return module.buildV4App;
  }

  function fakeGuard(orderLog, blockedIps = []) {
    return {
      ready: Promise.resolve(),
      async reload() {},
      async dispose() {
        orderLog.push('guard-dispose');
      },
      isBlocked: (ip) => blockedIps.includes(ip),
      middleware(req, res, next) {
        orderLog.push('guard');
        const ip = `${req.headers['x-forwarded-for'] ?? ''}`.split(',')[0].trim();
        if (ip && blockedIps.includes(ip)) {
          res.status(403).json({ ok: false, error: { code: 'machine_blocked', message: 'blocked' } });
          return;
        }
        next();
      },
    };
  }

  function fakeTracker(orderLog) {
    return {
      async flush() {},
      async dispose() {
        orderLog.push('tracker-dispose');
      },
      middleware(req, _res, next) {
        orderLog.push('tracker');
        next();
      },
    };
  }

  const POSTGRES_INPUT = {
    persistenceMode: 'postgres',
    postgresUrl: 'postgres://kpi:test@127.0.0.1:1/kpi_test',
  };

  it('postgres mode: guard chay truoc tracker trong mot request', async () => {
    const buildV4App = await importBuild();
    const orderLog = [];
    const app = buildV4App({
      ...POSTGRES_INPUT,
      access: { blockGuard: fakeGuard(orderLog), tracker: fakeTracker(orderLog) },
    });

    await request(app).get('/api/v4/meta/modules');

    expect(orderLog).toContain('guard');
    expect(orderLog).toContain('tracker');
    expect(orderLog.indexOf('guard')).toBeLessThan(orderLog.indexOf('tracker'));
  });

  it('sqlite mode: khong cai guard/tracker — request khong di qua middleware nao cua access', async () => {
    const buildV4App = await importBuild();
    const orderLog = [];
    const app = buildV4App({
      persistenceMode: 'sqlite-dual-write',
      access: { blockGuard: fakeGuard(orderLog), tracker: fakeTracker(orderLog) },
    });

    await request(app).get('/api/v4/meta/modules');

    expect(orderLog).not.toContain('guard');
    expect(orderLog).not.toContain('tracker');
  });

  it('dispose: runtimePersistenceDispose goi dispose cua ca guard lan tracker', async () => {
    const buildV4App = await importBuild();
    const orderLog = [];
    const app = buildV4App({
      ...POSTGRES_INPUT,
      access: { blockGuard: fakeGuard(orderLog), tracker: fakeTracker(orderLog) },
    });

    await app.locals.runtimePersistenceDispose();

    expect(orderLog).toContain('guard-dispose');
    expect(orderLog).toContain('tracker-dispose');
  });

  it('ip bi chan bi tu choi tu guard toan cuc truoc khi toi router', async () => {
    const buildV4App = await importBuild();
    const orderLog = [];
    const app = buildV4App({
      ...POSTGRES_INPUT,
      access: { blockGuard: fakeGuard(orderLog, ['10.0.0.9']), tracker: fakeTracker(orderLog) },
    });

    const response = await request(app).get('/api/v4/meta/modules').set('X-Forwarded-For', '10.0.0.9');

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('machine_blocked');
  });
});
