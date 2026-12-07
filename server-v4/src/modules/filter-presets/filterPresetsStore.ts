import crypto from 'node:crypto';

export const FILTER_PRESETS_CONFIG_KEY = 'filter_presets_v1';
export const FILTER_PRESET_VERSION = 1;
export const FILTER_PRESET_SCOPE_DEFAULT = 'data-importer';
const KNOWN_FILTER_PRESET_SCOPES = new Set([FILTER_PRESET_SCOPE_DEFAULT, 'report-viewer']);
export const FILTER_PRESET_MAX_PER_SCOPE = 20;

export type FilterPreset = {
  id: string;
  scope: string;
  name: string;
  filters: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
};

export type FilterPresetUserEntry = {
  presets: FilterPreset[];
  updatedAt: string | null;
};

// Khóa config_documents/kv_store theo tài khoản: `filter_presets_v1:account:<usernameKey>`.
export function filterPresetsConfigKey(usernameKey: string): string {
  return `${FILTER_PRESETS_CONFIG_KEY}:account:${usernameKey}`;
}

export interface FilterPresetsStore {
  readUserEntry(usernameKey: string): Promise<FilterPresetUserEntry | null>;
  writeUserEntry(
    usernameKey: string,
    entry: FilterPresetUserEntry | null,
    actor: string,
  ): Promise<{ updatedAt: string }>;
}

export function createUnsupportedFilterPresetsStore(): FilterPresetsStore {
  const unsupported = () => {
    const error = new Error('Chế độ lưu dự phòng (SQLite) chưa hỗ trợ thao tác này.');
    (error as { status?: number; code?: string }).status = 501;
    (error as { status?: number; code?: string }).code = 'persistence_unsupported';
    return Promise.reject(error);
  };
  return {
    readUserEntry: unsupported,
    writeUserEntry: unsupported,
  };
}

export function sanitizeFilterPresetScope(scope: unknown): string {
  if (typeof scope !== 'string') {
    return FILTER_PRESET_SCOPE_DEFAULT;
  }
  const normalized = scope.trim().toLowerCase();
  if (!normalized) {
    return FILTER_PRESET_SCOPE_DEFAULT;
  }
  if (KNOWN_FILTER_PRESET_SCOPES.has(normalized)) {
    return normalized;
  }
  if (/^[a-z0-9._-]{1,40}$/iu.test(normalized)) {
    return normalized;
  }
  return FILTER_PRESET_SCOPE_DEFAULT;
}

export function sanitizePresetName(name: unknown): string {
  const fallback = 'Bộ lọc đã lưu';
  if (typeof name !== 'string') {
    return fallback;
  }
  const normalized = name.trim().replace(/\s+/gu, ' ');
  if (!normalized) {
    return fallback;
  }
  return normalized.slice(0, 80);
}

export function sanitizePresetTimestamp(value: unknown, fallbackIso?: string): string {
  const fallback = fallbackIso || new Date().toISOString();
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString();
    }
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed) {
      const date = new Date(trimmed);
      if (!Number.isNaN(date.getTime())) {
        return date.toISOString();
      }
    }
  }
  return fallback;
}

function sanitizePresetDateValue(value: unknown): string {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return '';
    }
    if (/^\d{4}-\d{2}-\d{2}$/u.test(trimmed) || /^\d{2}\/\d{2}\/\d{4}$/u.test(trimmed)) {
      return trimmed;
    }
    return trimmed.slice(0, 32);
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString().slice(0, 10);
    }
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  return '';
}

// Tham số URL của trang Tờ khai mới (spec declarations-page-upgrade, design 7.2) — bộ lọc đã lưu của
// trang lưu đúng các tham số này. Giá trị lạ bị bỏ, không bao giờ lưu nguyên văn.
const DECL_RANGE_VALUES = new Set(['month', 'custom', 'all']);
const DECL_KIND_VALUES = new Set(['import', 'export']);
const DECL_FLAG_VALUES = new Set(['noStaff', 'noTeam', 'stale', 'late', 'reviewed', 'unreviewed', 'co', 'duplicate']);
const DECL_SORT_VALUES = new Set([
  'date_desc', 'date_asc', 'soTk_desc', 'soTk_asc', 'company_asc', 'company_desc',
  'staff_asc', 'staff_desc', 'items_desc', 'items_asc',
]);
const DECL_SIZE_VALUES = new Set([25, 50, 100, 200]);

function sanitizeDeclarationPageFilters(source: Record<string, unknown>, result: Record<string, unknown>): void {
  const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.trim().slice(0, max) : '');
  if (typeof source.range === 'string' && DECL_RANGE_VALUES.has(source.range)) result.range = source.range;
  const month = text(source.month, 7);
  if (/^\d{4}-(0[1-9]|1[0-2])$/u.test(month)) result.month = month;
  for (const key of ['from', 'to']) {
    const value = text(source[key], 10);
    if (/^\d{4}-\d{2}-\d{2}$/u.test(value)) result[key] = value;
  }
  for (const key of ['q', 'staff', 'type']) {
    const value = text(source[key], 160);
    if (value) result[key] = value;
  }
  const kind = text(source.kind, 10);
  if (DECL_KIND_VALUES.has(kind)) result.kind = kind;
  const flags = text(source.flags, 200)
    .split(',')
    .map((flag) => flag.trim())
    .filter((flag, index, all) => DECL_FLAG_VALUES.has(flag) && all.indexOf(flag) === index);
  if (flags.length) result.flags = flags.join(',');
  if (source.deleted === '1') result.deleted = '1';
  const sort = text(source.sort, 20);
  if (DECL_SORT_VALUES.has(sort)) result.sort = sort;
  const size = Number(source.size);
  if (DECL_SIZE_VALUES.has(size)) result.size = size;
}

