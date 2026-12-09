import zlib from 'node:zlib';

import type { NextFunction, Request, Response } from 'express';

// Nén gzip cho các phản hồi JSON lớn (report-page-upgrade F1, bead cng-jxnc):
// payload /reporting/view rows=0 nang ~430KB, nén còn ~35KB. Chỉ chạm res.json
// nên SSE (text/event-stream qua res.write) và file xlsx/CSV (res.send) đi qua nguyên vẹn.
const DEFAULT_MIN_BYTES = 1024;
const NO_BODY_STATUS = new Set([204, 304]);

function mergeVary(existing: string | string[] | undefined, token: string): string {
  const header = Array.isArray(existing) ? existing.join(',') : existing ?? '';
  const tokens = header
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  if (tokens.includes('*') || tokens.includes(token.toLowerCase())) return header;
  return header ? `${header}, ${token}` : token;
}

function serializeJson(res: Response, value: unknown): string | undefined {
  const app = res.app;
  const replacer = app.get('json replacer') as undefined;
  const spaces = app.get('json spaces') as undefined;
  let body = JSON.stringify(value, replacer as never, spaces as never);
  if (body !== undefined && app.get('json escape')) {
    body = body.replace(/[<>&]/g, (char) => {
      switch (char) {
        case '<': return '\\u003c';
        case '>': return '\\u003e';
        case '&': return '\\u0026';
        default: return char;
      }
    });
  }
  return body;
}

export function gzipJsonResponses(minBytes: number = DEFAULT_MIN_BYTES) {
  return function gzipJsonResponsesMiddleware(req: Request, res: Response, next: NextFunction): void {
    const acceptEncoding = String(req.headers['accept-encoding'] ?? '');
    if (!/(^|,|\s)gzip(\s|,|;|$)/i.test(acceptEncoding)) {
      next();
      return;
    }

    const originalJson = res.json.bind(res);
    res.json = ((value: unknown): Response => {
      if (res.headersSent || NO_BODY_STATUS.has(res.statusCode) || res.getHeader('content-encoding')) {
        return originalJson(value);
      }
      const body = serializeJson(res, value);
      if (typeof body !== 'string' || Buffer.byteLength(body, 'utf8') < minBytes) {
        return originalJson(value);
      }
      zlib.gzip(Buffer.from(body, 'utf8'), (error, compressed) => {
        if (error || res.writableEnded) {
          if (!res.writableEnded) originalJson(value);
          return;
        }
        res.removeHeader('content-length');
        res.setHeader('content-type', 'application/json; charset=utf-8');
        res.setHeader('content-encoding', 'gzip');
        res.setHeader('vary', mergeVary(res.getHeader('vary') as string | string[] | undefined, 'Accept-Encoding'));
        res.send(compressed);
      });
      return res;
    }) as Response['json'];

    next();
  };
}
