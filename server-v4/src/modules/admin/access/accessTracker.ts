/**
 * Access tracker (design 7.3, spec admin-area-upgrade).
 * Counts every /api/ request except /api/v4/health in a memory map keyed by ip —
 * never a database call on the request path. Flushes every 30 s and on dispose:
 * upserts access_machines (first_seen_at on insert; last_username joined from
 * auth_sessions by token, unchanged when there is no token), adds hits to
 * access_daily using the Asia/Ho_Chi_Minh day, calls touchSessions, and starts
 * resolveMachineName for ips whose machine_name is null. A failed flush keeps
 * the data for the next flush. The map is capped at 5,000 ips.
 */

import type { NextFunction, Request, Response } from 'express';

import { vietnamYmd } from '../../../../../packages/domain/src/ruleTimeline.js';
import { readClientNetwork, type ClientNetworkRequest } from '../../../http/clientNetwork.js';
import { getSessionTokenFromRequest } from '../../auth/authShared.js';
import type { MachineNameResolver } from './machineNames.js';

type QueryablePool = {
  query(text: string, values?: readonly unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
};

type TouchableAuthStore = {
  touchSessions?(seen: Array<{ token: string; at: number }>): Promise<void>;
};

type TrackedHit = {
  hits: number;
  lastSeenAt: number;
  userAgent: string;
  token: string;
};

const MAX_TRACKED_IPS = 5000;
const FLUSH_INTERVAL_MS = 30_000;

const UPSERT_MACHINES_SQL =
  'INSERT INTO access_machines (ip, first_seen_at, last_seen_at, last_username, user_agent) ' +
  'SELECT v.ip, v.seen::timestamptz, v.seen::timestamptz, s.username, v.ua ' +
  'FROM unnest($1::text[], $2::text[], $3::text[], $4::text[]) AS v(ip, seen, ua, token) ' +
  'LEFT JOIN auth_sessions s ON s.session_token = v.token ' +
  'ON CONFLICT (ip) DO UPDATE SET ' +
  'last_seen_at = EXCLUDED.last_seen_at, ' +
  'user_agent = EXCLUDED.user_agent, ' +
  'last_username = COALESCE(EXCLUDED.last_username, access_machines.last_username)';

const UPSERT_DAILY_SQL =
  'INSERT INTO access_daily (day, ip, hits) ' +
  'SELECT v.day::date, v.ip, v.hits ' +
  'FROM unnest($1::text[], $2::text[], $3::int[]) AS v(day, ip, hits) ' +
  'ON CONFLICT (day, ip) DO UPDATE SET hits = access_daily.hits + EXCLUDED.hits';

const UNNAMED_IPS_SQL =
  'SELECT ip FROM access_machines WHERE ip = ANY($1::text[]) AND machine_name IS NULL';

const WRITE_MACHINE_NAME_SQL =
  'UPDATE access_machines SET machine_name = $1 WHERE ip = $2 AND machine_name IS NULL';

export type AccessTracker = {
  middleware: (req: Request, res: Response, next: NextFunction) => void;
  flush: () => Promise<void>;
  dispose: () => Promise<void>;
};

export function createAccessTracker(options: {
  pool: QueryablePool;
  authStore: TouchableAuthStore | null | undefined;
  resolver?: MachineNameResolver | undefined;
  now?: (() => number) | undefined;
  flushIntervalMs?: number | undefined;
  autoStart?: boolean | undefined;
  readNetwork?: ((req: ClientNetworkRequest) => { ip: string; userAgent: string }) | undefined;
}): AccessTracker {
  const pool = options.pool;
  const authStore = options.authStore ?? null;
  const resolver = options.resolver;
  const now = options.now ?? (() => Date.now());
  const readNetwork = options.readNetwork ?? readClientNetwork;
  const hits = new Map<string, TrackedHit>();
  let flushing = Promise.resolve();
  let timer: ReturnType<typeof setInterval> | undefined;

  function middleware(req: Request, _res: Response, next: NextFunction): void {
    try {
      const path = typeof req.path === 'string' ? req.path : '';
      if (path.startsWith('/api/') && path !== '/api/v4/health') {
        const network = readNetwork(req);
        const ip = `${network.ip ?? ''}`.trim();
        if (ip) {
          const existing = hits.get(ip);
          if (existing) {
            existing.hits += 1;
            existing.lastSeenAt = now();
            existing.userAgent = network.userAgent ?? '';
            existing.token = getSessionTokenFromRequest(req) ?? '';
          } else if (hits.size < MAX_TRACKED_IPS) {
            hits.set(ip, {
              hits: 1,
              lastSeenAt: now(),
              userAgent: network.userAgent ?? '',
              token: getSessionTokenFromRequest(req) ?? '',
            });
          }
        }
      }
    } catch {
      // tracking must never break a request
    }
    next();
  }

  function mergeBack(snapshot: Map<string, TrackedHit>): void {
    for (const [ip, entry] of snapshot) {
      const current = hits.get(ip);
      if (current) {
        current.hits += entry.hits;
        if (entry.lastSeenAt > current.lastSeenAt) {
          current.lastSeenAt = entry.lastSeenAt;
          current.userAgent = entry.userAgent;
          current.token = entry.token;
        }
      } else if (hits.size < MAX_TRACKED_IPS) {
        hits.set(ip, { ...entry });
      }
    }
  }

  async function flushSnapshot(snapshot: Map<string, TrackedHit>): Promise<void> {
    const entries = [...snapshot.entries()];
    const ips = entries.map(([ip]) => ip);
    const seenIso = entries.map(([, entry]) => new Date(entry.lastSeenAt).toISOString());
    const agents = entries.map(([, entry]) => entry.userAgent);
    const tokens = entries.map(([, entry]) => entry.token);

    await pool.query(UPSERT_MACHINES_SQL, [ips, seenIso, agents, tokens]);

    const day = vietnamYmd(new Date(now()));
    await pool.query(UPSERT_DAILY_SQL, [
      entries.map(() => day),
      ips,
      entries.map(([, entry]) => entry.hits),
    ]);

    if (authStore) {
      const seenTokens = new Map<string, number>();
      for (const [, entry] of entries) {
        const token = `${entry.token ?? ''}`.trim();
        if (token) {
          seenTokens.set(token, Math.max(seenTokens.get(token) ?? 0, entry.lastSeenAt));
        }
      }
      if (seenTokens.size > 0 && typeof authStore.touchSessions === 'function') {
        await authStore.touchSessions(
          [...seenTokens.entries()].map(([token, at]) => ({ token, at })),
        );
      }
    }

    if (resolver) {
      void pool
        .query(UNNAMED_IPS_SQL, [ips])
        .then((result) => {
          for (const row of result.rows) {
            const ip = `${row?.ip ?? ''}`.trim();
            if (!ip) {
              continue;
            }
            void resolver
              .resolveMachineName(ip)
              .then((name) => {
                if (name) {
                  return pool.query(WRITE_MACHINE_NAME_SQL, [name, ip]).then(() => undefined);
                }
                return undefined;
              })
              .catch(() => undefined);
          }
        })
        .catch(() => undefined);
    }
  }

  function flush(): Promise<void> {
    if (hits.size === 0) {
      return flushing;
    }
    const snapshot = new Map<string, TrackedHit>();
    for (const [ip, entry] of hits) {
      snapshot.set(ip, { ...entry });
    }
    hits.clear();

    flushing = flushSnapshot(snapshot).catch((error) => {
      mergeBack(snapshot);
      throw error;
    });
    return flushing;
  }

  function startTimer(intervalMs: number): void {
    timer = setInterval(() => {
      void flush().catch(() => undefined);
    }, intervalMs);
    const unref = (timer as unknown as { unref?: () => void } | undefined)?.unref;
    if (typeof unref === 'function') {
      unref.call(timer);
    }
  }

  const intervalMs =
    Number.isFinite(options.flushIntervalMs) && (options.flushIntervalMs ?? 0) > 0
      ? Math.trunc(options.flushIntervalMs ?? FLUSH_INTERVAL_MS)
      : FLUSH_INTERVAL_MS;
  if (options.autoStart !== false) {
    startTimer(intervalMs);
  }

  async function dispose(): Promise<void> {
    if (timer) {
      clearInterval(timer);
      timer = undefined;
    }
    await flush().catch(() => undefined);
  }

  return { middleware, flush, dispose };
}
