import { buildReportingReadModels, resolveReportingRule } from '@kpi/backend-shared/reporting';

import {
  ACCOUNT_PERMISSION_KEYS,
  ADMIN_ROLE,
  DEFAULT_ROLE,
  getPermissionTemplate,
  mergePermissions,
  normalizeRoleKey,
  ROLE_LABELS,
} from '../../packages/domain/src/accountRoles.js';
import {
  getPasswordMinLengthMessage,
  MIN_PASSWORD_LENGTH,
} from '../../packages/domain/src/passwordPolicy.js';

import {
  deleteReportSchedule,
  getDeclRows,
  getKpiAdjustments,
  getReportSchedules,
  getTeamRoster,
  saveReportSchedule,
} from '../../src/lib/store.js';

import { filterDeclRows, normalizeDeclSearchFilters } from '../../packages/domain/src/declSearch.js';

import { loadRuleSets, loadRules } from '../../src/lib/rules.js';



export function jsonResponse(payload, status = 200) {

  return {

    ok: status >= 200 && status < 300,

    status,

    json: async () => payload,

  };

}



export function createDefaultAccountsState() {

  const adminPermissions = getPermissionTemplate(ADMIN_ROLE);

  const staffPermissions = {
    ...getPermissionTemplate(DEFAULT_ROLE),
    importEdit: true,
  };

  const accounts = [

    { username: 'admin', role: 'admin', name: 'Quản trị viên', permissions: adminPermissions },

    { username: 'nhanvien', role: 'staff', name: 'Nhân viên', permissions: staffPermissions },

  ];

  const passwords = new Map([

    ['admin', 'admin123'],

    ['nhanvien', '12345678'],

  ]);

  const sharedStorage = new Map();

  return { accounts, passwords, currentUser: null, sharedStorage };

}

function normalizePermissions(permissions, role) {

  const normalizedRole = normalizeRoleKey(role);

  const base = getPermissionTemplate(normalizedRole);

  const result = { ...base };

  if (permissions && typeof permissions === 'object') {

    for (const key of Object.keys(base)) {

      if (key === 'reportsExport') {

        result[key] = permissions[key] !== false;

      } else {

        result[key] = !!permissions[key];

      }

    }

  }

  if (normalizedRole === ADMIN_ROLE) {

    result.accountManage = true;

  }

  return result;

}

function normalizeText(value) {

  return typeof value === 'string' ? value.trim() : '';

}

function sanitizeAccount(account) {

  if (!account) {

    return null;

  }

  const username = normalizeText(account.username);

  const role = normalizeRoleKey(account.role);

  return {
    username,
    role,
    name: normalizeText(account.name) || username,
    permissions: normalizePermissions(account.permissions, role),
    memberId: normalizeText(account.memberId),
    memberName: normalizeText(account.memberName),
    teamId: normalizeText(account.teamId),
    teamName: normalizeText(account.teamName),
  };

}

function listClientAccounts(state) {

  return state.accounts.map((account) => sanitizeAccount(account)).filter(Boolean);

}

function findAccountIndex(state, usernameInput) {

  const username = normalizeText(usernameInput).toLowerCase();

  return state.accounts.findIndex((account) => normalizeText(account.username).toLowerCase() === username);

}

function extractAccountUsername(path) {

  const parts = String(path || '')
    .split('/')
    .filter(Boolean)
    .map((part) => decodeURIComponent(part));

  const accountsIndex = parts.findIndex((part) => part === 'accounts');

  if (accountsIndex < 0 || accountsIndex + 1 >= parts.length) {

    return '';

  }

  return parts[accountsIndex + 1];

}

function parseSearchParams(url) {

  try {

    return new URL(url, 'http://localhost').searchParams;

  } catch {

    return new URLSearchParams();

  }

}

function buildReportingQuery(url) {

  const params = parseSearchParams(url);

  const requestedLimit = Number(params.get('limit'));

  return {

    from: normalizeText(params.get('from')),

    to: normalizeText(params.get('to')),

    ruleId: normalizeText(params.get('ruleId')),

    limit:

      Number.isFinite(requestedLimit) && requestedLimit > 0

        ? Math.trunc(requestedLimit)

        : undefined,

  };

}

function resolveReportingRules(ruleId) {

  const collection = loadRuleSets();

  const selected = resolveReportingRule(collection, ruleId);

  if (normalizeText(ruleId) && !selected) {

    throw new Error('Không tìm thấy bộ quy tắc KPI cần xem báo cáo.');

  }

  return selected || loadRules();

}

