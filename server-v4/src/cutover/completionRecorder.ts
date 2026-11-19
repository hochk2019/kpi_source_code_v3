/**
 * Production-cutover completion recorder for the v4 production write cutover
 * (Task 7.4, Requirement 6.4 + Property 14).
 *
 * This module is ADDITIVE and PURE. It only *imports* stable contracts from
 * sibling cutover modules and derives an immutable completion record. It
 * NEVER mutates the state machine, routing, evidence store, or persistence
 * composition, and performs no I/O. No existing symbol signature is changed.
 *
 * Responsibilities (design "Final checkpoint và release contract" + R6.4):
 *   For the SAME (planId, targetEnvironmentId), decide whether the plan has
 *   reached production completion. A completion record is created EXACTLY when:
 *     - EVERY declared rollout group (per {@link CutoverPlan.rolloutGroups}) is
 *       in state `postgres-primary` with a `postgres` route, AND
 *     - the environment-level health projection is `ready`, AND
 *     - the final fresh approval gate passes (complete, fresh, in-scope, pass
 *       for every declared group).
 *
 *   The recorder RECONCILES the actual group set surfaced by the state machine
 *   against the DECLARED group set of the plan: it rejects when a group is
 *   missing (declared but absent) OR extraneous (present but not declared).
 *
 *   The record links: planId, targetEnvironmentId, final fresh-gate evidence,
 *   per-group route-transition evidence, environment-health evidence,
 *   effective production-completion timestamp, and the authorized release
 *   approver. The record is frozen (immutable).
 *
 * FAIL-CLOSED: any unmet condition rejects the record and produces a REDACTED
 * unmet-condition audit. Explicit reject reasons cover: missing group, a group
 * still on sqlite/dual-write/rollback, an undeclared (extraneous) group,
 * environment `blocked`/`degraded`, and a final gate whose evidence is
 * missing/stale/cross-target.
 *
 * SAFETY: only redacted references/fingerprints/statuses enter the record and
 * the audit. Raw secrets, full connection URLs, and tokens never appear.
 */

import {
  assertRedactedPayload,
  fingerprint,
  type CutoverPlan,
  type EvidenceLedgerEntry,
  type RolloutHealthStatus,
  type RolloutState,
  type RouteTransition,
  type WriteRoute,
} from './cutoverControlPlane.js';
import type { RolloutStateMachine } from './rolloutStateMachine.js';
import {
  evaluateFreshGate,
  type FreshGateInput,
  type FreshGateResult,
  type UnmetCondition,
} from './freshGateEvaluator.js';
import {
  projectEnvironmentHealth,
  type EnvironmentHealthSnapshot,
  type ProjectHealthInput,
} from './healthProjection.js';

// ---------------------------------------------------------------------------
// Reject vocabulary (redacted, safe to expose)
// ---------------------------------------------------------------------------

/**
 * Why the completion recorder refused to write a record. Each maps to an
 * explicit spec reject condition (Task 7.4 verification list).
 */
export type CompletionRejectReason =
  /** A group declared by the plan is absent from the state machine. */
  | 'missing-group'
  /** A group present in the state machine is not declared by the plan. */
  | 'undeclared-group'
  /** A declared group is not `postgres-primary` (still sqlite/dual-write/rollback). */
  | 'group-not-postgres-primary'
  /** A declared group's route is not `postgres`. */
  | 'group-route-not-postgres'
  /** The environment-level health projection is not `ready`. */
  | 'environment-not-ready'
  /** The final fresh approval gate did not pass (missing/stale/cross-target/etc.). */
  | 'fresh-gate-not-passed'
  /** The plan declares no rollout groups (nothing to complete). */
  | 'no-declared-groups';

/** A single unmet completion condition (redacted: reason + detail only). */
export interface CompletionUnmetCondition {
  readonly reason: CompletionRejectReason;
  /** Optional group scope when the condition is group-specific. */
  readonly groupId?: string;
  /** Redacted, human-readable detail. Never carries secret material. */
  readonly detail: string;
}

// ---------------------------------------------------------------------------
// Record link shapes (all redacted)
// ---------------------------------------------------------------------------

/** A per-group route attestation embedded in the completion record. */
export interface CompletionGroupRoute {
  readonly groupId: string;
  readonly state: RolloutState;
  readonly route: WriteRoute;
  /** Route-transition evidence for the group's promotion, when audited. */
  readonly transition?: RouteTransition;
}

/** Redacted reference to the environment-health evidence linked in the record. */
export interface CompletionHealthEvidence {
  readonly health: RolloutHealthStatus;
  readonly generatedAt: string;
  /** One-way hash over the serialized environment snapshot. */
  readonly snapshotHash: string;
  /** Per-group health used to justify `ready`. */
  readonly groupHealth: Readonly<Record<string, RolloutHealthStatus>>;
}

