import { describe, it, expect, beforeAll } from 'vitest';
import {
  normalizeRequestTimeout,
  normalizeEcusSyncConfig,
  mergeEcusSyncConfig,
  formatEcusSyncConfigForClient,
  DEFAULT_REQUEST_TIMEOUT,
  MIN_REQUEST_TIMEOUT,
  MAX_REQUEST_TIMEOUT,
} from '../../server-v4/src/modules/declarations/ecusSyncConfig.ts';

describe('normalizeRequestTimeout', () => {
  it('returns DEFAULT_REQUEST_TIMEOUT for undefined', () => {
    expect(normalizeRequestTimeout(undefined)).toBe(DEFAULT_REQUEST_TIMEOUT);
  });

  it('returns MIN_REQUEST_TIMEOUT for null (treated as 0)', () => {
    expect(normalizeRequestTimeout(null)).toBe(MIN_REQUEST_TIMEOUT);
  });

  it('returns DEFAULT_REQUEST_TIMEOUT for NaN', () => {
    expect(normalizeRequestTimeout(NaN)).toBe(DEFAULT_REQUEST_TIMEOUT);
  });

  it('returns DEFAULT_REQUEST_TIMEOUT for non-numeric string', () => {
    expect(normalizeRequestTimeout('abc')).toBe(DEFAULT_REQUEST_TIMEOUT);
  });

  it('clamps values below minimum to MIN_REQUEST_TIMEOUT', () => {
    expect(normalizeRequestTimeout(5)).toBe(MIN_REQUEST_TIMEOUT);
    expect(normalizeRequestTimeout(0)).toBe(MIN_REQUEST_TIMEOUT);
    expect(normalizeRequestTimeout(-100)).toBe(MIN_REQUEST_TIMEOUT);
  });

  it('clamps values above maximum to MAX_REQUEST_TIMEOUT', () => {
    expect(normalizeRequestTimeout(700)).toBe(MAX_REQUEST_TIMEOUT);
    expect(normalizeRequestTimeout(1000)).toBe(MAX_REQUEST_TIMEOUT);
  });

  it('returns floored integer for valid decimal values', () => {
    expect(normalizeRequestTimeout(120.9)).toBe(120);
    expect(normalizeRequestTimeout(59.5)).toBe(59);
  });

  it('accepts valid integer values within range', () => {
    expect(normalizeRequestTimeout(10)).toBe(10);
    expect(normalizeRequestTimeout(120)).toBe(120);
    expect(normalizeRequestTimeout(300)).toBe(300);
    expect(normalizeRequestTimeout(600)).toBe(600);
  });

  it('parses numeric strings', () => {
    expect(normalizeRequestTimeout('200')).toBe(200);
    expect(normalizeRequestTimeout('5')).toBe(MIN_REQUEST_TIMEOUT);
  });
});

describe('normalizeEcusSyncConfig - requestTimeout', () => {
  it('includes requestTimeout in normalized connection with default', () => {
    const config = normalizeEcusSyncConfig({});
    expect(config.connection.requestTimeout).toBe(DEFAULT_REQUEST_TIMEOUT);
  });

  it('normalizes requestTimeout from input connection', () => {
    const config = normalizeEcusSyncConfig({
      connection: { requestTimeout: 300 },
    });
    expect(config.connection.requestTimeout).toBe(300);
  });

  it('clamps requestTimeout below minimum', () => {
    const config = normalizeEcusSyncConfig({
      connection: { requestTimeout: 5 },
    });
    expect(config.connection.requestTimeout).toBe(MIN_REQUEST_TIMEOUT);
  });

  it('clamps requestTimeout above maximum', () => {
    const config = normalizeEcusSyncConfig({
      connection: { requestTimeout: 9999 },
    });
    expect(config.connection.requestTimeout).toBe(MAX_REQUEST_TIMEOUT);
  });

  it('defaults requestTimeout for invalid value', () => {
    const config = normalizeEcusSyncConfig({
      connection: { requestTimeout: 'invalid' },
    });
    expect(config.connection.requestTimeout).toBe(DEFAULT_REQUEST_TIMEOUT);
  });
});

describe('mergeEcusSyncConfig - requestTimeout', () => {
  it('preserves current requestTimeout when patch has no connection', () => {
    const current = { connection: { requestTimeout: 200 } };
    const result = mergeEcusSyncConfig(current, {});
    expect(result.connection.requestTimeout).toBe(200);
  });

  it('merges requestTimeout from patch connection', () => {
    const current = { connection: { requestTimeout: 120 } };
    const patch = { connection: { requestTimeout: 300 } };
    const result = mergeEcusSyncConfig(current, patch);
    expect(result.connection.requestTimeout).toBe(300);
  });

  it('clamps merged requestTimeout values', () => {
    const current = { connection: { requestTimeout: 120 } };
    const patch = { connection: { requestTimeout: 2 } };
    const result = mergeEcusSyncConfig(current, patch);
    expect(result.connection.requestTimeout).toBe(MIN_REQUEST_TIMEOUT);
  });
});

