import { formatDisplayDate } from '../../../../packages/domain/src/format.js';
import { computeKPI } from '../../../../packages/domain/src/reportingKpiComputation.js';
import {
  applyPlannedEntry,
  isYmd,
  normalizeRuleTimeline,
  planSupersede,
  resolveRuleForDate,
  vietnamYmd,
} from '../../../../packages/domain/src/ruleTimeline.js';
import type { DeclarationsRepository } from '../declarations/DeclarationsRepository.js';
import type { KpiRulesRepository } from './KpiRulesRepository.js';

export type RuleTimelineImpactInput = {
  effectiveFrom: string;
  impactMode?: 'save' | 'setDefault';
  draftRule: Record<string, unknown>;
  collectionActiveId?: string;
};

export type RuleTimelineImpactSummary = {
  totalBefore: number;
  totalAfter: number;
  byStaff: Array<{ name: string; team: string; count: number; before: number; after: number; diff: number }>;
  byTeam: Array<{ team: string; count: number; before: number; after: number; diff: number }>;
};

export type RuleTimelineImpactResult = {
  impact: RuleTimelineImpactSummary;
  warnings: string[];
};

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function compareEntries(a: { diff: number; name?: string; team?: string }, b: { diff: number; name?: string; team?: string }) {
  const byDiff = Math.abs(b.diff) - Math.abs(a.diff);
  if (byDiff !== 0) return byDiff;
  const nameA = a.name || a.team || '';
  const nameB = b.name || b.team || '';
  return nameA.localeCompare(nameB, 'vi');
}

function rulesForRow(
  row: Record<string, unknown>,
  options: { timeline: unknown[]; fallback: Record<string, unknown> | null; today: string },
): Record<string, unknown> | null {
  const ymd = isYmd(row.date) ? String(row.date) : options.today;
  return resolveRuleForDate(options.timeline as never, ymd, options.fallback as never);
}

function summarizeRuleImpact(
  rows: Array<Record<string, unknown>>,
  savedRule: ((row: Record<string, unknown>) => Record<string, unknown> | null) | Record<string, unknown> | null,
  draftRule: ((row: Record<string, unknown>) => Record<string, unknown> | null) | Record<string, unknown> | null,
): RuleTimelineImpactSummary {
  const staffMap = new Map<string, { name: string; team: string; count: number; before: number; after: number }>();
  const teamMap = new Map<string, { team: string; count: number; before: number; after: number }>();
  let totalBefore = 0;
  let totalAfter = 0;

  const ruleOf = (
    side: typeof savedRule,
    row: Record<string, unknown>,
  ): Record<string, unknown> | null => {
    if (typeof side === 'function') {
      return side(row);
    }
    return side;
  };

  for (const row of rows || []) {
    const beforeRules = ruleOf(savedRule, row);
    const afterRules = ruleOf(draftRule, row);
    const before = beforeRules ? computeKPI(row, beforeRules as never) : 0;
    const after = afterRules ? computeKPI(row, afterRules as never) : 0;
    totalBefore += before;
    totalAfter += after;

    const name = String(row.nhan_vien || 'Chưa gán');
    const team = String(row.team || '—');

    if (!staffMap.has(name)) staffMap.set(name, { name, team, count: 0, before: 0, after: 0 });
    const staffEntry = staffMap.get(name)!;
    staffEntry.count += 1;
    staffEntry.before += before;
    staffEntry.after += after;

    if (!teamMap.has(team)) teamMap.set(team, { team, count: 0, before: 0, after: 0 });
    const teamEntry = teamMap.get(team)!;
    teamEntry.count += 1;
    teamEntry.before += before;
    teamEntry.after += after;
  }

  return {
    totalBefore: round1(totalBefore),
    totalAfter: round1(totalAfter),
    byStaff: [...staffMap.values()]
      .map((entry) => ({
        name: entry.name,
        team: entry.team,
        count: entry.count,
        before: round1(entry.before),
        after: round1(entry.after),
        diff: round1(entry.after - entry.before),
      }))
      .sort(compareEntries),
    byTeam: [...teamMap.values()]
      .map((entry) => ({
        team: entry.team,
        count: entry.count,
        before: round1(entry.before),
        after: round1(entry.after),
        diff: round1(entry.after - entry.before),
      }))
      .sort((a, b) => compareEntries({ ...a, name: a.team }, { ...b, name: b.team })),
  };
}