function buildMockScheduleAggregateStatus() {

  const datedRows = getDeclRows()
    .map((row) => normalizeText(row?.date))
    .filter(Boolean)
    .sort();

  if (!datedRows.length) {

    return {

      available: false,

      generatedAt: '',

      queryKey: '',

      total: 0,

      range: {

        from: '',

        to: '',

      },

    };

  }

  const lastDate = datedRows[datedRows.length - 1];

  const match = /^(\d{4})-(\d{2})-\d{2}$/.exec(lastDate);

  if (!match) {

    return {

      available: false,

      generatedAt: '',

      queryKey: '',

      total: 0,

      range: {

        from: '',

        to: '',

      },

    };

  }

  const year = Number(match[1]);

  const monthIndex = Number(match[2]) - 1;

  const lastDayOfMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

  const from = `${match[1]}-${match[2]}-01`;

  const to = `${match[1]}-${match[2]}-${String(lastDayOfMonth).padStart(2, '0')}`;

  return {

    available: true,

    generatedAt: `${to}T00:00:00.000Z`,

    queryKey: `mock-default-${from}-${to}`,

    total: 1,

    range: {

      from,

      to,

    },

  };

}

function buildReportingViewPayload(url) {

  const query = buildReportingQuery(url);

  return buildReportingReadModels(getDeclRows(), {

    roster: getTeamRoster(),

    rules: resolveReportingRules(query.ruleId),

    from: query.from,

    to: query.to,

    adjustments: getKpiAdjustments(),

    limit: query.limit,

  });

}

function createReportingViewHandler(slice, errorMessage = 'Không thể tải báo cáo KPI') {

  return ({ url }) => {

    try {

      const reporting = buildReportingViewPayload(url);

      return jsonResponse({ ok: true, data: slice ? reporting[slice] : reporting });

    } catch (error) {

      return jsonResponse({ ok: false, error: error?.message || errorMessage }, 400);

    }

  };

}



const DECL_STORAGE_KEY = 'decl_rows_v1';

function readStoredDeclRows(state) {
  return safeParse(state.sharedStorage.get(DECL_STORAGE_KEY), []) || [];
}

function mockDeclKey(row) {
  const digits = String(row?.so_tk_full || row?.so_tk || '').replace(/\D/g, '').slice(-11).padStart(11, '0');
  return `${digits}_${row?.nhanh ?? ''}`;
}

// Giả lập server v4 ghi vào decl_rows_v1 để luồng refreshDeclRowsFromServer đọc lại được.
function commitFileRowsToStorage(state, init) {
  const body = safeParse(init?.body, {});
  const incoming = Array.isArray(body?.rows) ? body.rows : [];
  const stored = readStoredDeclRows(state);
  let imported = 0;
  let updated = 0;
  for (const row of incoming) {
    const next = { ...row, so_tk_full: row.so_tk, so_tk: mockDeclKey(row).split('_')[0] };
    const index = stored.findIndex((entry) => mockDeclKey(entry) === mockDeclKey(next));
    if (index === -1) {
      stored.push(next);
      imported += 1;
    } else {
      stored[index] = { ...stored[index], ...next };
      updated += 1;
    }
  }
  state.sharedStorage.set(DECL_STORAGE_KEY, JSON.stringify(stored));
  return jsonResponse({
    ok: true,
    result: { fetched: incoming.length, imported, updated, skipped: 0, reviewLocked: 0, runAt: new Date().toISOString() },
  });
}

function setReviewedInStorage(state, init, reviewed) {
  const body = safeParse(init?.body, {});
  const keys = new Set(Array.isArray(body?.keys) ? body.keys : []);
  const stored = readStoredDeclRows(state);
  let count = 0;
  const next = stored.map((row) => {
    if (!keys.has(mockDeclKey(row)) || Boolean(row.reviewed) === reviewed) return row;
    count += 1;
    return { ...row, reviewed };
  });
  state.sharedStorage.set(DECL_STORAGE_KEY, JSON.stringify(next));
  return jsonResponse({ ok: true, result: { updated: count } });
}
// cng-qiy9: mock GET /api/v4/admin/* cho khu Quan tri. Handler doc `state.adminSeed` luc co request
// (seedVisualAdmin trong tests/playwright/screenMocks.js ghi vao do), nen beforeEach cua spec seed duoc
// sau khi fixture da gan route. Chua seed thi tra { ok: true } y nhu route chua mock truoc day, de cac
// spec khac khong doi hanh vi. Phan trang/loc lam theo may chu that (adminLogRoutes, adminAccessRoutes).
const ADMIN_VN_OFFSET_MS = 7 * 60 * 60 * 1000;

function adminSeedOf(state) {
  return state?.adminSeed && typeof state.adminSeed === 'object' ? state.adminSeed : null;
}

function adminReply(state, build) {
  const seed = adminSeedOf(state);
  if (!seed) return jsonResponse({ ok: true });
  return jsonResponse(structuredClone({ ok: true, ...build(seed) }));
}

function adminVietnamDay(iso) {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? new Date(ms + ADMIN_VN_OFFSET_MS).toISOString().slice(0, 10) : '';
}

function adminLimit(params, fallback, max) {
  const parsed = Number.parseInt(params.get('limit') || '', 10);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.min(parsed, max) : fallback;
}

