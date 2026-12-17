import {
  createDefaultEcusSyncConfig,
  normalizeEcusSyncConfig,
} from './ecusSyncConfig.js';
import type { CoDiscrepancyRunner } from './ecusCoDiscrepancyRunner.js';
import { DeclarationsHttpError } from './declarationsService.js';
import type { DeclarationActor, DeclarationImportRange, DeclarationsStore } from './declarationsStore.js';

export const CO_CODE_CATALOG_TTL_MS = 10 * 60 * 1000;
const MIN_CATALOG_MONTHS = 1;
const MAX_CATALOG_MONTHS = 24;
const DEFAULT_CATALOG_MONTHS = 12;
const ECUS_ERROR_MESSAGE_LIMIT = 200;

export type CoCodeCatalogCode = {
  code: string;
  lineCount: number;
  declarationCount: number;
};

export type CoCodeCatalog = {
  range: { from: string; to: string };
  codes: CoCodeCatalogCode[];
  noCodeLineCount: number;
  totalLineCount: number;
  fetchedAt: string;
};

type CatalogRow = {
  code?: unknown;
  line_count?: unknown;
  declaration_count?: unknown;
};

export class EcusCoCodeCatalogCache {
  private readonly entries = new Map<string, { storedAtMs: number; catalog: CoCodeCatalog }>();

  constructor(private readonly now: () => number = Date.now) {}

  get(profileId: string, months: number): CoCodeCatalog | null {
    const key = cacheKey(profileId, months);
    const entry = this.entries.get(key);
    if (!entry) {
      return null;
    }
    if (this.now() - entry.storedAtMs > CO_CODE_CATALOG_TTL_MS) {
      this.entries.delete(key);
      return null;
    }
    return entry.catalog;
  }

  set(profileId: string, months: number, catalog: CoCodeCatalog): void {
    this.entries.set(cacheKey(profileId, months), { storedAtMs: this.now(), catalog });
  }

  clear(): void {
    this.entries.clear();
  }
}

export class EcusCoCodeCatalogService {
  constructor(
    private readonly store: Pick<DeclarationsStore, 'readEcusSyncConfig'>,
    private readonly runner: Pick<CoDiscrepancyRunner, 'fetchCoCodeCatalog'>,
    private readonly cache: EcusCoCodeCatalogCache,
  ) {}

  async readCatalog(
    actor: DeclarationActor,
    query: { months?: unknown; refresh?: unknown } = {},
  ): Promise<CoCodeCatalog> {
    this.requireSyncManager(actor);
    const months = parseCatalogMonths(query.months);
    const profileId = await this.readActiveProfileId();
    if (query.refresh !== '1') {
      const cached = this.cache.get(profileId, months);
      if (cached) {
        return cached;
      }
    }

    const range = coCodeCatalogRange(new Date(), months);
    let rows: CatalogRow[];
    try {
      rows = (await this.runner.fetchCoCodeCatalog(range)) as CatalogRow[];
    } catch (error) {
      if (error instanceof DeclarationsHttpError) {
        throw error;
      }
      throw new DeclarationsHttpError(502, 'ecus_unavailable', ecusUnavailableMessage(error));
    }

    const catalog = shapeCoCodeCatalog(rows, range, new Date().toISOString());
    this.cache.set(profileId, months, catalog);
    return catalog;
  }

  private async readActiveProfileId(): Promise<string> {
    const stored = await this.store.readEcusSyncConfig();
    const config = stored ? normalizeEcusSyncConfig(stored) : createDefaultEcusSyncConfig();
    return config.activeProfileId;
  }

  private requireSyncManager(actor: DeclarationActor): void {
    if (actor.permissions?.syncManage === true) {
      return;
    }
    throw new DeclarationsHttpError(403, 'forbidden', 'Tài khoản hiện không có quyền quản lý đồng bộ ECUS.');
  }
}

export function coCodeCatalogRange(now: Date, months: number): DeclarationImportRange {
  const today = vietnamCalendarDate(now);
  const index = today.year * 12 + (today.month - 1) - (months - 1);
  const fromYear = Math.floor(index / 12);
  const fromMonth = index - fromYear * 12 + 1;
  return {
    from: formatIsoDate(fromYear, fromMonth, 1),
    to: formatIsoDate(today.year, today.month, today.day),
  };
}

function shapeCoCodeCatalog(rows: readonly CatalogRow[], range: DeclarationImportRange, fetchedAt: string): CoCodeCatalog {
  const merged = new Map<string, CoCodeCatalogCode>();
  let noCodeLineCount = 0;
  let totalLineCount = 0;

  for (const row of rows) {
    const lineCount = toCount(row.line_count);
    const declarationCount = toCount(row.declaration_count);
    totalLineCount += lineCount;
    const code = normalizeCatalogCode(row.code);
    if (!code) {
      noCodeLineCount += lineCount;
      continue;
    }
    const current = merged.get(code);
    if (!current) {
      merged.set(code, { code, lineCount, declarationCount });
      continue;
    }
    current.lineCount += lineCount;
    current.declarationCount += declarationCount;
  }

  const codes = [...merged.values()].sort((left, right) => {
    if (right.lineCount !== left.lineCount) {
      return right.lineCount - left.lineCount;
    }
    if (left.code < right.code) {
      return -1;
    }
    if (left.code > right.code) {
      return 1;
    }
    return 0;
  });

  return {
    range: { from: range.from, to: range.to },
    codes,
    noCodeLineCount,
    totalLineCount,
    fetchedAt,
  };
}

function normalizeCatalogCode(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  return String(value)
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/gu, '')
    .slice(0, 3);
}

function toCount(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return 0;
  }
  return Math.max(0, Math.trunc(parsed));
}

function parseCatalogMonths(value: unknown): number {
  if (value === undefined || value === null || value === '') {
    return DEFAULT_CATALOG_MONTHS;
  }
  const text = typeof value === 'string' ? value : '';
  if (!/^[1-9]\d*$/u.test(text)) {
    throw new DeclarationsHttpError(400, 'bad_request', 'Số tháng phải là số nguyên từ 1 đến 24.');
  }
  const months = Number(text);
  if (months < MIN_CATALOG_MONTHS || months > MAX_CATALOG_MONTHS) {
    throw new DeclarationsHttpError(400, 'bad_request', 'Số tháng phải là số nguyên từ 1 đến 24.');
  }
  return months;
}

function vietnamCalendarDate(now: Date): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const read = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  return { year: read('year'), month: read('month'), day: read('day') };
}

function formatIsoDate(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function cacheKey(profileId: string, months: number): string {
  return `${profileId}:${months}`;
}

function ecusUnavailableMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : '';
  const redacted = raw.replace(/enc:v1:[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*/gu, '[sealed]');
  const text = redacted.trim() ? redacted : 'Không kết nối được ECUS.';
  return text.length <= ECUS_ERROR_MESSAGE_LIMIT ? text : text.slice(0, ECUS_ERROR_MESSAGE_LIMIT);
}
