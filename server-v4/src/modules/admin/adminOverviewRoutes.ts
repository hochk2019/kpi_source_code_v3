// admin-area-upgrade B4 (design 5.1/5.4/5.5): routes tinh trang he thong.
//   GET  /overview — mot lan render toan trang Tinh trang (quyen view 'status')
//   GET  /inbox    — hop thu chuong cho moi tai khoan da dang nhap
//   POST /check/run — chay kiem tra du lieu ngay lap tuc (quyen view 'status')
// Data check ban dem KHONG BAO GIO chay trong GET /overview (design: overview chi
// doc ket qua da luu trong config_documents).

import express, { type Router } from 'express';

import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import type { AuthAccountRecord } from '../auth/authTypes.js';
import { requireView, sendAdminError } from './adminHttp.js';
import { resolveAdminViews } from './adminAccess.js';
import { buildOverview, type OverviewDeps } from './overview.js';
import { runTodoRules, type TodoRuleDeps } from './todos/index.js';
import type { SyncStatusInput } from './todos/types.js';
import { fetchLogPage } from './adminLogRoutes.js';
import {
  countDeclarationsWithoutStaff,
  countDuplicateDeclarationGroups,
  countPendingSlips,
  countUnassignedMst,
  countServiceDeclarations,
  createBackupStatusReader,
  createCountsReader,
  createDatabaseStatsReader,
  createRecentImportsReader,
  listDepartedAccounts,
  listNewMachineLogins,
  listStaleAccounts,
  listStaffWithoutAccount,
  readActivityToday,
  type BackupStatus,
} from './overviewReaders.js';
import { readStoredDataCheck, runDataChecks, writeStoredDataCheck } from './dataCheck.js';
import type { AdminRouterOptions } from './adminRoutes.js';
import { vietnamYmd } from '../../../../packages/domain/src/ruleTimeline.js';

function holdsAccountManage(account: AuthAccountRecord): boolean {
  return (account.permissions as Record<string, unknown> | undefined)?.accountManage === true;
}

function asTypeCodeItems(raw: unknown): Array<{ code: string }> {
  if (!raw || typeof raw !== 'object') {
    return [];
  }
  const items = (raw as { items?: unknown }).items;
  if (!Array.isArray(items)) {
    return [];
  }
  return items
    .map((item) => (item && typeof item === 'object' ? { code: `${(item as { code?: unknown }).code ?? ''}` } : null))
    .filter((item): item is { code: string } => Boolean(item && item.code));
}

// Chia se mot lan doc sync status cho ca field sync lan todo deps trong cung request.
function shareSyncStatus(options: AdminRouterOptions): (() => Promise<unknown>) | undefined {
  const port = options.ports?.readSyncStatus;
  if (!port) {
    return undefined;
  }
  let promise: Promise<unknown> | null = null;
  return () => {
    if (!promise) {
      promise = port();
    }
    return promise;
  };
}

// G2 (R6.4): mot lan doc trang thai sao luu cho ca o sao luu lan rule backup-stale.
function shareBackupStatus(options: AdminRouterOptions): () => Promise<BackupStatus> {
  const read = createBackupStatusReader(options.pool!);
  let promise: Promise<BackupStatus> | null = null;
  return () => {
    if (!promise) {
      promise = read();
    }
    return promise;
  };
}

function assembleTodoDeps(options: AdminRouterOptions, readBackupStatus = shareBackupStatus(options)): TodoRuleDeps {
  const pool = options.pool!;
  const readSyncStatus = shareSyncStatus(options);
  const readUnknownTypeCodesPort = options.ports?.readUnknownTypeCodes;
  return {
    readSyncStatus: readSyncStatus
      ? async () => ((await readSyncStatus()) as SyncStatusInput | null)
      : undefined,
    readBackupStatus,
    countDeclarationsWithoutStaff: () => countDeclarationsWithoutStaff(pool),
    countUnassignedMst: () => countUnassignedMst(pool),
    countServiceDeclarations: () => countServiceDeclarations(pool),
    countPendingSlips: () => countPendingSlips(pool),
    countDuplicateDeclarationGroups: () => countDuplicateDeclarationGroups(pool),
    readUnknownTypeCodes: readUnknownTypeCodesPort
      ? async () => asTypeCodeItems(await readUnknownTypeCodesPort()).map((item) => item.code)
      : undefined,
    listStaffWithoutAccount: () => listStaffWithoutAccount(pool, { vietnamToday: () => vietnamYmd(new Date()) }),
    listDepartedAccounts: () => listDepartedAccounts(pool, { vietnamToday: () => vietnamYmd(new Date()) }),
    listStaleAccounts: () => listStaleAccounts(pool),
    listNewMachineLogins: () => listNewMachineLogins(pool),
    readStoredCheckFindings: async () => (await readStoredDataCheck(pool))?.findings ?? [],
  };
}

