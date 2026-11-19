// @vitest-environment node
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { createStandaloneEcusBridgeHttpHandler } from '../../apps/ecus-bridge/src/bridgeHttpServer.js';
import {
  createHealthMonitor,
  isStale,
  computeDurationStats,
} from '../../apps/ecus-bridge/src/healthMonitor.js';

/* ---------- Helpers -------------------------------------------------------- */

const FIXED_NOW = '2026-06-01T12:00:00Z';
const silentLogger = { info: () => {}, warn: () => {}, error: () => {} };

function createMockHost({ health = { ok: true }, busy = false } = {}) {
  return {
    getStatus: vi.fn(async () => ({
      busy,
      activeOperation: null,
      health,
      lastPreviewAt: null,
      lastPreviewSummary: null,
      lastRunAt: null,
      lastRunSummary: null,
      lastSuccessAt: null,
      lastFailureAt: null,
      lastFailure: null,
    })),
    previewSync: vi.fn(async () => ({})),
    runSync: vi.fn(async () => ({})),
  };
}

function fakeRequest(method, path) {
  return { method, url: path, headers: {} };
}

function fakeResponse() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(key, value) { res.headers[key] = value; },
    end(data) { res.body = data ? JSON.parse(data) : null; },
  };
  return res;
}

const successEntry = (overrides = {}) => ({
  startedAt: '2026-06-01T11:50:00Z',
  completedAt: '2026-06-01T11:55:00Z',
  rowsFetched: 100,
  rowsCommitted: 100,
  outcome: 'success',
  durationMs: 300000,
  ...overrides,
});

let db;

beforeEach(() => {
  db = new Database(':memory:');
});

afterEach(() => {
  db.close();
});

function makeMonitor({ queueDepth = 0, connection = { connected: true } } = {}) {
  return createHealthMonitor({
    db,
    staleThresholdHours: 24,
    now: () => FIXED_NOW,
    logger: silentLogger,
    getQueueDepth: async () => queueDepth,
    getConnectionStatus: async () => connection,
  });
}
/* ---------- Tests: HealthMonitor unit tests -------------------------------- */

describe('HealthMonitor', () => {
  describe('isStale (pure function)', () => {
    it('returns true when lastSyncTime is null', () => {
      expect(isStale(null, 24, '2026-01-02T00:00:00Z')).toBe(true);
    });

    it('returns true when elapsed time exceeds threshold', () => {
      expect(isStale('2026-01-01T00:00:00Z', 24, '2026-01-02T01:00:00Z')).toBe(true); // 25h
    });

    it('returns false when within threshold', () => {
      expect(isStale('2026-01-01T00:00:00Z', 24, '2026-01-01T12:00:00Z')).toBe(false); // 12h
    });

    it('returns false at exactly the boundary (not exceeded)', () => {
      expect(isStale('2026-01-01T00:00:00Z', 24, '2026-01-02T00:00:00Z')).toBe(false); // 24h
    });

    it('accepts ISO-8601 string for lastSyncTime', () => {
      expect(isStale('2026-01-01T00:00:00Z', 24, '2026-01-03T00:00:00Z')).toBe(true);
    });
  });

  describe('computeDurationStats (pure function)', () => {
    it('returns zeros for empty array', () => {
      expect(computeDurationStats([])).toEqual({ average: 0, p95: 0 });
    });

    it('computes correct average and p95 for a known set', () => {
      const durations = Array.from({ length: 20 }, (_, i) => i + 1);
      const result = computeDurationStats(durations);
      expect(result.average).toBe(10.5); // sum(1..20)/20 = 210/20
      // p95 index = ceil(0.95 * 20) - 1 = 18 -> sorted[18] = 19
      expect(result.p95).toBe(19);
    });

    it('computes p95 for single element', () => {
      expect(computeDurationStats([42])).toEqual({ average: 42, p95: 42 });
    });
  });

  describe('createHealthMonitor integration', () => {
    it('reports unhealthy when no syncs have been recorded (stale data)', async () => {
      const monitor = makeMonitor();

      const report = await monitor.getHealth();
      expect(report.status).toBe('unhealthy');
      expect(report.staleDataAlert).toBe(true);
      expect(report.lastSuccessfulSync).toBeNull();
      expect(report.queueDepth).toBe(0);
      expect(report.errorCount).toBe(0);
    });

    it('reports healthy after a recent successful sync', async () => {
      const monitor = makeMonitor();
      await monitor.recordSync(successEntry());

      const report = await monitor.getHealth();
      expect(report.status).toBe('healthy');
      expect(report.connectionStatus).toBe('connected');
      expect(report.staleDataAlert).toBe(false);
      expect(report.lastSuccessfulSync).toBe('2026-06-01T11:55:00Z');
      expect(report.averageSyncDurationMs).toBe(300000);
    });

    it('reports degraded when queue has items', async () => {
      const monitor = makeMonitor({ queueDepth: 3 });
      await monitor.recordSync(successEntry({ rowsFetched: 50, rowsCommitted: 50 }));

      const report = await monitor.getHealth();
      expect(report.status).toBe('degraded');
      expect(report.queueDepth).toBe(3);
    });

    it('includes degradationDetails when SQL Server reports degradation (Req 10.5)', async () => {
      const monitor = makeMonitor({
        connection: { connected: true, degraded: true, details: 'High CPU on SQL Server' },
      });
      await monitor.recordSync(successEntry());

      const report = await monitor.getHealth();
      expect(report.connectionStatus).toBe('degraded');
      expect(report.degradationDetails).toBe('High CPU on SQL Server');
    });

    it('increments errorCount on failure outcomes', async () => {
      const monitor = makeMonitor();
      await monitor.recordSync(successEntry({
        rowsFetched: 0,
        rowsCommitted: 0,
        outcome: 'failure',
        errorMessage: 'Connection timeout',
        durationMs: 5000,
      }));

      const report = await monitor.getHealth();
      expect(report.errorCount).toBe(1);
    });
  });
});