// Nhat ky: moi nhat truoc, cursor `<at>|<id>` (logMerge.ts), q ngan hon 2 ky tu bi bo qua.
function adminLogPage(seed, url) {
  const params = parseSearchParams(url);
  const q = normalizeText(params.get('q')).toLowerCase();
  const area = normalizeText(params.get('area'));
  const actor = normalizeText(params.get('actor'));
  const from = normalizeText(params.get('from'));
  const to = normalizeText(params.get('to'));
  const before = normalizeText(params.get('before'));
  const limit = adminLimit(params, 50, 100);
  const separator = before.indexOf('|');
  const cursor = separator > 0 ? { at: before.slice(0, separator), id: before.slice(separator + 1) } : null;

  const matched = seed.log
    .filter((item) => {
      if (area && item.area !== area) return false;
      if (actor && (item.actor || 'system') !== actor) return false;
      const day = adminVietnamDay(item.at);
      if (from && day < from) return false;
      if (to && day > to) return false;
      if (q.length >= 2) {
        const haystack = [item.summary, item.actorName, item.areaLabel, item.subject?.label ?? ''].join(' ').toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      if (cursor) {
        if (item.at !== cursor.at) return item.at < cursor.at;
        return item.id < cursor.id;
      }
      return true;
    })
    .sort((a, b) => (a.at !== b.at ? (a.at < b.at ? 1 : -1) : a.id < b.id ? 1 : -1));
  const items = matched.slice(0, limit);
  const last = items[items.length - 1];
  return { items, nextBefore: matched.length > limit && last ? `${last.at}|${last.id}` : null };
}

// Lich su dang nhap: moi nhat truoc, cursor `<ms>|<id so>` (adminAccessRoutes.ts). Server tra cursor khi
// du `limit` dong, nen trang cuoi dung bang limit van co cursor — giu nguyen de hanh vi giong that.
function adminLoginsPage(seed, url) {
  const params = parseSearchParams(url);
  const limit = adminLimit(params, 50, 200);
  const [msText, idText] = normalizeText(params.get('before')).split('|');
  const beforeMs = Number(msText);
  const beforeId = Number(idText);
  const hasCursor = Number.isFinite(beforeMs) && beforeMs > 0 && Number.isFinite(beforeId) && beforeId >= 0;
  const items = seed.logins
    .filter((item) => {
      if (!hasCursor) return true;
      const at = Date.parse(item.at);
      return at < beforeMs || (at === beforeMs && Number(item.id) < beforeId);
    })
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || Number(b.id) - Number(a.id))
    .slice(0, limit);
  const last = items[items.length - 1];
  return { items, nextBefore: items.length >= limit && last ? `${Date.parse(last.at)}|${last.id}` : null };
}

// Hop thu chuong: loc giong adminOverviewRoutes (admin co accountManage + xem muc Tinh trang).
function adminInbox(seed) {
  const items = seed.overview.todos.filter(
    (todo) => todo.level === 'incident' || todo.id === 'new-machine-login' || todo.id === 'account-departed',
  );
  return { items, count: items.length };
}

const MOCK_TEMPORARY_PASSWORD = 'Tam!pw01';

function apiErrorResponse(status, code, message) {
  return jsonResponse({ ok: false, error: { code, message } }, status);
}

function usernameKey(value) {
  return normalizeText(value).toLowerCase();
}

function adminAccountsBundle(state) {
  const seed = adminSeedOf(state);
  return seed?.accounts && typeof seed.accounts === 'object' ? seed.accounts : null;
}

function findAdminAccountRowIndex(state, usernameInput) {
  const bundle = adminAccountsBundle(state);
  if (!bundle) return -1;
  const key = usernameKey(usernameInput);
  return bundle.accounts.findIndex((entry) => usernameKey(entry.username) === key);
}

function accountExistsActive(state, usernameInput) {
  const adminIndex = findAdminAccountRowIndex(state, usernameInput);
  if (adminIndex >= 0) {
    const status = adminAccountsBundle(state).accounts[adminIndex].status;
    return status === 'active' || status === 'locked';
  }
  return findAccountIndex(state, usernameInput) >= 0;
}

function diffAdminPermissionMeta(role, permissions) {
  const normalizedRole = normalizeRoleKey(role);
  const template = getPermissionTemplate(normalizedRole);
  const map = normalizePermissions(permissions, normalizedRole);
  const held = ACCOUNT_PERMISSION_KEYS.filter((key) => map[key] === true);
  return {
    permissions: map,
    permissionCount: held.length,
    extra: held.filter((key) => !template[key]),
    missing: ACCOUNT_PERMISSION_KEYS.filter((key) => template[key] && !map[key]),
  };
}

function sessionCountForAdminUser(state, username) {
  const seed = adminSeedOf(state);
  const sessions = seed?.access?.sessions;
  if (!Array.isArray(sessions)) return 0;
  return sessions.filter((session) => session.username === username).length;
}

