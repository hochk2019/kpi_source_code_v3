import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

import { createSyncScheduler } from '../apps/ecus-bridge/src/syncScheduler.js';

// node-cron thật hẹn giờ theo đồng hồ của nó nên khi chạy cả bộ có thể bắn thêm tick (cng-i5p).
// Thay bằng bản giả: giữ `validate` thật, `schedule` ghi lại task để test tự bắn tick.
const cronMock = vi.hoisted(() => ({ tasks: [] }));

vi.mock('node-cron', async (importOriginal) => {
  const actual = await importOriginal();
  const realCron = actual.default ?? actual;
  const schedule = vi.fn((expression, handler, options = {}) => {
    const task = {
      expression,
      handler,
      options,
      stopped: false,
      stop: vi.fn(() => {
        task.stopped = true;
      }),
    };
    cronMock.tasks.push(task);
    return task;
  });
  const fakeCron = { validate: (expression) => realCron.validate(expression), schedule };
  return { ...fakeCron, default: fakeCron };
});

/** Task cron của scheduler đang chạy. */
function activeTasks() {
  return cronMock.tasks.filter((task) => !task.stopped);
}

/** Bắn một tick cho mọi task đang chạy; trả promise của các handler. */
function fireTick() {
  return Promise.all(activeTasks().map((task) => task.handler()));
}

