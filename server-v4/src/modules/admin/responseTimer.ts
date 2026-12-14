import type { NextFunction, Request, Response } from 'express';

// design 5.3: đo thời gian phản hồi của mọi request /api/ (trừ các đường /stream),
// giữ 60 bucket một phút trong RAM; snapshot là tổng của 60 phút gần nhất.
const MINUTE_MS = 60 * 1000;
const BUCKET_COUNT = 60;

type MinuteBucket = {
  count: number;
  sumMs: number;
  maxMs: number;
};

export type ResponseTimerSnapshot = {
  avgMs: number;
  maxMs: number;
  samples: number;
};

export type ResponseTimer = {
  middleware: (req: Request, res: Response, next: NextFunction) => void;
  snapshot: () => ResponseTimerSnapshot;
};

function minuteIndexOf(ms: number): number {
  return Math.floor(ms / MINUTE_MS);
}

function pathOf(req: Request): string {
  const original = `${(req as { originalUrl?: unknown }).originalUrl ?? ''}`;
  const url = `${(req as { url?: unknown }).url ?? ''}`;
  return original || url;
}

function isCounted(req: Request): boolean {
  const path = pathOf(req).split('?')[0] ?? '';
  if (!path.startsWith('/api/')) {
    return false;
  }
  return !path.endsWith('/stream');
}

export function createResponseTimer(options?: { now?: (() => number) | undefined }): ResponseTimer {
  const now = options?.now ?? (() => Date.now());
  const buckets = new Map<number, MinuteBucket>();

  function prune(referenceMs: number): void {
    const oldest = minuteIndexOf(referenceMs) - (BUCKET_COUNT - 1);
    for (const key of buckets.keys()) {
      if (key < oldest) {
        buckets.delete(key);
      }
    }
  }

  function record(durationMs: number, atMs: number): void {
    prune(atMs);
    const key = minuteIndexOf(atMs);
    const bucket = buckets.get(key) ?? { count: 0, sumMs: 0, maxMs: 0 };
    bucket.count += 1;
    bucket.sumMs += durationMs;
    bucket.maxMs = Math.max(bucket.maxMs, durationMs);
    buckets.set(key, bucket);
  }

  function middleware(req: Request, res: Response, next: NextFunction): void {
    if (!isCounted(req)) {
      next();
      return;
    }
    const startedAt = now();
    res.on('finish', () => {
      record(Math.max(0, now() - startedAt), now());
    });
    next();
  }

  function snapshot(): ResponseTimerSnapshot {
    const reference = now();
    prune(reference);
    let count = 0;
    let sumMs = 0;
    let maxMs = 0;
    for (const bucket of buckets.values()) {
      count += bucket.count;
      sumMs += bucket.sumMs;
      maxMs = Math.max(maxMs, bucket.maxMs);
    }
    return {
      avgMs: count > 0 ? Math.round(sumMs / count) : 0,
      maxMs: count > 0 ? Math.round(maxMs) : 0,
      samples: count,
    };
  }

  return { middleware, snapshot };
}
