import {
  ADMIN_ROLE,
  getPermissionTemplate,
} from '../../../../packages/domain/src/accountRoles.js';
import type { DeclarationActor } from './declarationsStore.js';
import {
  emptyAutoSyncState,
  normalizeAutoSyncState,
  type AutoSyncState,
} from './ecusAutoSyncState.js';
import {
  dueRun,
  diffInventory,
  inventoryRange,
  localParts,
  planBackfillRanges,
} from './ecusAutoSyncPlan.js';
import {
  normalizeEcusSyncConfig,
  type EcusSyncConfigDocument,
} from './ecusSyncConfig.js';
import type { DeclarationsImportJobRecord } from './declarationsImportJobService.js';
import { normalizeMst } from '../../legacy/legacy-normalizers.js';
import { checkReadiness } from './declarationReadiness.js';
import type { PendingDeclaration, PostgresDeclarationPending } from './declarationPending.js';
import type { EcusEvidence } from './ecusReadinessQuery.js';

/**
 * Bộ đồng bộ ECUS tự động (design 6.5): ghép các bước window job → inventory/backfill →
 * đánh dấu về muộn. Mọi logic thời gian nằm trong các hàm thuần của ecusAutoSyncPlan;
 * service chỉ ghép bước và ghi state. run/scanLate không bao giờ ném lỗi ra ngoài —
 * một lượt lỗi không được làm sập máy chủ hay dừng lịch.
 */

type RunLockResult<T> = { ran: true; value: T } | { ran: false };

export type EcusAutoSyncStorePort = {
  readState: () => Promise<unknown>;
  writeState: (state: AutoSyncState) => Promise<unknown>;
  withRunLock: <T>(fn: () => Promise<T>) => Promise<RunLockResult<T>>;
  readKnownNumbers: (fromIso: string) => Promise<Set<string>>;
  markLateArrivals: (input: {
    since: string;
    graceDays: number;
    trackingSince: string;
  }) => Promise<Array<{ month: string; count: number }>>;
};

export type EcusAutoSyncJobServicePort = {
  createCommitJobAndWait: (
    actor: DeclarationActor,
    payload: Record<string, unknown>,
  ) => Promise<DeclarationsImportJobRecord>;
};

export type EcusAutoSyncRunnerPort = {
  fetchInventory: (range: { from: string; to: string }) => Promise<unknown[]>;
  fetchReadiness?: (numbers: string[]) => Promise<EcusEvidence[]>;
};

export type EcusAutoSyncServiceDeps = {
  store: EcusAutoSyncStorePort;
  pendingDeclarations?: Pick<PostgresDeclarationPending, 'list'>;
  jobService: EcusAutoSyncJobServicePort;
  runner: EcusAutoSyncRunnerPort;
  readConfig: () => Promise<EcusSyncConfigDocument | null>;
  writeConfig: (config: EcusSyncConfigDocument) => Promise<unknown>;
  now?: () => string;
};

export type AutoSyncRunResult = { status: 'busy' | 'ok' | 'failed' };

const SYSTEM_ACTOR: DeclarationActor = {
  username: 'auto-sync',
  role: ADMIN_ROLE,
  name: 'ECUS Auto Sync',
  permissions: getPermissionTemplate(ADMIN_ROLE),
  memberId: null,
  memberName: null,
  teamId: null,
  teamName: null,
};

const FAILURE_PREFIX = 'Đồng bộ ECUS không chạy được: ';
const MAX_LATE_ARRIVAL_ENTRIES = 20;

function addDaysLocal(dateIso: string, delta: number): string {
  const time = Date.parse(`${dateIso}T00:00:00.000Z`);
  return new Date(time + delta * 86400000).toISOString().slice(0, 10);
}

function dayWindow(config: EcusSyncConfigDocument, nowIso: string): { from: string; to: string } {
  const local = localParts(nowIso);
  return {
    from: addDaysLocal(local.date, -(config.auto.dayWindowDays - 1)),
    to: local.date,
  };
}

export class EcusAutoSyncService {
  private readonly store: EcusAutoSyncStorePort;
  private readonly pendingDeclarations: EcusAutoSyncServiceDeps['pendingDeclarations'];
  private readonly jobService: EcusAutoSyncJobServicePort;
  private readonly runner: EcusAutoSyncRunnerPort;
  private readonly readConfig: () => Promise<EcusSyncConfigDocument | null>;
  private readonly writeConfig: (config: EcusSyncConfigDocument) => Promise<unknown>;
  private readonly clock: () => string;