export function sanitizePresetFilters(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object') {
    return {};
  }
  const source = input as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  sanitizeDeclarationPageFilters(source, result);

  if (typeof source.query === 'string' && source.query.trim()) {
    result.query = source.query.trim().slice(0, 160);
  }
  if (source.range && typeof source.range === 'object') {
    const range = source.range as Record<string, unknown>;
    const from = sanitizePresetDateValue(range.from);
    const to = sanitizePresetDateValue(range.to);
    if (from || to) {
      result.range = { from, to };
    }
  }
  if (typeof source.datePreset === 'string' && source.datePreset.trim()) {
    result.datePreset = source.datePreset.trim().slice(0, 40);
  }
  if (typeof source.coFilterMode === 'string' && source.coFilterMode.trim()) {
    result.coFilterMode = source.coFilterMode.trim().slice(0, 40);
  }
  const coFilterMinRaw = source.coFilterMin;
  if (coFilterMinRaw !== undefined && coFilterMinRaw !== null) {
    const parsed = Number(coFilterMinRaw);
    if (Number.isFinite(parsed)) {
      result.coFilterMin = Math.max(0, Math.round(parsed));
    }
  }
  if (typeof source.filterNoStaff === 'boolean') {
    result.filterNoStaff = source.filterNoStaff;
  }
  if (typeof source.filterNoTeam === 'boolean') {
    result.filterNoTeam = source.filterNoTeam;
  }
  if (typeof source.filterDuplicate11 === 'boolean') {
    result.filterDuplicate11 = source.filterDuplicate11;
  }
  if (typeof source.team === 'string' && source.team.trim()) {
    result.team = source.team.trim().slice(0, 80);
  }
  if (Array.isArray(source.teams)) {
    const teams = Array.from(
      new Set(
        source.teams
          .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
          .filter((entry) => entry),
      ),
    ).slice(0, 10);
    if (teams.length > 0) {
      result.teams = teams;
    }
  }
  return result;
}

export function sanitizeFilterPresetRecord(entry: unknown, { now }: { now?: string } = {}): FilterPreset | null {
  if (!entry || typeof entry !== 'object') {
    return null;
  }
  const record = entry as Record<string, unknown>;
  const current = now || new Date().toISOString();
  const id =
    typeof record.id === 'string' && record.id.trim() ? record.id.trim() : crypto.randomUUID();
  const filters = sanitizePresetFilters(record.filters);
  if (Object.keys(filters).length === 0) {
    return null;
  }
  const createdAt = sanitizePresetTimestamp(record.createdAt, current);
  const updatedAtBase = sanitizePresetTimestamp(record.updatedAt, createdAt);
  const updatedAt = updatedAtBase < createdAt ? createdAt : updatedAtBase;
  return {
    id,
    scope: sanitizeFilterPresetScope(record.scope),
    name: sanitizePresetName(record.name),
    filters,
    createdAt,
    updatedAt,
  };
}

function getPresetTime(value: unknown): number {
  if (!value) {
    return 0;
  }
  const date = new Date(value as string);
  if (Number.isNaN(date.getTime())) {
    return 0;
  }
  return date.getTime();
}

export function sortPresetsByUpdatedAt(list: FilterPreset[] = []): FilterPreset[] {
  return [...list].sort(
    (a, b) =>
      getPresetTime(b?.updatedAt || b?.createdAt) - getPresetTime(a?.updatedAt || a?.createdAt),
  );
}

export function rebuildPresetCollection(
  existing: FilterPreset[] = [],
  options: { upsert?: FilterPreset | null; removeId?: string | null } = {},
): FilterPreset[] {
  const { upsert = null, removeId = null } = options || {};
  const groups = new Map<string, FilterPreset[]>();

  for (const item of existing) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    if (removeId && item.id === removeId) {
      continue;
    }
    if (upsert && upsert.id === item.id) {
      continue;
    }
    const scopeKey = item.scope || FILTER_PRESET_SCOPE_DEFAULT;
    const list = groups.get(scopeKey) || [];
    list.push(item);
    groups.set(scopeKey, list);
  }

  if (upsert) {
    const scopeKey = upsert.scope || FILTER_PRESET_SCOPE_DEFAULT;
    const list = groups.get(scopeKey) || [];
    list.unshift(upsert);
    groups.set(scopeKey, list);
  }

  const combined: FilterPreset[] = [];
  for (const list of groups.values()) {
    const sorted = sortPresetsByUpdatedAt(list);
    combined.push(...sorted.slice(0, FILTER_PRESET_MAX_PER_SCOPE));
  }
  return sortPresetsByUpdatedAt(combined);
}

export function normalizeFilterPresetList(list: unknown): FilterPreset[] {
  const entries = Array.isArray(list) ? list : [];
  const now = new Date().toISOString();
  const seen = new Set<string>();
  const normalized: FilterPreset[] = [];

  for (const entry of entries) {
    const preset = sanitizeFilterPresetRecord(entry, { now });
    if (!preset) {
      continue;
    }
    const key = `${preset.scope}:${preset.id}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    normalized.push(preset);
  }
  return rebuildPresetCollection(normalized);
}

// Đọc entry của một tài khoản từ tài liệu lưu trữ (document {presets, updatedAt} hoặc giá trị mảng cũ).
export function normalizeUserPresetEntry(raw: unknown): FilterPresetUserEntry {
  const source =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : { presets: raw };
  const presets = normalizeFilterPresetList(source.presets);
  const updatedAt =
    presets[0]?.updatedAt ||
    (source.updatedAt ? sanitizePresetTimestamp(source.updatedAt) : null);
  return { presets, updatedAt };
}
