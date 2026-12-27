import { createRequire } from 'node:module';

export type OperatorFactsInput = {
  isImportXml: boolean;
  officialPc: string;
  officialAt: string;
  officialLocal: boolean;
  provisionalPc: string;
  provisionalAt: string;
  draftPc: string;
  draftFields: number;
  draftLastAt: string;
};

export type OwnerPeriod = { pcName: string; staffName: string; effective_from: string; effective_to: string };

type OperatorRulesModule = {
  fold: (text: unknown) => string;
  samePerson: (a: unknown, b: unknown) => boolean;
  operatorState: (input: {
    facts: OperatorFactsInput | null;
    decision: '' | 'actual' | 'keep' | 'auto';
    machines: Map<string, string>;
    owners: readonly OwnerPeriod[];
    assignee: string;
    declaredAt: string;
  }) => { state: string; actualStaff: string };
};

const require = createRequire(import.meta.url);
const { fold, samePerson, operatorState } = require('../../../../packages/domain/src/operatorRules.js') as OperatorRulesModule;

export type SettleChoice = 'actual' | 'keep' | 'clear';
export type DecisionKind = 'actual' | 'keep' | 'auto';

export type DecisionRow = {
  decision: DecisionKind;
  staffBefore: string;
  teamBefore: string;
  staffAfter: string;
  teamAfter: string;
};

export type SettleCandidate = {
  id: string;
  key: string;
  taxCode: string;
  declaredAt: string;
  staff: string;
  team: string;
  reviewed: boolean;
  protectedReview?: boolean;
  facts: OperatorFactsInput | null;
  decision: DecisionRow | null;
};

/**
 * Mot to se doi: decision null = xoa dong quyet dinh; writeStaff = co ghi nguoi/to vao to khai.
 * before* la nguoi/to hien tai, after* la nguoi/to sau khi ap dung (bang before khi khong ghi).
 */
export type SettleChange = {
  id: string;
  key: string;
  choice: SettleChoice;
  decision: DecisionKind | null;
  writeStaff: boolean;
  beforeStaff: string;
  afterStaff: string;
  beforeTeam: string;
  afterTeam: string;
};

export type SettlementPlan = {
  willChange: SettleChange[];
  skippedReviewed: number;
  skippedNotMismatch: number;
  skippedNotSettled: number;
};

export type SettleContext = {
  choice: SettleChoice;
  machines: Map<string, string>;
  owners: readonly OwnerPeriod[];
  /** fold(ten) -> to cua nguoi do trong Tổ đội (T9). */
  rosterTeams: Map<string, string>;
};

function unchangedChange(candidate: SettleCandidate, choice: SettleChoice, decision: DecisionKind | null): SettleChange {
  return {
    id: candidate.id,
    key: candidate.key,
    choice,
    decision,
    writeStaff: false,
    beforeStaff: candidate.staff,
    afterStaff: candidate.staff,
    beforeTeam: candidate.team,
    afterTeam: candidate.team,
  };
}

/** Design 5.2 `classifySettlement`: dong dau tien khop thang, cho tung to. */
export function classifySettlement(candidates: readonly SettleCandidate[], context: SettleContext): SettlementPlan {
  const plan: SettlementPlan = { willChange: [], skippedReviewed: 0, skippedNotMismatch: 0, skippedNotSettled: 0 };
  const { choice } = context;

  for (const candidate of candidates) {
    if (candidate.reviewed) {
      plan.skippedReviewed += 1;
      continue;
    }
    if (candidate.protectedReview) {
      plan.skippedNotMismatch += 1;
      continue;
    }

    if (choice === 'clear') {
      const decision = candidate.decision;
      if (!decision) {
        plan.skippedNotSettled += 1;
        continue;
      }
      const restore =
        (decision.decision === 'actual' || decision.decision === 'auto') && samePerson(candidate.staff, decision.staffAfter);
      plan.willChange.push(
        restore
          ? {
              ...unchangedChange(candidate, choice, null),
              writeStaff: true,
              afterStaff: decision.staffBefore,
              afterTeam: decision.teamBefore,
            }
          : unchangedChange(candidate, choice, null),
      );
      continue;
    }

    // `auto` duoc coi nhu chua quyet dinh voi actual/keep: tinh trang thai voi decision rong.
    const state = operatorState({
      facts: candidate.facts,
      decision: '',
      machines: context.machines,
      owners: context.owners,
      assignee: candidate.staff,
      declaredAt: candidate.declaredAt,
    });
    if (state.state !== 'mismatch') {
      plan.skippedNotMismatch += 1;
      continue;
    }

    if (choice === 'keep') {
      plan.willChange.push(unchangedChange(candidate, choice, 'keep'));
      continue;
    }

    plan.willChange.push({
      ...unchangedChange(candidate, choice, 'actual'),
      writeStaff: true,
      afterStaff: state.actualStaff,
      afterTeam: context.rosterTeams.get(fold(state.actualStaff)) ?? candidate.team,
    });
  }

  return plan;
}
