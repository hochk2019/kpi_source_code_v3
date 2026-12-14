// admin-area-upgrade B2 (design 6.2): hop phan dung chung cua cac nguon nhat ky.
// Moi nguon mot file rieng trong thu muc nay; index dang ky danh sach nguon
// va cung cap kieu LogFilters/LogSource cung cac helper SQL dung chung.

import type { LogCursor, LogItem } from '../logMerge.js';
import { isOlderThanCursor } from '../logMerge.js';
import { createSysSource } from './sysSource.js';
import { createDeclSource } from './declSource.js';
import { createMstSource } from './mstSource.js';
import { createAgencySource } from './agencySource.js';
import { createTeamSource } from './teamSource.js';
import { createRuleSource } from './ruleSource.js';
import { createSlipSource } from './slipSource.js';
import { createJobSource } from './jobSource.js';
import { createExportSource } from './exportSource.js';

export type Queryable = {
  query(sql: string, params?: readonly unknown[]): Promise<{ rows: Record<string, unknown>[]; rowCount?: number }>;
};

export type LogFilters = {
  q?: string;
  actor?: string;
  from?: string; // yyyy-mm-dd, ngay dau theo gio Asia/Ho_Chi_Minh (bao gom)
  to?: string; // yyyy-mm-dd, ngay cuoi theo gio Asia/Ho_Chi_Minh (bao gom)
  area?: string; // admin area id; chi cac nguon da vung can loc theo no
  includeAuthAccess?: boolean; // caller co accountManage: sys hien ca auth/access
  accountNames?: ReadonlyMap<string, string>; // username -> ten hien thi, do route nap
};

export type LogSource = {
  id: string;
  areas: readonly string[];
  fetchPage(args: { before: LogCursor | null; limit: number; filters: LogFilters }): Promise<LogItem[]>;
};

export const SYSTEM_ACTORS = new Set(['system', 'ecus-bridge-service']);

/** Ten hien thi cua nguoi thuc hien: ten tai khoan, neu khong thi username, neu khong thi 'Hệ thống'. */
export function resolveActorName(actor: string | null | undefined, accountNames: ReadonlyMap<string, string>): string {
  if (!actor || SYSTEM_ACTORS.has(actor)) {
    return 'Hệ thống';
  }
  const displayName = accountNames.get(actor);
  return displayName && displayName.length > 0 ? displayName : actor;
}

/** Actor co phai la he thong (khong phai nguoi dung that) khong. */
export function isSystemActor(actor: string | null | undefined): boolean {
  return !actor || SYSTEM_ACTORS.has(actor);
}

/**
 * Khoang thoi gian UTC bao tron cac ngay VN [from, to] bao gom ca hai dau.
 * Tra { fromUtc, toUtcExclusive } ISO string; thieu dau nao bo qua dau do.
 */
export function vietnamDayRangeUtc(from?: string, to?: string): { fromUtc?: string; toUtcExclusive?: string } {
  const result: { fromUtc?: string; toUtcExclusive?: string } = {};
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
    result.fromUtc = new Date(`${from}T00:00:00+07:00`).toISOString();
  }
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
    const end = new Date(`${to}T00:00:00+07:00`);
    end.setUTCDate(end.getUTCDate() + 1);
    result.toUtcExclusive = end.toISOString();
  }
  return result;
}

export type SqlParts = {
  where: string[];
  params: unknown[];
};

/**
 * Dieu kien cursor `before` cho mot nguon SQL doc theo (at, id text) giam dan.
 * - Cursor cung nguon: so sanh tie-break chinh xac theo id text (C collation).
 * - Cursor nguon khac: row tai dung moc `at` chi con xuat hien trong trang sau
 *   khi id day du cua nguon nay dung sau cursor — vi id bat dau bang ten nguon
 *   va hai ten nguon luon phan ky trong phan ten, day la mot hang so theo cap
 *   nguon (sourceId < cursorSourceId).
 */
