import type { NextFunction, Request, Response } from 'express';

import { VIEW_AS_COOKIE_NAME, getRequestCookies } from '../auth/authShared.js';

// admin-area-upgrade B6 (design 4.6/7.3): trong luc xem-thu, moi request ghi
// (khong phai GET/HEAD/OPTIONS) bi chan voi 403 view_as_read_only. Ngoai le duy
// nhat: POST /api/v4/admin/view-as/stop — nguoi dung luon thoat duoc.
const STOP_PATH = '/api/v4/admin/view-as/stop';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const VIEW_AS_READ_ONLY_MESSAGE =
  'Đang xem thử với quyền của tài khoản khác nên không lưu được. Bấm "Thoát xem thử" để làm việc bình thường.';

export function createViewAsWriteGuard() {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (SAFE_METHODS.has(req.method)) {
      next();
      return;
    }

    const cookies = getRequestCookies(req);
    const viewAs = `${cookies[VIEW_AS_COOKIE_NAME] ?? ''}`.trim();
    if (!viewAs) {
      next();
      return;
    }

    if (req.method === 'POST' && req.path === STOP_PATH) {
      next();
      return;
    }

    res.status(403).json({
      ok: false,
      error: { code: 'view_as_read_only', message: VIEW_AS_READ_ONLY_MESSAGE },
    });
  };
}
