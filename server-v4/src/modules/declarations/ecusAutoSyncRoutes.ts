import type { Router, Request, Response } from 'express';

import {
  MANAGER_ROLE,
  isAdminRole,
  normalizeRoleKey,
} from '../../../../packages/domain/src/accountRoles.js';
import type { AuthStore } from '../auth/authStore.js';
import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import type { EcusAutoSyncService } from './ecusAutoSyncService.js';
import { readEcusBridgeActor, readEcusSyncManageActor } from './ecusBridgeAccess.js';
import { DeclarationsHttpError } from './declarationsService.js';
import { nextRunAt } from './ecusAutoSyncPlan.js';

/**
 * Routes của đồng bộ ECUS tự động (design 6.6), base `/api/v4/declarations/sync`.
 * Không có service (stack SQLite): status trả supported:false, các route còn lại 400.
 */

const SYNC_BUSY_MESSAGE = 'Đang có một lượt đồng bộ chạy. Chờ lượt này xong rồi thử lại.';
const MAX_UNRESOLVED_IN_STATUS = 50;

type AutoSyncServicePort = Pick<
  EcusAutoSyncService,
  'running' | 'planInputs' | 'run' | 'acknowledge'
>;

export type EcusAutoSyncRoutesDeps = {
  service?: AutoSyncServicePort;
  authStore?: AuthStore;
};

function handleRouteError(error: unknown, res: Response): void {
  if (error instanceof DeclarationsHttpError) {
    res.status(error.statusCode).json({
      ok: false,
      error: { code: error.code, message: error.message },
    });
    return;
  }
  res.status(500).json({
    ok: false,
    error: { code: 'internal_error', message: 'Có lỗi máy chủ, thử lại sau.' },
  });
}

/** Tài khoản phiên có quyền quản lý đồng bộ ECUS không — không ném lỗi, chỉ trả true/false. */
async function sessionHasSyncManage(authStore: AuthStore | undefined, req: Request): Promise<boolean> {
  const account = await readSessionAccount(authStore, readSessionTokenFromRequest(req));
  if (!account) {
    return false;
  }
  const role = normalizeRoleKey(account.role);
  return (isAdminRole(role) || role === MANAGER_ROLE) && account.permissions?.syncManage === true;
}

