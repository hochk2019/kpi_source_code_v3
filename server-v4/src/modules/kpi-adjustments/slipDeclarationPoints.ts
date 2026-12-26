import { kpiPointsForDeclarationRow } from '../../../../packages/domain/src/slipDeclarationKpi.js';
import { roundSlipPoint } from '../../../../packages/domain/src/slipPoints.js';
import type { RuleTimelineEntry } from '../../../../packages/domain/src/ruleTimeline.js';
import { resolveReportingRule } from '../../../../packages/backend-shared/src/reporting/reportingRuleSelection.js';

import { dedupeDeclarationReferences, declarationFacts, sameDeclaration } from './slipRules.js';

export type SlipKpiRuleInputs = {
  timeline: RuleTimelineEntry[];
  ruleCollection: unknown;
};

export function fallbackRulesFromCollection(ruleCollection: unknown): Record<string, unknown> {
  const selected = resolveReportingRule(ruleCollection, '');
  return selected && typeof selected === 'object' ? (selected as Record<string, unknown>) : {};
}

export function findDeclarationForReference(
  declarations: Record<string, unknown>[],
  reference: string,
): Record<string, unknown> | null {
  for (const row of declarations) {
    if (!row || typeof row !== 'object') continue;
    const facts = declarationFacts(row);
    if (facts.soTk && sameDeclaration(facts.soTk, reference)) {
      return row;
    }
  }
  return null;
}

export function sumDeclarationPointsForReferences(
  optionKey: string,
  references: string[],
  declarations: Record<string, unknown>[],
  rules: SlipKpiRuleInputs,
): number | null {
  if (optionKey !== 'cancel_staff') {
    return null;
  }
  const fallback = fallbackRulesFromCollection(rules.ruleCollection);
  const uniqueRefs = dedupeDeclarationReferences(references);
  let sum = 0;
  for (const ref of uniqueRefs) {
    const row = findDeclarationForReference(declarations, ref);
    sum += row ? kpiPointsForDeclarationRow(row, rules.timeline, fallback) : 0;
  }
  return roundSlipPoint(sum);
}

export function kpiPointsForLookupRow(
  row: Record<string, unknown>,
  rules: SlipKpiRuleInputs,
): number {
  const fallback = fallbackRulesFromCollection(rules.ruleCollection);
  return kpiPointsForDeclarationRow(row, rules.timeline, fallback);
}