describe('formatEcusSyncConfigForClient - requestTimeout', () => {
  it('includes requestTimeout in client response', () => {
    const config = { connection: { requestTimeout: 250 } };
    const result = formatEcusSyncConfigForClient(config);
    expect(result.connection.requestTimeout).toBe(250);
  });

  it('defaults requestTimeout in client response when missing', () => {
    const result = formatEcusSyncConfigForClient({});
    expect(result.connection.requestTimeout).toBe(DEFAULT_REQUEST_TIMEOUT);
  });

  it('strips password but keeps requestTimeout', () => {
    const config = { connection: { requestTimeout: 180, password: 'secret' } };
    const result = formatEcusSyncConfigForClient(config);
    expect(result.connection.requestTimeout).toBe(180);
    expect(result.connection.password).toBe('');
  });
});

describe('requestTimeoutToMs', () => {
  let requestTimeoutToMs;

  beforeAll(async () => {
    const mod = await import('../../server-v4/src/modules/declarations/ecusSyncConfig.ts');
    requestTimeoutToMs = mod.requestTimeoutToMs;
  });

  it('converts seconds to milliseconds for a normal value', () => {
    expect(requestTimeoutToMs(120)).toBe(120_000);
  });

  it('converts the minimum timeout (10s) correctly', () => {
    expect(requestTimeoutToMs(10)).toBe(10_000);
  });

  it('converts the maximum timeout (600s) correctly', () => {
    expect(requestTimeoutToMs(600)).toBe(600_000);
  });

  it('converts fractional seconds and rounds', () => {
    expect(requestTimeoutToMs(30.5)).toBe(30_500);
    expect(requestTimeoutToMs(1.999)).toBe(1999);
  });

  it('returns default (120000ms) for undefined', () => {
    expect(requestTimeoutToMs(undefined)).toBe(120_000);
  });

  it('returns default (120000ms) for null', () => {
    expect(requestTimeoutToMs(null)).toBe(120_000);
  });

  it('returns default (120000ms) for NaN', () => {
    expect(requestTimeoutToMs(NaN)).toBe(120_000);
  });

  it('returns default (120000ms) for 0', () => {
    expect(requestTimeoutToMs(0)).toBe(120_000);
  });

  it('returns default (120000ms) for negative values', () => {
    expect(requestTimeoutToMs(-50)).toBe(120_000);
  });

  it('parses numeric strings and converts', () => {
    expect(requestTimeoutToMs('60')).toBe(60_000);
    expect(requestTimeoutToMs('300')).toBe(300_000);
  });

  it('returns default for non-numeric strings', () => {
    expect(requestTimeoutToMs('abc')).toBe(120_000);
  });
});

