/**
 * Fresh approval gate evaluator for the v4 production write cutover (Task 6.3).
 *
 * This module is ADDITIVE and PURE. It only *imports* stable contracts from
 * {@link ./cutoverControlPlane} and evaluates a read-only evidence ledger. It
 * NEVER mutates the state machine, routing, evidence store, or persistence
 * composition, and performs no I/O. The clock (`now`) is injected.
 *
 * Responsibilities (design "Fresh approval gate" + Property 9):
 *   For the SAME (planId, targetEnvironmentId), decide whether each declared
 *   rollout group may be authorized for promotion. A group is authorized ONLY
 *   when, for every required evidence kind, there is a ledger entry that is:
 *     - COMPLETE    — every required kind is present for the group.
 *     - FRESH       — collectedAt is strictly after plan.startedAt AND within
 *                     the injected `maxAge` relative to the injected `now`
 *                     (stale/old evidence is never accepted).
 *     - PLAN/TARGET — planId AND targetEnvironmentId match the plan exactly
 *                     (evidence for another plan/env is never accepted).
 *     - STATUS pass — every required entry is `pass` (never `blocked`/`degraded`).
 *
 * Fail-closed: any missing/stale/cross-plan/cross-target/blocked/degraded
 * condition means the gate does NOT pass for that group; a redacted
 * unmet-condition list (kind + reason) is produced.
 *
 * Approval audit + authorized groups: only groups that pass the gate are
 * authorized to promote. The approval audit is redacted (approver, time,
 * target, policy version, authorized groups). Approval does NOT grant any
 * group outside the plan's declared scope and is invalidated by newer
 * state-changing adverse evidence (a `blocked`/`degraded` entry that is fresh
 * and in scope invalidates a group even if a passing entry also exists).
 */

import {
  assertRedactedPayload,
  type AuditEvidenceStore,
  type AuditScopeKey,
  type CutoverPlan,
  type EvidenceKind,
  type EvidenceLedgerEntry,
  type EvidenceStatus,
} from './cutoverControlPlane.js';

// ---------------------------------------------------------------------------
// Required evidence kinds
// ---------------------------------------------------------------------------

/**
 * The environment-wide evidence kinds every promotion requires, regardless of
 * group. These gate the target environment as a whole (provisioning, schema,
 * V3 isolation, rollback plan).
 */
export const ENVIRONMENT_REQUIRED_KINDS = [
  'provisioning',
  'schema-migration',
  'v3-isolation',
  'rollback-plan',
] as const satisfies readonly EvidenceKind[];

/**
 * The per-group evidence kinds a group requires to be promoted (backfill,
 * reconciliation, dual-write bake). These must exist for the specific group.
 */
export const GROUP_REQUIRED_KINDS = [
  'backfill',
  'reconciliation',
  'dual-write-bake',
] as const satisfies readonly EvidenceKind[];

/** The declaration-guard kind is required only for declaration groups. */
export const DECLARATION_REQUIRED_KIND: EvidenceKind = 'declaration-guard';

// ---------------------------------------------------------------------------
// Result shapes (redacted, safe to expose)
// ---------------------------------------------------------------------------

/** Why a single required evidence kind did not satisfy the gate. */
export type UnmetReason =
  | 'missing'
  | 'stale'
  | 'cross-plan'
  | 'cross-target'
  | 'blocked'
  | 'degraded';

/** A single unmet gate condition for a group (redacted: kind + reason only). */
export interface UnmetCondition {
  readonly groupId: string;
  readonly kind: EvidenceKind;
  readonly reason: UnmetReason;
  /** Redacted, human-readable detail. Never carries secret material. */
  readonly detail: string;
}

/** Per-group gate evaluation result. */
export interface GroupGateResult {
  readonly groupId: string;
  /** True only when every required kind is complete, fresh, in-scope, pass. */
  readonly authorized: boolean;
  /** Evidence IDs of the entries that satisfied each required kind. */
  readonly satisfiedEvidenceIds: Readonly<Record<string, string>>;
  /** Ordered unmet conditions when not authorized (empty when authorized). */
  readonly unmet: readonly UnmetCondition[];
}

