/**
 * Machine name resolution (design 7.1, spec admin-area-upgrade).
 * `resolveMachineName(ip)` reverse-looks-up the ip with a 1,500 ms timeout, takes
 * the first returned name, strips everything from the first dot, uppercases it.
 * Any failure returns null. Results — including failures — are cached in memory
 * for 24 hours. Callers never await this on a request path: the access tracker
 * starts it during flush and writes the result when it lands.
 */

import dns from 'node:dns';

export type ReverseLookup = (ip: string) => Promise<string[]>;

export type MachineNameResolver = {
  resolveMachineName(ip: string): Promise<string | null>;
  timeoutMs: number;
  ttlMs: number;
};

const DEFAULT_TIMEOUT_MS = 1500;
const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;

export function normalizeReverseName(name: unknown): string | null {
  const text = typeof name === 'string' ? name.trim() : '';
  if (!text) {
    return null;
  }
  const firstPart = text.split('.')[0] ?? '';
  const normalized = firstPart.trim().toUpperCase();
  return normalized || null;
}

export function createMachineNameResolver(options?: {
  reverse?: ReverseLookup;
  timeoutMs?: number;
  ttlMs?: number;
  now?: () => number;
}): MachineNameResolver {
  const reverse = options?.reverse ?? ((ip: string) => dns.promises.reverse(ip));
  const timeoutMs = Number.isFinite(options?.timeoutMs) && (options?.timeoutMs ?? 0) > 0
    ? Math.trunc(options?.timeoutMs ?? DEFAULT_TIMEOUT_MS)
    : DEFAULT_TIMEOUT_MS;
  const ttlMs = Number.isFinite(options?.ttlMs) && (options?.ttlMs ?? 0) > 0
    ? Math.trunc(options?.ttlMs ?? DEFAULT_TTL_MS)
    : DEFAULT_TTL_MS;
  const now = options?.now ?? (() => Date.now());
  const cache = new Map<string, { expiresAt: number; promise: Promise<string | null> }>();

  async function lookupWithTimeout(ip: string): Promise<string | null> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs);
      const unref = (timer as unknown as { unref?: () => void } | undefined)?.unref;
      if (typeof unref === 'function') {
        unref.call(timer);
      }
    });

    let lookup: Promise<string[]>;
    try {
      lookup = Promise.resolve().then(() => reverse(ip));
    } catch {
      return null;
    }
    // The reverse promise keeps running after a timeout — swallow late rejections
    // so they never surface as unhandled.
    const safeLookup = lookup.catch(() => null);

    const winner = await Promise.race([
      safeLookup.then((names) => (Array.isArray(names) ? normalizeReverseName(names[0]) : null)),
      timeoutPromise,
    ]);
    if (timer) {
      clearTimeout(timer);
    }
    return winner;
  }

  function resolveMachineName(ip: string): Promise<string | null> {
    const normalizedIp = `${ip ?? ''}`.trim();
    if (!normalizedIp) {
      return Promise.resolve(null);
    }

    const cached = cache.get(normalizedIp);
    if (cached && cached.expiresAt > now()) {
      return cached.promise;
    }

    const promise = lookupWithTimeout(normalizedIp);
    cache.set(normalizedIp, { expiresAt: now() + ttlMs, promise });
    return promise;
  }

  return { resolveMachineName, timeoutMs, ttlMs };
}
