import { normalizeStr } from '../../legacy/legacy-normalizers.js';

const DEFAULT_CO_PREFERENTIAL_BLACKLIST = Object.freeze(['B01', 'B03', 'B30', 'B02']);

export type CoCodeConfigDocument = {
  version: number;
  whitelist: string[];
  blacklist: string[];
  updatedAt: string | null;
  updatedBy: string | null;
};

export function createDefaultCoCodeConfig(): CoCodeConfigDocument {
  return {
    version: 1,
    whitelist: [],
    blacklist: [...DEFAULT_CO_PREFERENTIAL_BLACKLIST],
    updatedAt: null,
    updatedBy: null,
  };
}

export function normalizeCoCodeConfig(value: unknown): CoCodeConfigDocument {
  const source =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const defaults = createDefaultCoCodeConfig();
  const blacklist = normalizeCodeListForConfig(source.blacklist);

  return {
    version: normalizeInteger(source.version, defaults.version, { min: 1 }),
    whitelist: normalizeCodeListForConfig(source.whitelist),
    blacklist: blacklist.length ? blacklist : [...defaults.blacklist],
    updatedAt: normalizeOptionalText(source.updatedAt),
    updatedBy: normalizeOptionalText(source.updatedBy),
  };
}

function normalizeCodeListForConfig(list: unknown): string[] {
  if (!Array.isArray(list)) {
    return [];
  }

  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const item of list) {
    const next = normalizeStr(item).toUpperCase();
    if (!next || seen.has(next)) {
      continue;
    }

    seen.add(next);
    normalized.push(next);
  }

  return normalized;
}

function normalizeInteger(
  value: unknown,
  fallback: number,
  options: { min?: number } = {},
): number {
  const parsed = Number.isFinite(Number(value)) ? Math.floor(Number(value)) : null;
  if (parsed === null) {
    return fallback;
  }

  const min = Number.isFinite(options.min) ? Number(options.min) : Number.NEGATIVE_INFINITY;
  return parsed < min ? min : parsed;
}

function normalizeOptionalText(value: unknown): string | null {
  const normalized = normalizeStr(value);
  return normalized || null;
}
