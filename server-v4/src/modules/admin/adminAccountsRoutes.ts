import crypto from 'node:crypto';

import express, { type Router } from 'express';

import {
  ACCOUNT_PERMISSION_KEYS,
  getPermissionTemplate,
  normalizeRoleKey,
  ROLE_LABELS,
} from '../../../../packages/domain/src/accountRoles.js';
import { vietnamYmd } from '../../../../packages/domain/src/ruleTimeline.js';
import { describeUserAgent } from '../../http/clientNetwork.js';
import { readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import { toUsernameKey } from '../auth/authShared.js';
import type { AccountAdminRecord, SessionAdminRecord } from '../auth/authTypes.js';
import type { AdminRouterOptions } from './adminRoutes.js';
import { fetchLogPage } from './adminLogRoutes.js';
import { requireAccountManage, sendAdminError, sendPostgresOnly } from './adminHttp.js';

// admin-area-upgrade B1 (design 9): GET /api/v4/admin/accounts va
// GET /api/v4/admin/accounts/:username. Moi route deu qua requireAccountManage —
// chi tai khoan co quyen accountManage (boolean that) moi doc duoc.

function diffPermissions(account: AccountAdminRecord): { extra: string[]; missing: string[]; permissionCount: number } {
  const template = getPermissionTemplate(account.role) as Record<string, boolean>;
  const granted = (account.permissions ?? {}) as Record<string, unknown>;
  const extra: string[] = [];
  const missing: string[] = [];
  let permissionCount = 0;

  for (const key of ACCOUNT_PERMISSION_KEYS) {
    const held = granted[key] === true;
    const inTemplate = template[key] === true;
    if (held) {
      permissionCount += 1;
    }
    if (held && !inTemplate) {
      extra.push(key);
    }
    if (!held && inTemplate) {
      missing.push(key);
    }
  }

  return { extra, missing, permissionCount };
}

function toAccountView(account: AccountAdminRecord, sessionCount: number) {
  const { extra, missing, permissionCount } = diffPermissions(account);
  return {
    username: account.username,
    name: account.name,
    role: account.role,
    roleLabel: ROLE_LABELS[normalizeRoleKey(account.role)] ?? account.role,
    status: account.status,
    memberId: account.memberId,
    memberName: account.memberName,
    teamName: account.teamName,
    permissions: account.permissions,
    permissionCount,
    extra,
    missing,
    lastLoginAt: account.lastLoginAt,
    mustChangePassword: account.mustChangePassword,
    lockedUntil: account.lockedUntil,
    sessionCount,
  };
}

function countLiveSessions(sessions: readonly SessionAdminRecord[], username: string, now: number): number {
  return sessions.filter((session) => session.username === username && session.expiresAt > now).length;
}

// design 7.4: id cua session la 16 ky tu hex dau cua sha256(token) —
// token khong bao gio roi khoi server.
function sessionPublicId(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex').slice(0, 16);
}

function toSessionView(
  session: SessionAdminRecord,
  account: AccountAdminRecord,
  callerToken: string,
  machineLabelByIp: ReadonlyMap<string, string | null>,
) {
  return {
    id: sessionPublicId(session.token),
    username: session.username,
    name: account.name,
    ip: session.ip,
    machineName: session.machineName,
    machineLabel: session.ip ? (machineLabelByIp.get(session.ip) ?? null) : null,
    userAgentLabel: describeUserAgent(session.userAgent ?? ''),
    createdAt: new Date(session.createdAt).toISOString(),
    lastSeenAt: session.lastSeenAt == null ? null : new Date(session.lastSeenAt).toISOString(),
    current: session.token === callerToken,
    viewAsBy: session.viewAsBy,
  };
}

// design 5.2 rule 8: nhan vien "dang trong to" = co dong team_memberships ma
// valid_during chua hom nay; chi tinh tai khoan active/locked la "da co tai khoan".
const READ_CURRENT_TEAM_MEMBERS_SQL =
  'SELECT m.legacy_member_id AS member_id, m.full_name AS name, t.name AS team_name ' +
  'FROM team_memberships ms ' +
  'JOIN team_members m ON m.id = ms.member_id ' +
  'JOIN teams t ON t.id = ms.team_id ' +
  'WHERE ms.valid_during @> $1::date ' +
  'ORDER BY t.name, m.full_name, m.legacy_member_id';

type StaffRow = { member_id: unknown; name: unknown; team_name: unknown };

async function readStaffWithoutAccount(
  options: AdminRouterOptions,
  accounts: readonly AccountAdminRecord[],
): Promise<Array<{ memberId: string; name: string; teamName: string }>> {
  if (!options.pool) {
    return [];
  }

  const result = await options.pool.query(READ_CURRENT_TEAM_MEMBERS_SQL, [vietnamYmd(new Date())]);
  const linkedMemberIds = new Set(
    accounts
      .filter((account) => (account.status === 'active' || account.status === 'locked') && account.memberId)
      .map((account) => account.memberId),
  );

  const seen = new Set<string>();
  const staff: Array<{ memberId: string; name: string; teamName: string }> = [];
  for (const row of (result.rows ?? []) as StaffRow[]) {
    const memberId = `${row.member_id ?? ''}`;
    if (!memberId || linkedMemberIds.has(memberId) || seen.has(memberId)) {
      continue;
    }
    seen.add(memberId);
    staff.push({
      memberId,
      name: `${row.name ?? ''}`,
      teamName: `${row.team_name ?? ''}`,
    });
  }
  return staff;
}

async function readMachineLabels(
  options: AdminRouterOptions,
  ips: readonly string[],
): Promise<Map<string, string | null>> {
  const labels = new Map<string, string | null>();
  if (!options.pool || ips.length === 0) {
    return labels;
  }

  const result = await options.pool.query('SELECT ip, label FROM access_machines WHERE ip = ANY($1::text[])', [
    [...new Set(ips)],
  ]);
  for (const row of (result.rows ?? []) as Array<{ ip: unknown; label: unknown }>) {
    labels.set(`${row.ip ?? ''}`, typeof row.label === 'string' ? row.label : null);
  }
  return labels;
}

export function buildAdminAccountsRouter(options: AdminRouterOptions): Router {
  const router = express.Router();

  router.get('/', async (req, res) => {
    const actor = await requireAccountManage(req, res, options.authStore);
    if (!actor) {
      return;
    }

    const store = options.authStore;
    if (typeof store?.listAllAccounts !== 'function') {
      // Tinh nang nay can ban ghi day du moi trang thai — chi PostgresAuthStore co.
      sendPostgresOnly(res);
      return;
    }

    try {
      const now = Date.now();
      const accounts = await store.listAllAccounts();
      const sessions = typeof store.listSessions === 'function' ? await store.listSessions() : [];
      const staffWithoutAccount = await readStaffWithoutAccount(options, accounts);

      res.json({
        ok: true,
        accounts: accounts.map((account) => toAccountView(account, countLiveSessions(sessions, account.username, now))),
        staffWithoutAccount,
        holders: accounts.filter((account) => account.status === 'active' && account.permissions?.accountManage === true).length,
      });
    } catch (error) {
      console.error('admin accounts list failed', error);
      sendAdminError(res, 500, 'internal_error', 'Failed to read admin accounts.');
    }
  });

  router.get('/:username', async (req, res) => {
    const actor = await requireAccountManage(req, res, options.authStore);
    if (!actor) {
      return;
    }

    const store = options.authStore;
    if (typeof store?.listAllAccounts !== 'function') {
      sendPostgresOnly(res);
      return;
    }

    try {
      const now = Date.now();
      const accounts = await store.listAllAccounts();
      const requestedKey = toUsernameKey(req.params.username);
      const account = accounts.find((entry) => toUsernameKey(entry.username) === requestedKey) ?? null;
      if (!account) {
        sendAdminError(res, 404, 'not_found', 'Không tìm thấy tài khoản.');
        return;
      }

      const allSessions = typeof store.listSessions === 'function' ? await store.listSessions() : [];
      const liveSessions = allSessions.filter((session) => session.username === account.username && session.expiresAt > now);
      const machineLabels = await readMachineLabels(
        options,
        liveSessions.map((session) => session.ip).filter((ip): ip is string => typeof ip === 'string' && ip.length > 0),
      );
      const callerToken = readSessionTokenFromRequest(req);

      // B2 (design 9): 10 muc nhat ky moi nhat cua chinh username nay. Caller da qua
      // requireAccountManage nen luon co accountManage — includeAuthAccess = true (L10).
      const recent = await fetchLogPage(options, {
        filters: { actor: account.username, includeAuthAccess: true },
        before: null,
        limit: 10,
      });

      res.json({
        ok: true,
        account: toAccountView(account, liveSessions.length),
        sessions: liveSessions.map((session) => toSessionView(session, account, callerToken, machineLabels)),
        recentActivity: recent.items,
      });
    } catch (error) {
      console.error('admin account detail failed', error);
      sendAdminError(res, 500, 'internal_error', 'Failed to read the admin account.');
    }
  });

  return router;
}
