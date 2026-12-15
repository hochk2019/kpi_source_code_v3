// admin-area-upgrade C2 (design 8.5): che do bao tri trong luc khoi phuc.
// Co trong RAM (khong luu DB) — restoreRunner bat o buoc 5 va luon tat trong finally.
// Guard chan moi yeu cau khong phai GET/HEAD/OPTIONS, tru hai route khoi phuc.

import type { NextFunction, Request, Response } from 'express';

export const MAINTENANCE_MESSAGE = 'Hệ thống đang khôi phục dữ liệu, tạm thời chưa lưu được. Thử lại sau ít phút.';

export type MaintenanceFlag = {
  isOn(): boolean;
  turnOn(): void;
  turnOff(): void;
};

export function createMaintenanceFlag(): MaintenanceFlag {
  let on = false;
  return {
    isOn: () => on,
    turnOn() {
      on = true;
    },
    turnOff() {
      on = false;
    },
  };
}

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const RESTORE_ROUTES = [
  /^\/api\/v4\/admin\/backups\/[^/]+\/restore\/?$/,
  /^\/api\/v4\/admin\/backups\/undo-restore\/?$/,
];

export function createMaintenanceWriteGuard(flag: MaintenanceFlag) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!flag.isOn() || READ_METHODS.has(req.method) || RESTORE_ROUTES.some((route) => route.test(req.path))) {
      next();
      return;
    }
    res.status(503).json({ ok: false, error: { code: 'maintenance', message: MAINTENANCE_MESSAGE } });
  };
}
