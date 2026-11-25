import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import cron from 'node-cron';

import { createSyncScheduler } from '../apps/ecus-bridge/src/syncScheduler.js';

// node-cron thật + đồng hồ giả: setTimeout của node-cron bị giả nên không có tick nào chạy.
// Giờ tính theo múi giờ máy (node-cron không truyền timezone), nên mốc dùng `new Date(y, m, d, ...)`.
const NOW = new Date(2026, 5, 15, 10, 7, 30);

describe('SyncScheduler nextSyncAt with real node-cron', () => {
  let scheduler;

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    scheduler = createSyncScheduler({
      syncFn: async () => {},
      logger: { info: () => {}, warn: () => {}, error: () => {} },
    });
  });

  afterEach(() => {
    scheduler.stop();
    vi.useRealTimers();
  });

  it.each([
    ['*/15 * * * *', new Date(2026, 5, 15, 10, 15, 0)],
    ['0 8 * * *', new Date(2026, 5, 16, 8, 0, 0)],
    ['30 */4 * * *', new Date(2026, 5, 15, 12, 30, 0)],
  ])('reports the next run of %s', (cronExpression, expected) => {
    scheduler.start({ cronExpression, enabled: true });
    expect(scheduler.getStatus().nextSyncAt).toEqual(expected);
  });

  it('getStatus does not register extra tasks in node-cron', () => {
    const baseline = cron.getTasks().size;
    scheduler.start({ cronExpression: '*/15 * * * *', enabled: true });
    for (let i = 0; i < 5; i += 1) scheduler.getStatus();
    expect(cron.getTasks().size).toBe(baseline + 1);
  });

  it('hot-reload and stop remove old tasks from the node-cron registry', () => {
    const baseline = cron.getTasks().size;
    scheduler.start({ cronExpression: '*/15 * * * *', enabled: true });
    scheduler.updateSchedule({ cronExpression: '0 8 * * *', enabled: true });
    scheduler.updateSchedule({ cronExpression: '0 */2 * * *', enabled: true });
    expect(cron.getTasks().size).toBe(baseline + 1);
    expect(scheduler.getStatus().nextSyncAt).toEqual(new Date(2026, 5, 15, 12, 0, 0));
    scheduler.stop();
    expect(cron.getTasks().size).toBe(baseline);
    expect(scheduler.getStatus().nextSyncAt).toBeNull();
  });

  it('returns null when the cron expression is invalid', () => {
    scheduler.start({ cronExpression: 'not-valid', enabled: true });
    expect(scheduler.getStatus().nextSyncAt).toBeNull();
  });
});
