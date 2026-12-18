export class SlipCatalogValidationError extends Error {
  code: string;
  field: string;
  constructor(code: string, message: string, field?: string);
}

export type SlipCatalog = {
  version: number;
  savedAt: string | null;
  savedBy: string | null;
  groups: SlipGroup[];
  types: SlipType[];
};

export type SlipGroup = {
  key: string;
  name: string;
  order: number;
  system: boolean;
};

export type SlipType = {
  key: string;
  category: string;
  group: string;
  name: string;
  kind: 'quantity' | 'grade';
  unit: number | null;
  extraUnit: number | null;
  licenseCode: string | null;
  needsDeclaration: boolean;
  fault: 'staff' | 'customer' | null;
  noteRequired: boolean;
  deductDeclarationPoints: boolean;
  system: boolean;
  status: 'active' | 'archived';
  order: number;
  aliases: string[];
};

export function formatSlipPoints(n: number, options?: { plusPositive?: boolean }): string;

export function buildDefaultSlipCatalog(settings?: Record<string, unknown>): SlipCatalog;

export function normalizeSlipCatalog(doc: unknown): SlipCatalog;

export function validateSlipCatalog(
  before: SlipCatalog,
  after: SlipCatalog,
  options?: { usageByKey?: Record<string, number> },
): void;

export function diffSlipCatalog(before: SlipCatalog, after: SlipCatalog): string[];

export function restoreSlipCatalog(
  current: SlipCatalog,
  snapshot: SlipCatalog,
  options?: { usageByKey?: Record<string, number> },
): SlipCatalog;

export function slipTypeOf(catalog: SlipCatalog | null | undefined, key: string): SlipType | null;

export function slipTypeByCategory(
  catalog: SlipCatalog | null | undefined,
  category: string,
  licenseCode?: string | null,
): SlipType | null;

export function slipGroupOf(catalog: SlipCatalog | null | undefined, groupKey: string): SlipGroup | null;

export function slipFullLabel(catalog: SlipCatalog | null | undefined, type: SlipType | null): string;

export function slipFaultOf(catalog: SlipCatalog | null | undefined, category: string): 'staff' | 'customer' | null;

export function catalogOptionOf(
  catalog: SlipCatalog | null | undefined,
  type: SlipType | null,
): Record<string, unknown> | null;

export function listCatalogOptions(catalog: SlipCatalog | null | undefined): Record<string, unknown>[];

export function findCatalogOption(catalog: SlipCatalog | null | undefined, optionKey: string): Record<string, unknown> | null;

export function resolveCatalogUnits(
  optionKey: string,
  catalog: SlipCatalog | null | undefined,
  settings?: Record<string, unknown>,
): Record<string, unknown> | null;

export function onlyMagnitudeChanges(changes: string[]): boolean;

export function mergeTypeAliasesOnRename(type: SlipType, oldFullLabel: string): SlipType;

export function computeCatalogSlipPoints(input?: {
  optionKey?: string;
  quantity?: number;
  grade?: number;
  extraQuantity?: number;
  settings?: Record<string, unknown>;
  catalog?: SlipCatalog | null;
  mode?: string;
}): Record<string, unknown>;