export function cursorCondition(parts: SqlParts, sourceId: string, atColumn: string, before: LogCursor | null, idColumn = 'id'): void {
  if (!before) {
    return;
  }
  const sameSource = before.id.startsWith(`${sourceId}:`);
  parts.params.push(before.at);
  const atParam = parts.params.length;
  let tieBreak: string;
  if (sameSource) {
    // Moi bang su kien deu co cot id tang dan; so sanh text collation C
    // cho cung thu tu voi so sanh chuoi id day du trong merge.
    parts.params.push(before.id.slice(sourceId.length + 1));
    tieBreak = `${idColumn}::text COLLATE "C" < $${parts.params.length}`;
  } else {
    const cursorSource = before.id.slice(0, before.id.indexOf(':'));
    tieBreak = sourceId < cursorSource ? 'TRUE' : 'FALSE';
  }
  parts.where.push(`(${atColumn} < $${atParam}::timestamptz OR (${atColumn} = $${atParam}::timestamptz AND ${tieBreak}))`);
}

/** Ap dung bo loc q/actor/from/to chung cho mot nguon SQL. */
export function applyCommonSqlFilters(
  parts: SqlParts,
  columns: { at: string; actor: string | null; qColumns: string[] },
  filters: LogFilters,
): void {
  if (filters.q && columns.qColumns.length > 0) {
    parts.params.push(`%${filters.q}%`);
    const p = parts.params.length;
    parts.where.push(`(${columns.qColumns.map((col) => `${col} ILIKE $${p}`).join(' OR ')})`);
  }
  if (filters.actor && columns.actor) {
    if (filters.actor === 'system') {
      parts.where.push(`(${columns.actor} IS NULL OR ${columns.actor} = '' OR ${columns.actor} IN ('system', 'ecus-bridge-service'))`);
    } else {
      parts.params.push(filters.actor);
      parts.where.push(`${columns.actor} = $${parts.params.length}`);
    }
  }
  const range = vietnamDayRangeUtc(filters.from, filters.to);
  if (range.fromUtc) {
    parts.params.push(range.fromUtc);
    parts.where.push(`${columns.at} >= $${parts.params.length}::timestamptz`);
  }
  if (range.toUtcExclusive) {
    parts.params.push(range.toUtcExclusive);
    parts.where.push(`${columns.at} < $${parts.params.length}::timestamptz`);
  }
}

/** Loc cursor cho nguon doc bang bo nho (slip, export): giu cac muc dung sau cursor. */
export function filterMemoryItemsByCursor<T extends Pick<LogItem, 'at' | 'id'>>(items: T[], before: LogCursor | null): T[] {
  if (!before) {
    return items;
  }
  return items.filter((item) => isOlderThanCursor(item, before));
}

/** Sap xep moi-nhat-truoc giong thu tu merge trong mot nguon bo nho. */
export function sortMemoryItemsNewestFirst<T extends Pick<LogItem, 'at' | 'id'>>(items: T[]): T[] {
  return [...items].sort((left, right) => {
    if (left.at !== right.at) {
      return left.at < right.at ? 1 : -1;
    }
    if (left.id === right.id) {
      return 0;
    }
    return left.id < right.id ? 1 : -1;
  });
}

/**
 * Bo loc q/actor/from/to cho nguon bo nho (slip, export) — tuong duong
 * applyCommonSqlFilters nhung chay tren LogItem da map. q tim trong actor
 * va van ban JSON goc cua phan tu.
 */
export function applyMemoryFilters<T extends LogItem & { searchText?: string }>(items: T[], filters: LogFilters): T[] {
  const range = vietnamDayRangeUtc(filters.from, filters.to);
  const q = filters.q ? filters.q.toLowerCase() : '';
  return items.filter((item) => {
    if (filters.actor) {
      if (filters.actor === 'system') {
        if (!isSystemActor(item.actor)) {
          return false;
        }
      } else if (item.actor !== filters.actor) {
        return false;
      }
    }
    if (range.fromUtc && item.at < range.fromUtc) {
      return false;
    }
    if (range.toUtcExclusive && item.at >= range.toUtcExclusive) {
      return false;
    }
    if (q) {
      const haystack = `${item.actor ?? ''}\n${item.summary}\n${item.searchText ?? ''}`.toLowerCase();
      if (!haystack.includes(q)) {
        return false;
      }
    }
    return true;
  });
}

/** Khoi tao danh sach nguon theo dung thu tu design 6.2. */
export function buildLogSources(deps: { pool: Queryable }): LogSource[] {
  return [
    createDeclSource(deps.pool),
    createMstSource(deps.pool),
    createAgencySource(deps.pool),
    createTeamSource(deps.pool),
    createRuleSource(deps.pool),
    createSlipSource(deps.pool),
    createJobSource(deps.pool),
    createExportSource(deps.pool),
    createSysSource(deps.pool),
  ];
}