/** Redacted reference to the final fresh-gate evidence linked in the record. */
export interface CompletionFreshGateEvidence {
  readonly pass: boolean;
  readonly evaluatedAt: string;
  readonly policyVersion: string;
  readonly approver: string;
  readonly authorizedGroups: readonly string[];
  /** Evidence IDs satisfying each required kind, keyed by group then kind. */
  readonly satisfiedEvidenceIds: Readonly<Record<string, Readonly<Record<string, string>>>>;
  /** One-way hash over the serialized gate result. */
  readonly gateHash: string;
}

/**
 * The immutable production-cutover completion record (R6.4 completion
 * evidence). Exactly one passing record can exist per (planId,
 * targetEnvironmentId). Frozen on creation.
 */
export interface CutoverCompletionRecord {
  readonly completionId: string;
  readonly planId: string;
  readonly targetEnvironmentId: string;
  /** Production completion timestamp (effective, injected clock). */
  readonly completedAt: string;
  /** Authorized release approver recorded on the record. */
  readonly releaseApprover: string;
  readonly correlationId: string;
  /** Every declared group + its `postgres-primary` route attestation. */
  readonly groupRoutes: readonly CompletionGroupRoute[];
  readonly environmentHealth: CompletionHealthEvidence;
  readonly freshGate: CompletionFreshGateEvidence;
}

/** Outcome of a completion attempt: either a record, or an unmet-condition audit. */
export type CompletionOutcome =
  | { readonly recorded: true; readonly record: CutoverCompletionRecord }
  | { readonly recorded: false; readonly unmet: readonly CompletionUnmetCondition[] };

// ---------------------------------------------------------------------------
// Recorder input
// ---------------------------------------------------------------------------

export interface RecordCompletionInput {
  readonly plan: CutoverPlan;
  readonly machine: RolloutStateMachine;
  /** Immutable evidence ledger scoped to (planId, targetEnvironmentId). */
  readonly evidenceStore: FreshGateInput['evidenceStore'];
  /** Injected evaluation/effective clock (ISO-8601). */
  readonly now: string;
  /** Maximum evidence age in milliseconds for the fresh gate. */
  readonly maxAgeMs: number;
  /** Authorized release approver. */
  readonly releaseApprover: string;
  /** Fresh-gate policy version. */
  readonly policyVersion: string;
  /** Correlation id threaded through record + gate. */
  readonly correlationId: string;
  /** Stable completion id (caller-supplied; deterministic in tests). */
  readonly completionId: string;
  /** Declaration group ids requiring an extra declaration-guard entry. */
  readonly declarationGroupIds?: readonly string[];
  /**
   * Per-group projection inputs (bake/guard/lastTransition/rollbackRoute),
   * forwarded to the health projection. Also used to link the promotion
   * route-transition evidence into the record.
   */
  readonly groupInputs?: ProjectHealthInput['groupInputs'];
}

// ---------------------------------------------------------------------------
// Stable serialization helper (deterministic hash input)
// ---------------------------------------------------------------------------

/** Deterministic JSON with keys sorted at every level (for stable hashes). */
function stableStringify(value: unknown): string {
  return JSON.stringify(value, sortedReplacer(value));
}

function sortedReplacer(root: unknown): string[] {
  const keys = new Set<string>();
  const walk = (node: unknown): void => {
    if (node && typeof node === 'object' && !Array.isArray(node)) {
      for (const key of Object.keys(node)) {
        keys.add(key);
        walk((node as Record<string, unknown>)[key]);
      }
    } else if (Array.isArray(node)) {
      for (const item of node) walk(item);
    }
  };
  walk(root);
  return [...keys].sort();
}

function hashOf(value: unknown): string {
  return fingerprint(stableStringify(value));
}

// ---------------------------------------------------------------------------
// Group-set reconciliation (declared vs actual)
// ---------------------------------------------------------------------------

/**
 * Reconcile the DECLARED group set (from the plan) against the ACTUAL group
 * set surfaced by the state machine. Produces `missing-group` for every
 * declared group absent from the machine and `undeclared-group` for every
 * machine group not declared by the plan.
 */