function toAdminAccountRow(state, fields) {
  const role = normalizeRoleKey(fields.role);
  const { permissions, permissionCount, extra, missing } = diffAdminPermissionMeta(role, fields.permissions);
  return {
    username: normalizeText(fields.username),
    name: normalizeText(fields.name) || normalizeText(fields.username),
    role,
    roleLabel: ROLE_LABELS[role] ?? role,
    status: fields.status ?? 'active',
    memberId: fields.memberId ?? null,
    memberName: fields.memberName ?? null,
    teamName: fields.teamName ?? null,
    permissions,
    permissionCount,
    extra,
    missing,
    lastLoginAt: fields.lastLoginAt ?? null,
    mustChangePassword: fields.mustChangePassword === true,
    lockedUntil: fields.lockedUntil ?? null,
    sessionCount: sessionCountForAdminUser(state, fields.username),
  };
}

function recalcAdminHolders(state) {
  const bundle = adminAccountsBundle(state);
  if (!bundle) return;
  bundle.holders = bundle.accounts.filter(
    (account) => account.status === 'active' && account.permissions?.accountManage === true,
  ).length;
}

function syncAuthMirrorFromAdminRow(state, row, password) {
  const entry = sanitizeAccount({
    username: row.username,
    role: row.role,
    name: row.name,
    permissions: row.permissions,
    memberId: row.memberId,
    memberName: row.memberName,
    teamName: row.teamName,
  });
  const index = findAccountIndex(state, row.username);
  if (index >= 0) state.accounts[index] = entry;
  else state.accounts.push(entry);
  if (typeof password === 'string' && password.length > 0) {
    state.passwords.set(row.username, password);
  }
}

function updateAdminAccountRow(state, usernameInput, updater) {
  const index = findAdminAccountRowIndex(state, usernameInput);
  if (index < 0) return null;
  const bundle = adminAccountsBundle(state);
  const previous = bundle.accounts[index];
  const nextFields = updater(previous);
  const row = toAdminAccountRow(state, { ...previous, ...nextFields, username: previous.username });
  bundle.accounts[index] = row;
  recalcAdminHolders(state);
  syncAuthMirrorFromAdminRow(state, row);
  return row;
}

function readAdminAccountRow(state, usernameInput) {
  const index = findAdminAccountRowIndex(state, usernameInput);
  if (index < 0) return null;
  return adminAccountsBundle(state).accounts[index];
}

function adminRecentActivity(seed, username) {
  if (!Array.isArray(seed.log)) return [];
  return seed.log
    .filter((item) => (item.actor || '') === username)
    .slice(0, 10);
}

export function createAdminHandlers(state) {
  return {
    'GET /api/v4/admin/overview': () => adminReply(state, (seed) => seed.overview),
    'GET /api/v4/admin/inbox': () => adminReply(state, adminInbox),
    'GET /api/v4/admin/log': ({ url }) => adminReply(state, (seed) => adminLogPage(seed, url)),
    'GET /api/v4/admin/access': () => adminReply(state, (seed) => seed.access),
    'GET /api/v4/admin/access/logins': ({ url }) => adminReply(state, (seed) => adminLoginsPage(seed, url)),
    'GET /api/v4/admin/backups': () => adminReply(state, (seed) => seed.backups),
    'GET /api/v4/admin/accounts': () => adminReply(state, (seed) => seed.accounts),
    'GET /api/v4/admin/accounts/:username': ({ path }) => {
      const seed = adminSeedOf(state);
      if (!seed) return jsonResponse({ ok: true });
      const username = extractAccountUsername(path);
      const account = readAdminAccountRow(state, username);
      if (!account) {
        return apiErrorResponse(404, 'not_found', 'Không tìm thấy tài khoản.');
      }
      const sessions = Array.isArray(seed.access?.sessions)
        ? seed.access.sessions.filter((session) => session.username === account.username)
        : [];
      return jsonResponse({
        ok: true,
        account,
        sessions,
        recentActivity: adminRecentActivity(seed, account.username),
      });
    },
    'DELETE /api/v4/admin/sessions/:id': () => jsonResponse({ ok: true }),
    'POST /api/v4/admin/view-as': () => jsonResponse({ ok: true }),
  };
}