/** The redacted approval audit emitted after a gate evaluation. */
export interface ApprovalAudit {
  readonly planId: string;
  readonly targetEnvironmentId: string;
  readonly approver: string;
  /** ISO-8601 evaluation timestamp (the injected `now`). */
  readonly evaluatedAt: string;
  readonly policyVersion: string;
  /** Groups authorized to promote (subset of declared groups only). */
  readonly authorizedGroups: readonly string[];
  readonly correlationId: string;
}

export interface FreshGateResult {
  /** True only when EVERY declared group is authorized. */
  readonly pass: boolean;
  readonly groups: readonly GroupGateResult[];
  /** Only groups that passed the gate (authorized to promote). */
  readonly authorizedGroups: readonly string[];
  /** Every unmet condition across all groups (redacted). */
  readonly unmet: readonly UnmetCondition[];
  readonly approvalAudit: ApprovalAudit;
}

// ---------------------------------------------------------------------------
// Evaluator input
// ---------------------------------------------------------------------------

export interface FreshGateInput {
  readonly plan: CutoverPlan;
  /** Immutable evidence ledger scoped to (planId, targetEnvironmentId). */
  readonly evidenceStore: AuditEvidenceStore;
  /** Injected evaluation clock (ISO-8601). Freshness is measured against this. */
  readonly now: string;
  /**
   * Maximum evidence age in milliseconds. Evidence older than
   * `now - maxAgeMs` is stale (fail-closed). Must be a positive finite number.
   */
  readonly maxAgeMs: number;
  /** Approver recorded on the approval audit. */
  readonly approver: string;
  /** Policy version recorded on the approval audit. */
  readonly policyVersion: string;
  /** Correlation id threaded through the approval audit. */
  readonly correlationId: string;
  /**
   * Group ids that are declaration groups and therefore additionally require
   * a `declaration-guard` evidence entry. Defaults to none.
   */
  readonly declarationGroupIds?: readonly string[];
}

// ---------------------------------------------------------------------------
// Freshness / scope helpers
// ---------------------------------------------------------------------------

function parseIsoMs(value: string): number {
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? NaN : ms;
}

/** Adverse statuses invalidate a group regardless of any passing entry. */
const ADVERSE_STATUS: Readonly<Record<EvidenceStatus, UnmetReason | undefined>> = {
  pass: undefined,
  blocked: 'blocked',
  degraded: 'degraded',
};

/**
 * Classify a single evidence entry against the plan/target/freshness window.
 * Returns `undefined` when the entry is acceptable (in-scope, fresh, pass), or
 * an {@link UnmetReason} describing why it is not acceptable.
 */
export function classifyEntry(input: {
  entry: EvidenceLedgerEntry;
  plan: CutoverPlan;
  nowMs: number;
  maxAgeMs: number;
}): UnmetReason | undefined {
  const { entry, plan, nowMs, maxAgeMs } = input;
  if (entry.planId !== plan.planId) return 'cross-plan';
  if (entry.targetEnvironmentId !== plan.targetEnvironmentId) return 'cross-target';

  const collectedMs = parseIsoMs(entry.collectedAt);
  const startedMs = parseIsoMs(plan.startedAt);
  // Must be collected strictly after the plan started AND within maxAge.
  if (Number.isNaN(collectedMs)) return 'stale';
  if (!Number.isNaN(startedMs) && collectedMs <= startedMs) return 'stale';
  if (collectedMs > nowMs) return 'stale'; // future timestamp is not fresh
  if (nowMs - collectedMs > maxAgeMs) return 'stale';

  const adverse = ADVERSE_STATUS[entry.status];
  if (adverse) return adverse;
  return undefined;
}

// ---------------------------------------------------------------------------
// Evidence selection per kind + group
// ---------------------------------------------------------------------------

