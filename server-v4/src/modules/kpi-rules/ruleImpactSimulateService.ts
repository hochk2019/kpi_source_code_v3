import { computeKPI } from '../../../../packages/domain/src/reportingKpiComputation.js';
import { normalizeRuleTimeline, resolveRuleForDate, vietnamYmd } from '../../../../packages/domain/src/ruleTimeline.js';
import type { DeclarationsRepository } from '../declarations/DeclarationsRepository.js';
import type { KpiRulesRepository } from './KpiRulesRepository.js';

export type RuleImpactSimulateInput = {
  draftRule: Record<string, unknown> | null;
  baselineRuleId?: string;
};

export type RuleImpactSimulateSummary = {
  version: number;
  total: number;
  average: number;
  count: number;
  name: string;
} | null;

export type RuleImpactSimulateResult = {
  preview: RuleImpactSimulateSummary;
  baseline: RuleImpactSimulateSummary;
  difference: number | null;
};

function summarize(
  metaRule: Record<string, unknown> | null,
  rows: Array<Record<string, unknown>>,
  resolveRow: (row: Record<string, unknown>) => Record<string, unknown> | null,
): RuleImpactSimulateSummary {
  if (!metaRule) {
    return null;
  }

  let total = 0;
  for (const row of rows) {
    const rules = resolveRow(row);
    if (!rules) continue;
    total += computeKPI(row, rules as never);
  }

  return {
    version: Number(metaRule.version) || 0,
    total,
    average: rows.length ? total / rows.length : 0,
    count: rows.length,
    name: String(metaRule.name || metaRule.id || 'Bộ quy tắc'),
  };
}

export async function simulateRuleImpact(
  declarationsRepository: DeclarationsRepository,
  rulesRepository: KpiRulesRepository,
  input: RuleImpactSimulateInput,
): Promise<RuleImpactSimulateResult> {
  const [rows, collection] = await Promise.all([
    declarationsRepository.listDeclarations(),
    rulesRepository.getRuleCollection(),
  ]);
  const timeline = normalizeRuleTimeline(collection.timeline);
  const sets = Array.isArray(collection.sets) ? collection.sets : [];
  const activeId = typeof collection.activeId === 'string' ? collection.activeId : '';
  const baselineRule =
    sets.find((entry) => entry.id === input.baselineRuleId) ??
    sets.find((entry) => entry.id === activeId) ??
    sets[0] ??
    null;
  const today = vietnamYmd(new Date());
  const savedRuleForRow = (row: Record<string, unknown>) =>
    resolveRuleForDate(timeline, typeof row.date === 'string' ? row.date : today, baselineRule);

  const preview = summarize(input.draftRule, rows, () => input.draftRule);
  const baseline = baselineRule ? summarize(baselineRule, rows, savedRuleForRow) : null;

  return {
    preview,
    baseline,
    difference: baseline && preview ? preview.total - baseline.total : null,
  };
}