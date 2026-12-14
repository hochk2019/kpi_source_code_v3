// admin-area-upgrade B4 (design 5.1): logic doc trang thai dong bo ECUS tach ra
// khoi route /declarations/sync/status de route do va port readSyncStatus cua
// trang quan tri dung CHUNG mot nguon — cam copy logic (not-allowed cua B4).

import type { EcusAutoSyncService } from './ecusAutoSyncService.js';
import { nextRunAt } from './ecusAutoSyncPlan.js';

const MAX_UNRESOLVED_IN_STATUS = 50;

type AutoSyncServicePort = Pick<
  EcusAutoSyncService,
  'running' | 'planInputs' | 'run' | 'acknowledge'
>;

export function computeHealth(
  supported: boolean,
  enabled: boolean,
  lastAttemptAt: string,
  consecutiveFailures: number,
): 'unsupported' | 'off' | 'never' | 'failing' | 'ok' {
  if (!supported) {
    return 'unsupported';
  }
  if (!enabled) {
    return 'off';
  }
  if (!lastAttemptAt) {
    return 'never';
  }
  if ((consecutiveFailures ?? 0) >= 1) {
    return 'failing';
  }
  return 'ok';
}

/**
 * Snapshot day du cua trang thai dong bo, khong cat theo quyen nguoi xem.
 * Route /sync/status dung ham nay roi xoa cac truong nhay cam khi nguoi goi
 * khong co syncManage; port readSyncStatus cua admin dung nguyen ban.
 */
export async function readSyncStatusSnapshot(
  service: AutoSyncServicePort | undefined,
): Promise<Record<string, unknown>> {
  const supported = service != null;
  const base: Record<string, unknown> = {
    supported,
    enabled: false,
    running: false,
    health: computeHealth(false, false, '', 0),
    lastSuccessAt: '',
    lastAttemptAt: '',
    nextRunAt: null,
  };

  if (!service) {
    return base;
  }

  const { config, state, nowIso } = await service.planInputs();
  base.enabled = config.enabled === true;
  base.running = service.running === true;
  base.lastSuccessAt = state.lastSuccessAt ?? '';
  base.lastAttemptAt = state.lastAttemptAt ?? '';
  base.health = computeHealth(true, config.enabled === true, state.lastAttemptAt ?? '', state.consecutiveFailures ?? 0);
  base.nextRunAt = nextRunAt(config, state, nowIso);
  base.lastError = state.lastError ?? '';
  base.consecutiveFailures = state.consecutiveFailures ?? 0;
  base.lastInventory = state.lastInventory ?? null;
  base.unresolved = Object.keys(state.unresolved ?? {}).slice(0, MAX_UNRESOLVED_IN_STATUS);
  base.lateArrivals = state.lateArrivals ?? [];
  return base;
}
