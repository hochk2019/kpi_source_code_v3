// SyncScheduler — ECUS Bridge cron-based auto-sync with hot-reload.
//
// Implements Requirements 9.1–9.5:
//   9.1 — Configurable cron-based schedule for automatic synchronization.
//   9.2 — Executes the full Sync_Pipeline without user intervention.
//   9.3 — Concurrency guard: skips trigger if sync already in progress, logs warning.
//   9.4 — Exposes current schedule, last sync, next sync, syncInProgress via status.
//   9.5 — Hot-reload: updateSchedule() applies new schedule without restart.
//
// Property 11 (Sync Concurrency Guard): at most one sync active at any time.
//
// NOTE: Plain ESM JavaScript — no TypeScript build step. JSDoc typedefs mirror
// the interfaces from the design document.

import cron from 'node-cron';

/**
 * @typedef {Object} SchedulerConfig
 * @property {string} cronExpression  Cron expression (e.g. "0 *\/4 * * *").
 * @property {boolean} enabled        Whether the scheduler should be active.
 */

/**
 * @typedef {Object} SchedulerStatus
 * @property {string} cronExpression
 * @property {boolean} enabled
 * @property {Date|null} lastSyncAt
 * @property {Date|null} nextSyncAt
 * @property {boolean} syncInProgress
 */

/**
 * Lần chạy kế tiếp của task cron đang chạy, hoặc null.
 *
 * Dùng `ScheduledTask.getNextRun()` của node-cron 4 trên chính task của scheduler,
 * không tạo task tạm: ở node-cron 4 `schedule()` luôn start task (bỏ qua
 * `{ scheduled: false }`) và task không có `nextDate()`, nên cách cũ để lại một
 * task chạy ngầm mỗi lần gọi getStatus() và luôn trả null.
 *
 * @param {import('node-cron').ScheduledTask | null} task
 * @returns {Date|null}
 */
function computeNextSyncAt(task) {
  try {
    const next = task && typeof task.getNextRun === 'function' ? task.getNextRun() : null;
    return next instanceof Date && !Number.isNaN(next.getTime()) ? next : null;
  } catch {
    return null;
  }
}

/**
 * Dừng hẳn task: `destroy()` của node-cron 4 còn gỡ task khỏi registry toàn cục
 * (`stop()` để lại task trong registry sau mỗi lần đổi lịch).
 *
 * @param {import('node-cron').ScheduledTask} task
 */
function disposeCronTask(task) {
  if (typeof task.destroy === 'function') task.destroy();
  else task.stop();
}

/**
 * Create a SyncScheduler instance.
 *
 * @param {Object} deps
 * @param {() => Promise<void>} deps.syncFn
 *   The function that executes the full sync pipeline (fetch → preview → commit).
 * @param {{ warn?: Function, info?: Function, error?: Function }} [deps.logger]
 *   Structured logger. Defaults to `console`.
 * @param {() => Date} [deps.now]
 *   Clock function for timestamps. Injectable for deterministic tests.
 * @returns {{ start: Function, stop: Function, updateSchedule: Function, getStatus: Function, isRunning: Function }}
 */
export function createSyncScheduler({ syncFn, logger = console, now = () => new Date() } = {}) {
  if (typeof syncFn !== 'function') {
    throw new Error('createSyncScheduler requires deps.syncFn — the sync pipeline function');
  }

  const log = {
    warn: typeof logger?.warn === 'function' ? logger.warn.bind(logger) : () => {},
    info: typeof logger?.info === 'function' ? logger.info.bind(logger) : () => {},
    error: typeof logger?.error === 'function' ? logger.error.bind(logger) : () => {},
  };

  /** @type {SchedulerConfig} */
  let config = { cronExpression: '', enabled: false };

  /** @type {import('node-cron').ScheduledTask | null} */
  let cronTask = null;

  /** @type {boolean} */
  let syncInProgress = false;

  /** @type {Date|null} */
  let lastSyncAt = null;

  /**
   * Internal handler invoked on each cron tick.
   * Enforces concurrency guard (Property 11 / Requirement 9.3).
   */
  async function onTick() {
    if (syncInProgress) {
      log.warn('[sync-scheduler] sync already in progress — skipping scheduled trigger', {
        timestamp: now().toISOString(),
        cronExpression: config.cronExpression,
      });
      return;
    }

    syncInProgress = true;
    log.info('[sync-scheduler] scheduled sync starting', {
      timestamp: now().toISOString(),
      cronExpression: config.cronExpression,
    });

    try {
      await syncFn();
      lastSyncAt = now();
      log.info('[sync-scheduler] scheduled sync completed', {
        timestamp: now().toISOString(),
        lastSyncAt: lastSyncAt.toISOString(),
      });
    } catch (error) {
      log.error('[sync-scheduler] scheduled sync failed', {
        timestamp: now().toISOString(),
        error: error?.message || String(error),
      });
    } finally {
      syncInProgress = false;
    }
  }

  /**
   * Create and start the internal cron task.
   * @param {string} cronExpression
   */
  function createCronTask(cronExpression) {
    if (cronTask) {
      disposeCronTask(cronTask);
      cronTask = null;
    }

    if (!cronExpression || !cron.validate(cronExpression)) {
      log.warn('[sync-scheduler] invalid cron expression, scheduler not started', {
        cronExpression,
      });
      return;
    }

    cronTask = cron.schedule(cronExpression, onTick, {
      scheduled: true,
    });
  }

  /**
   * Start the scheduler with the given config.
   * @param {SchedulerConfig} schedulerConfig
   */
  function start(schedulerConfig) {
    config = {
      cronExpression: schedulerConfig?.cronExpression || '',
      enabled: schedulerConfig?.enabled !== false,
    };

    if (config.enabled) {
      createCronTask(config.cronExpression);
      log.info('[sync-scheduler] started', {
        cronExpression: config.cronExpression,
      });
    }
  }

  /**
   * Stop the scheduler. Does NOT abort an in-progress sync.
   */
  function stop() {
    if (cronTask) {
      disposeCronTask(cronTask);
      cronTask = null;
    }
    config.enabled = false;
    log.info('[sync-scheduler] stopped');
  }

  /**
   * Hot-reload the schedule without a service restart (Requirement 9.5).
   * Replaces the running cron task with the new schedule.
   *
   * @param {SchedulerConfig} schedulerConfig
   */
  function updateSchedule(schedulerConfig) {
    const newCron = schedulerConfig?.cronExpression || '';
    const newEnabled = schedulerConfig?.enabled !== false;

    config = { cronExpression: newCron, enabled: newEnabled };

    if (cronTask) {
      disposeCronTask(cronTask);
      cronTask = null;
    }

    if (newEnabled) {
      createCronTask(newCron);
      log.info('[sync-scheduler] schedule updated (hot-reload)', {
        cronExpression: newCron,
      });
    } else {
      log.info('[sync-scheduler] schedule updated — disabled');
    }
  }

  /**
   * Get the current scheduler status (Requirement 9.4).
   * @returns {SchedulerStatus}
   */
  function getStatus() {
    return {
      cronExpression: config.cronExpression,
      enabled: config.enabled,
      lastSyncAt,
      nextSyncAt: config.enabled ? computeNextSyncAt(cronTask) : null,
      syncInProgress,
    };
  }

  /**
   * Whether the scheduler is currently running (cron task active).
   * @returns {boolean}
   */
  function isRunning() {
    return config.enabled && cronTask !== null;
  }

  return { start, stop, updateSchedule, getStatus, isRunning };
}

export default createSyncScheduler;