  /** true khi process này đang có một lượt run — route POST /run trả 409 nhờ cờ này. */
  public running = false;

  constructor(deps: EcusAutoSyncServiceDeps) {
    this.store = deps.store;
    this.pendingDeclarations = deps.pendingDeclarations;
    this.jobService = deps.jobService;
    this.runner = deps.runner;
    this.readConfig = deps.readConfig;
    this.writeConfig = deps.writeConfig;
    this.clock = deps.now ?? (() => new Date().toISOString());
  }

  async run(
    kind: 'nightly' | 'frequent' | 'manual',
    slot: string,
    window: { from: string; to: string } | null,
  ): Promise<AutoSyncRunResult> {
    if (this.running) {
      return { status: 'busy' };
    }

    this.running = true;
    try {
      const lockResult = await this.store.withRunLock(() => this.runInsideLock(kind, slot, window));
      if (!lockResult.ran) {
        return { status: 'busy' };
      }
      return lockResult.value;
    } catch {
      // run không bao giờ throw: lỗi ngoài dự kiến (ví dụ mất kết nối DB khi xin khoá)
      // cũng chỉ coi là một lượt thất bại, không làm sập máy chủ.
      return { status: 'failed' };
    } finally {
      this.running = false;
    }
  }

  /** Chỉ bước đọc config/state + đánh dấu về muộn, trong khoá (design 6.5 — ticker gọi khi không có run nào đến hạn). */
  async scanLate(): Promise<AutoSyncRunResult> {
    try {
      const lockResult = await this.store.withRunLock(async () => {
        try {
          const scanStart = this.clock();
          const state = normalizeAutoSyncState(await this.store.readState());
          let config = normalizeEcusSyncConfig((await this.readConfig()) ?? {});
          config = await this.ensureTrackingSince(config, scanStart);
          await this.markLateInsideLock(state, config, scanStart);
          await this.store.writeState(state);
        } catch {
          // scanLate không bao giờ throw — ticker không được chết vì một lần quét lỗi.
        }
        return { status: 'ok' as const };
      });
      return lockResult.ran ? { status: 'ok' } : { status: 'busy' };
    } catch {
      return { status: 'failed' };
    }
  }

  /** Đánh dấu đã đọc một loại thông báo inbox (design 6.6): ghi ackFailureAt/ackLateAt = now, trong khoá chạy. */
  async acknowledge(kind: 'sync_failed' | 'late_arrivals'): Promise<AutoSyncRunResult> {
    try {
      const lockResult = await this.store.withRunLock(async () => {
        try {
          const state = normalizeAutoSyncState(await this.store.readState());
          if (kind === 'sync_failed') {
            state.ackFailureAt = this.clock();
          } else {
            state.ackLateAt = this.clock();
          }
          await this.store.writeState(state);
        } catch {
          // acknowledge không bao giờ throw — giống run/scanLate.
        }
        return { status: 'ok' as const };
      });
      return lockResult.ran ? { status: 'ok' } : { status: 'busy' };
    } catch {
      return { status: 'failed' };
    }
  }

  /** Đầu vào cho ticker quyết định dueRun: config + state + đồng hồ hiện tại. */
  async planInputs(): Promise<{ config: EcusSyncConfigDocument; state: AutoSyncState; nowIso: string }> {
    const config = normalizeEcusSyncConfig((await this.readConfig()) ?? {});
    const state = normalizeAutoSyncState(await this.store.readState());
    return { config, state, nowIso: this.clock() };
  }