/** Does an entry apply to this group (group-scoped) or the environment (no group)? */
function entryAppliesToGroup(entry: EvidenceLedgerEntry, groupId: string): boolean {
  const entryGroup = entry.payload.details?.rolloutGroupId;
  if (entryGroup === undefined) return true; // environment/plan-wide entry
  return entryGroup === groupId;
}

/**
 * Evaluate a single required kind for a group. Fail-closed:
 *   - If NO entry of the kind applies ⇒ `missing`.
 *   - If ANY applicable fresh in-scope entry is adverse (`blocked`/`degraded`)
 *     ⇒ that adverse reason (state-changing adverse evidence invalidates the
 *     group even when a passing entry also exists).
 *   - Else prefer the LATEST acceptable (in-scope/fresh/pass) entry.
 *   - Else report the reason of the latest applicable entry (stale/cross-*).
 */
function evaluateKind(input: {
  entries: readonly EvidenceLedgerEntry[];
  kind: EvidenceKind;
  groupId: string;
  plan: CutoverPlan;
  nowMs: number;
  maxAgeMs: number;
}):
  | { readonly ok: true; readonly evidenceId: string }
  | { readonly ok: false; readonly reason: UnmetReason; readonly detail: string } {
  const { entries, kind, groupId, plan, nowMs, maxAgeMs } = input;

  const applicable = entries.filter(
    (e) => e.kind === kind && entryAppliesToGroup(e, groupId),
  );
  if (applicable.length === 0) {
    return {
      ok: false,
      reason: 'missing',
      detail: `required evidence kind "${kind}" is missing for group "${groupId}"`,
    };
  }

  // 1) Any fresh, in-scope, adverse entry invalidates the group (highest
  //    precedence: state-changing adverse evidence wins over a passing entry).
  for (const entry of applicable) {
    if (entry.planId !== plan.planId) continue;
    if (entry.targetEnvironmentId !== plan.targetEnvironmentId) continue;
    const reason = classifyEntry({ entry, plan, nowMs, maxAgeMs });
    if (reason === 'blocked' || reason === 'degraded') {
      return {
        ok: false,
        reason,
        detail: `evidence "${entry.evidenceId}" (${kind}) is ${reason} for group "${groupId}"`,
      };
    }
  }

  // 2) Prefer the latest acceptable entry.
  let acceptable: EvidenceLedgerEntry | undefined;
  let lastReason: UnmetReason = 'missing';
  let lastDetail = `required evidence kind "${kind}" is missing for group "${groupId}"`;
  for (const entry of applicable) {
    const reason = classifyEntry({ entry, plan, nowMs, maxAgeMs });
    if (reason === undefined) {
      acceptable = entry; // keep the last acceptable in append order
    } else {
      lastReason = reason;
      lastDetail = `evidence "${entry.evidenceId}" (${kind}) rejected: ${reason}`;
    }
  }

  if (acceptable) {
    return { ok: true, evidenceId: acceptable.evidenceId };
  }
  return { ok: false, reason: lastReason, detail: lastDetail };
}

// ---------------------------------------------------------------------------
// Group + environment evaluation
// ---------------------------------------------------------------------------

function requiredKindsForGroup(
  groupId: string,
  declarationGroupIds: ReadonlySet<string>,
): readonly EvidenceKind[] {
  const kinds: EvidenceKind[] = [
    ...ENVIRONMENT_REQUIRED_KINDS,
    ...GROUP_REQUIRED_KINDS,
  ];
  if (declarationGroupIds.has(groupId)) {
    kinds.push(DECLARATION_REQUIRED_KIND);
  }
  return kinds;
}

/**
 * Evaluate one group against every required evidence kind. Fail-closed: the
 * group is authorized only when every required kind is satisfied.
 */
