import express, { type Router } from 'express';

import { mergeLogPages, parseLogCursor, formatLogCursor, type LogCursor, type LogItem } from './logMerge.js';
import { buildLogSources, type LogFilters, type LogSource } from './logSources/index.js';
import { fetchLogDetail } from './logDetail.js';
import { buildLogCsv, csvFileStamp } from './logCsv.js';
import { requireView, sendAdminError } from './adminHttp.js';
import type { AdminRouterOptions } from './adminRoutes.js';
import type { AuthAccountRecord } from '../auth/authTypes.js';

export const LOG_NOT_FOUND_MESSAGE = 'Không tìm thấy mục nhật ký.';

// admin-area-upgrade B2 (design 6.3): GET /api/v4/admin/log.
// Service hoi moi nguon co the khop `area` limit+1 row cu hon cursor `before`,
// tron bang mergeLogPages, tra { ok, items, nextBefore }.

export type LogQuery = {
  q?: string;
  area?: string;
  actor?: string;
  from?: string;
  to?: string;
};

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function parseLogLimit(raw: unknown, fallback = 50, max = 100): number {
  const parsed = Number.parseInt(typeof raw === 'string' ? raw : '', 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return Math.min(parsed, max);
}

/** q ngan hon 2 ky tu bi bo qua (design 6.3). */
export function normalizeLogQuery(query: Record<string, unknown>): LogQuery {
  const result: LogQuery = {};
  const q = text(query.q);
  if (q.length >= 2) {
    result.q = q;
  }
  const area = text(query.area);
  if (area) {
    result.area = area;
  }
  const actor = text(query.actor);
  if (actor) {
    result.actor = actor;
  }
  const from = text(query.from);
  if (from) {
    result.from = from;
  }
  const to = text(query.to);
  if (to) {
    result.to = to;
  }
  return result;
}

/** Cac nguon co the khop area duoc chon; khong co area thi moi nguon. */
export function selectSourcesForArea(sources: readonly LogSource[], area?: string): LogSource[] {
  if (!area) {
    return [...sources];
  }
  return sources.filter((source) => source.areas.includes(area));
}

/** Nap username -> ten hien thi tu authStore (neu ho tro). */
async function loadAccountNames(options: AdminRouterOptions): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const store = options.authStore as { listAllAccounts?: () => Promise<Array<{ username: string; name?: string }>> } | null | undefined;
  if (!store || typeof store.listAllAccounts !== 'function') {
    return names;
  }
  const accounts = await store.listAllAccounts();
  for (const account of accounts) {
    if (account.username && typeof account.name === 'string' && account.name.length > 0) {
      names.set(account.username, account.name);
    }
  }
  return names;
}

export type LogPageResult = {
  items: LogItem[];
  nextBefore: string | null;
  totalFetched: number;
};

/** Hoi moi nguon duoc chon limit+1 muc va tron lai — dung chung cho list/CSV/recentActivity. */
export async function fetchLogPage(
  options: AdminRouterOptions,
  args: {
    filters: LogFilters;
    before: LogCursor | null;
    limit: number;
    accountNames?: ReadonlyMap<string, string>;
  },
): Promise<LogPageResult> {
  const sources = selectSourcesForArea(buildLogSources({ pool: options.pool! }), args.filters.area);
  const filters: LogFilters = {
    ...args.filters,
    accountNames: args.accountNames ?? (await loadAccountNames(options)),
  };
  const pages = await Promise.all(
    sources.map((source) => source.fetchPage({ before: args.before, limit: args.limit + 1, filters })),
  );
  const totalFetched = pages.reduce((sum, page) => sum + page.length, 0);
  const merged = mergeLogPages(pages, args.limit);
  const last = merged[merged.length - 1];
  return {
    items: merged,
    nextBefore: totalFetched >= args.limit + 1 && last ? formatLogCursor(last) : null,
    totalFetched,
  };
}

function hasAccountManage(account: AuthAccountRecord): boolean {
  return (account.permissions as Record<string, unknown> | undefined)?.accountManage === true;
}

export function buildAdminLogRouter(options: AdminRouterOptions): Router {
  const router = express.Router();
  const requireLogView = requireView('log');

  router.get('/', async (req, res) => {
    const account = await requireLogView(req, res, options.authStore);
    if (!account) {
      return;
    }
    try {
      const query = normalizeLogQuery(req.query as Record<string, unknown>);
      const before = parseLogCursor(req.query.before);
      const limit = parseLogLimit(req.query.limit);
      const accountNames = await loadAccountNames(options);
      const result = await fetchLogPage(options, {
        filters: { ...query, includeAuthAccess: hasAccountManage(account) },
        before,
        limit,
        accountNames,
      });
      res.json({ ok: true, items: result.items, nextBefore: result.nextBefore });
    } catch {
      sendAdminError(res, 500, 'internal_error', 'Có lỗi hệ thống. Vui lòng thử lại.');
    }
  });

  router.get('/detail', async (req, res) => {
    const account = await requireLogView(req, res, options.authStore);
    if (!account) {
      return;
    }
    try {
      const id = typeof req.query.id === 'string' ? req.query.id : '';
      const accountNames = await loadAccountNames(options);
      const detail = id
        ? await fetchLogDetail(options.pool!, id, {
            accountNames,
            includeAuthAccess: hasAccountManage(account),
          })
        : null;
      if (!detail) {
        sendAdminError(res, 404, 'not_found', LOG_NOT_FOUND_MESSAGE);
        return;
      }
      res.json({ ok: true, item: { ...detail.item, changes: detail.changes, facts: detail.facts } });
    } catch {
      sendAdminError(res, 500, 'internal_error', 'Có lỗi hệ thống. Vui lòng thử lại.');
    }
  });

  router.get('/export', async (req, res) => {
    const account = await requireLogView(req, res, options.authStore);
    if (!account) {
      return;
    }
    try {
      const query = normalizeLogQuery(req.query as Record<string, unknown>);
      const accountNames = await loadAccountNames(options);
      const result = await fetchLogPage(options, {
        filters: { ...query, includeAuthAccess: hasAccountManage(account) },
        before: null,
        limit: 5000,
        accountNames,
      });
      const filename = `nhat-ky-${csvFileStamp(new Date())}.csv`;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(buildLogCsv(result.items));
    } catch {
      sendAdminError(res, 500, 'internal_error', 'Có lỗi hệ thống. Vui lòng thử lại.');
    }
  });

  return router;
}