export function createDefaultHandlers(state) {

  return {

    ...createAdminHandlers(state),
    'PUT /api/v4/shared-sync/storage/:key': ({ url, init }) => {
      const key = decodeURIComponent(url.split('/').pop() || '');
      const body = safeParse(init?.body, {});
      const value = Object.prototype.hasOwnProperty.call(body, 'value') ? body.value : null;
      if (value === null) {
        state.sharedStorage.delete(key);
      } else {
        state.sharedStorage.set(key, value);
      }
      return jsonResponse({ ok: true });
    },
    'GET /api/v4/shared-sync/storage/:key': ({ url }) => {
      const key = decodeURIComponent(url.split('/').pop() || '');
      const raw = state.sharedStorage.has(key) ? state.sharedStorage.get(key) : null;
      return jsonResponse({ ok: true, raw, value: raw != null ? safeParse(raw, null) : null });
    },

    'GET /api/v4/reporting/view': createReportingViewHandler(),

    'GET /api/v4/reporting/schedules': () => {

      return jsonResponse({

        ok: true,

        data: {

          total: getReportSchedules().length,

          items: getReportSchedules(),

          aggregateStatus: buildMockScheduleAggregateStatus(),

        },

      });

    },
    'POST /api/v4/reporting/schedules': ({ init }) => {
      const body = safeParse(init?.body, {});
      const saved = saveReportSchedule(body, { actor: 'mock-api' });

      return jsonResponse({
        ok: true,
        data: {
          item: saved,
          total: getReportSchedules().length,
        },
      });
    },
    'DELETE /api/v4/reporting/schedules/:id': ({ url }) => {
      const scheduleId = normalisePath(url).split('/').filter(Boolean).pop() || '';
      const deleted = deleteReportSchedule(scheduleId, { actor: 'mock-api' });

      if (!deleted) {
        return jsonResponse({ ok: false, error: 'Không tìm thấy lịch báo cáo KPI' }, 404);
      }

      return jsonResponse({
        ok: true,
        data: {
          deleted: true,
          total: getReportSchedules().length,
        },
      });
    },

    'GET /api/v4/declarations/imports/search': ({ url }) => {

      let params;

      try {

        params = new URL(url, 'http://localhost').searchParams;

      } catch {

        params = new URLSearchParams();

      }

      const rawFilters = {};

      for (const [key, value] of params.entries()) {

        if (rawFilters[key]) {

          const existing = rawFilters[key];

          rawFilters[key] = Array.isArray(existing) ? [...existing, value] : [existing, value];

        } else {

          rawFilters[key] = value;

        }

      }

      const filters = normalizeDeclSearchFilters(rawFilters);

      const allRows = getDeclRows();

      const sample = Array.isArray(allRows) ? allRows.slice(0, 2000) : [];

      const rows = filterDeclRows(sample, filters);

      const DEFAULT_PAGE_SIZE = 10;

      const MAX_PAGE_SIZE = 200;

      const requestedPage = Number(params.get('page'));

      const requestedPageSize = Number(params.get('pageSize'));

      const pageSizeCandidate =

        Number.isFinite(requestedPageSize) && requestedPageSize > 0

          ? Math.floor(requestedPageSize)

          : DEFAULT_PAGE_SIZE;

      const pageSize = Math.max(1, Math.min(pageSizeCandidate, MAX_PAGE_SIZE));

      const total = rows.length;

      const page = Number.isFinite(requestedPage) && requestedPage > 0 ? Math.floor(requestedPage) : 1;

      const maxPage = Math.max(1, Math.ceil(total / pageSize));

      const safePage = Math.min(page, maxPage);

      const offset = (safePage - 1) * pageSize;

      const pagedRows = rows.slice(offset, offset + pageSize);

      return jsonResponse({ ok: true, total, page: safePage, pageSize, rows: pagedRows });

    },

    'GET /api/v4/declarations/imports/deleted-declarations': () =>

      jsonResponse({

        ok: true,

        rows: [],

      }),

    'GET /api/import/ecus/config': () =>

      jsonResponse({

        ok: true,

        config: {

          enabled: false,

          schedule: '0 * * * *',

          rangeDays: 1,

          connection: { server: '', database: '', user: '', hasPassword: false },

        },

      }),

    'GET /api/v4/declarations/imports/ecus-config': () =>

      jsonResponse({

        ok: true,

        config: {

          enabled: false,

          schedule: '0 * * * *',

          rangeDays: 1,

          connection: { server: '', database: '', user: '', hasPassword: false },

        },

      }),

    'GET /api/v4/declarations/imports/ecus-status': () =>

      jsonResponse({

        ok: true,

        backend: { ok: true, state: 'online', checkedAt: new Date().toISOString() },

        database: { ok: true, state: 'ready', checkedAt: new Date().toISOString() },

      }),

    'GET /api/import/alerts': () =>

      jsonResponse({

        ok: true,

        alerts: [],

        summary: { outstanding: 0, totalTracked: 0, lastEvaluatedAt: null },

      }),

    'GET /api/v4/declarations/imports/alerts': () =>

      jsonResponse({

        ok: true,

        alerts: [],

        summary: { outstanding: 0, totalTracked: 0, lastEvaluatedAt: null },

      }),

    'POST /api/import/alerts': () => jsonResponse({ ok: true, updated: [] }),

    'POST /api/import/ecus/run': () => jsonResponse({ ok: true, result: { imported: 0, fetched: 0, alerts: {} } }),

    'POST /api/v4/declarations/imports/ecus-commit': () =>
      jsonResponse({ ok: true, result: { imported: 0, fetched: 0, alerts: {} } }),

    'POST /api/import/ecus/preview': () =>

      jsonResponse({ ok: true, preview: { rows: [], limited: false, fetched: 0, range: { from: '', to: '' } } }),

    'POST /api/v4/declarations/imports/ecus-preview': () =>

      jsonResponse({ ok: true, preview: { rows: [], limited: false, fetched: 0, range: { from: '', to: '' } } }),

    'GET /api/v4/declarations/imports/co-codes': () =>
      jsonResponse({ ok: true, config: { whitelist: [], blacklist: [] } }),

    'GET /api/v4/declarations/imports/co-codes/catalog': () =>
      jsonResponse({
        ok: true,
        catalog: {
          range: { from: '2026-01-01', to: '2026-12-17' },
          codes: [
            { code: 'B01', lineCount: 100, declarationCount: 10 },
            { code: 'B05', lineCount: 50, declarationCount: 5 },
          ],
          noCodeLineCount: 200,
          totalLineCount: 350,
          fetchedAt: '2026-12-17T00:00:00.000Z',
        },
      }),

    'PUT /api/v4/declarations/imports/co-codes': ({ init }) =>
      jsonResponse({ ok: true, config: safeParse(init?.body, {})?.config || { whitelist: [], blacklist: [] } }),

    'GET /api/v4/declarations/imports/ecus-profiles': () =>
      jsonResponse({
        ok: true,
        profiles: [
          {
            id: 'default',
            name: 'Mặc định',
            isActive: true,
            connection: { server: '', database: 'ECUS5VNACCS', user: '', hasPassword: false, requestTimeout: 120, options: { encrypt: false, trustServerCertificate: true } },
            updatedAt: null,
            updatedBy: null,
          },
        ],
        activeProfileId: 'default',
      }),

    'POST /api/v4/declarations/imports/ecus-profiles': ({ init }) => {
      const body = safeParse(init?.body, {});
      const profile = {
        id: `profile-${Date.now()}`,
        name: body?.name || 'Hồ sơ mới',
        isActive: false,
        connection: body?.connection || {},
        updatedAt: null,
        updatedBy: null,
      };
      return jsonResponse({ ok: true, profile, profiles: [profile], activeProfileId: 'default' });
    },

    'PUT /api/v4/declarations/imports/ecus-profiles/:id': ({ params }) =>
      jsonResponse({
        ok: true,
        profile: { id: params?.id || 'default', name: 'Mặc định', isActive: true, connection: {}, updatedAt: null, updatedBy: null },
        profiles: [],
        activeProfileId: 'default',
      }),

    'DELETE /api/v4/declarations/imports/ecus-profiles/:id': () =>
      jsonResponse({ ok: true, profiles: [], activeProfileId: 'default' }),

    'POST /api/v4/declarations/imports/ecus-profiles/:id/activate': () =>
      jsonResponse({ ok: true, profiles: [], activeProfileId: 'default' }),

    'POST /api/v4/declarations/imports/ecus-profiles/:id/test': () =>
      jsonResponse({ ok: true, database: { ok: true } }),

    'POST /api/v4/declarations/imports/alerts/review': ({ init }) => setReviewedInStorage(state, init, true),

    'POST /api/v4/declarations/imports/alerts/unreview': ({ init }) => setReviewedInStorage(state, init, false),

    'POST /api/v4/declarations/imports/file-commit': ({ init }) => commitFileRowsToStorage(state, init),

    'GET /api/audit': () => jsonResponse({ ok: true, logs: [] }),

    'GET /api/v4/auth/accounts': () =>
      jsonResponse({
        ok: true,
        data: { accounts: listClientAccounts(state) },
        accounts: listClientAccounts(state),
      }),

    'POST /api/v4/auth/accounts': ({ init }) => {
      const body = safeParse(init?.body, {});
      const username = normalizeText(body?.username);
      if (!username) {
        return apiErrorResponse(400, 'invalid_request', 'Thiếu tài khoản cần tạo.');
      }
      if (accountExistsActive(state, username)) {
        return apiErrorResponse(409, 'conflict', 'Tài khoản đã tồn tại.');
      }

      const explicitPassword = normalizeText(body?.password);
      let temporaryPassword;
      let rawPassword = explicitPassword;
      if (!rawPassword) {
        temporaryPassword = MOCK_TEMPORARY_PASSWORD;
        rawPassword = temporaryPassword;
      } else if (rawPassword.length < MIN_PASSWORD_LENGTH) {
        return apiErrorResponse(400, 'invalid_request', getPasswordMinLengthMessage());
      }

      const role = normalizeRoleKey(body?.role);
      const permissions = mergePermissions(role, body?.permissions);
      const authAccount = sanitizeAccount({
        username,
        role,
        name: normalizeText(body?.name) || username,
        permissions,
        memberId: body?.memberId,
        memberName: body?.memberName,
        teamId: body?.teamId,
        teamName: body?.teamName,
      });

      state.accounts.push(authAccount);
      state.passwords.set(authAccount.username, rawPassword);

      const bundle = adminAccountsBundle(state);
      if (bundle) {
        const row = toAdminAccountRow(state, {
          username,
          name: authAccount.name,
          role,
          status: 'active',
          permissions,
          memberId: authAccount.memberId || null,
          memberName: authAccount.memberName || null,
          teamName: authAccount.teamName || null,
          mustChangePassword: true,
          lastLoginAt: null,
        });
        bundle.accounts.push(row);
        recalcAdminHolders(state);
        if (authAccount.memberId) {
          bundle.staffWithoutAccount = bundle.staffWithoutAccount.filter(
            (person) => person.memberId !== authAccount.memberId,
          );
        }
      }

      const accounts = listClientAccounts(state);
      const data = {
        account: { ...authAccount, mustChangePassword: true },
        accounts,
        ...(temporaryPassword ? { temporaryPassword } : {}),
      };
      return jsonResponse({ ok: true, data, account: data.account, accounts }, 201);
    },

    'PATCH /api/v4/auth/accounts/:username': ({ init, path }) => {
      const username = extractAccountUsername(path);
      const body = safeParse(init?.body, {});
      const hasField = (key) => Object.prototype.hasOwnProperty.call(body, key);
      const adminRow = readAdminAccountRow(state, username);
      const authIndex = findAccountIndex(state, username);

      if (!adminRow && authIndex < 0) {
        return apiErrorResponse(404, 'not_found', 'Không tìm thấy tài khoản.');
      }
      if (adminRow?.status === 'deleted') {
        return apiErrorResponse(404, 'not_found', 'Không tìm thấy tài khoản.');
      }

      const currentAuth = authIndex >= 0 ? state.accounts[authIndex] : sanitizeAccount(adminRow);
      const role = normalizeRoleKey(body?.role ?? currentAuth.role);
      const roleChanging = body?.role !== undefined && role !== normalizeRoleKey(currentAuth.role);
      let permissions;
      if (roleChanging) {
        permissions = getPermissionTemplate(role);
      } else if (body?.permissions && typeof body.permissions === 'object') {
        const basePermissions = adminRow?.permissions ?? currentAuth.permissions;
        permissions = mergePermissions(role, { ...basePermissions, ...body.permissions });
      } else {
        permissions = adminRow?.permissions ?? currentAuth.permissions;
      }

      const updated = sanitizeAccount({
        ...currentAuth,
        role,
        name: body?.name ?? currentAuth.name,
        permissions,
        memberId: hasField('memberId') ? body?.memberId : currentAuth.memberId,
        memberName: hasField('memberName') ? body?.memberName : currentAuth.memberName,
        teamId: hasField('teamId') ? body?.teamId : currentAuth.teamId,
        teamName: hasField('teamName') ? body?.teamName : currentAuth.teamName,
      });

      if (authIndex >= 0) state.accounts[authIndex] = updated;
      else state.accounts.push(updated);

      let statusPatch;
      if (body?.status === 'locked' || body?.status === 'active') {
        statusPatch = body.status;
      }

      if (adminRow) {
        updateAdminAccountRow(state, username, () => ({
          role,
          name: updated.name,
          permissions,
          memberId: updated.memberId || null,
          memberName: updated.memberName || null,
          teamName: updated.teamName || null,
          ...(statusPatch ? { status: statusPatch } : {}),
        }));
      }

      if (state.currentUser?.username === updated.username) {
        state.currentUser = updated;
      }

      const accounts = listClientAccounts(state);
      const account = readAdminAccountRow(state, username) ?? updated;
      return jsonResponse({ ok: true, data: { account, accounts }, account, accounts });
    },

    'POST /api/v4/auth/accounts/:username/password': ({ init, path }) => {
      const username = extractAccountUsername(path);
      const adminRow = readAdminAccountRow(state, username);
      const authIndex = findAccountIndex(state, username);
      if (!adminRow && authIndex < 0) {
        return apiErrorResponse(404, 'not_found', 'Không tìm thấy tài khoản.');
      }
      if (adminRow?.status === 'deleted') {
        return apiErrorResponse(404, 'not_found', 'Không tìm thấy tài khoản.');
      }

      const body = safeParse(init?.body, {});
      const explicitPassword = normalizeText(body?.password);
      let temporaryPassword;
      let rawPassword = explicitPassword;
      if (!rawPassword) {
        temporaryPassword = MOCK_TEMPORARY_PASSWORD;
        rawPassword = temporaryPassword;
      } else if (rawPassword.length < MIN_PASSWORD_LENGTH) {
        return apiErrorResponse(400, 'invalid_request', getPasswordMinLengthMessage());
      }

      if (authIndex >= 0) {
        state.passwords.set(state.accounts[authIndex].username, rawPassword);
      } else if (adminRow) {
        syncAuthMirrorFromAdminRow(state, adminRow, rawPassword);
      }

      if (adminRow) {
        updateAdminAccountRow(state, username, (previous) => ({
          ...previous,
          mustChangePassword: true,
        }));
      }

      const accounts = listClientAccounts(state);
      const authAccount = sanitizeAccount(adminRow ?? state.accounts[authIndex]);
      const data = {
        account: { ...authAccount, mustChangePassword: true },
        accounts,
        ...(temporaryPassword ? { temporaryPassword } : {}),
      };
      return jsonResponse({ ok: true, data, accounts });
    },

    'DELETE /api/v4/auth/accounts/:username': ({ path }) => {
      const username = extractAccountUsername(path);
      const adminRow = readAdminAccountRow(state, username);
      const authIndex = findAccountIndex(state, username);
      if (!adminRow && authIndex < 0) {
        return apiErrorResponse(404, 'not_found', 'Không tìm thấy tài khoản.');
      }
      if (adminRow?.status === 'deleted') {
        return apiErrorResponse(404, 'not_found', 'Không tìm thấy tài khoản.');
      }

      if (adminRow) {
        updateAdminAccountRow(state, username, () => ({ status: 'deleted' }));
      }

      if (state.currentUser && usernameKey(state.currentUser.username) === usernameKey(username)) {
        state.currentUser = null;
      }

      const accounts = listClientAccounts(state);
      return jsonResponse({ ok: true, data: { accounts }, accounts });
    },

    'POST /api/v4/auth/accounts/:username/restore': ({ path }) => {
      const username = extractAccountUsername(path);
      const adminRow = readAdminAccountRow(state, username);
      if (!adminRow || adminRow.status !== 'deleted') {
        return apiErrorResponse(404, 'not_found', 'Không tìm thấy tài khoản.');
      }
      updateAdminAccountRow(state, username, () => ({ status: 'active' }));
      const accounts = listClientAccounts(state);
      return jsonResponse({ ok: true, data: { accounts }, accounts });
    },

    'POST /api/v4/auth/login': ({ init }) => {

      const body = safeParse(init?.body, {});

      const username = String(body?.username || '').trim().toLowerCase();

      const password = String(body?.password || '');

      const account = state.accounts.find((entry) => entry.username.toLowerCase() === username);

      if (!account) {

        return jsonResponse(
          { ok: false, error: { code: 'invalid_credentials', message: 'Sai tên đăng nhập hoặc mật khẩu.' } },
          401,
        );

      }

      if (state.passwords.get(account.username) !== password) {

        return jsonResponse(
          { ok: false, error: { code: 'invalid_credentials', message: 'Sai tên đăng nhập hoặc mật khẩu.' } },
          401,
        );

      }

      state.currentUser = sanitizeAccount(account);

      return jsonResponse({
        ok: true,
        data: {
          user: state.currentUser,
          expiresAt: null,
        },
        user: state.currentUser,
        account: state.currentUser,
        expiresAt: null,
      });

    },

    'GET /api/v4/auth/session': () =>
      jsonResponse({
        ok: true,
        data: {
          user: state.currentUser,
          expiresAt: null,
        },
        user: state.currentUser,
        account: state.currentUser,
        expiresAt: null,
      }),

    'POST /api/v4/auth/logout': () => {

      state.currentUser = null;

      return jsonResponse({ ok: true });

    },

  };

}



