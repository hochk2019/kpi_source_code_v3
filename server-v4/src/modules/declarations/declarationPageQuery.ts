/**
 * declarationPageQuery: phan tich query trang danh sach to khai va ban "song sinh trong bo nho"
 * cua bo loc trang (spec declarations-page-upgrade, design 3.1 va 3.2).
 * Thuan tuy: khong doc dong ho, khong doc luu tru; `today` la tham so.
 */
import { licenseReconcileState } from '../../../../packages/domain/src/licenseReconcile.js';

import { DeclarationsHttpError } from './declarationsService.js';

const SORT_KEYS = new Set([
  'date_desc',
  'date_asc',
  'soTk_desc',
  'soTk_asc',
  'company_asc',
  'company_desc',
  'staff_asc',
  'staff_desc',
  'items_desc',
  'items_asc',
]);

const KNOWN_FLAGS = new Set([
  'noStaff',
  'noTeam',
  'stale',
  'late',
  'reviewed',
  'unreviewed',
  'co',
  'duplicate',
  'mismatch',
  'pendingMachine',
]);

const PAGE_SIZES = new Set([25, 50, 100, 200]);

export type ParsedPageQuery = {
  range: 'month' | 'custom' | 'all';
  month: string;
  q: string;
  staff: string;
  team: string;
  type: string;
  hq: string;
  kind: '' | 'import' | 'export';
  flags: string[];
  deleted: boolean;
  sort: string;
  page: number;
  pageSize: number;
  keysOnly: boolean;
  stripOnly: boolean;
  periodIgnored: boolean;
  period: { from: string; to: string } | null;
};

export type PageQueryContext = {
  activeStamp: string;
  activeApplyFrom: string;
};

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isValidMonth(value: string): boolean {
  if (!/^\d{4}-\d{2}$/.test(value)) {
    return false;
  }
  const month = Number(value.slice(5, 7));
  return month >= 1 && month <= 12;
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  return month >= 1 && month <= 12 && day >= 1 && day <= 31;
}

function lastDayOfMonth(month: string): string {
  const year = Number(month.slice(0, 4));
  const mon = Number(month.slice(5, 7));
  const last = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  return `${month}-${String(last).padStart(2, '0')}`;
}

function dayCount(from: string, to: string): number {
  const start = Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1, Number(from.slice(8, 10)));
  const end = Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1, Number(to.slice(8, 10)));
  return Math.round((end - start) / 86400000);
}

function badRequest(message: string): never {
  throw new DeclarationsHttpError(400, 'invalid_request', message);
}

export function parsePageQuery(raw: Record<string, unknown>, today: string): ParsedPageQuery {
  const rangeRaw = asText(raw.range);
  const range: ParsedPageQuery['range'] = rangeRaw === 'custom' || rangeRaw === 'all' ? rangeRaw : 'month';

  let period: { from: string; to: string } | null = null;
  let month = asText(raw.month);
  if (range === 'month') {
    if (!month) {
      month = today.slice(0, 7);
    }
    if (!isValidMonth(month)) {
      badRequest('Tháng không hợp lệ.');
    }
    period = { from: `${month}-01`, to: lastDayOfMonth(month) };
  } else if (range === 'custom') {
    const from = asText(raw.from);
    const to = asText(raw.to);
    if (!isValidDate(from) || !isValidDate(to)) {
      badRequest('Khoảng ngày không hợp lệ.');
    }
    if (to < from) {
      badRequest('Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.');
    }
    if (dayCount(from, to) > 366) {
      badRequest('Khoảng ngày tối đa 366 ngày.');
    }
    period = { from, to };
  }

  let q = asText(raw.q).slice(0, 100);
  const digitsOnly = q.replace(/\s+/g, '');
  let periodIgnored = false;
  if (digitsOnly.length > 0 && /^\d+$/.test(digitsOnly)) {
    q = digitsOnly.slice(0, 100);
    periodIgnored = q.length >= 6;
  }

  const flagsRaw = asText(raw.flags)
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => KNOWN_FLAGS.has(entry));
  let flags = [...new Set(flagsRaw)];
  if (flags.includes('reviewed') && flags.includes('unreviewed')) {
    flags = flags.filter((entry) => entry !== 'reviewed' && entry !== 'unreviewed');
  }

  const sortRaw = asText(raw.sort);
  const pageRaw = Number.parseInt(asText(raw.page), 10);
  const pageSizeRaw = Number.parseInt(asText(raw.pageSize), 10);
  const kindRaw = asText(raw.kind);
  // spec hq-office-stats design 6: ma chi cuc viet hoa; sentinel __none__ loc to trong chi cuc
  // (deep link tu hang "Chua ro chi cuc") va khong bi viet hoa.
  const hqRaw = asText(raw.hq);

  return {
    range,
    month,
    q,
    staff: asText(raw.staff),
    team: asText(raw.team),
    type: asText(raw.type).toUpperCase(),
    hq: hqRaw.toLowerCase() === '__none__' ? '__none__' : hqRaw.toUpperCase(),
    kind: kindRaw === 'import' || kindRaw === 'export' ? kindRaw : '',
    flags,
    deleted: asText(raw.deleted) === '1',
    sort: SORT_KEYS.has(sortRaw) ? sortRaw : 'date_desc',
    page: Number.isFinite(pageRaw) && pageRaw >= 1 ? pageRaw : 1,
    pageSize: PAGE_SIZES.has(pageSizeRaw) ? pageSizeRaw : 50,
    keysOnly: asText(raw.keysOnly) === '1',
    // stripOnly (perf-read-speedup C2): chi can dai so strip cua ky — bo qua doc ids/rows.
    stripOnly: asText(raw.stripOnly) === '1',
    periodIgnored,
    period,
  };
}

