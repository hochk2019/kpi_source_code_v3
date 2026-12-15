import { describe, expect, it } from 'vitest';

// admin-area-upgrade C1 (design 8.2): lich sao luu — cron hang ngay theo settings.time,
// backup kind 'upgrade' 10 giay sau start khi schema version doi. cron va timer deu
// injectable de test khong can cho that.

import { computeNextRunAt, createBackupSchedule } from '../../server-v4/src/modules/admin/backup/backupSchedule.ts';
import { BACKUP_SETTINGS_KEY } from '../../server-v4/src/modules/admin/backup/backupStore.ts';

// ---------------------------------------------------------------------------
// stubs
// ---------------------------------------------------------------------------

function createCronStub() {
  const jobs = [];
  return {
    jobs,
    schedule(expression, fn) {
      const job = {
        expression,
        fn,
        stopped: false,
        stop() {
          this.stopped = true;
        },
      };
      jobs.push(job);
      return job;
    },
  };
}

function createRunnerStub() {
  const calls = [];
  return {
    calls,
    lock: { tryAcquire: () => true, release() {}, isHeld: () => false },
    async run(kind, actor) {
      calls.push({ kind, actor });
      return { status: 'ok', id: `kpi-20261214-030000-${kind}.kpibak`, createdAt: '', sizeBytes: 1, rows: 1, durationMs: 1 };
    },
  };
}

function createPoolStub(settingsDocument) {
  const documents = new Map();
  if (settingsDocument) {
    documents.set(BACKUP_SETTINGS_KEY, { ...settingsDocument });
  }
  return {
    documents,
    async query(text, values = []) {
      if (/INSERT INTO config_documents/i.test(text)) {
        documents.set(values[0], JSON.parse(values[1]));
        return { rows: [] };
      }
      if (/SELECT document FROM config_documents/i.test(text)) {
        const document = documents.get(values[0]);
        return { rows: document ? [{ document }] : [] };
      }
      return { rows: [] };
    },
  };
}

// Timer stub thu cong: fire() chay moi callback dang cho.
function createTimerStub() {
  const pending = new Map();
  let nextHandle = 1;
  return {
    pending,
    setTimeout(fn, ms) {
      const handle = nextHandle++;
      pending.set(handle, { fn, ms });
      return handle;
    },
    clearTimeout(handle) {
      pending.delete(handle);
    },
    async fireAll() {
      const callbacks = [...pending.values()];
      pending.clear();
      for (const { fn } of callbacks) {
        await fn();
      }
    },
  };
}

const BASE_SETTINGS = {
  enabled: true,
  time: '03:00',
  keep: 14,
  directory: null,
  lastSchemaVersion: 28,
  lastRestore: null,
};

// ---------------------------------------------------------------------------
// computeNextRunAt — ham thuan
// ---------------------------------------------------------------------------