  private async runInsideLock(
    kind: 'nightly' | 'frequent' | 'manual',
    slot: string,
    windowInput: { from: string; to: string } | null,
  ): Promise<AutoSyncRunResult> {
    const startOfRun = this.clock();
    let state: AutoSyncState = emptyAutoSyncState();

    try {
      state = normalizeAutoSyncState(await this.store.readState());
      let config = normalizeEcusSyncConfig((await this.readConfig()) ?? {});
      config = await this.ensureTrackingSince(config, startOfRun);

      state.lastAttemptAt = startOfRun;
      state.lastRunKind = kind;
      if (kind === 'nightly') {
        state.lastNightlyDate = slot;
      }
      if (kind === 'frequent') {
        state.lastFrequentSlot = slot;
      }

      const window = windowInput ?? dayWindow(config, startOfRun);

      // Bước 3: window job. Job failed thì cả lượt fail theo thông điệp của job, không chạy inventory.
      const windowJob = await this.jobService.createCommitJobAndWait(SYSTEM_ACTOR, {
        rangeInput: window,
        reason: `auto:${kind}`,
        restoreDeleted: false,
      });
      if (windowJob.status !== 'completed') {
        throw new Error(windowJob.error?.message || 'window job failed');
      }

      // Bước 4: inventory + backfill các số còn thiếu.
      const invRange = inventoryRange(config, startOfRun);
      const inventory = (await this.runner.fetchInventory(invRange)) ?? [];
      const known = await this.store.readKnownNumbers(invRange.from);
      const missingAll = diffInventory(
        inventory as Array<{ so_tk?: unknown; ngay_dang_ky?: unknown; mst?: unknown }>,
        known,
        { include: config.includeTaxCodes, exclude: config.excludeTaxCodes },
      );
      // Tờ chờ có thể đổi ngày đăng ký hoặc đã có phiên bản trước trong kho.
      // Tra theo số, độc lập với cửa sổ đồng bộ và giới hạn hai lượt tìm số thiếu.
      const pending = (await this.pendingDeclarations?.list() ?? []).filter(row => row.source === 'ecus');
      const waiting = new Set(pending.map(row => row.number.slice(0, 11)));
      for (const number of waiting) delete state.unresolved[number];
      const retries = await this.readyPending(pending, config, window, new Set(missingAll.map(entry => entry.soTk)));
      const missing = missingAll.filter((entry) => !waiting.has(entry.soTk) && (state.unresolved[entry.soTk] ?? 0) < 2);
      missing.push(...retries);
      const { ranges, deferred } = planBackfillRanges(missing.map((entry) => entry.date));

      for (const range of ranges) {
        const backfillJob = await this.jobService.createCommitJobAndWait(SYSTEM_ACTOR, {
          rangeInput: range,
          reason: 'auto:backfill',
          restoreDeleted: false,
        });
        if (backfillJob.status !== 'completed') {
          throw new Error(backfillJob.error?.message || 'Chưa hoàn tất nhập bù ECUS.');
        }
      }

      const knownAfter = await this.store.readKnownNumbers(invRange.from);
      const stillWaiting = new Set((await this.pendingDeclarations?.list() ?? [])
        .filter(row => row.source === 'ecus').map(row => row.number.slice(0, 11)));
      let backfilled = 0;
      for (const entry of missing) {
        if (stillWaiting.has(entry.soTk)) {
          delete state.unresolved[entry.soTk];
          continue;
        }
        const insideFetchedRange = ranges.some((range) => entry.date >= range.from && entry.date <= range.to);
        if (!insideFetchedRange) {
          continue;
        }
        if (knownAfter.has(entry.soTk)) {
          backfilled += 1;
          delete state.unresolved[entry.soTk];
        } else if (!waiting.has(entry.soTk)) {
          state.unresolved[entry.soTk] = (state.unresolved[entry.soTk] ?? 0) + 1;
        }
      }

      state.lastInventory = {
        at: this.clock(),
        checked: Array.isArray(inventory) ? inventory.length : 0,
        missing: missing.length,
        backfilled,
        deferred,
      };

      // Bước 5: đánh dấu về muộn.
      await this.markLateInsideLock(state, config, startOfRun);

      // Bước 6: thành công.
      state.lastSuccessAt = this.clock();
      state.consecutiveFailures = 0;
      state.lastError = '';
      await this.store.writeState(state);
      return { status: 'ok' };
    } catch (error) {
      state.consecutiveFailures = (state.consecutiveFailures ?? 0) + 1;
      const message = error instanceof Error ? error.message : String(error);
      state.lastError = `${FAILURE_PREFIX}${message}`;
      try {
        await this.store.writeState(state);
      } catch {
        // Ghi state lỗi mà cũng lỗi thì đành bỏ qua — run không được throw.
      }
      return { status: 'failed' };
    }
  }

