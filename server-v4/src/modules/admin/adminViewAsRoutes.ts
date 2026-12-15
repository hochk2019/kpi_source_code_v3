import express, { type Router } from 'express';

import { readClientNetwork } from '../../http/clientNetwork.js';
import { readSessionAccount } from '../auth/authSessionContext.js';
import {
  VIEW_AS_COOKIE_NAME,
  VIEW_AS_TTL_MS,
  SESSION_COOKIE_NAME,
  getRequestCookies,
  setViewAsCookie,
  clearViewAsCookie,
  toUsernameKey,
} from '../auth/authShared.js';
import type { AuthStore } from '../auth/authStore.js';
import type { AuthAccountRecord } from '../auth/authTypes.js';
import { sendAdminError } from './adminHttp.js';
import type { AdminRouterOptions } from './adminRoutes.js';

// admin-area-upgrade B6 (design 4.6): xem thu voi quyen cua mot tai khoan.
// Quan trong: quyen accountManage duoc kiem tren phien THAT — doc truc tiep
// kpi_session, khong qua getSessionTokenFromRequest (ham do uu tien kpi_view_as).

function realSessionToken(req: express.Request): string {
  const cookies = getRequestCookies(req);
  return cookies[SESSION_COOKIE_NAME] ?? '';
}

export function viewAsTokenFromCookies(req: express.Request): string {
  const cookies = getRequestCookies(req);
  return `${cookies[VIEW_AS_COOKIE_NAME] ?? ''}`.trim();
}

async function requireRealAccountManage(
  req: express.Request,
  res: express.Response,
  authStore: AuthStore | null | undefined,
): Promise<AuthAccountRecord | null> {
  const token = realSessionToken(req);
  const account = token ? await readSessionAccount(authStore, token) : null;
  if (!account) {
    sendAdminError(res, 401, 'auth_required', 'Bạn cần đăng nhập bằng tài khoản quản trị.');
    return null;
  }
  if (account.permissions?.accountManage !== true) {
    sendAdminError(res, 403, 'forbidden', 'Tài khoản hiện chưa được cấp quyền quản lý tài khoản.');
    return null;
  }
  return account;
}

export function buildAdminViewAsRouter(options: AdminRouterOptions): Router {
  const router = express.Router();
  const authStore = options.authStore;

  router.post('/view-as', async (req, res) => {
    try {
      const actor = await requireRealAccountManage(req, res, authStore);
      if (!actor) {
        return;
      }

      if (viewAsTokenFromCookies(req)) {
        sendAdminError(res, 409, 'view_as_active', 'Đang xem thử với quyền của một tài khoản khác. Hãy thoát xem thử trước.');
        return;
      }

      const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
      if (!username) {
        sendAdminError(res, 400, 'validation_error', 'Thiếu tên đăng nhập của tài khoản cần xem thử.');
        return;
      }

      if (toUsernameKey(username) === toUsernameKey(actor.username)) {
        sendAdminError(res, 409, 'self_forbidden', 'Không thể xem thử với quyền của chính mình.');
        return;
      }

      // actor ton tai chung to store ton tai (readSessionAccount can store) —
      // nhung TS khong suy ra duoc, nen kiem lai trong mot nhanh khong bao gio chay.
      const store = authStore;
      if (!store) {
        sendAdminError(res, 500, 'server_error', 'Có lỗi máy chủ, thử lại sau.');
        return;
      }

      const accounts = typeof store.listAllAccounts === 'function' ? await store.listAllAccounts() : [];
      const target = accounts.find((entry) => toUsernameKey(entry.username) === toUsernameKey(username)) ?? null;
      if (!target || (target.status ?? 'active') !== 'active') {
        sendAdminError(res, 404, 'not_found', 'Không tìm thấy tài khoản đang hoạt động với tên đăng nhập này.');
        return;
      }

      const session = await store.createSession(target.username, {
        ttlMs: VIEW_AS_TTL_MS,
        viewAsBy: actor.username,
      });
      setViewAsCookie(req, res, session.token, session.expiresAt);

      const network = readClientNetwork(req);
      await options.events?.record({
        area: 'account',
        action: 'view_as.start',
        actor: actor.username,
        subject: target.username,
        summary: `Xem thử với quyền của ${target.username}`,
        ip: network.ip,
        userAgent: network.userAgent,
      });

      res.json({ ok: true, viewAs: { username: target.username, name: target.name ?? target.username } });
    } catch {
      sendAdminError(res, 500, 'server_error', 'Có lỗi máy chủ, thử lại sau.');
    }
  });

  router.post('/view-as/stop', async (req, res) => {
    // design 4.6: luon tra 200 — xoa phien xem-thu (neu con), xoa cookie,
    // ghi event voi actor la nguoi da bat xem-thu (view_as_by cua phien).
    try {
      const viewAsToken = viewAsTokenFromCookies(req);
      if (viewAsToken && authStore) {
        const session = await authStore.readSession(viewAsToken);
        if (session) {
          await authStore.deleteSession(viewAsToken);
          const network = readClientNetwork(req);
          await options.events?.record({
            area: 'account',
            action: 'view_as.stop',
            actor: session.viewAsBy ?? '',
            subject: session.username,
            summary: `Thoát xem thử quyền của ${session.username}`,
            ip: network.ip,
            userAgent: network.userAgent,
          });
        }
      }
    } catch {
      // Bo qua loi — nguoi dung khong the bi ket trong trang thai xem-thu
      // vi mot loi may chu; cookie van phai duoc xoa ben duoi.
    }
    clearViewAsCookie(req, res);
    res.json({ ok: true });
  });

  return router;
}
