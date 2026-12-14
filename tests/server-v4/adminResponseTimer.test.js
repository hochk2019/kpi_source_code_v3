import { describe, expect, it } from 'vitest';

import { createResponseTimer } from '../../server-v4/src/modules/admin/responseTimer.ts';

function startRequest(timer, path = '/api/v4/x') {
  const req = { originalUrl: path, url: path, method: 'GET' };
  const listeners = {};
  const res = {
    on(event, cb) {
      listeners[event] = cb;
    },
  };
  timer.middleware(req, res, () => {});
  return {
    finish() {
      listeners.finish?.();
    },
  };
}

describe('createResponseTimer (design 5.3)', () => {
  it('counts requests of 10, 30, 50 ms in the window as avgMs 30, maxMs 50, samples 3', () => {
    let now = 1_000_000;
    const timer = createResponseTimer({ now: () => now });
    for (const durationMs of [10, 30, 50]) {
      const pending = startRequest(timer);
      now += durationMs;
      pending.finish();
    }
    const snap = timer.snapshot();
    expect(snap.avgMs).toBe(30);
    expect(snap.maxMs).toBe(50);
    expect(snap.samples).toBe(3);
  });

  it('does not count a request whose path ends in /stream', () => {
    const timer = createResponseTimer();
    const pending = startRequest(timer, '/api/v4/declarations/import/stream');
    pending.finish();
    expect(timer.snapshot().samples).toBe(0);
  });

  it('does not count a request outside /api/', () => {
    const timer = createResponseTimer();
    const pending = startRequest(timer, '/assets/index.js');
    pending.finish();
    expect(timer.snapshot().samples).toBe(0);
  });

  it('drops a sample older than 60 minutes', () => {
    let now = 1_000_000;
    const timer = createResponseTimer({ now: () => now });
    const pending = startRequest(timer);
    now += 10;
    pending.finish();
    expect(timer.snapshot().samples).toBe(1);
    now += 61 * 60 * 1000;
    const snap = timer.snapshot();
    expect(snap.samples).toBe(0);
    expect(snap.avgMs).toBe(0);
    expect(snap.maxMs).toBe(0);
  });

  it('keeps samples across minute buckets inside the same hour window', () => {
    let now = 1_000_000;
    const timer = createResponseTimer({ now: () => now });
    for (let minute = 0; minute < 3; minute += 1) {
      const pending = startRequest(timer);
      now += 20;
      pending.finish();
      now += 60 * 1000 - 20;
    }
    const snap = timer.snapshot();
    expect(snap.samples).toBe(3);
    expect(snap.avgMs).toBe(20);
    expect(snap.maxMs).toBe(20);
  });
});

// ==== vong 6: wiring trong build-v4-app (design 5.3/5.4) ====
import request from 'supertest';

describe('build-v4-app wiring (design 5.3/5.4)', () => {
  async function importBuild() {
    const module = await import('../../server-v4/src/index.ts');
    return module.buildV4App;
  }

  function fakeTimer(orderLog) {
    return {
      snapshot() {
        return { avgMs: 0, maxMs: 0, samples: 0 };
      },
      middleware(req, _res, next) {
        orderLog.push(`timer:${req.originalUrl ?? req.url}`);
        next();
      },
    };
  }

  function fakeNightly(orderLog) {
    return {
      stop() {
        orderLog.push('nightly-stop');
      },
      async runNow() {},
    };
  }

  const POSTGRES_INPUT = {
    persistenceMode: 'postgres',
    postgresUrl: 'postgres://kpi:test@127.0.0.1:1/kpi_test',
  };

  it('postgres mode: responseTimer middleware counts /api/ requests', async () => {
    const buildV4App = await importBuild();
    const orderLog = [];
    const app = buildV4App({
      ...POSTGRES_INPUT,
      admin: { responseTimer: fakeTimer(orderLog), nightlyDataCheck: fakeNightly(orderLog) },
    });

    await request(app).get('/api/v4/meta/modules');

    expect(orderLog.some((entry) => entry.startsWith('timer:/api/'))).toBe(true);
  });

  it('sqlite mode: khong cai responseTimer — request khong di qua no', async () => {
    const buildV4App = await importBuild();
    const orderLog = [];
    const app = buildV4App({
      persistenceMode: 'sqlite-dual-write',
      admin: { responseTimer: fakeTimer(orderLog), nightlyDataCheck: fakeNightly(orderLog) },
    });

    await request(app).get('/api/v4/meta/modules');

    expect(orderLog.some((entry) => entry.startsWith('timer:'))).toBe(false);
  });

  it('dispose: runtimePersistenceDispose goi stop cua nightly data check', async () => {
    const buildV4App = await importBuild();
    const orderLog = [];
    const app = buildV4App({
      ...POSTGRES_INPUT,
      admin: { responseTimer: fakeTimer(orderLog), nightlyDataCheck: fakeNightly(orderLog) },
    });

    await app.locals.runtimePersistenceDispose();

    expect(orderLog).toContain('nightly-stop');
  });

  it('sqlite mode: khong tu tao nightly data check (chi PostgreSQL moi co trang quan tri)', async () => {
    const buildV4App = await importBuild();
    const orderLog = [];
    const app = buildV4App({
      persistenceMode: 'sqlite-dual-write',
      admin: { responseTimer: fakeTimer(orderLog), nightlyDataCheck: fakeNightly(orderLog) },
    });

    await app.locals.runtimePersistenceDispose();

    // Sqlite khong cai gi ca — stop cua handle tiem vao cung khong duoc goi
    // vi build chi dung handle khi che do postgres.
    expect(orderLog).not.toContain('nightly-stop');
  });
});
