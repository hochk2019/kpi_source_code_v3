export type AutoSyncInventorySummary = {
  at: string;
  checked: number;
  missing: number;
  backfilled: number;
  deferred: number;
};

export type AutoSyncLateArrival = {
  at: string;
  months: Array<{ month: string; count: number }>;
};

export type AutoSyncState = {
  lastAttemptAt: string;
  lastSuccessAt: string;
  lastRunKind: string;
  lastError: string;
  consecutiveFailures: number;
  lastNightlyDate: string;
  lastFrequentSlot: string;
  lastInventory: AutoSyncInventorySummary;
  unresolved: Record<string, number>;
  lateArrivals: AutoSyncLateArrival[];
  lastLateScanAt: string;
  ackFailureAt: string;
  ackLateAt: string;
};

export const AUTO_SYNC_STATE_STORAGE_KEY = 'ecus_auto_sync_state_v1';

const MAX_LATE_ARRIVALS = 20;
const MAX_UNRESOLVED = 200;

export function emptyAutoSyncState(): AutoSyncState {
  return {
    lastAttemptAt: '',
    lastSuccessAt: '',
    lastRunKind: '',
    lastError: '',
    consecutiveFailures: 0,
    lastNightlyDate: '',
    lastFrequentSlot: '',
    lastInventory: { at: '', checked: 0, missing: 0, backfilled: 0, deferred: 0 },
    unresolved: {},
    lateArrivals: [],
    lastLateScanAt: '',
    ackFailureAt: '',
    ackLateAt: '',
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function normalizeCount(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
}

function normalizeInventory(value: unknown): AutoSyncInventorySummary {
  const source = isRecord(value) ? value : {};
  return {
    at: normalizeText(source.at),
    checked: normalizeCount(source.checked),
    missing: normalizeCount(source.missing),
    backfilled: normalizeCount(source.backfilled),
    deferred: normalizeCount(source.deferred),
  };
}

function normalizeUnresolved(value: unknown): Record<string, number> {
  if (!isRecord(value)) {
    return {};
  }

  const result: Record<string, number> = {};
  for (const [key, raw] of Object.entries(value)) {
    if (Object.keys(result).length >= MAX_UNRESOLVED) {
      break;
    }

    if (typeof raw === 'number' && Number.isFinite(raw)) {
      result[key] = Math.floor(raw);
    }
  }

  return result;
}

function normalizeLateArrivals(value: unknown): AutoSyncLateArrival[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const result: AutoSyncLateArrival[] = [];
  for (const entry of value) {
    if (result.length >= MAX_LATE_ARRIVALS) {
      break;
    }

    if (!isRecord(entry) || typeof entry.at !== 'string' || !entry.at) {
      continue;
    }

    const months: Array<{ month: string; count: number }> = [];
    if (Array.isArray(entry.months)) {
      for (const month of entry.months) {
        if (isRecord(month) && typeof month.month === 'string' && typeof month.count === 'number' && Number.isFinite(month.count)) {
          months.push({ month: month.month, count: Math.floor(month.count) });
        }
      }
    }

    result.push({ at: entry.at, months });
  }

  return result;
}

export function normalizeAutoSyncState(value: unknown): AutoSyncState {
  const empty = emptyAutoSyncState();
  if (!isRecord(value)) {
    return empty;
  }

  return {
    lastAttemptAt: normalizeText(value.lastAttemptAt),
    lastSuccessAt: normalizeText(value.lastSuccessAt),
    lastRunKind: normalizeText(value.lastRunKind),
    lastError: normalizeText(value.lastError),
    consecutiveFailures: normalizeCount(value.consecutiveFailures),
    lastNightlyDate: normalizeText(value.lastNightlyDate),
    lastFrequentSlot: normalizeText(value.lastFrequentSlot),
    lastInventory: normalizeInventory(value.lastInventory),
    unresolved: normalizeUnresolved(value.unresolved),
    lateArrivals: normalizeLateArrivals(value.lateArrivals),
    lastLateScanAt: normalizeText(value.lastLateScanAt),
    ackFailureAt: normalizeText(value.ackFailureAt),
    ackLateAt: normalizeText(value.ackLateAt),
  };
}
