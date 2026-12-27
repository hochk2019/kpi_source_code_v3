import { createRequire } from 'node:module';

import type { OperatorFactsInput, OwnerPeriod, SettleCandidate } from './settlePlan.js';

type OperatorRulesModule = {
  samePerson: (a: unknown, b: unknown) => boolean;
  resolveOperator: (input: {
    facts: OperatorFactsInput | null;
    machines: Map<string, string>;
    owners: readonly OwnerPeriod[];
    declaredAt: string;
  }) => { pc: string; source: string; outcome: 'staff' | 'pending' | 'external' | 'shared_only' | 'none'; staff: string };
};

const require = createRequire(import.meta.url);
const { samePerson, resolveOperator } = require('../../../../packages/domain/src/operatorRules.js') as OperatorRulesModule;

/**
 * Mot to se doi khi chia theo nguoi truyen. originStaff/originTeam: nguoi/to TRUOC lan chia tu
 * dong dau tien (giu nguyen qua cac lan chia lai) de "Bỏ chốt" tra dung nguoi ban dau.
 */
export type SplitChange = {
  id: string;
  key: string;
  choice: 'split';
  decision: 'auto';
  writeStaff: true;
  beforeStaff: string;
  afterStaff: string;
  beforeTeam: string;
  afterTeam: string;
  originStaff: string;
  originTeam: string;
};

export type SplitPlan = {
  willChange: SplitChange[];
  skippedReviewed: number;
  skippedKeep: number;
  skippedManual: number;
  skippedUnresolved: number;
  /** To do quan ly truyen (countOnly vao ngay to khai): khong chia — tinh cho quan ly thi mat diem (design 4.4). */
  skippedManager: number;
  /** Da ghi dung nguoi truyen: khong ghi gi (dong 5). */
  alreadyOk: number;
};

export type SplitContext = {
  machines: Map<string, string>;
  owners: readonly OwnerPeriod[];
  /** To cua nguoi vao ngay to khai; '' khi khong biet (giu to hien tai). */
  teamOn: (staffName: string, isoDate: string) => string;
  /** Nguoi do co countOnly vao ngay do khong (nhom quan ly — design 4.4); mac dinh false. */
  countOnlyOn?: (staffName: string, isoDate: string) => boolean;
};

/** Design 5.2 `classifySplit` (amendment T14): dong dau tien khop thang, cho tung to cua MST chia. */
export function classifySplit(candidates: readonly SettleCandidate[], context: SplitContext): SplitPlan {
  const countOnlyOn = context.countOnlyOn ?? (() => false);
  const plan: SplitPlan = {
    willChange: [],
    skippedReviewed: 0,
    skippedKeep: 0,
    skippedManual: 0,
    skippedUnresolved: 0,
    skippedManager: 0,
    alreadyOk: 0,
  };

  for (const candidate of candidates) {
    if (candidate.reviewed) {
      plan.skippedReviewed += 1;
      continue;
    }
    const decision = candidate.decision;
    if (candidate.protectedReview || (decision && (decision.decision === 'keep' || decision.decision === 'actual'))) {
      plan.skippedKeep += 1;
      continue;
    }
    const resolved = resolveOperator({
      facts: candidate.facts,
      machines: context.machines,
      owners: context.owners,
      declaredAt: candidate.declaredAt,
    });
    if (resolved.outcome !== 'staff' || !resolved.staff) {
      plan.skippedUnresolved += 1;
      continue;
    }
    if (countOnlyOn(resolved.staff, candidate.declaredAt)) {
      plan.skippedManager += 1;
      continue;
    }
    if (decision?.decision === 'auto' && !samePerson(candidate.staff, decision.staffAfter)) {
      plan.skippedManual += 1;
      continue;
    }
    if (samePerson(candidate.staff, resolved.staff)) {
      plan.alreadyOk += 1;
      continue;
    }
    plan.willChange.push({
      id: candidate.id,
      key: candidate.key,
      choice: 'split',
      decision: 'auto',
      writeStaff: true,
      beforeStaff: candidate.staff,
      afterStaff: resolved.staff,
      beforeTeam: candidate.team,
      afterTeam: context.teamOn(resolved.staff, candidate.declaredAt) || candidate.team,
      originStaff: decision?.decision === 'auto' ? decision.staffBefore : candidate.staff,
      originTeam: decision?.decision === 'auto' ? decision.teamBefore : candidate.team,
    });
  }

  return plan;
}
