import type { NextFunction, Request, Response } from 'express';

import type { AuthPermissionMap } from './authTypes.js';

export const PUBLIC_VIEWER_ENV = 'KPI_V4_PUBLIC_VIEWER';

const TRUTHY_VALUES = new Set(['1', 'true', 'yes', 'on']);
const REQUEST_FLAG = 'kpiPublicViewerAllowed';

export function isPublicViewerEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return TRUTHY_VALUES.has(`${env[PUBLIC_VIEWER_ENV] ?? ''}`.trim().toLowerCase());
}

export type PublicViewerActor = {
  username: string;
  role: string;
  name: string;
  permissions: AuthPermissionMap;
  memberId: string | null;
  memberName: string | null;
  teamId: string | null;
  teamName: string | null;
};

export function publicViewerActor(): PublicViewerActor {
  return {
    username: 'guest',
    role: 'viewer',
    name: 'Khách',
    permissions: {},
    memberId: null,
    memberName: null,
    teamId: null,
    teamName: null,
  };
}

export function allowPublicViewer(req: Request, _res: Response, next: NextFunction): void {
  (req as Request & Record<string, unknown>)[REQUEST_FLAG] = true;
  next();
}

export function isPublicViewerRequest(req: Request): boolean {
  return (
    req.method === 'GET' &&
    (req as Request & Record<string, unknown>)[REQUEST_FLAG] === true &&
    isPublicViewerEnabled()
  );
}

/** Actor khách tổng hợp — chỉ đúng khi request không có phiên đăng nhập thật. */
export function isPublicViewerActor(
  actor: { username?: string | null; role?: string | null } | null | undefined,
): boolean {
  return actor?.username === 'guest' && actor?.role === 'viewer';
}

/**
 * Khóa shared-sync khách được phép ĐỌC: dữ liệu toàn cục đã hiển thị trên
 * danh sách/báo cáo chỉ-xem. Tuyệt đối không thêm khóa theo-người-dùng
 * (ui_layout_config_v1), tài khoản (kpi_users_v1) hay nhật ký vào đây.
 */
const PUBLIC_VIEWER_SHARED_SYNC_KEYS = new Set([
  'decl_rows_v1',
  'hq_agencies_v1',
  'team_roster_v1',
  'kpi_rules_v2',
  'mst_rows_v2',
  'mst_history_v1',
  'kpi_adjustments_v1',
  'kpi_adjustment_settings_v1',
]);

export function isPublicViewerSharedSyncKey(key: string): boolean {
  return PUBLIC_VIEWER_SHARED_SYNC_KEYS.has(key);
}
