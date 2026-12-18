import {
  buildDefaultSlipCatalog,
  catalogOptionOf,
  computeCatalogSlipPoints,
  findCatalogOption,
  listCatalogOptions,
  normalizeSlipCatalog,
  resolveCatalogUnits,
  slipFullLabel,
  slipTypeByCategory,
  slipTypeOf,
} from '../../../../packages/domain/src/slipCatalog.js';
import {
  computeSlipPoints,
  findSlipOption,
  listSlipOptions,
  resolveSlipUnits,
  type SlipOption,
} from '../../../../packages/domain/src/slipPoints.js';

export type ResolvedSlipOption = SlipOption & { status?: string };

type NormalizedCatalog = ReturnType<typeof normalizeSlipCatalog>;

export function effectiveSlipCatalog(
  catalog: NormalizedCatalog | Record<string, unknown> | null | undefined,
  settings?: Record<string, unknown>,
): NormalizedCatalog {
  if (catalog && typeof catalog === 'object') {
    return normalizeSlipCatalog(catalog);
  }
  return buildDefaultSlipCatalog({ categories: settings?.categories ?? {} });
}

export function findResolvedSlipOption(
  optionKey: string,
  catalog: NormalizedCatalog | null | undefined,
  settings?: Record<string, unknown>,
): ResolvedSlipOption | null {
  const cat = effectiveSlipCatalog(catalog, settings);
  const fromCatalog = findCatalogOption(cat, optionKey);
  if (fromCatalog) {
    return fromCatalog as unknown as ResolvedSlipOption;
  }
  const legacy = findSlipOption(optionKey);
  return legacy as ResolvedSlipOption | null;
}

export function listResolvedSlipOptions(
  catalog: NormalizedCatalog | null | undefined,
  settings?: Record<string, unknown>,
): ResolvedSlipOption[] {
  const cat = effectiveSlipCatalog(catalog, settings);
  const options = listCatalogOptions(cat);
  if (options.length) return options as unknown as ResolvedSlipOption[];
  return listSlipOptions() as ResolvedSlipOption[];
}

export function resolveSlipUnitsResolved(
  optionKey: string,
  catalog: NormalizedCatalog | null | undefined,
  settings: Record<string, unknown> | undefined,
) {
  const cat = effectiveSlipCatalog(catalog, settings);
  const fromCatalog = resolveCatalogUnits(optionKey, cat, settings ?? {});
  if (fromCatalog) return fromCatalog;
  return resolveSlipUnits(optionKey, settings ?? {});
}

export function computeSlipPointsResolved(input: {
  optionKey: string;
  quantity?: number;
  grade?: number;
  extraQuantity?: number;
  settings?: Record<string, unknown>;
  catalog?: NormalizedCatalog | Record<string, unknown> | null;
  mode?: string;
}) {
  const cat = input.catalog ? effectiveSlipCatalog(input.catalog, input.settings) : null;
  if (cat) {
    return computeCatalogSlipPoints({ ...input, catalog: cat });
  }
  return computeSlipPoints(input);
}

export function fullLabelForRow(
  category: string,
  licenseCode: string | undefined,
  catalog: NormalizedCatalog | null | undefined,
  settings?: Record<string, unknown>,
  fallbackLabel?: string,
): string {
  const cat = effectiveSlipCatalog(catalog, settings);
  const type = slipTypeByCategory(cat, category, licenseCode);
  if (type) return slipFullLabel(cat, type);
  const key =
    category === 'license_support'
      ? slipTypeByCategory(cat, category, licenseCode)?.key
      : category;
  const option = key ? findResolvedSlipOption(key, cat, settings) : null;
  return option?.fullLabel ?? fallbackLabel ?? category;
}

export function importOptionsFromCatalog(catalog: NormalizedCatalog | null | undefined, settings?: Record<string, unknown>) {
  const cat = effectiveSlipCatalog(catalog, settings);
  return (cat.types ?? []).flatMap((type) => {
    const option = catalogOptionOf(cat, type);
    if (!option) return [];
    const keys = new Set<string>();
    const entries: { option: ResolvedSlipOption; matchKey: string }[] = [];
    const add = (label: string) => {
      const matchKey = label;
      if (keys.has(matchKey)) return;
      keys.add(matchKey);
      entries.push({ option: option as unknown as ResolvedSlipOption, matchKey });
    };
    add(option.fullLabel as string);
    add(type.key);
    for (const alias of type.aliases ?? []) add(alias);
    return entries;
  });
}

export function slipTypeActive(
  optionKey: string,
  catalog: NormalizedCatalog | null | undefined,
  settings?: Record<string, unknown>,
): boolean {
  const type = slipTypeOf(effectiveSlipCatalog(catalog, settings), optionKey);
  return type ? type.status === 'active' : true;
}