import type { RuleSetV2 } from './defaultRules.js';

export interface KpiExplainPart {
  key: 'base' | 'items' | 'licenses' | 'co';
  label: string;
  points: number;
  detail: {
    groupKey?: string;
    items?: number;
    counted?: number;
    kind?: 'codes' | 'directCount' | null;
    lines?: number;
  };
}

export interface KpiExplainResult {
  total: number;
  parts: KpiExplainPart[];
}

export function explainKPI(row: Record<string, unknown>, rulesInput?: RuleSetV2 | null): KpiExplainResult;