  private async readyPending(
    rows: PendingDeclaration[],
    config: EcusSyncConfigDocument,
    window: { from: string; to: string },
    missing: ReadonlySet<string>,
  ): Promise<Array<{ soTk: string; date: string }>> {
    if (!rows.length || !this.runner.fetchReadiness) return [];
    const wanted = new Map<string, string>();
    for (const row of rows) {
      const no = row.number.slice(0, 11);
      const key = no + ':' + row.mst;
      if (config.excludeTaxCodes.includes(row.mst) ||
        (config.includeTaxCodes.length && !config.includeTaxCodes.includes(row.mst))) continue;
      const first = missing.has(no) ? no : row.number;
      if (!wanted.has(key) || first < wanted.get(key)!) wanted.set(key, first);
    }
    if (!wanted.size) return [];
    const numbers = [...new Set([...wanted.values()].map(num => num.slice(0, 11)))];
    const facts = await this.runner.fetchReadiness(numbers);
    const candidates = facts.flatMap(fact => {
      const mst = normalizeMst(fact.mst);
      const first = wanted.get(fact.number.slice(0, 11) + ':' + mst);
      if (!first || fact.number < first || !fact.date || (fact.date >= window.from && fact.date <= window.to)) return [];
      return [{ number: fact.number, mst, date: fact.date, sourceId: fact.id, rawChannel: fact.channel,
        branch: '', rowNumber: 0 }];
    });
    const checks = await checkReadiness(candidates, { source: 'ecus', lookup: async () => facts });
    const latest = new Map<string, typeof candidates[number]>();
    candidates.forEach((candidate, i) => {
      const check = checks[i];
      if (!check || !('channel' in check)) return;
      const number = candidate.number.slice(0, 11);
      if ((latest.get(number)?.number ?? '') < candidate.number) latest.set(number, candidate);
    });
    return [...latest].map(([soTk, row]) => ({ soTk, date: row.date }));
  }

  private async markLateInsideLock(
    state: AutoSyncState,
    config: EcusSyncConfigDocument,
    scanStart: string,
  ): Promise<void> {
    const since = state.lastLateScanAt || scanStart;
    const months = await this.store.markLateArrivals({
      since,
      graceDays: config.auto.lateGraceDays,
      trackingSince: config.auto.lateTrackingSince,
    });
    if (months.length > 0) {
      state.lateArrivals.unshift({ at: this.clock(), months });
      state.lateArrivals = state.lateArrivals.slice(0, MAX_LATE_ARRIVAL_ENTRIES);
    }
    state.lastLateScanAt = scanStart;
  }

  /** lateTrackingSince rỗng: ghi ngày đầu tháng local hiện tại vào cấu hình (design 6.5 bước 1). */
  private async ensureTrackingSince(
    config: EcusSyncConfigDocument,
    nowIso: string,
  ): Promise<EcusSyncConfigDocument> {
    if (config.auto.lateTrackingSince) {
      return config;
    }
    const firstOfMonth = `${localParts(nowIso).date.slice(0, 7)}-01`;
    const next: EcusSyncConfigDocument = {
      ...config,
      auto: { ...config.auto, lateTrackingSince: firstOfMonth },
    };
    await this.writeConfig(next);
    return next;
  }
}

const LATE_SCAN_INTERVAL_MS = 30 * 60 * 1000;

/**
 * Đồng hồ bấm giờ của đồng bộ tự động (design 6.5): mỗi tick đọc config/state rồi dueRun.
 * Tick đến khi tick trước còn làm thì bỏ qua. Một tick lỗi không làm chết ticker.
 */
export function startAutoSyncTicker(
  service: Pick<EcusAutoSyncService, 'planInputs' | 'run' | 'scanLate'>,
  { intervalMs = 60000 }: { intervalMs?: number } = {},
): { stop: () => void } {
  let working = false;
  let stopped = false;

  const tick = async (): Promise<void> => {
    if (working || stopped) {
      return;
    }
    working = true;
    try {
      const { config, state, nowIso } = await service.planInputs();
      const due = dueRun(config, state, nowIso);
      if (due.kind !== 'none') {
        await service.run(due.kind, due.slot, due.window);
      } else {
        const lastScanAt = state?.lastLateScanAt ?? '';
        const stale =
          !lastScanAt || Date.parse(nowIso) - Date.parse(lastScanAt) >= LATE_SCAN_INTERVAL_MS;
        if (stale) {
          await service.scanLate();
        }
      }
    } catch {
      // Một tick lỗi không bao giờ làm chết ticker hay sập máy chủ.
    } finally {
      working = false;
    }
  };

  const timer = setInterval(() => {
    void tick();
  }, intervalMs);
  timer.unref?.();

  return {
    stop: () => {
      stopped = true;
      clearInterval(timer);
    },
  };
}

/** KPI_ECUS_AUTO_SYNC=off ngăn ticker start (design 6.5 — dùng trong test và script nghiệm thu). */
export function shouldStartAutoSyncTicker(env: Record<string, string | undefined>): boolean {
  return env.KPI_ECUS_AUTO_SYNC !== 'off';
}
