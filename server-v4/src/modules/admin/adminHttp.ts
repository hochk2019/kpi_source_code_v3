import type { Request, Response } from 'express';

import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import type { AuthStore } from '../auth/authStore.js';
import type { AuthAccountRecord } from '../auth/authTypes.js';
import { resolveAdminViews, type AdminViewId } from './adminAccess.js';

// admin-area-upgrade (design 9): moi loi cua module admin dung chung mot shape
// { ok: false, error: { code, message } } qua helper nay.
export function sendAdminError(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ ok: false, error: { code, message } });
}

export const POSTGRES_ONLY_MESSAGE = 'Tính năng này chỉ có trên hệ thống PostgreSQL.';

export function sendPostgresOnly(res: Response): void {
  sendAdminError(res, 501, 'postgres_only', POSTGRES_ONLY_MESSAGE);
}

async function requirePermission(
  req: Request,
  res: Response,
  authStore: AuthStore | null | undefined,
  isAllowed: (account: AuthAccountRecord) => boolean,
): Promise<AuthAccountRecord | null> {
  const token = readSessionTokenFromRequest(req);
  const account = token ? await readSessionAccount(authStore, token) : null;

  if (!account) {
    // Cung cau voi authService (A3/P1) de nguoi dung thay mot thong diep nhat quan.
    sendAdminError(res, 401, 'auth_required', 'Bạn cần đăng nhập bằng tài khoản quản trị.');
    return null;
  }

  if (!isAllowed(account)) {
    sendAdminError(res, 403, 'forbidden', 'Tài khoản hiện chưa được cấp quyền quản lý tài khoản.');
    return null;
  }

  return account;
}

export async function requireAccountManage(
  req: Request,
  res: Response,
  authStore: AuthStore | null | undefined,
): Promise<AuthAccountRecord | null> {
  return requirePermission(req, res, authStore, (account) => account.permissions?.accountManage === true);
}

// design 9: requireView(view) — quyen cua mot view la "view do nam trong resolveAdminViews".
export function requireView(view: AdminViewId) {
  return (req: Request, res: Response, authStore: AuthStore | null | undefined) =>
    requirePermission(req, res, authStore, (account) =>
      resolveAdminViews(account.permissions).includes(view),
    );
}