export function reconcileGroupSets(input: {
  plan: CutoverPlan;
  machine: RolloutStateMachine;
}): readonly CompletionUnmetCondition[] {
  const declared = new Set(input.plan.rolloutGroups.map((g) => g.groupId));
  const actual = new Set(input.machine.listGroups().map((g) => g.groupId));
  const unmet: CompletionUnmetCondition[] = [];

  for (const groupId of declared) {
    if (!actual.has(groupId)) {
      unmet.push(
        Object.freeze({
          reason: 'missing-group' as const,
          groupId,
          detail: `declared group "${groupId}" is absent from the rollout state machine`,
        }),
      );
    }
  }
  for (const groupId of actual) {
    if (!declared.has(groupId)) {
      unmet.push(
        Object.freeze({
          reason: 'undeclared-group' as const,
          groupId,
          detail: `rollout group "${groupId}" is present but not declared by the plan`,
        }),
      );
    }
  }
  return Object.freeze(unmet);
}

// ---------------------------------------------------------------------------
// Per-group route verification
// ---------------------------------------------------------------------------

/**
 * Verify every declared group is `postgres-primary` on a `postgres` route.
 * Any group in sqlite/dual-write/rollback state yields an unmet condition.
 * Only evaluates groups that exist in the machine (missing groups handled by
 * {@link reconcileGroupSets}).
 */
function verifyGroupRoutes(input: {
  plan: CutoverPlan;
  machine: RolloutStateMachine;
  groupInputs: NonNullable<ProjectHealthInput['groupInputs']>;
}): {
  readonly unmet: readonly CompletionUnmetCondition[];
  readonly groupRoutes: readonly CompletionGroupRoute[];
} {
  const unmet: CompletionUnmetCondition[] = [];
  const groupRoutes: CompletionGroupRoute[] = [];

  for (const declared of input.plan.rolloutGroups) {
    const group = input.machine.getGroup(declared.groupId);
    if (!group) continue; // reported as missing-group elsewhere

    const state = group.state;
    const route = input.machine.routeOf(group.groupId);

    if (state !== 'postgres-primary') {
      unmet.push(
        Object.freeze({
          reason: 'group-not-postgres-primary' as const,
          groupId: group.groupId,
          detail: `group "${group.groupId}" is in state "${state}" (expected postgres-primary)`,
        }),
      );
    }
    if (route !== 'postgres') {
      unmet.push(
        Object.freeze({
          reason: 'group-route-not-postgres' as const,
          groupId: group.groupId,
          detail: `group "${group.groupId}" route is "${route}" (expected postgres)`,
        }),
      );
    }

    groupRoutes.push(
      Object.freeze({
        groupId: group.groupId,
        state,
        route,
        transition: input.groupInputs[group.groupId]?.lastTransition,
      }),
    );
  }

  return { unmet: Object.freeze(unmet), groupRoutes: Object.freeze(groupRoutes) };
}

// ---------------------------------------------------------------------------
// Fresh-gate unmet mapping
// ---------------------------------------------------------------------------

/**
 * Map fresh-gate unmet conditions (missing/stale/cross-plan/cross-target/
 * blocked/degraded) into a single completion `fresh-gate-not-passed` audit,
 * preserving the redacted per-kind detail so the operator can see WHY the gate
 * failed without exposing secret material.
 */
function mapFreshGateUnmet(
  gate: FreshGateResult,
): readonly CompletionUnmetCondition[] {
  if (gate.pass) return Object.freeze([]);
  const conditions: CompletionUnmetCondition[] = gate.unmet.map(
    (u: UnmetCondition) =>
      Object.freeze({
        reason: 'fresh-gate-not-passed' as const,
        groupId: u.groupId,
        detail: `fresh-gate ${u.reason}: ${u.detail}`,
      }),
  );
  // A gate can fail with no per-group unmet only when the plan is empty; that
  // is reported separately, but keep a generic entry as a safety net.
  if (conditions.length === 0) {
    conditions.push(
      Object.freeze({
        reason: 'fresh-gate-not-passed' as const,
        detail: 'final fresh approval gate did not pass',
      }),
    );
  }
  return Object.freeze(conditions);
}

// ---------------------------------------------------------------------------
// Recorder entrypoint
// ---------------------------------------------------------------------------

/**
 * Attempt to write an immutable production-cutover completion record.
 *
 * The recorder is PURE: it reads the plan, state machine and evidence store,
 * runs the fresh approval gate and health projection, and returns either a
 * frozen {@link CutoverCompletionRecord} (all conditions met) or a redacted
 * unmet-condition audit (any condition failed). It performs no I/O and mutates
 * nothing.
 */
