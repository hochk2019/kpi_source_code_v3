import type { ErrorRequestHandler, NextFunction, Request, Response } from 'express';

import { getSessionTokenFromRequest } from '../modules/auth/authShared.js';

export const FILE_IMPORT_BODY_LIMIT = '8mb';
const DEFAULT_JSON_BODY_LIMIT_BYTES = 100 * 1024;

export const FILE_IMPORT_BODY_PATHS: string[] = [
  '/api/v4/declarations/imports/file-preview',
  '/api/v4/declarations/imports/file-commit',
  // Khôi phục toàn bộ bộ quy tắc từ file sao lưu (đường chính và bí danh).
  '/api/v4/kpi-rules/collection/restore',
  '/api/v4/rules/collection/restore',
  // Lô thay đổi gán MST: bảng sau khi import Excel có thể vượt 100 KB.
  '/api/v4/mst-assignments/batch',
];

/**
 * Chặn request POST không có cookie phiên trước khi parser 8MB đọc body.
 */
export function requireSessionCookie(req: Request, res: Response, next: NextFunction): void {
  if (req.method !== 'POST') {
    next();
    return;
  }

  if (!getSessionTokenFromRequest(req)) {
    res.status(401).json({
      ok: false,
      error: {
        code: 'auth_required',
        message: 'Bạn cần đăng nhập để import tờ khai từ file Excel.',
      },
    });
    return;
  }

  next();
}

/**
 * Trả JSON (thay vì HTML mặc định của Express) cho lỗi body quá lớn / JSON hỏng.
 */
export const bodyParseErrorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  const type = (err as { type?: unknown } | null | undefined)?.type;

  if (type === 'entity.too.large') {
    // Giới hạn thật nằm trong lỗi của body-parser: 100 KB cho đường ghi thường, 8 MB cho các đường nhập file.
    const limitBytes = Number((err as { limit?: unknown } | null | undefined)?.limit);
    const isLargeBodyRoute = Number.isFinite(limitBytes) && limitBytes > DEFAULT_JSON_BODY_LIMIT_BYTES;
    res.status(413).json({
      ok: false,
      error: {
        code: 'payload_too_large',
        message: isLargeBodyRoute
          ? 'Dữ liệu gửi lên vượt giới hạn 8 MB. Vui lòng tách file thành nhiều phần nhỏ hơn.'
          : 'Dữ liệu gửi lên vượt giới hạn 100 KB. Vui lòng chia thành nhiều lần lưu nhỏ hơn rồi thử lại.',
      },
    });
    return;
  }

  if (type === 'entity.parse.failed') {
    res.status(400).json({
      ok: false,
      error: {
        code: 'invalid_json',
        message: 'Dữ liệu gửi lên không đúng định dạng JSON.',
      },
    });
    return;
  }

  next(err);
};