function assembleOverviewDeps(options: AdminRouterOptions, viewer: AuthAccountRecord): OverviewDeps {
  const pool = options.pool!;
  const canManage = holdsAccountManage(viewer);
  const readSyncStatus = shareSyncStatus(options);
  const readBackupStatus = shareBackupStatus(options);
  const todoDeps = assembleTodoDeps(options, readBackupStatus);
  // sync status phai di chung mot lan doc giua field sync va todo deps.
  if (readSyncStatus) {
    todoDeps.readSyncStatus = readSyncStatus as TodoRuleDeps['readSyncStatus'];
  }
  return {
    startedAt: options.startedAt ?? new Date().toISOString(),
    viewerHoldsAccountManage: canManage,
    readSyncStatus: readSyncStatus as OverviewDeps['readSyncStatus'],
    // design 5.1: field backup = { enabled, lastSuccessAt, lastFailureAt, lastError, nextRunAt }.
    readBackupStatus: async () => {
      const { settingsChangedAt: _settingsChangedAt, ...backup } = await readBackupStatus();
      return backup;
    },
    readCounts: createCountsReader(pool),
    readActivityToday: () => readActivityToday(pool, { vietnamToday: () => vietnamYmd(new Date()) }),
    readRecentImports: createRecentImportsReader(pool),
    readRecentActivity: async () => {
      const page = await fetchLogPage(options, {
        filters: { includeAuthAccess: canManage },
        before: null,
        limit: 6,
      });
      return page.items;
    },
    readDatabaseStats: async () => {
      const stats = await createDatabaseStatsReader(pool)();
      const port = options.ports?.schemaVersion;
      if (port) {
        try {
          const version = await port();
          if (Number.isFinite(version) && version > 0) {
            stats.schemaVersion = version;
          }
        } catch {
          // Fallback: giu so lieu doc truc tiep tu _migrations.
        }
      }
      return stats;
    },
    responseSnapshot: options.responseTimer?.snapshot,
    isPublicViewerEnabled: options.ports?.isPublicViewerEnabled,
    todoDeps,
  };
}

export function buildAdminOverviewRouter(options: AdminRouterOptions): Router {
  const router = express.Router();
  const requireStatusView = requireView('status');

  router.get('/overview', async (req, res) => {
    const viewer = await requireStatusView(req, res, options.authStore);
    if (!viewer) {
      return;
    }
    try {
      const body = await buildOverview(assembleOverviewDeps(options, viewer));
      res.json(body);
    } catch (error) {
      console.error('admin overview failed', error);
      sendAdminError(res, 500, 'internal_error', 'Failed to read the admin overview.');
    }
  });

  router.get('/inbox', async (req, res) => {
    const token = readSessionTokenFromRequest(req);
    const account = token ? await readSessionAccount(options.authStore, token) : null;
    if (!account) {
      sendAdminError(res, 401, 'auth_required', 'Bạn cần đăng nhập bằng tài khoản quản trị.');
      return;
    }
    try {
      const views = resolveAdminViews(account.permissions as Record<string, unknown> | undefined);
      const mayStatus = views.includes('status');
      const canManage = holdsAccountManage(account);
      const mayCheckService = canManage || account.permissions?.mstEdit === true;
      if (!mayStatus && !canManage) {
        const { todos: items } = mayCheckService
          ? await runTodoRules({ countServiceDeclarations: () => countServiceDeclarations(options.pool!) })
          : { todos: [] };
        res.json({ ok: true, items, count: items.length });
        return;
      }
      const { todos } = await runTodoRules(assembleTodoDeps(options));
      const items = todos.filter((todo) => {
        if (todo.id === 'mst-service-review') {
          return mayCheckService;
        }
        if (todo.level === 'incident') {
          return mayStatus;
        }
        if (todo.id === 'new-machine-login' || todo.id === 'account-departed') {
          return canManage;
        }
        return false;
      });
      res.json({ ok: true, items, count: items.length });
    } catch (error) {
      console.error('admin inbox failed', error);
      sendAdminError(res, 500, 'internal_error', 'Failed to read the admin inbox.');
    }
  });

  router.post('/check/run', async (req, res) => {
    const viewer = await requireStatusView(req, res, options.authStore);
    if (!viewer) {
      return;
    }
    try {
      const result = await runDataChecks(options.pool!, { vietnamToday: () => vietnamYmd(new Date()) });
      await writeStoredDataCheck(options.pool!, result);
      res.json({ ok: true, ranAt: result.ranAt, findings: result.findings });
    } catch (error) {
      console.error('admin data check run failed', error);
      sendAdminError(res, 500, 'internal_error', 'Failed to run the data check.');
    }
  });

  return router;
}