describe('SyncScheduler', () => {
  let scheduler;
  let syncFn;
  let logger;
  let clock;

  beforeEach(() => {
    cronMock.tasks.length = 0;
    clock = new Date('2026-06-15T10:00:00Z');
    syncFn = vi.fn(async () => {});
    logger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
    };
  });

  afterEach(() => {
    if (scheduler && typeof scheduler.stop === 'function') {
      scheduler.stop();
    }
    scheduler = null;
  });

  function createScheduler(overrides = {}) {
    scheduler = createSyncScheduler({
      syncFn,
      logger,
      now: () => clock,
      ...overrides,
    });
    return scheduler;
  }

  describe('construction', () => {
    it('throws if syncFn is not provided', () => {
      expect(() => createSyncScheduler({})).toThrow('syncFn');
    });

    it('creates a scheduler with valid syncFn', () => {
      const s = createScheduler();
      expect(s.start).toBeTypeOf('function');
      expect(s.stop).toBeTypeOf('function');
      expect(s.updateSchedule).toBeTypeOf('function');
      expect(s.getStatus).toBeTypeOf('function');
      expect(s.isRunning).toBeTypeOf('function');
    });
  });

  describe('start / stop', () => {
    it('starts with a valid cron expression and reports running', () => {
      const s = createScheduler();
      s.start({ cronExpression: '*/5 * * * *', enabled: true });
      expect(s.isRunning()).toBe(true);
      expect(activeTasks().map((task) => task.expression)).toEqual(['*/5 * * * *']);
    });

    it('does not start when enabled=false', () => {
      const s = createScheduler();
      s.start({ cronExpression: '*/5 * * * *', enabled: false });
      expect(s.isRunning()).toBe(false);
      expect(activeTasks()).toHaveLength(0);
    });

    it('stops a running scheduler', () => {
      const s = createScheduler();
      s.start({ cronExpression: '*/5 * * * *', enabled: true });
      const [task] = activeTasks();
      s.stop();
      expect(s.isRunning()).toBe(false);
      expect(task.stop).toHaveBeenCalledTimes(1);
      expect(activeTasks()).toHaveLength(0);
    });

    it('warns on invalid cron expression', () => {
      const s = createScheduler();
      s.start({ cronExpression: 'not-valid', enabled: true });
      expect(logger.warn).toHaveBeenCalledWith(
        expect.stringContaining('invalid cron expression'),
        expect.any(Object),
      );
      expect(activeTasks()).toHaveLength(0);
    });
  });

  describe('getStatus (Requirement 9.4)', () => {
    it('returns initial idle status before start', () => {
      const s = createScheduler();
      const status = s.getStatus();
      expect(status.cronExpression).toBe('');
      expect(status.enabled).toBe(false);
      expect(status.lastSyncAt).toBeNull();
      expect(status.syncInProgress).toBe(false);
    });

    it('returns the current schedule config after start', () => {
      const s = createScheduler();
      s.start({ cronExpression: '0 */4 * * *', enabled: true });
      const status = s.getStatus();
      expect(status.cronExpression).toBe('0 */4 * * *');
      expect(status.enabled).toBe(true);
      expect(status.syncInProgress).toBe(false);
    });

    it('returns nextSyncAt as null when disabled', () => {
      const s = createScheduler();
      s.start({ cronExpression: '0 */4 * * *', enabled: false });
      const status = s.getStatus();
      expect(status.nextSyncAt).toBeNull();
    });

    it('does not schedule a new cron task when getStatus is called repeatedly', () => {
      const s = createScheduler();
      s.start({ cronExpression: '*/15 * * * *', enabled: true });
      for (let i = 0; i < 5; i += 1) s.getStatus();
      expect(cronMock.tasks).toHaveLength(1);
      expect(activeTasks()).toHaveLength(1);
    });
  });

  describe('updateSchedule — hot-reload (Requirement 9.5)', () => {
    it('changes the cron expression without restart', () => {
      const s = createScheduler();
      s.start({ cronExpression: '0 */4 * * *', enabled: true });
      expect(s.isRunning()).toBe(true);
      const [oldTask] = activeTasks();

      s.updateSchedule({ cronExpression: '0 */2 * * *', enabled: true });
      const status = s.getStatus();
      expect(status.cronExpression).toBe('0 */2 * * *');
      expect(s.isRunning()).toBe(true);
      expect(oldTask.stop).toHaveBeenCalled();
      expect(activeTasks().map((task) => task.expression)).toEqual(['0 */2 * * *']);
      expect(logger.info).toHaveBeenCalledWith(
        expect.stringContaining('hot-reload'),
        expect.any(Object),
      );
    });

    it('disables the scheduler via updateSchedule', () => {
      const s = createScheduler();
      s.start({ cronExpression: '0 */4 * * *', enabled: true });
      s.updateSchedule({ cronExpression: '0 */4 * * *', enabled: false });
      expect(s.isRunning()).toBe(false);
      expect(activeTasks()).toHaveLength(0);
    });
  });

  describe('concurrency guard (Requirement 9.3 / Property 11)', () => {
    it('skips trigger if sync already in progress and logs warning', async () => {
      // Create a sync function that stays "in progress" until we resolve it
      let resolveSync;
      const slowSync = new Promise((resolve) => { resolveSync = resolve; });
      syncFn = vi.fn(() => slowSync);
      const s = createScheduler();

      s.start({ cronExpression: '* * * * * *', enabled: true });

      // First tick starts the sync, which stays in progress
      const firstRun = fireTick();
      expect(syncFn).toHaveBeenCalledTimes(1);
      expect(s.getStatus().syncInProgress).toBe(true);

      // Second tick while the first sync is still running
      await fireTick();

      // syncFn should NOT have been called a second time (concurrency guard)
      expect(syncFn).toHaveBeenCalledTimes(1);
      expect(logger.warn).toHaveBeenCalledWith(
        expect.stringContaining('already in progress'),
        expect.any(Object),
      );

      // Resolve the sync and check status returns to idle
      resolveSync();
      await firstRun;
      expect(s.getStatus().syncInProgress).toBe(false);
    });

    it('allows next trigger after previous sync completes', async () => {
      const s = createScheduler();
      s.start({ cronExpression: '* * * * * *', enabled: true });

      // First trigger
      await fireTick();
      expect(syncFn).toHaveBeenCalledTimes(1);

      // Second trigger — first sync already completed, the guard must not block it
      await fireTick();
      expect(syncFn).toHaveBeenCalledTimes(2);
      expect(logger.warn).not.toHaveBeenCalledWith(
        expect.stringContaining('already in progress'),
        expect.any(Object),
      );
    });
  });

  describe('sync execution (Requirement 9.2)', () => {
    it('updates lastSyncAt after successful sync', async () => {
      const s = createScheduler();
      s.start({ cronExpression: '* * * * * *', enabled: true });

      await fireTick();

      const status = s.getStatus();
      expect(status.lastSyncAt).toEqual(clock);
    });

    it('does not update lastSyncAt after failed sync', async () => {
      syncFn = vi.fn(async () => { throw new Error('network error'); });
      const s = createScheduler();

      s.start({ cronExpression: '* * * * * *', enabled: true });
      await fireTick();

      const status = s.getStatus();
      expect(status.lastSyncAt).toBeNull();
      expect(logger.error).toHaveBeenCalledWith(
        expect.stringContaining('sync failed'),
        expect.objectContaining({ error: 'network error' }),
      );
    });

    it('resets syncInProgress to false even on failure', async () => {
      syncFn = vi.fn(async () => { throw new Error('timeout'); });
      const s = createScheduler();

      s.start({ cronExpression: '* * * * * *', enabled: true });
      await fireTick();

      expect(s.getStatus().syncInProgress).toBe(false);
    });
  });
});