export function safeParse(json, fallback) {

  try {

    return JSON.parse(json);

  } catch {

    return fallback;

  }

}



export function normalisePath(rawUrl) {

  try {

    const url = new URL(rawUrl, 'http://localhost');

    return url.pathname;

  } catch {

    return rawUrl.split('?')[0] || rawUrl;

  }

}



export function resolveHandler(map, method, path) {

  const normalizedPath = path.replace(/\/$/, '') || '/';

  const key = `${method} ${normalizedPath}`;

  if (map.has(key)) {

    return map.get(key);

  }

  if (map.has(normalizedPath)) {

    return map.get(normalizedPath);

  }

  const patternMatches = (patternPath, actualPath) => {

    const normalize = (value) => (value.replace(/\/$/, '') || '/').split('/').filter(Boolean);

    const patternParts = normalize(patternPath);
    const actualParts = normalize(actualPath);

    if (patternParts.length !== actualParts.length) {

      return false;

    }

    for (let index = 0; index < patternParts.length; index += 1) {

      const expected = patternParts[index];
      const actual = actualParts[index];

      if (expected.startsWith(':')) {

        continue;

      }

      if (expected !== actual) {

        return false;

      }

    }

    return true;

  };

  for (const [entryKey, handler] of map.entries()) {

    const match = /^([A-Z]+) (.+)$/.exec(entryKey);

    if (match) {

      const [, entryMethod, entryPath] = match;

      if (entryMethod === method && patternMatches(entryPath, normalizedPath)) {

        return handler;

      }

      continue;

    }

    if (patternMatches(entryKey, normalizedPath)) {

      return handler;

    }

  }

  return undefined;

}



export { normalizePermissions };

