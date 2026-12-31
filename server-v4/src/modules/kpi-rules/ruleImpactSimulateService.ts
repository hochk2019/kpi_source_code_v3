import { computeKPI } from '../../../../packages/domain/src/reportingKpiComputation.js';
import { previewLicenseRow, validateLicenseExceptions } from '../../../../packages/domain/src/licensePolicy.js';
import { KpiRulesHttpError } from './kpiRulesService.js';
import { buildTeamTimeline, resolveTeamMember } from '../../../../packages/domain/src/teamTimeline.js';

export function impactRows(rows: Array<Record<string, unknown>>, roster: unknown) {
  if (!roster) return rows;
  const timeline = buildTeamTimeline(roster);
  return rows.map(row => {
    const member = resolveTeamMember(timeline,row.nhan_vien || row.staff_name_snapshot,row.date);
    return member.known ? {...row, team: member.team, nhan_vien: member.name, countOnly: member.countOnly} : row;
  });
}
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
    if (!rules || row.countOnly) continue;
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
  roster?: unknown,
): Promise<RuleImpactSimulateResult> {
  const [original, collection] = await Promise.all([
    declarationsRepository.listDeclarations(),
    rulesRepository.getRuleCollection(),
  ]);
  const rows = impactRows(original,roster);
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

  const errors = validateLicenseExceptions(input.draftRule?.license);
  if (errors.length) throw new KpiRulesHttpError(400, 'invalid_license_exception', errors[0]);
  const preview = summarize(input.draftRule, rows.map(row => previewLicenseRow(row, input.draftRule)), () => input.draftRule);
  const baseline = baselineRule ? summarize(baselineRule, rows, savedRuleForRow) : null;

  return {
    preview,
    baseline,
    difference: baseline && preview ? preview.total - baseline.total : null,
  };
}