export function evaluateGroupGate(input: {
  entries: readonly EvidenceLedgerEntry[];
  groupId: string;
  plan: CutoverPlan;
  nowMs: number;
  maxAgeMs: number;
  declarationGroupIds: ReadonlySet<string>;
}): GroupGateResult {
  const { entries, groupId, plan, nowMs, maxAgeMs, declarationGroupIds } = input;
  const required = requiredKindsForGroup(groupId, declarationGroupIds);
  const satisfied: Record<string, string> = {};
  const unmet: UnmetCondition[] = [];

  for (const kind of required) {
    const result = evaluateKind({ entries, kind, groupId, plan, nowMs, maxAgeMs });
    if (result.ok) {
      satisfied[kind] = result.evidenceId;
    } else {
      unmet.push(
        Object.freeze({ groupId, kind, reason: result.reason, detail: result.detail }),
      );
    }
  }

  return Object.freeze({
    groupId,
    authorized: unmet.length === 0,
    satisfiedEvidenceIds: Object.freeze(satisfied),
    unmet: Object.freeze(unmet),
  });
}

/**
 * Evaluate the full fresh approval gate for a plan. Returns per-group results,
 * the authorized-group subset, the flattened unmet-condition list and a
 * redacted approval audit. The gate `pass` is true only when EVERY declared
 * group is authorized.
 */
export function evaluateFreshGate(input: FreshGateInput): FreshGateResult {
  if (!(input.maxAgeMs > 0) || !Number.isFinite(input.maxAgeMs)) {
    throw new Error('maxAgeMs must be a positive finite number of milliseconds');
  }
  const nowMs = parseIsoMs(input.now);
  if (Number.isNaN(nowMs)) {
    throw new Error(`now must be a valid ISO-8601 timestamp: ${input.now}`);
  }

  const scope: AuditScopeKey = {
    planId: input.plan.planId,
    targetEnvironmentId: input.plan.targetEnvironmentId,
  };
  const entries = input.evidenceStore.list(scope);
  const declarationGroupIds = new Set(input.declarationGroupIds ?? []);

  const groups: GroupGateResult[] = input.plan.rolloutGroups.map((group) =>
    evaluateGroupGate({
      entries,
      groupId: group.groupId,
      plan: input.plan,
      nowMs,
      maxAgeMs: input.maxAgeMs,
      declarationGroupIds,
    }),
  );

  const authorizedGroups = groups
    .filter((g) => g.authorized)
    .map((g) => g.groupId);
  const unmet = groups.flatMap((g) => g.unmet);
  // Fail-closed: an empty plan (no declared groups) cannot pass.
  const pass = groups.length > 0 && groups.every((g) => g.authorized);

  const approvalAudit = buildApprovalAudit({
    planId: input.plan.planId,
    targetEnvironmentId: input.plan.targetEnvironmentId,
    approver: input.approver,
    evaluatedAt: input.now,
    policyVersion: input.policyVersion,
    authorizedGroups,
    correlationId: input.correlationId,
  });

  return Object.freeze({
    pass,
    groups: Object.freeze(groups),
    authorizedGroups: Object.freeze([...authorizedGroups]),
    unmet: Object.freeze(unmet),
    approvalAudit,
  });
}

// ---------------------------------------------------------------------------
// Redacted approval audit builder
// ---------------------------------------------------------------------------

/**
 * Build a REDACTED approval audit. The approver/policyVersion/correlationId
 * free-form fields are guarded against secret leakage. Authorized groups are
 * always a subset of the plan's declared groups (the caller derives them from
 * the plan), so approval never grants a group outside the declared scope.
 */
export function buildApprovalAudit(input: {
  planId: string;
  targetEnvironmentId: string;
  approver: string;
  evaluatedAt: string;
  policyVersion: string;
  authorizedGroups: readonly string[];
  correlationId: string;
}): ApprovalAudit {
  assertRedactedPayload({
    details: {
      approver: input.approver,
      policyVersion: input.policyVersion,
      authorizedGroups: input.authorizedGroups.join(','),
    },
  });
  return Object.freeze({
    planId: input.planId,
    targetEnvironmentId: input.targetEnvironmentId,
    approver: input.approver,
    evaluatedAt: input.evaluatedAt,
    policyVersion: input.policyVersion,
    authorizedGroups: Object.freeze([...input.authorizedGroups]),
    correlationId: input.correlationId,
  });
}