export function escapeLike(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}

type InMemoryRecord = Record<string, unknown>;

function text(record: InMemoryRecord, key: string): string {
  const value = record[key];
  return typeof value === 'string' ? value.trim() : '';
}

function num(record: InMemoryRecord, key: string): number {
  const value = Number(record[key]);
  return Number.isFinite(value) ? value : 0;
}

function isLive(record: InMemoryRecord): boolean {
  return text(record, 'deleted_at') === '';
}

function isStaleRecord(record: InMemoryRecord, ctx: PageQueryContext): boolean {
  const sourceCodes = Array.isArray(record.licenseSourceCodes) ? record.licenseSourceCodes : [];
  return (
    licenseReconcileState({
      sourceCount: sourceCodes.length,
      stamp: text(record, 'licenseRuleStamp'),
      activeStamp: ctx.activeStamp,
      reviewed: record.reviewed === true,
      declaredAt: text(record, 'declared_at'),
      activeApplyFrom: ctx.activeApplyFrom,
    }) === 'stale'
  );
}

function withinPeriod(record: InMemoryRecord, period: { from: string; to: string } | null, ignored: boolean): boolean {
  if (!period || ignored) {
    return true;
  }
  const declaredAt = text(record, 'declared_at');
  return declaredAt !== '' && declaredAt >= period.from && declaredAt <= period.to;
}

function matchesQueryFilters(record: InMemoryRecord, query: ParsedPageQuery, ctx: PageQueryContext, duplicateNumbers: Set<string>): boolean {
  if (!withinPeriod(record, query.period, query.periodIgnored)) {
    return false;
  }
  if (query.q) {
    if (/^\d+$/.test(query.q)) {
      const hit =
        text(record, 'so_tk').startsWith(query.q) ||
        text(record, 'so_tk_full').startsWith(query.q) ||
        text(record, 'mst').startsWith(query.q);
      if (!hit) {
        return false;
      }
    } else {
      const needle = query.q.toLowerCase();
      const haystack = [
        text(record, 'so_tk'),
        text(record, 'so_tk_full'),
        text(record, 'mst'),
        text(record, 'company_name'),
        text(record, 'staff_name_snapshot'),
      ]
        .join('\n')
        .toLowerCase();
      if (!haystack.includes(needle)) {
        return false;
      }
    }
  }
  if (query.staff) {
    const staff = text(record, 'staff_name_snapshot');
    if (query.staff === '__none__' ? staff !== '' : staff !== query.staff) {
      return false;
    }
  }
  if (query.team) {
    const team = text(record, 'team_name_snapshot');
    if (query.team === '__none__' ? team !== '' : team !== query.team) {
      return false;
    }
  }
  if (query.type && text(record, 'customs_type_code').toUpperCase() !== query.type) {
    return false;
  }
  if (query.hq) {
    const office = text(record, 'ma_hq');
    if (query.hq === '__none__' ? office !== '' : office.toUpperCase() !== query.hq) {
      return false;
    }
  }
  if (query.kind === 'import' && record.is_export === true) {
    return false;
  }
  if (query.kind === 'export' && record.is_export !== true) {
    return false;
  }
  for (const flag of query.flags) {
    if (flag === 'noStaff' && text(record, 'staff_name_snapshot') !== '') {
      return false;
    }
    if (flag === 'noTeam' && text(record, 'team_name_snapshot') !== '') {
      return false;
    }
    if (flag === 'stale' && !isStaleRecord(record, ctx)) {
      return false;
    }
    if (flag === 'late' && text(record, 'late_arrival_at') === '') {
      return false;
    }
    if (flag === 'reviewed' && record.reviewed !== true) {
      return false;
    }
    if (flag === 'unreviewed' && record.reviewed === true) {
      return false;
    }
    if (flag === 'co' && !(num(record, 'co_line_count') > 0)) {
      return false;
    }
    if (flag === 'duplicate') {
      const number = text(record, 'so_tk');
      if (!number || !duplicateNumbers.has(number)) {
        return false;
      }
    }
    if (flag === 'mismatch' || flag === 'pendingMachine') {
      return false;
    }
  }
  return true;
}

