import { formatDisplayDate } from '../../../../packages/domain/src/format.js';
import { computeKPI } from '../../../../packages/domain/src/reportingKpiComputation.js';
import { impactRows } from './ruleImpactSimulateService.js';
import { previewLicenseRow, validateLicenseExceptions } from '../../../../packages/domain/src/licensePolicy.js';
import {
  applyPlannedEntry,
  isYmd,
  normalizeRuleTimeline,
  planSupersede,
  resolveRuleForDate,
  vietnamYmd,
} from '../../../../packages/domain/src/ruleTimeline.js';
import type { DeclarationsRepository } from '../declarations/DeclarationsRepository.js';
import { KpiRulesHttpError } from './kpiRulesService.js';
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
  effectiveFrom: string,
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
    const before = beforeRules && !row.countOnly ? computeKPI(row, beforeRules as never) : 0;
    const draftRow = String(row.date || '') >= effectiveFrom ? previewLicenseRow(row, afterRules) : row;
    const after = afterRules && !row.countOnly ? computeKPI(draftRow, afterRules as never) : 0;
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
  roster?: unknown,
): Promise<RuleTimelineImpactResult> {
  const effectiveFrom = String(input.effectiveFrom || '').trim();
  if (!isYmd(effectiveFrom)) {
    throw new KpiRulesHttpError(400, 'invalid_effective_from', 'Ngày áp dụng chưa hợp lệ.');
  }

  const [original, collection] = await Promise.all([
    declarationsRepository.listDeclarations(),
    rulesRepository.getRuleCollection(),
  ]);

  const rows = impactRows(original,roster);
  const timeline = normalizeRuleTimeline(collection.timeline);
  const sets = Array.isArray(collection.sets) ? collection.sets : [];
  const activeId = typeof collection.activeId === 'string' ? collection.activeId : '';
  const impactMode = input.impactMode === 'setDefault' ? 'setDefault' : 'save';
  const activeRule = sets.find((entry) => entry.id === activeId) ?? null;
  const draftId = typeof input.draftRule?.id === 'string' ? input.draftRule.id.trim() : '';
  const savedSnapshot = sets.find((entry) => entry.id === draftId) ?? activeRule;

  if (
    impactMode === 'setDefault' &&
    typeof input.collectionActiveId === 'string' &&
    input.collectionActiveId.trim() &&
    input.collectionActiveId.trim() !== activeId
  ) {
    throw new KpiRulesHttpError(
      409,
      'collection_changed',
      'Danh mục quy tắc đã thay đổi. Vui lòng xem lại tác động trước khi xác nhận.',
    );
  }

  let afterRules: Record<string, unknown>;
  let baselineRules: Record<string, unknown> | null;
  if (impactMode === 'setDefault') {
    if (!draftId) {
      throw new KpiRulesHttpError(400, 'invalid_request', 'Thiếu bộ quy tắc KPI cần đặt mặc định.');
    }
    const targetSavedRule = sets.find((entry) => entry.id === draftId) ?? null;
    if (!targetSavedRule) {
      throw new KpiRulesHttpError(404, 'not_found', 'Không tìm thấy bộ quy tắc KPI.');
    }
    const clientVersion = Number(input.draftRule?.version);
    const serverVersion = Number(targetSavedRule.version) || 0;
    if (Number.isFinite(clientVersion) && clientVersion !== serverVersion) {
      throw new KpiRulesHttpError(
        409,
        'stale_rule_set',
        'Bộ quy tắc đã được cập nhật. Vui lòng xem lại tác động trước khi xác nhận.',
      );
    }
    afterRules = targetSavedRule as Record<string, unknown>;
    baselineRules = activeRule;
  } else {
    afterRules = input.draftRule;
    baselineRules = savedSnapshot;
  }
  const errors = validateLicenseExceptions(afterRules.license);
  if (errors.length) throw new KpiRulesHttpError(400, 'invalid_license_exception', errors[0]);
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
      if (row.countOnly) continue;
      const beforePoint = computeKPI(
        row as Record<string, unknown>,
        before(row as Record<string, unknown>)! as never,
      );
      const nextRule = after(row as Record<string, unknown>);
      const nextRow = String(row.date || '') >= effectiveFrom ? previewLicenseRow(row, nextRule) : row;
      const afterPoint = computeKPI(nextRow as Record<string, unknown>, nextRule as never);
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
    impact: summarizeRuleImpact(rows as Array<Record<string, unknown>>, before, after, effectiveFrom),
    warnings,
  };
}