describe('auto sync config (design 6.1)', () => {
  const AUTO_DEFAULTS = {
    everyMinutes: 30,
    workStart: '07:00',
    workEnd: '19:00',
    workDays: [1, 2, 3, 4, 5, 6],
    nightlyTime: '03:00',
    dayWindowDays: 2,
    nightWindowDays: 7,
    inventoryMonths: 13,
    lateGraceDays: 3,
    lateTrackingSince: '',
  };

  it('missing auto object falls back to the defaults', () => {
    const result = normalizeEcusSyncConfig({});
    expect(result.auto).toEqual(AUTO_DEFAULTS);
  });

  it('non-object auto falls back to the defaults', () => {
    expect(normalizeEcusSyncConfig({ auto: 'junk' }).auto).toEqual(AUTO_DEFAULTS);
    expect(normalizeEcusSyncConfig({ auto: null }).auto).toEqual(AUTO_DEFAULTS);
  });

  it('keeps a fully valid auto object', () => {
    const auto = {
      everyMinutes: 60,
      workStart: '08:00',
      workEnd: '17:30',
      workDays: [1, 3, 5],
      nightlyTime: '02:30',
      dayWindowDays: 5,
      nightWindowDays: 14,
      inventoryMonths: 6,
      lateGraceDays: 7,
      lateTrackingSince: '2026-12-01',
    };
    expect(normalizeEcusSyncConfig({ auto }).auto).toEqual(auto);
  });

  it('everyMinutes outside the allowed set falls back to 30', () => {
    expect(normalizeEcusSyncConfig({ auto: { everyMinutes: 45 } }).auto.everyMinutes).toBe(30);
    expect(normalizeEcusSyncConfig({ auto: { everyMinutes: 'junk' } }).auto.everyMinutes).toBe(30);
    for (const allowed of [15, 30, 60, 120]) {
      expect(normalizeEcusSyncConfig({ auto: { everyMinutes: allowed } }).auto.everyMinutes).toBe(allowed);
    }
  });

  it('workStart after workEnd resets both to the defaults', () => {
    const result = normalizeEcusSyncConfig({ auto: { workStart: '18:00', workEnd: '07:00' } });
    expect(result.auto.workStart).toBe('07:00');
    expect(result.auto.workEnd).toBe('19:00');
  });

  it('malformed work times fall back field by field', () => {
    expect(normalizeEcusSyncConfig({ auto: { workStart: 'junk' } }).auto.workStart).toBe('07:00');
    expect(normalizeEcusSyncConfig({ auto: { workEnd: '' } }).auto.workEnd).toBe('19:00');
  });

  it('workDays keeps only valid weekdays and falls back when empty', () => {
    expect(normalizeEcusSyncConfig({ auto: { workDays: [1, 3, 7] } }).auto.workDays).toEqual([1, 3, 7]);
    expect(normalizeEcusSyncConfig({ auto: { workDays: [8, 0, -1] } }).auto.workDays).toEqual([1, 2, 3, 4, 5, 6]);
    expect(normalizeEcusSyncConfig({ auto: { workDays: 'junk' } }).auto.workDays).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('nightlyTime accepts HH:mm or empty string only', () => {
    expect(normalizeEcusSyncConfig({ auto: { nightlyTime: '' } }).auto.nightlyTime).toBe('');
    expect(normalizeEcusSyncConfig({ auto: { nightlyTime: 'junk' } }).auto.nightlyTime).toBe('03:00');
    expect(normalizeEcusSyncConfig({ auto: { nightlyTime: 3 } }).auto.nightlyTime).toBe('03:00');
  });

  it('window and inventory numbers clamp to their ranges or defaults', () => {
    expect(normalizeEcusSyncConfig({ auto: { dayWindowDays: 0 } }).auto.dayWindowDays).toBe(2);
    expect(normalizeEcusSyncConfig({ auto: { dayWindowDays: 8 } }).auto.dayWindowDays).toBe(2);
    expect(normalizeEcusSyncConfig({ auto: { nightWindowDays: 0 } }).auto.nightWindowDays).toBe(7);
    expect(normalizeEcusSyncConfig({ auto: { nightWindowDays: 32 } }).auto.nightWindowDays).toBe(7);
    expect(normalizeEcusSyncConfig({ auto: { inventoryMonths: 0 } }).auto.inventoryMonths).toBe(13);
    expect(normalizeEcusSyncConfig({ auto: { inventoryMonths: 25 } }).auto.inventoryMonths).toBe(13);
    expect(normalizeEcusSyncConfig({ auto: { lateGraceDays: -1 } }).auto.lateGraceDays).toBe(3);
    expect(normalizeEcusSyncConfig({ auto: { lateGraceDays: 16 } }).auto.lateGraceDays).toBe(3);
    expect(normalizeEcusSyncConfig({ auto: { lateGraceDays: 0 } }).auto.lateGraceDays).toBe(0);
  });

  it('lateTrackingSince accepts yyyy-mm-dd or empty string only', () => {
    expect(normalizeEcusSyncConfig({ auto: { lateTrackingSince: '2026-12-01' } }).auto.lateTrackingSince).toBe('2026-12-01');
    expect(normalizeEcusSyncConfig({ auto: { lateTrackingSince: 'junk' } }).auto.lateTrackingSince).toBe('');
    expect(normalizeEcusSyncConfig({ auto: { lateTrackingSince: '2026-2-1' } }).auto.lateTrackingSince).toBe('');
  });

  it('a patch of one auto field keeps the others', () => {
    const current = normalizeEcusSyncConfig({
      auto: { everyMinutes: 60, workStart: '08:00', workEnd: '17:30', nightWindowDays: 14 },
    });
    const merged = mergeEcusSyncConfig(current, { auto: { nightlyTime: '04:00' } });
    expect(merged.auto.nightlyTime).toBe('04:00');
    expect(merged.auto.everyMinutes).toBe(60);
    expect(merged.auto.workStart).toBe('08:00');
    expect(merged.auto.workEnd).toBe('17:30');
    expect(merged.auto.nightWindowDays).toBe(14);
  });

  it('merge without an auto patch keeps the current auto object', () => {
    const current = normalizeEcusSyncConfig({ auto: { everyMinutes: 120, lateGraceDays: 10 } });
    const merged = mergeEcusSyncConfig(current, { batchSize: 200 });
    expect(merged.auto.everyMinutes).toBe(120);
    expect(merged.auto.lateGraceDays).toBe(10);
  });

  it('formatEcusSyncConfigForClient returns the auto object', () => {
    const formatted = formatEcusSyncConfigForClient({ auto: { everyMinutes: 15 } });
    expect(formatted.auto.everyMinutes).toBe(15);
    expect(formatted.auto.workDays).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