function compareText(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

function makeComparator(sort: string): (a: InMemoryRecord, b: InMemoryRecord) => number {
  return (a, b) => {
    let primary = 0;
    if (sort === 'date_desc' || sort === 'date_asc') {
      primary = compareText(text(a, 'declared_at'), text(b, 'declared_at'));
      if (sort === 'date_desc') {
        primary = -primary;
      }
    } else if (sort === 'soTk_desc' || sort === 'soTk_asc') {
      primary = compareText(text(a, 'so_tk'), text(b, 'so_tk'));
      if (sort === 'soTk_desc') {
        primary = -primary;
      }
    } else if (sort === 'company_asc' || sort === 'company_desc') {
      primary = compareText(text(a, 'company_name'), text(b, 'company_name'));
      if (sort === 'company_desc') {
        primary = -primary;
      }
    } else if (sort === 'staff_asc' || sort === 'staff_desc') {
      primary = compareText(text(a, 'staff_name_snapshot'), text(b, 'staff_name_snapshot'));
      if (sort === 'staff_desc') {
        primary = -primary;
      }
    } else if (sort === 'items_desc' || sort === 'items_asc') {
      primary = num(a, 'item_count') - num(b, 'item_count');
      if (sort === 'items_desc') {
        primary = -primary;
      }
    }
    if (primary !== 0) {
      return primary;
    }
    const byDate = -compareText(text(a, 'declared_at'), text(b, 'declared_at'));
    if (byDate !== 0) {
      return byDate;
    }
    const byNumber = -compareText(text(a, 'so_tk'), text(b, 'so_tk'));
    if (byNumber !== 0) {
      return byNumber;
    }
    return -compareText(text(a, 'branch'), text(b, 'branch'));
  };
}

function stripOf(records: InMemoryRecord[], query: ParsedPageQuery, ctx: PageQueryContext) {
  const inPeriod = records.filter(
    (record) => isLive(record) && withinPeriod(record, query.period, query.periodIgnored),
  );
  return {
    total: inPeriod.length,
    noStaff: inPeriod.filter((record) => text(record, 'staff_name_snapshot') === '').length,
    noTeam: inPeriod.filter((record) => text(record, 'team_name_snapshot') === '').length,
    stale: inPeriod.filter((record) => isStaleRecord(record, ctx)).length,
    late: inPeriod.filter((record) => text(record, 'late_arrival_at') !== '').length,
    unreviewed: inPeriod.filter((record) => record.reviewed !== true).length,
    mismatch: 0,
    pendingMachine: 0,
  };
}

function optionsOf(records: InMemoryRecord[], query: ParsedPageQuery) {
  const inPeriod = records.filter(
    (record) => isLive(record) && withinPeriod(record, query.period, query.periodIgnored),
  );
  const collect = (key: string) =>
    [...new Set(inPeriod.map((record) => text(record, key)).filter((value) => value !== ''))].sort();
  // spec hq-office-stats design 6: chi cuc cua period, ma viet hoa de gop hoa/thuong;
  // ten lay ten_hq dau tien khac rong cua ma do, khong co thi hien chinh ma.
  const officeNames = new Map<string, string>();
  for (const record of inPeriod) {
    const code = text(record, 'ma_hq').toUpperCase();
    if (!code) {
      continue;
    }
    const rawName = text(record, 'ten_hq');
    if (!officeNames.has(code) || (officeNames.get(code) === '' && rawName !== '')) {
      officeNames.set(code, rawName);
    }
  }
  const offices = [...officeNames.keys()].sort().map((code) => ({
    code,
    name: officeNames.get(code) || code,
  }));
  return {
    staff: collect('staff_name_snapshot'),
    teams: collect('team_name_snapshot'),
    types: collect('customs_type_code'),
    offices,
  };
}

export function selectPageInMemory(
  records: InMemoryRecord[],
  query: ParsedPageQuery,
  ctx: PageQueryContext,
): {
  rows: InMemoryRecord[];
  total: number;
  page: number;
  pageSize: number;
  strip: ReturnType<typeof stripOf>;
  options: ReturnType<typeof optionsOf>;
  keys?: string[];
} {
  const list = Array.isArray(records) ? records : [];
  const counts = new Map<string, number>();
  for (const record of list) {
    if (!isLive(record)) {
      continue;
    }
    const number = text(record, 'so_tk');
    if (number) {
      counts.set(number, (counts.get(number) ?? 0) + 1);
    }
  }
  const duplicateNumbers = new Set([...counts.entries()].filter(([, count]) => count > 1).map(([number]) => number));

  const matched = list
    .filter((record) => (query.deleted ? !isLive(record) : isLive(record)))
    .filter((record) => matchesQueryFilters(record, query, ctx, duplicateNumbers));
  matched.sort(makeComparator(query.sort));

  const total = matched.length;
  const maxPage = Math.max(1, Math.ceil(total / query.pageSize));
  const page = Math.min(Math.max(1, query.page), maxPage);

  const result: ReturnType<typeof selectPageInMemory> = {
    rows: query.keysOnly ? [] : matched.slice((page - 1) * query.pageSize, page * query.pageSize),
    total,
    page,
    pageSize: query.pageSize,
    strip: stripOf(list, query, ctx),
    options: optionsOf(list, query),
  };
  if (query.keysOnly) {
    result.keys = matched.slice(0, 500).map((record) => `${text(record, 'so_tk')}_${text(record, 'branch')}`);
  }
  return result;
}
