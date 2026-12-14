/**
 * Admin access routes (design 7.4/7.5, spec admin-area-upgrade B3).
 * GET /api/v4/admin/access — summary strip, forwarding state, live sessions
 * and machines; GET /access/logins — login history; DELETE /admin/sessions/:id;
 * PATCH /admin/machines/:ip. Read rule and write rule: accountManage (L10).
 * Session ids are the first 16 hex characters of sha256(token) — the token
 * itself never leaves the server.
 */

import crypto from 'node:crypto';
import express, { type Router } from 'express';

import { describeUserAgent, isLoopback, readClientNetwork } from '../../http/clientNetwork.js';
import { readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import type { AuthStore } from '../auth/authStore.js';
import type { AccountAdminRecord, SessionAdminRecord } from '../auth/authTypes.js';
import { requireAccountManage, sendAdminError } from './adminHttp.js';
import type { AdminRouterOptions } from './adminRoutes.js';
import {
  createAccessStore,
  toIsoOrNull,
  vietnamMidnightMs,
  type AccessStore,
  type MachineRow,
} from './access/accessStore.js';

const GUEST_NAME = 'Khách (không đăng nhập)';
const NEW_MACHINE_WINDOW_MS = 24 * 3_600_000;
const LOGINS_DEFAULT_LIMIT = 50;
const LOGINS_MAX_LIMIT = 200;
const LABEL_MAX_LENGTH = 60;

const BLOCK_LOOPBACK_MESSAGE = 'Không chặn được chính máy chủ.';
const BLOCK_OWN_MESSAGE = 'Không chặn được máy bạn đang dùng.';
const BLOCK_FORWARDING_MESSAGE = 'Chưa chặn được vì hệ thống chưa nhận được địa chỉ máy thật.';
const SELF_FORBIDDEN_MESSAGE =
  'Không tự đăng xuất phiên đang dùng ở đây. Dùng "Đăng xuất" trong menu tài khoản.';
const SESSION_NOT_FOUND_MESSAGE = 'Không tìm thấy phiên đăng nhập.';

const UPSERT_MACHINE_LABEL_SQL =
  'INSERT INTO access_machines (ip, label) VALUES ($1, $2) ' +
  'ON CONFLICT (ip) DO UPDATE SET label = EXCLUDED.label';

const UPSERT_MACHINE_BLOCKED_SQL =
  'INSERT INTO access_machines (ip, blocked, blocked_at, blocked_by) VALUES ($1, $2, $3, $4) ' +
  'ON CONFLICT (ip) DO UPDATE SET ' +
  'blocked = EXCLUDED.blocked, blocked_at = EXCLUDED.blocked_at, blocked_by = EXCLUDED.blocked_by';

const READ_MACHINE_NAMES_SQL = 'SELECT label, machine_name FROM access_machines WHERE ip = $1';

function machineIdentityOf(label: string | null, machineName: string | null, ip: string): string {
  return label ?? machineName ?? ip;
}

// Con tro trang lich su dang nhap: `<ms>|<id>` — cung quy uoc voi trang nhat ky (B2).
function parseLoginsBefore(raw: unknown): { at: string; id: number } {
  const fallback = { at: '9999-12-31T00:00:00.000Z', id: 2_147_483_647 };
  if (typeof raw !== 'string' || !raw.trim()) {
    return fallback;
  }
  const [msText, idText] = raw.split('|');
  const ms = Number(msText);
  const id = Number(idText);
  if (!Number.isFinite(ms) || !Number.isFinite(id) || ms <= 0 || id < 0) {
    return fallback;
  }
  return { at: new Date(ms).toISOString(), id: Math.trunc(id) };
}

function formatLoginsBefore(atIso: string, id: number): string {
  return `${Date.parse(atIso)}|${id}`;
}

function loginResultOf(action: string): 'ok' | 'failed' | 'locked' | 'logout' {
  if (action === 'login.ok') {
    return 'ok';
  }
  if (action === 'login.locked') {
    return 'locked';
  }
  if (action === 'logout') {
    return 'logout';
  }
  return 'failed';
}

function sessionPublicId(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex').slice(0, 16);
}

function displayNameOf(
  username: string | null,
  nameByUsername: ReadonlyMap<string, string>,
): string {
  if (!username) {
    return GUEST_NAME;
  }
  return nameByUsername.get(username) ?? username;
}

function toSessionView(
  session: SessionAdminRecord,
  nameByUsername: ReadonlyMap<string, string>,
  callerToken: string,
  machineLabels: ReadonlyMap<string, string>,
) {
  return {
    id: sessionPublicId(session.token),
    username: session.username,
    name: nameByUsername.get(session.username) ?? session.username,
    ip: session.ip,
    machineName: session.machineName,
    machineLabel: session.ip ? (machineLabels.get(session.ip) ?? null) : null,
    userAgentLabel: describeUserAgent(session.userAgent ?? ''),
    createdAt: toIsoOrNull(session.createdAt),
    lastSeenAt: toIsoOrNull(session.lastSeenAt),
    current: session.token === callerToken,
    viewAsBy: session.viewAsBy ?? null,
  };
}

function toMachineView(
  machine: MachineRow,
  nameByUsername: ReadonlyMap<string, string>,
  now: number,
) {
  const firstSeenAt = toIsoOrNull(machine.first_seen_at);
  const firstSeenMs = firstSeenAt ? Date.parse(firstSeenAt) : 0;
  return {
    ip: machine.ip,
    machineName: machine.machine_name,
    label: machine.label,
    firstSeenAt,
    lastSeenAt: toIsoOrNull(machine.last_seen_at),
    lastUsername: machine.last_username,
    lastUserName: displayNameOf(machine.last_username, nameByUsername),
    userAgentLabel: describeUserAgent(machine.user_agent ?? ''),
    hitsToday: machine.hits_today,
    isNew: firstSeenMs > 0 && firstSeenMs >= now - NEW_MACHINE_WINDOW_MS,
    blocked: machine.blocked,
  };
}

function resolveNameByUsername(accounts: readonly AccountAdminRecord[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const account of accounts) {
    if (account.username && typeof account.name === 'string' && account.name.trim()) {
      map.set(account.username, account.name);
    }
  }
  return map;
}

function computeForwardingOk(
  todayIps: readonly string[],
  sessions: readonly SessionAdminRecord[],
  midnightMs: number,
): boolean {
  if (todayIps.length !== 1 || !isLoopback(todayIps[0] ?? '')) {
    return true;
  }
  const activeUsernames = new Set<string>();
  for (const session of sessions) {
    if (typeof session.lastSeenAt === 'number' && session.lastSeenAt >= midnightMs) {
      activeUsernames.add(session.username);
    }
  }
  return activeUsernames.size < 2;
}

export function buildAdminAccessRouter(options: AdminRouterOptions): Router {
  const router = express.Router();
  const authStore = options.authStore ?? null;
  const store: AccessStore | null = options.pool ? createAccessStore(options.pool) : null;

  router.get('/access', async (req, res) => {
    const account = await requireAccountManage(req, res, authStore);
    if (!account) {
      return;
    }
    if (!store || !authStore?.listSessions) {
      sendAdminError(res, 501, 'postgres_only', 'Tính năng này chỉ có trên hệ thống PostgreSQL.');
      return;
    }

    try {
      const now = Date.now();
      const callerToken = readSessionTokenFromRequest(req) ?? '';
      const [machines, todayIps, failedLoginsToday, newMachines, machineLabels, sessions, accounts] =
        await Promise.all([
          store.readMachines(now),
          store.readTodayIps(now),
          store.countFailedLoginsToday(now),
          store.countNewMachines(now),
          store.readMachineLabels(),
          authStore.listSessions(),
          typeof authStore.listAccounts === 'function' ? authStore.listAccounts() : Promise.resolve([]),
        ]);

      const nameByUsername = resolveNameByUsername(accounts as AccountAdminRecord[]);
      const sessionViews = sessions.map((session) =>
        toSessionView(session, nameByUsername, callerToken, machineLabels),
      );
      const machineViews = machines.map((machine) => toMachineView(machine, nameByUsername, now));

      res.json({
        ok: true,
        summary: {
          sessions: sessionViews.length,
          machinesToday: todayIps.length,
          failedLoginsToday,
          newMachines,
        },
        forwarding: { ok: computeForwardingOk(todayIps, sessions, vietnamMidnightMs(now)) },
        sessions: sessionViews,
        machines: machineViews,
      });
    } catch (error) {
      console.error('admin access snapshot failed', error);
      sendAdminError(res, 500, 'internal_error', 'Failed to read the access snapshot.');
    }
  });

  router.get('/access/logins', async (req, res) => {
    const account = await requireAccountManage(req, res, authStore);
    if (!account) {
      return;
    }
    if (!store) {
      sendAdminError(res, 501, 'postgres_only', 'Tính năng này chỉ có trên hệ thống PostgreSQL.');
      return;
    }

    try {
      const limitRaw = Number(req.query?.limit);
      const limit =
        Number.isFinite(limitRaw) && limitRaw > 0
          ? Math.min(Math.trunc(limitRaw), LOGINS_MAX_LIMIT)
          : LOGINS_DEFAULT_LIMIT;
      const before = parseLoginsBefore(req.query?.before);
      const [rows, machineLabels] = await Promise.all([
        store.readLoginEvents({ beforeAt: before.at, beforeId: before.id, limit }),
        store.readMachineLabels(),
      ]);

      const items = rows.map((row) => {
        const at = toIsoOrNull(row.occurred_at);
        return {
          id: `${row.id}`,
          at,
          username: row.actor_username ?? row.subject,
          result: loginResultOf(row.action),
          ip: row.ip,
          machineName: row.machine_name,
          machineLabel: row.ip ? (machineLabels.get(row.ip) ?? null) : null,
          userAgentLabel: describeUserAgent(row.user_agent ?? ''),
        };
      });

      const last = rows[rows.length - 1];
      const nextBefore =
        rows.length >= limit && last
          ? formatLoginsBefore(toIsoOrNull(last.occurred_at) ?? '', last.id)
          : null;

      res.json({ ok: true, items, nextBefore });
    } catch (error) {
      console.error('admin access logins failed', error);
      sendAdminError(res, 500, 'internal_error', 'Failed to read the login history.');
    }
  });

  router.patch('/machines/:ip', async (req, res) => {
    const account = await requireAccountManage(req, res, authStore);
    if (!account) {
      return;
    }
    if (!store || !options.pool) {
      sendAdminError(res, 501, 'postgres_only', 'Tính năng này chỉ có trên hệ thống PostgreSQL.');
      return;
    }

    try {
      const pool = options.pool;
      const ip = `${req.params?.ip ?? ''}`.trim();
      const body = (req.body ?? {}) as { label?: unknown; blocked?: unknown };
      const hasLabel = Object.prototype.hasOwnProperty.call(body, 'label');
      const hasBlocked = Object.prototype.hasOwnProperty.call(body, 'blocked');
      if (!ip || (!hasLabel && !hasBlocked)) {
        sendAdminError(res, 400, 'invalid_request', 'Yêu cầu không hợp lệ.');
        return;
      }

      let label: string | null | undefined;
      if (hasLabel) {
        if (body.label !== null && typeof body.label !== 'string') {
          sendAdminError(res, 400, 'invalid_request', 'Yêu cầu không hợp lệ.');
          return;
        }
        const trimmed = typeof body.label === 'string' ? body.label.trim() : '';
        if (trimmed.length > LABEL_MAX_LENGTH) {
          sendAdminError(res, 400, 'invalid_request', 'Yêu cầu không hợp lệ.');
          return;
        }
        label = trimmed ? trimmed : null;
      }

      if (hasBlocked && typeof body.blocked !== 'boolean') {
        sendAdminError(res, 400, 'invalid_request', 'Yêu cầu không hợp lệ.');
        return;
      }
      const blocked = hasBlocked ? (body.blocked as boolean) : undefined;

      if (blocked === true) {
        if (isLoopback(ip)) {
          sendAdminError(res, 409, 'block_forbidden', BLOCK_LOOPBACK_MESSAGE);
          return;
        }
        const callerIp = readClientNetwork(req).ip;
        if (callerIp && callerIp === ip) {
          sendAdminError(res, 409, 'block_forbidden', BLOCK_OWN_MESSAGE);
          return;
        }
        const now = Date.now();
        const sessions =
          typeof authStore?.listSessions === 'function' ? await authStore.listSessions() : [];
        const todayIps = await store.readTodayIps(now);
        if (!computeForwardingOk(todayIps, sessions, vietnamMidnightMs(now))) {
          sendAdminError(res, 409, 'block_forbidden', BLOCK_FORWARDING_MESSAGE);
          return;
        }
      }

      const machineResult = await pool.query(READ_MACHINE_NAMES_SQL, [ip]);
      const machineRow = (machineResult.rows ?? [])[0] as
        | { label?: unknown; machine_name?: unknown }
        | undefined;
      const currentLabel = typeof machineRow?.label === 'string' && machineRow.label.trim() ? machineRow.label : null;
      const currentName =
        typeof machineRow?.machine_name === 'string' && machineRow.machine_name.trim() ? machineRow.machine_name : null;
      const network = readClientNetwork(req);

      if (label !== undefined) {
        await pool.query(UPSERT_MACHINE_LABEL_SQL, [ip, label]);
        await options.events?.record({
          area: 'access',
          action: 'machine.named',
          actor: account.username,
          subject: ip,
          summary: label ? `Đặt tên máy ${ip}: ${label}` : `Đặt tên máy ${ip}: `,
          ip: network.ip,
          userAgent: network.userAgent,
        });
      }

      if (blocked !== undefined) {
        const blockedAt = blocked ? new Date().toISOString() : null;
        const blockedBy = blocked ? account.username : null;
        await pool.query(UPSERT_MACHINE_BLOCKED_SQL, [ip, blocked, blockedAt, blockedBy]);
        const identity = machineIdentityOf(currentLabel, currentName, ip);
        await options.events?.record({
          area: 'access',
          action: blocked ? 'machine.blocked' : 'machine.unblocked',
          actor: account.username,
          subject: ip,
          summary: blocked ? `Chặn máy ${identity}` : `Bỏ chặn máy ${identity}`,
          ip: network.ip,
          userAgent: network.userAgent,
        });
        if (typeof options.machineBlockReload === 'function') {
          await options.machineBlockReload();
        }
      }

      res.json({ ok: true });
    } catch (error) {
      console.error('admin machine patch failed', error);
      sendAdminError(res, 500, 'internal_error', 'Failed to update the machine.');
    }
  });

  router.delete('/sessions/:id', async (req, res) => {
    const account = await requireAccountManage(req, res, authStore);
    if (!account) {
      return;
    }
    if (!authStore?.listSessions || typeof authStore.deleteSession !== 'function') {
      sendAdminError(res, 501, 'postgres_only', 'Tính năng này chỉ có trên hệ thống PostgreSQL.');
      return;
    }

    try {
      const id = `${req.params?.id ?? ''}`.trim();
      const sessions = await authStore.listSessions();
      const victim = sessions.find((session) => sessionPublicId(session.token) === id);
      if (!victim) {
        sendAdminError(res, 404, 'not_found', SESSION_NOT_FOUND_MESSAGE);
        return;
      }

      const callerToken = readSessionTokenFromRequest(req) ?? '';
      if (victim.token === callerToken) {
        sendAdminError(res, 409, 'self_forbidden', SELF_FORBIDDEN_MESSAGE);
        return;
      }

      await authStore.deleteSession(victim.token);

      const machineLabels = store ? await store.readMachineLabels() : new Map<string, string>();
      const label = victim.ip ? (machineLabels.get(victim.ip) ?? null) : null;
      const identity = machineIdentityOf(label, victim.machineName ?? null, victim.ip ?? '');
      const network = readClientNetwork(req);
      await options.events?.record({
        area: 'account',
        action: 'session.revoked',
        actor: account.username,
        subject: victim.username,
        summary: `Đăng xuất ${victim.username} khỏi máy ${identity}`,
        ip: network.ip,
        userAgent: network.userAgent,
      });

      res.json({ ok: true });
    } catch (error) {
      console.error('admin session delete failed', error);
      sendAdminError(res, 500, 'internal_error', 'Failed to end the session.');
    }
  });

  return router;
}
