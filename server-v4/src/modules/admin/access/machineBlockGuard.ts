/**
 * Machine block guard (design 7.3, spec admin-area-upgrade).
 * Keeps the blocked ips in a memory Set — no database call on a request path.
 * The set is loaded at startup, reloaded after every block/unblock (the PATCH
 * machines route calls reload()) and every 60 s. A request from a blocked ip
 * gets 403 machine_blocked with the fixed sentence.
 */

import type { NextFunction, Request, Response } from 'express';

import { readClientNetwork, type ClientNetworkRequest } from '../../../http/clientNetwork.js';

type QueryablePool = {
  query(text: string, values?: readonly unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
};

const RELOAD_INTERVAL_MS = 60_000;

const BLOCKED_MESSAGE = 'Máy này đã bị chặn truy cập hệ thống KPI. Liên hệ quản trị viên.';

const LOAD_BLOCKED_SQL = 'SELECT ip FROM access_machines WHERE blocked';

export type MachineBlockGuard = {
  middleware: (req: Request, res: Response, next: NextFunction) => void;
  reload: () => Promise<void>;
  ready: Promise<void>;
  dispose: () => Promise<void>;
  isBlocked: (ip: string) => boolean;
};

export function createMachineBlockGuard(options: {
  pool: QueryablePool;
  reloadIntervalMs?: number | undefined;
  autoStart?: boolean | undefined;
  readNetwork?: ((req: ClientNetworkRequest) => { ip: string; userAgent: string }) | undefined;
}): MachineBlockGuard {
  const pool = options.pool;
  const readNetwork = options.readNetwork ?? readClientNetwork;
  const blocked = new Set<string>();
  let timer: ReturnType<typeof setInterval> | undefined;

  async function reload(): Promise<void> {
    try {
      const result = await pool.query(LOAD_BLOCKED_SQL);
      const fresh = new Set<string>();
      for (const row of result.rows) {
        const ip = `${row?.ip ?? ''}`.trim();
        if (ip) {
          fresh.add(ip);
        }
      }
      blocked.clear();
      for (const ip of fresh) {
        blocked.add(ip);
      }
    } catch {
      // keep serving with the last known set — a load failure must not break the app
    }
  }

  function middleware(req: Request, res: Response, next: NextFunction): void {
    try {
      const ip = `${readNetwork(req).ip ?? ''}`.trim();
      if (ip && blocked.has(ip)) {
        res.status(403).json({ ok: false, error: { code: 'machine_blocked', message: BLOCKED_MESSAGE } });
        return;
      }
    } catch {
      // the guard must never break a request
    }
    next();
  }

  const intervalMs =
    Number.isFinite(options.reloadIntervalMs) && (options.reloadIntervalMs ?? 0) > 0
      ? Math.trunc(options.reloadIntervalMs ?? RELOAD_INTERVAL_MS)
      : RELOAD_INTERVAL_MS;
  if (options.autoStart !== false) {
    timer = setInterval(() => {
      void reload();
    }, intervalMs);
    const unref = (timer as unknown as { unref?: () => void } | undefined)?.unref;
    if (typeof unref === 'function') {
      unref.call(timer);
    }
  }

  const ready = reload();

  async function dispose(): Promise<void> {
    if (timer) {
      clearInterval(timer);
      timer = undefined;
    }
  }

  function isBlocked(ip: string): boolean {
    return blocked.has(`${ip ?? ''}`.trim());
  }

  return { middleware, reload, ready, dispose, isBlocked };
}