/* ---------- Tests: Health HTTP endpoint ------------------------------------ */

describe('GET /health endpoint with HealthMonitor', () => {
  async function callHealth(deps) {
    const handler = createStandaloneEcusBridgeHttpHandler(deps);
    const res = fakeResponse();
    await handler(fakeRequest('GET', '/health'), res);
    return res;
  }

  it('returns full HealthReport JSON when healthMonitor is provided', async () => {
    const host = createMockHost({ health: { ok: true } });
    const healthMonitor = makeMonitor();
    await healthMonitor.recordSync(successEntry({ rowsFetched: 200, rowsCommitted: 200 }));

    const res = await callHealth({ host, healthMonitor });

    expect(res.statusCode).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.service).toBe('ecus-bridge');
    expect(res.body.status).toBe('healthy');
    expect(res.body.connectionStatus).toBe('connected');
    expect(res.body.lastSuccessfulSync).toBe('2026-06-01T11:55:00Z');
    expect(res.body.queueDepth).toBe(0);
    expect(res.body.errorCount).toBe(0);
    expect(res.body.staleDataAlert).toBe(false);
    expect(res.body.averageSyncDurationMs).toBe(300000);
    expect(res.body.p95SyncDurationMs).toBe(300000);
  });

  it('returns 503 when health status is unhealthy', async () => {
    const host = createMockHost({ health: { ok: false, state: 'error', message: 'SQL down' } });
    const healthMonitor = makeMonitor({
      queueDepth: 5,
      connection: { connected: false, details: 'SQL down' },
    });

    const res = await callHealth({ host, healthMonitor });

    expect(res.statusCode).toBe(503);
    expect(res.body.ok).toBe(false);
    expect(res.body.status).toBe('unhealthy');
    expect(res.body.staleDataAlert).toBe(true);
  });

  it('falls back to legacy host.getStatus when no healthMonitor', async () => {
    const host = createMockHost({ health: { ok: true } });

    const res = await callHealth({ host });

    expect(res.statusCode).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.status).toBeDefined(); // legacy status object
    expect(host.getStatus).toHaveBeenCalledWith({ refreshHealth: true });
  });

  it('includes degradationDetails in response when SQL Server degraded', async () => {
    const host = createMockHost({
      health: { ok: false, state: 'degraded', message: 'Disk I/O latency high' },
    });
    const healthMonitor = makeMonitor({
      connection: { connected: true, degraded: true, details: 'Disk I/O latency high' },
    });
    await healthMonitor.recordSync(successEntry({ rowsFetched: 50, rowsCommitted: 50 }));

    const res = await callHealth({ host, healthMonitor });

    expect(res.body.degradationDetails).toBe('Disk I/O latency high');
    expect(res.body.connectionStatus).toBe('degraded');
  });
});