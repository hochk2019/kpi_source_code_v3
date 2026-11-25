import express, { type Request, type Response, type Router } from 'express';

import type { AuthStore } from '../auth/authStore.js';
import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import { UiPreferencesService, type UiPreferencesActor } from './uiPreferencesService.js';
import {
  createUnsupportedUiPreferencesStore,
  UiPreferencesHttpError,
  type UiPreferencesStore,
} from './uiPreferencesStore.js';

// Mount trực tiếp tại /api/v4/ui-preferences (design D.2), không nằm trong moduleCatalog.
export function buildUiPreferencesRouter(
  store: UiPreferencesStore | undefined,
  authStore: AuthStore | undefined,
): Router {
  const router = express.Router();
  const service = new UiPreferencesService(store ?? createUnsupportedUiPreferencesStore());

  const readActor = async (req: Request): Promise<UiPreferencesActor | null> => {
    const account = await readSessionAccount(authStore, readSessionTokenFromRequest(req));
    return account ? { username: account.username, role: account.role } : null;
  };

  router.get('/import-columns', async (req, res) => {
    try {
      const layout = await service.getImportColumns(await readActor(req));
      res.status(200).json({ ok: true, data: { layout } });
    } catch (error) {
      respondUiPreferencesError(res, error, 'read import columns');
    }
  });

  router.put('/import-columns', async (req, res) => {
    try {
      const result = await service.saveImportColumns(await readActor(req), req.body);
      res.status(200).json({ ok: true, data: result });
    } catch (error) {
      respondUiPreferencesError(res, error, 'save import columns');
    }
  });

  return router;
}

function respondUiPreferencesError(res: Response, error: unknown, context: string): void {
  if (error instanceof UiPreferencesHttpError) {
    res.status(error.status).json({ ok: false, error: { code: error.code, message: error.message } });
    return;
  }

  console.error(`[ui-preferences] ${context} failed`, error instanceof Error ? error.message : error);
  res.status(500).json({
    ok: false,
    error: { code: 'internal_error', message: 'Máy chủ gặp lỗi khi lưu cấu hình cột.' },
  });
}