function computeHealth(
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

/** Gộp months của các entry lateArrivals: cộng dồn count theo tháng, tháng mới nhất trước. */
function mergeLateMonths(entries: Array<{ months?: Array<{ month: string; count: number }> }>): Array<{ month: string; count: number }> {
  const totals = new Map<string, number>();
  for (const entry of entries) {
    for (const item of entry.months ?? []) {
      totals.set(item.month, (totals.get(item.month) ?? 0) + item.count);
    }
  }
  return [...totals.entries()]
    .map(([month, count]) => ({ month, count }))
    .sort((a, b) => (a.month < b.month ? 1 : -1));
}

function formatLateArrivalsText(merged: Array<{ month: string; count: number }>): string {
  const total = merged.reduce((sum, item) => sum + item.count, 0);
  const parts = merged.map((item) => {
    const [year, month] = item.month.split('-');
    return `tháng ${Number(month)}/${year} (${item.count} tờ)`;
  });
  return `Đã bổ sung ${total} tờ khai về muộn: ${parts.join(', ')}.`;
}

export function registerEcusAutoSyncRoutes(router: Router, deps: EcusAutoSyncRoutesDeps): void {
  const { service, authStore } = deps;

  router.get('/sync/status', async (req: Request, res: Response) => {
    try {
      const supported = service != null;
      const base: Record<string, unknown> = {
        ok: true,
        supported,
        enabled: false,
        running: false,
        health: computeHealth(false, false, '', 0),
        lastSuccessAt: '',
        lastAttemptAt: '',
        nextRunAt: null,
      };

      if (!service) {
        res.json(base);
        return;
      }

      const { config, state, nowIso } = await service.planInputs();
      base.enabled = config.enabled === true;
      base.running = service.running === true;
      base.lastSuccessAt = state.lastSuccessAt ?? '';
      base.lastAttemptAt = state.lastAttemptAt ?? '';
      base.health = computeHealth(true, config.enabled === true, state.lastAttemptAt ?? '', state.consecutiveFailures ?? 0);
      base.nextRunAt = nextRunAt(config, state, nowIso);

      if (await sessionHasSyncManage(authStore, req)) {
        base.lastError = state.lastError ?? '';
        base.consecutiveFailures = state.consecutiveFailures ?? 0;
        base.lastInventory = state.lastInventory ?? null;
        base.unresolved = Object.keys(state.unresolved ?? {}).slice(0, MAX_UNRESOLVED_IN_STATUS);
        base.lateArrivals = state.lateArrivals ?? [];
      }

      res.json(base);
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  router.post('/sync/run', async (req: Request, res: Response) => {
    try {
      if (!service) {
        throw new DeclarationsHttpError(400, 'unsupported', 'Đồng bộ tự động chỉ có trên hệ thống PostgreSQL.');
      }
      await readEcusBridgeActor(req, authStore);
      if (service.running) {
        throw new DeclarationsHttpError(409, 'sync_busy', SYNC_BUSY_MESSAGE);
      }
      // Không chờ lượt chạy xong: khởi động nền rồi trả 202 ngay (design 6.6).
      void service.run('manual', '', null).catch(() => {});
      res.status(202).json({ ok: true, started: true });
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  router.get('/sync/inbox', async (req: Request, res: Response) => {
    try {
      if (!service) {
        throw new DeclarationsHttpError(400, 'unsupported', 'Đồng bộ tự động chỉ có trên hệ thống PostgreSQL.');
      }
      const account = await readSessionAccount(authStore, readSessionTokenFromRequest(req));
      if (!account) {
        throw new DeclarationsHttpError(401, 'auth_required', 'Bạn cần đăng nhập để xem thông báo đồng bộ.');
      }

      if (!(await sessionHasSyncManage(authStore, req))) {
        res.json({ ok: true, items: [], count: 0 });
        return;
      }

      const { state } = await service.planInputs();
      const items: Array<{ kind: string; text: string; at: string }> = [];

      const failures = state.consecutiveFailures ?? 0;
      const lastAttemptAt = state.lastAttemptAt ?? '';
      if (failures >= 2 && lastAttemptAt > (state.ackFailureAt ?? '')) {
        items.push({
          kind: 'sync_failed',
          text: `Đồng bộ ECUS lỗi ${failures} lần liên tiếp. ${state.lastError ?? ''}`,
          at: lastAttemptAt,
        });
      }

      const freshEntries = (state.lateArrivals ?? []).filter((entry) => (entry.at ?? '') > (state.ackLateAt ?? ''));
      if (freshEntries.length > 0) {
        const merged = mergeLateMonths(freshEntries);
        items.push({
          kind: 'late_arrivals',
          text: formatLateArrivalsText(merged),
          at: freshEntries[0]?.at ?? '',
        });
      }

      res.json({ ok: true, items, count: items.length });
    } catch (error) {
      handleRouteError(error, res);
    }
  });

  router.post('/sync/inbox/ack', async (req: Request, res: Response) => {
    try {
      if (!service) {
        throw new DeclarationsHttpError(400, 'unsupported', 'Đồng bộ tự động chỉ có trên hệ thống PostgreSQL.');
      }
      const kind = `${req.body?.kind ?? ''}`;
      if (kind !== 'sync_failed' && kind !== 'late_arrivals') {
        throw new DeclarationsHttpError(400, 'invalid_kind', 'Loại thông báo không hợp lệ.');
      }
      await readEcusSyncManageActor(req, authStore);
      await service.acknowledge(kind);
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(error, res);
    }
  });
}