export async function simulateRuleTimelineImpact(
  declarationsRepository: DeclarationsRepository,
  rulesRepository: KpiRulesRepository,
  input: RuleTimelineImpactInput,
): Promise<RuleTimelineImpactResult> {
  const effectiveFrom = String(input.effectiveFrom || '').trim();
  if (!isYmd(effectiveFrom)) {
    throw new Error('Ngày áp dụng chưa hợp lệ.');
  }

  const [rows, collection] = await Promise.all([
    declarationsRepository.listDeclarations(),
    rulesRepository.getRuleCollection(),
  ]);

  const timeline = normalizeRuleTimeline(collection.timeline);
  const sets = Array.isArray(collection.sets) ? collection.sets : [];
  const activeId = typeof collection.activeId === 'string' ? collection.activeId : '';
  const impactMode = input.impactMode === 'setDefault' ? 'setDefault' : 'save';
  const activeRule = sets.find((entry) => entry.id === activeId) ?? null;
  const draftId = typeof input.draftRule?.id === 'string' ? input.draftRule.id : '';
  const savedSnapshot = sets.find((entry) => entry.id === draftId) ?? activeRule;
  const afterRules = impactMode === 'setDefault' ? (activeRule ?? input.draftRule) : input.draftRule;
  const baselineRules = impactMode === 'setDefault' ? activeRule : savedSnapshot;
  const today = vietnamYmd(new Date());
  const baseTimeline =
    timeline.length > 0
      ? timeline
      : baselineRules
        ? [{ id: 'baseline-preview', effectiveFrom: null, rules: baselineRules, savedAt: 'z' }]
        : [];
  const planned = applyPlannedEntry(baseTimeline as never, {
    id: 'draft',
    effectiveFrom,
    rules: afterRules,
    savedAt: 'z',
  } as never);
  const before = (row: Record<string, unknown>) =>
    rulesForRow(row, { timeline: baseTimeline as never, fallback: baselineRules, today });
  const after = (row: Record<string, unknown>) =>
    rulesForRow(row, { timeline: planned as never, fallback: afterRules, today });

  const warnings: string[] = [];
  const supersededIds = planSupersede(baseTimeline as never, effectiveFrom);
  if (supersededIds.length > 0) {
    const earliest = baseTimeline
      .filter((entry) => supersededIds.includes(String(entry.id)) && isYmd(entry.effectiveFrom))
      .map((entry) => String(entry.effectiveFrom))
      .sort()[0];
    if (earliest) {
      warnings.push(`Lần lưu này thay quy tắc đang áp dụng từ ${formatDisplayDate(earliest)}.`);
    }
  }
  if (effectiveFrom < today) {
    let changed = 0;
    for (const row of rows || []) {
      const beforePoint = computeKPI(
        row as Record<string, unknown>,
        before(row as Record<string, unknown>)! as never,
      );
      const afterPoint = computeKPI(
        row as Record<string, unknown>,
        after(row as Record<string, unknown>)! as never,
      );
      if (Math.round(afterPoint * 10) / 10 !== Math.round(beforePoint * 10) / 10) {
        changed += 1;
      }
    }
    if (changed > 0) {
      warnings.push(`Điểm KPI của ${changed} tờ khai từ ${formatDisplayDate(effectiveFrom)} đến nay sẽ thay đổi.`);
    }
  }
  if (effectiveFrom > today) {
    warnings.push(
      `Quy tắc mới bắt đầu tính từ ${formatDisplayDate(effectiveFrom)}; trước ngày đó giữ quy tắc hiện tại.`,
    );
  }

  return {
    impact: summarizeRuleImpact(rows as Array<Record<string, unknown>>, before, after),
    warnings,
  };
}