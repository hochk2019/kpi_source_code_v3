/**
 * declarationPageService: tang nghiep vu cua trang danh sach to khai moi
 * (spec declarations-page-upgrade, design 3.3). Phan tich query, nap dau quy tac dang ap dung,
 * goi store PostgreSQL khi co pool, nguoc lai dung ban song sinh trong bo nho; gan
 * licenseReconcileState/duplicate/late/operator len tung dong.
 */
import { licenseReconcileState } from '../../../../packages/domain/src/licenseReconcile.js';

import {
  parsePageQuery,
  selectPageInMemory,
  type PageQueryContext,
  type ParsedPageQuery,
} from './declarationPageQuery.js';
import type { DeclarationPageStore } from './postgresDeclarationPageStore.js';

type LicenseRulesLoader = {
  load(): Promise<{ stamp: string; applyFrom: string } | null>;
};

type ServiceOptions = {
  store?: DeclarationPageStore;
  readAllRows: () => Promise<Record<string, unknown>[]>;
  licenseRules?: LicenseRulesLoader;
  now?: () => Date;
};

function textOf(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  return typeof value === 'string' ? value.trim() : '';
}

function todayLocal(now: Date): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function loadContext(licenseRules: LicenseRulesLoader | undefined): Promise<PageQueryContext> {
  if (!licenseRules) {
    return { activeStamp: '', activeApplyFrom: '' };
  }
  try {
    const active = await licenseRules.load();
    return {
      activeStamp: typeof active?.stamp === 'string' ? active.stamp : '',
      activeApplyFrom: typeof active?.applyFrom === 'string' ? active.applyFrom : '',
    };
  } catch {
    // Bo quy tac khong doc duoc: xem nhu khong co quy tac ap dung (design 3.2).
    return { activeStamp: '', activeApplyFrom: '' };
  }
}

function keyOf(row: Record<string, unknown>): string {
  return `${textOf(row, 'so_tk')}_${textOf(row, 'nhanh') || textOf(row, 'branch')}`;
}

function decorateRow(row: Record<string, unknown>, ctx: PageQueryContext, duplicateNumbers: Set<string>): Record<string, unknown> {
  const sourceCodes = Array.isArray(row.licenseSourceCodes) ? row.licenseSourceCodes : [];
  const lateArrivalAt = textOf(row, 'late_arrival_at');
  return {
    ...row,
    key: keyOf(row),
    licenseReconcileState: licenseReconcileState({
      sourceCount: sourceCodes.length,
      stamp: textOf(row, 'licenseRuleStamp'),
      activeStamp: ctx.activeStamp,
      activeApplyFrom: ctx.activeApplyFrom,
      reviewed: row.reviewed === true,
      declaredAt: textOf(row, 'declared_at'),
    }),
    late: lateArrivalAt !== '',
    duplicate: duplicateNumbers.has(textOf(row, 'so_tk')),
    operator: null,
  };
}

function periodOf(query: ParsedPageQuery): { from: string; to: string } | null {
  return query.period && !query.periodIgnored ? query.period : null;
}

function duplicateNumbersInMemory(records: Record<string, unknown>[]): Set<string> {
  const counts = new Map<string, number>();
  for (const record of records) {
    if (textOf(record, 'deleted_at') !== '') {
      continue;
    }
    const number = textOf(record, 'so_tk');
    if (number) {
      counts.set(number, (counts.get(number) ?? 0) + 1);
    }
  }
  return new Set([...counts.entries()].filter(([, count]) => count > 1).map(([number]) => number));
}

export type DeclarationPageService = {
  readPage(rawQuery: Record<string, unknown>): Promise<Record<string, unknown>>;
};

export function createDeclarationPageService(options: ServiceOptions): DeclarationPageService {
  const now = options.now ?? (() => new Date());

  return {
    async readPage(rawQuery) {
      const query = parsePageQuery(rawQuery ?? {}, todayLocal(now()));
      const ctx = await loadContext(options.licenseRules);

      if (options.store) {
        return readPagePostgres(options.store, query, ctx);
      }
      return readPageInMemory(options, query, ctx);
    },
  };
}

async function readPagePostgres(
  store: DeclarationPageStore,
  query: ParsedPageQuery,
  ctx: PageQueryContext,
): Promise<Record<string, unknown>> {
  if (query.keysOnly) {
    const [{ total }, keys] = await Promise.all([
      store.readPageIds({ ...query, page: 1 }, ctx),
      store.readKeys(query, ctx),
    ]);
    return { ok: true, total, keys };
  }

  const period = periodOf(query);
  const [pageResult, strip, options] = await Promise.all([
    store.readPageIds(query, ctx),
    store.readStrip(period, ctx),
    store.readOptions(period),
  ]);
  const rows = await store.readRowsByIds(pageResult.ids);
  const numbers = [
    ...new Set(rows.map((row) => textOf(row, 'so_tk')).filter((entry) => /^\d{11}$/.test(entry))),
  ];
  const duplicates = new Set(await store.readDuplicateNumbers(numbers));

  return {
    ok: true,
    period: query.period ? { ...query.period, ignored: query.periodIgnored } : null,
    total: pageResult.total,
    page: pageResult.page,
    pageSize: query.pageSize,
    rows: rows.map((row) => decorateRow(row, ctx, duplicates)),
    strip,
    options,
  };
}

async function readPageInMemory(
  options: ServiceOptions,
  query: ParsedPageQuery,
  ctx: PageQueryContext,
): Promise<Record<string, unknown>> {
  const records = await options.readAllRows();
  const result = selectPageInMemory(Array.isArray(records) ? records : [], query, ctx);

  if (query.keysOnly) {
    return { ok: true, total: result.total, keys: result.keys ?? [] };
  }

  const duplicates = duplicateNumbersInMemory(Array.isArray(records) ? records : []);
  return {
    ok: true,
    period: query.period ? { ...query.period, ignored: query.periodIgnored } : null,
    total: result.total,
    page: result.page,
    pageSize: result.pageSize,
    rows: result.rows.map((row) => decorateRow(row, ctx, duplicates)),
    strip: result.strip,
    options: result.options,
  };
}