export function recordCutoverCompletion(
  input: RecordCompletionInput,
): CompletionOutcome {
  const groupInputs = input.groupInputs ?? {};
  const unmet: CompletionUnmetCondition[] = [];

  // 0. Fail-closed on an empty plan: nothing to complete.
  if (input.plan.rolloutGroups.length === 0) {
    return Object.freeze({
      recorded: false,
      unmet: Object.freeze([
        Object.freeze({
          reason: 'no-declared-groups' as const,
          detail: 'plan declares no rollout groups; cannot record completion',
        }),
      ]),
    });
  }

  // 1. Reconcile declared vs actual group sets (missing / undeclared).
  //    Short-circuit on a group-set mismatch: downstream health/gate
  //    evaluation assumes the state machine knows every declared group, so a
  //    missing/undeclared group must be rejected before projecting health.
  const setUnmet = reconcileGroupSets({ plan: input.plan, machine: input.machine });
  if (setUnmet.length > 0) {
    for (const condition of setUnmet) {
      assertRedactedPayload({ details: { detail: condition.detail } });
    }
    return Object.freeze({ recorded: false, unmet: Object.freeze([...setUnmet]) });
  }

  // 2. Verify each declared group is postgres-primary on a postgres route.
  const routeCheck = verifyGroupRoutes({
    plan: input.plan,
    machine: input.machine,
    groupInputs,
  });
  unmet.push(...routeCheck.unmet);

  // 3. Environment-level health must be `ready`.
  const envHealth: EnvironmentHealthSnapshot = projectEnvironmentHealth({
    plan: input.plan,
    machine: input.machine,
    evidenceStore: input.evidenceStore,
    groupInputs,
    generatedAt: input.now,
  });
  if (envHealth.health !== 'ready') {
    unmet.push(
      Object.freeze({
        reason: 'environment-not-ready' as const,
        detail: `environment health is "${envHealth.health}": ${envHealth.reason}`,
      }),
    );
  }

  // 4. Final fresh approval gate must pass (complete/fresh/in-scope/pass).
  const gate: FreshGateResult = evaluateFreshGate({
    plan: input.plan,
    evidenceStore: input.evidenceStore,
    now: input.now,
    maxAgeMs: input.maxAgeMs,
    approver: input.releaseApprover,
    policyVersion: input.policyVersion,
    correlationId: input.correlationId,
    declarationGroupIds: input.declarationGroupIds,
  });
  if (!gate.pass) {
    unmet.push(...mapFreshGateUnmet(gate));
  }

  if (unmet.length > 0) {
    // Guard the redacted audit against accidental secret leakage.
    for (const condition of unmet) {
      assertRedactedPayload({ details: { detail: condition.detail } });
    }
    return Object.freeze({ recorded: false, unmet: Object.freeze(unmet) });
  }

  // ----- All conditions met: build the immutable record. -----
  const environmentHealth: CompletionHealthEvidence = Object.freeze({
    health: envHealth.health,
    generatedAt: envHealth.generatedAt,
    snapshotHash: hashOf(envHealth),
    groupHealth: Object.freeze(
      Object.fromEntries(envHealth.groups.map((g) => [g.groupId, g.health])),
    ),
  });

  const satisfiedEvidenceIds: Record<string, Record<string, string>> = {};
  for (const g of gate.groups) {
    satisfiedEvidenceIds[g.groupId] = { ...g.satisfiedEvidenceIds };
  }
  const freshGate: CompletionFreshGateEvidence = Object.freeze({
    pass: gate.pass,
    evaluatedAt: gate.approvalAudit.evaluatedAt,
    policyVersion: gate.approvalAudit.policyVersion,
    approver: gate.approvalAudit.approver,
    authorizedGroups: Object.freeze([...gate.authorizedGroups]),
    satisfiedEvidenceIds: Object.freeze(satisfiedEvidenceIds),
    gateHash: hashOf(gate),
  });

  const record: CutoverCompletionRecord = Object.freeze({
    completionId: input.completionId,
    planId: input.plan.planId,
    targetEnvironmentId: input.plan.targetEnvironmentId,
    completedAt: input.now,
    releaseApprover: input.releaseApprover,
    correlationId: input.correlationId,
    groupRoutes: Object.freeze(routeCheck.groupRoutes.map((r) => Object.freeze({ ...r }))),
    environmentHealth,
    freshGate,
  });

  return Object.freeze({ recorded: true, record });
}

// ---------------------------------------------------------------------------
// Convenience assertion used by consumers/tests
// ---------------------------------------------------------------------------

/** Type guard: narrow a {@link CompletionOutcome} to a recorded record. */
export function isRecorded(
  outcome: CompletionOutcome,
): outcome is { recorded: true; record: CutoverCompletionRecord } {
  return outcome.recorded === true;
}

/** Convenience: reference to a linked evidence entry (used by callers/tests). */
export type LinkedEvidence = EvidenceLedgerEntry;
