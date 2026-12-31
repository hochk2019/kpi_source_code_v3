import type { RuleSetV2 } from './defaultRules.js';

export { DEFAULT_RULES } from './defaultRules.js';
export function scoreLicenses(row:Record<string,unknown>,rules:unknown):{points:number;counted:number;kind:string|null};

export function computeKPI(row: Record<string, unknown>, rulesInput?: RuleSetV2 | null): number;

export function resolveLicenseSource(row: Record<string, unknown> | null | undefined): { codes: string[]; directCount: number | null };
export function computeGroupItemPoints(numItems: number, group: import('./defaultRules.js').RuleGroupConfig | null | undefined): number;
export function detectGroup(code: unknown, rules: RuleSetV2 | null | undefined): { key: string; group: import('./defaultRules.js').RuleGroupConfig | null };
export function hasCOFlag(row: Record<string, unknown> | null | undefined): boolean;