describe('C1 — computeNextRunAt', () => {
  it('truoc gio trong ngay → hom nay', () => {
    const now = new Date(2026, 11, 14, 2, 0, 0); // 02:00 sang
    const next = new Date(computeNextRunAt('03:00', now));
    expect(next.getDate()).toBe(14);
    expect(next.getHours()).toBe(3);
    expect(next.getMinutes()).toBe(0);
  });

  it('qua gio trong ngay → ngay mai', () => {
    const now = new Date(2026, 11, 14, 4, 0, 0);
    const next = new Date(computeNextRunAt('03:00', now));
    expect(next.getDate()).toBe(15);
    expect(next.getHours()).toBe(3);
  });

  it('dung dung gio hen (giay = 0) → ngay mai vi thoi diem da toi', () => {
    const now = new Date(2026, 11, 14, 3, 0, 0);
    const next = new Date(computeNextRunAt('03:00', now));
    expect(next.getDate()).toBe(15);
  });

  it('time khong hop le → null', () => {
    expect(computeNextRunAt('25:00')).toBeNull();
    expect(computeNextRunAt('abc')).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// createBackupSchedule — cron theo settings
// ---------------------------------------------------------------------------

describe('C1 — createBackupSchedule cron', () => {
  function buildSchedule({ settings = BASE_SETTINGS, schemaVersion = 28 } = {}) {
    const cron = createCronStub();
    const runner = createRunnerStub();
    const timer = createTimerStub();
    const pool = createPoolStub(settings);
    const schedule = createBackupSchedule({
      pool,
      runner,
      cron,
      setTimeoutLike: timer.setTimeout.bind(timer),
      clearTimeoutLike: timer.clearTimeout.bind(timer),
      upgradeDelayMs: 10000,
      schemaVersion: async () => schemaVersion,
    });
    return { cron, runner, timer, pool, schedule };
  }

  it('enabled=true time 03:00 → dat cron dung bieu thuc phut/gio', async () => {
    const { cron, schedule } = buildSchedule();
    await schedule.ready;
    expect(cron.jobs).toHaveLength(1);
    expect(cron.jobs[0].expression).toBe('0 3 * * *');
  });

  it('time 22:35 → bieu thuc 35 22 * * *', async () => {
    const { cron, schedule } = buildSchedule({ settings: { ...BASE_SETTINGS, time: '22:35' } });
    await schedule.ready;
    expect(cron.jobs[0].expression).toBe('35 22 * * *');
  });

  it('enabled=false → khong dat cron nao', async () => {
    const { cron, schedule } = buildSchedule({ settings: { ...BASE_SETTINGS, enabled: false } });
    await schedule.ready;
    expect(cron.jobs).toHaveLength(0);
  });

  it('cron fire → runner chay kind auto, actor null', async () => {
    const { cron, runner, schedule } = buildSchedule();
    await schedule.ready;
    await cron.jobs[0].fn();
    expect(runner.calls).toEqual([{ kind: 'auto', actor: null }]);
  });

  it('reload(settings) → job cu stop, job moi theo time moi', async () => {
    const { cron, schedule } = buildSchedule();
    await schedule.ready;
    schedule.reload({ ...BASE_SETTINGS, time: '22:30' });
    expect(cron.jobs[0].stopped).toBe(true);
    expect(cron.jobs).toHaveLength(2);
    expect(cron.jobs[1].expression).toBe('30 22 * * *');
  });

  it('reload enabled=false → job cu stop, khong job moi', async () => {
    const { cron, schedule } = buildSchedule();
    await schedule.ready;
    schedule.reload({ ...BASE_SETTINGS, enabled: false });
    expect(cron.jobs[0].stopped).toBe(true);
    expect(cron.jobs).toHaveLength(1);
  });

  it('stop() → job cu stop', async () => {
    const { cron, schedule } = buildSchedule();
    await schedule.ready;
    schedule.stop();
    expect(cron.jobs[0].stopped).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// backup upgrade sau khi start (design 8.2)
// ---------------------------------------------------------------------------

describe('C1 — backup upgrade 10s sau start', () => {
  it('lastSchemaVersion khac schema hien tai → chay backup upgrade va luu version moi', async () => {
    const cron = createCronStub();
    const runner = createRunnerStub();
    const timer = createTimerStub();
    const pool = createPoolStub({ ...BASE_SETTINGS, lastSchemaVersion: 27 });

    const schedule = createBackupSchedule({
      pool,
      runner,
      cron,
      setTimeoutLike: timer.setTimeout.bind(timer),
      clearTimeoutLike: timer.clearTimeout.bind(timer),
      upgradeDelayMs: 10000,
      schemaVersion: async () => 28,
    });

    // Timer phai duoc dat voi delay 10000ms (10 giay sau start theo design).
    expect([...timer.pending.values()][0]?.ms).toBe(10000);

    await timer.fireAll();
    expect(runner.calls).toEqual([{ kind: 'upgrade', actor: null }]);

    // lastSchemaVersion trong config_documents duoc cap nhat de lan boot sau khong chay lai.
    expect(pool.documents.get(BACKUP_SETTINGS_KEY).lastSchemaVersion).toBe(28);
    schedule.stop();
  });

  it('lastSchemaVersion trung schema hien tai → khong chay backup nao', async () => {
    const cron = createCronStub();
    const runner = createRunnerStub();
    const timer = createTimerStub();
    const pool = createPoolStub({ ...BASE_SETTINGS, lastSchemaVersion: 28 });

    const schedule = createBackupSchedule({
      pool,
      runner,
      cron,
      setTimeoutLike: timer.setTimeout.bind(timer),
      clearTimeoutLike: timer.clearTimeout.bind(timer),
      upgradeDelayMs: 10000,
      schemaVersion: async () => 28,
    });

    await timer.fireAll();
    expect(runner.calls).toHaveLength(0);
    schedule.stop();
  });

  it('stop() truoc khi timer fire → huy timer, khong chay upgrade', async () => {
    const cron = createCronStub();
    const runner = createRunnerStub();
    const timer = createTimerStub();
    const pool = createPoolStub({ ...BASE_SETTINGS, lastSchemaVersion: 27 });

    const schedule = createBackupSchedule({
      pool,
      runner,
      cron,
      setTimeoutLike: timer.setTimeout.bind(timer),
      clearTimeoutLike: timer.clearTimeout.bind(timer),
      upgradeDelayMs: 10000,
      schemaVersion: async () => 28,
    });

    schedule.stop();
    expect(timer.pending.size).toBe(0);
    await timer.fireAll();
    expect(runner.calls).toHaveLength(0);
  });

  it('backup upgrade busy → khong cap nhat lastSchemaVersion (lan boot sau chay lai)', async () => {
    const cron = createCronStub();
    const runner = createRunnerStub();
    runner.run = async () => ({ status: 'busy' });
    const timer = createTimerStub();
    const pool = createPoolStub({ ...BASE_SETTINGS, lastSchemaVersion: 27 });

    const schedule = createBackupSchedule({
      pool,
      runner,
      cron,
      setTimeoutLike: timer.setTimeout.bind(timer),
      clearTimeoutLike: timer.clearTimeout.bind(timer),
      upgradeDelayMs: 10000,
      schemaVersion: async () => 28,
    });

    await timer.fireAll();
    expect(pool.documents.get(BACKUP_SETTINGS_KEY).lastSchemaVersion).toBe(27);
    schedule.stop();
  });
});

// ==== vong 5: wiring trong build-v4-app (design 8.2) ====
import request from 'supertest';

describe('C1 — build-v4-app wiring backup schedule', () => {
  async function importBuild() {
    const module = await import('../../server-v4/src/index.ts');
    return module.buildV4App;
  }

  function fakeSchedule(orderLog) {
    return {
      ready: Promise.resolve(),
      stop() {
        orderLog.push('backup-schedule-stop');
      },
      reload() {},
      async runAutoNow() {
        return { status: 'busy' };
      },
    };
  }

  const POSTGRES_INPUT = {
    persistenceMode: 'postgres',
    postgresUrl: 'postgres://kpi:test@127.0.0.1:1/kpi_test',
  };

  it('postgres mode: runtimePersistenceDispose goi stop cua backup schedule', async () => {
    const buildV4App = await importBuild();
    const orderLog = [];
    const app = buildV4App({
      ...POSTGRES_INPUT,
      admin: { backupSchedule: fakeSchedule(orderLog) },
    });

    await app.locals.runtimePersistenceDispose();

    expect(orderLog).toContain('backup-schedule-stop');
  });

  it('sqlite mode: GET /admin/backups tra 501 postgres_only (khong cai module backup)', async () => {
    const buildV4App = await importBuild();
    const orderLog = [];
    const app = buildV4App({
      persistenceMode: 'sqlite-dual-write',
      admin: { backupSchedule: fakeSchedule(orderLog) },
    });

    const res = await request(app).get('/api/v4/admin/backups');
    expect(res.status).toBe(501);
    expect(res.body.error?.code).toBe('postgres_only');
    await app.locals.runtimePersistenceDispose();
  });
});
