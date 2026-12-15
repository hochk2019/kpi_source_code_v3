import express, { type Router } from 'express';

import type { DomainModule } from '../../app/domain-module.js';
import type { AuthStore } from '../auth/authStore.js';
import type { SystemEventWriter } from './systemEvents.js';
import { sendPostgresOnly } from './adminHttp.js';
import { buildAdminAccountsRouter } from './adminAccountsRoutes.js';
import { buildAdminAccessRouter } from './adminAccessRoutes.js';
import { buildAdminLogRouter } from './adminLogRoutes.js';
import { buildAdminOverviewRouter } from './adminOverviewRoutes.js';
import { buildAdminSearchRouter } from './search.js';
import { buildAdminViewAsRouter } from './adminViewAsRoutes.js';
import { buildAdminBackupRouter } from './backup/backupRoutes.js';
import type { BackupRunner } from './backup/backupWriter.js';
import type { BackupSettings } from './backup/backupStore.js';
import type { RestoreRunner } from './backup/restoreRunner.js';
import type { ResponseTimer } from './responseTimer.js';

type PoolLike = { query: (text: string, values?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }> };

// design 9: ports phuc vu cac route tinh trang/hop thu (B4) — B1 chua dung toi
// nhung giu trong chu ky ham de khoi phai doi diem goi sau nay.
export type AdminPorts = {
  readSyncStatus?: () => Promise<unknown>;
  readUnknownTypeCodes?: () => Promise<unknown>;
  isPublicViewerEnabled?: () => boolean;
  schemaVersion?: () => Promise<number>;
};

export type AdminRouterOptions = {
  pool?: PoolLike;
  authStore?: AuthStore | null;
  events?: SystemEventWriter;
  ports?: AdminPorts;
  // B3 (design 7.3): sau khi chan/bo chan may, route goi hook nay de guard nap lai
  // danh sach ip trong RAM — build-v4-app truyen machineBlockGuard.reload vao.
  machineBlockReload?: () => Promise<void> | void;
  // B4 (design 5.1/5.3): snapshot thoi gian phan hoi + thoi diem khoi dong server
  // cho trang Tinh trang — build-v4-app truyen instance that, test co the bo trong.
  responseTimer?: ResponseTimer;
  startedAt?: string;
  // C1 (design 8.2/8.3): runner sao luu dung chung voi lich cron (busy lock ben trong)
  // + hook len lich lai cron sau khi PUT settings.
  backup?: {
    runner?: BackupRunner;
    onSettingsChanged?: (settings: BackupSettings) => void;
    // C2 (design 8.3/8.4): khoi phuc, hoan tac, xem truoc, tai len.
    restore?: RestoreRunner;
  };
};

export function buildAdminRouter(domainModule: DomainModule, options: AdminRouterOptions): Router {
  const router = express.Router();

  router.get('/__meta', (_req, res) => {
    res.json({ ok: true, module: domainModule });
  });

  // design 9: khong co pool thi moi route tinh nang tra 501 postgres_only
  // (trang quan tri chi ton tai tren he thong PostgreSQL).
  router.use((req, res, next) => {
    if (options.pool) {
      next();
      return;
    }
    sendPostgresOnly(res);
  });

  router.use('/accounts', buildAdminAccountsRouter(options));
  router.use('/log', buildAdminLogRouter(options));
  router.use('/', buildAdminAccessRouter(options));
  router.use('/', buildAdminOverviewRouter(options));
  router.use('/', buildAdminSearchRouter(options));
  router.use('/', buildAdminViewAsRouter(options));
  router.use('/', buildAdminBackupRouter(options));

  return router;
}
