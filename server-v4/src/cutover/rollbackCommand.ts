/**
 * Rollback command + audit for the v4 production write cutover (Task 6.2).
 *
 * This module is ADDITIVE. It only *imports* stable contracts from sibling
 * cutover modules and does NOT change any existing symbol signature:
 *   - {@link RolloutStateMachine} (Task 4.1): `transition`, `stateOf`,
 *     `routeOf`, `getGroup`. The state machine already enforces
 *     `postgres-primary -> rollback-active` legality and holds `degraded`.
 *   - {@link RouteTransition}/{@link createRouteTransition},
 *     {@link EvidenceLedgerEntry}/{@link AuditEvidenceStore},
 *     {@link RolloutHealthStatus} from {@link ./cutoverControlPlane}.
 *
 * Responsibilities:
 *   - Select the LATEST CONFIRMED prior route for EXACTLY the requested group
 *     from an audited transition history. "Confirmed" == a route the group was
 *     promoted onto/off of via an audited {@link RouteTransition} for that
 *     group. The route the group is rolled back to is the `previousRoute` of
 *     the most recent confirmed transition of that group (never another
 *     group's history — anti cross-group rollback).
 *   - Require full metadata: actor, approver, reason, incidentId,
 *     correlationId. Any missing/blank field ⇒ fail-closed rejection with NO
 *     route change.
 *   - Atomically switch the route by delegating to
 *     {@link RolloutStateMachine.transition} (`-> rollback-active`), which
 *     records an audited {@link RouteTransition} and holds health `degraded`
 *     until a fresh gate passes (no auto-recover to `ready`).
 *   - Emit a REDACTED rollback evidence entry (kind `rollback-plan`) capturing
 *     group, previous/new route, actor/approver/reason/incident/correlation
 *     and timestamp. Appended to the immutable audit store when supplied.
 *
 * SAFETY / non-goals:
 *   - No reverse backfill, no PostgreSQL overwrite, no global SQLite fallback.
 *   - No auto re-promotion; the group is left `degraded` post-rollback.
 *   - Output is redacted: only refs/ids/routes/reason (reason is guarded).
 *   - Pure and deterministic apart from the injected store append; no I/O.
 */

import {
  assertRedactedPayload,
  createRouteTransition,
  type AuditEvidenceStore,
  type EvidenceLedgerEntry,
  type RolloutHealthStatus,
  type RouteTransition,
  type WriteRoute,
} from './cutoverControlPlane.js';
import { RolloutStateMachine } from './rolloutStateMachine.js';

// ---------------------------------------------------------------------------
// Command input + metadata
// ---------------------------------------------------------------------------

/** Required rollback authorization/traceability metadata. All fail-closed. */
export interface RollbackMetadata {
  /** Human/service actor executing the rollback. */
  readonly actor: string;
  /** Authorizing approver (separation of duties). */
  readonly approver: string;
  /** Free-form reason (redaction-guarded; never secret material). */
  readonly reason: string;
  /** Incident/reference identifier tying the rollback to an incident. */
  readonly incidentId: string;
  /** Correlation identifier threaded through audit/evidence. */
  readonly correlationId: string;
}

/** The metadata field names, in the order they are validated/reported. */
const REQUIRED_METADATA_FIELDS = [
  'actor',
  'approver',
  'reason',
  'incidentId',
  'correlationId',
] as const satisfies readonly (keyof RollbackMetadata)[];

export interface RollbackCommandInput {
  /** The group to roll back. Only THIS group's history is considered. */
  readonly groupId: string;
  /** Required rollback metadata (fail-closed). */
  readonly metadata: RollbackMetadata;
  /** ISO-8601 effective timestamp of the rollback. */
  readonly effectiveAt: string;
  /**
   * Audited transition history to select the confirmed route from. Entries
   * for other groups are ignored. Order is treated as chronological (append
   * order); the latest confirmed prior route wins.
   */
  readonly history: readonly RouteTransition[];
  /** Optional evidence id for the emitted rollback-plan entry. */
  readonly evidenceId?: string;
  /** Optional immutable audit store; the evidence entry is appended when set. */
  readonly store?: AuditEvidenceStore;
}

// ---------------------------------------------------------------------------
// Result shapes (redacted, safe to expose)
// ---------------------------------------------------------------------------

/** Reasons a rollback command is rejected (fail-closed). */
export type RollbackRejectionCode =
  | 'missing-metadata'
  | 'unknown-group'
  | 'no-confirmed-route'
  | 'illegal-state';

export interface RollbackRejected {
  readonly ok: false;
  readonly code: RollbackRejectionCode;
  /** Redacted, human-readable explanation. */
  readonly reason: string;
  /** For `missing-metadata`: which fields were missing/blank. */
  readonly missingFields?: readonly (keyof RollbackMetadata)[];
}

export interface RollbackAccepted {
  readonly ok: true;
  readonly groupId: string;
  /** Route the group was on before the rollback (its live route). */
  readonly previousRoute: WriteRoute;
  /** Confirmed route the group was rolled back to. */
  readonly confirmedRoute: WriteRoute;
  /** Health held after the rollback (always `degraded`). */
  readonly health: RolloutHealthStatus;
  /** The audited state-machine transition (previous/new route, approver...). */
  readonly transition: RouteTransition;
  /** The redacted rollback evidence entry emitted for the audit trail. */
  readonly evidence: EvidenceLedgerEntry;
}

export type RollbackResult = RollbackAccepted | RollbackRejected;

// ---------------------------------------------------------------------------
// Metadata validation (fail-closed)
// ---------------------------------------------------------------------------

function isBlank(value: unknown): boolean {
  return typeof value !== 'string' || value.trim().length === 0;
}

/** Return the required metadata fields that are missing or blank. */
export function missingMetadataFields(
  metadata: Partial<RollbackMetadata> | undefined,
): readonly (keyof RollbackMetadata)[] {
  const missing: (keyof RollbackMetadata)[] = [];
  for (const field of REQUIRED_METADATA_FIELDS) {
    if (isBlank(metadata?.[field])) {
      missing.push(field);
    }
  }
  return missing;
}

// ---------------------------------------------------------------------------
// Confirmed-route selection (per group, latest wins)
// ---------------------------------------------------------------------------

/**
 * Select the latest CONFIRMED route the group can roll back to, from the
 * audited transition history. Only transitions for THIS `groupId` are
 * considered (anti cross-group rollback). The confirmed route is the
 * `previousRoute` of the most recent transition INTO the group's current
 * (postgres) route — i.e. the route it was promoted from. When no such
 * confirmed prior route exists, returns undefined and the command fails
 * closed.
 *
 * We look for the latest transition of the group whose `newRoute` matches the
 * live route and whose `previousRoute` differs from it; its `previousRoute` is
 * the confirmed route to restore.
 */
export function selectConfirmedRoute(input: {
  groupId: string;
  liveRoute: WriteRoute;
  history: readonly RouteTransition[];
}): WriteRoute | undefined {
  const { groupId, liveRoute, history } = input;
  // Walk newest-first (history is chronological append order).
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const t = history[i];
    if (t.groupId !== groupId) continue; // strictly this group only
    if (t.newRoute !== liveRoute) continue; // must be the promotion onto live
    if (t.previousRoute === liveRoute) continue; // no-op transition
    return t.previousRoute;
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Rollback command
// ---------------------------------------------------------------------------

function reject(
  code: RollbackRejectionCode,
  reason: string,
  missingFields?: readonly (keyof RollbackMetadata)[],
): RollbackRejected {
  return Object.freeze({ ok: false as const, code, reason, missingFields });
}

/**
 * Execute a rollback for a single group. Fail-closed at every gate:
 *   1. Reject when any required metadata field is missing/blank — NO route
 *      change happens (the state machine is never touched).
 *   2. Reject an unknown group (not declared by the plan) — NO route change.
 *   3. Reject when the group has no confirmed prior route in its own history.
 *   4. Reject when `postgres-primary -> rollback-active` is not legal for the
 *      group's current state (the state machine enforces this and throws).
 *
 * On success the state machine transitions the group to `rollback-active`,
 * which atomically switches the route and holds health `degraded`. A redacted
 * rollback-plan evidence entry is built (and appended to the store when
 * supplied) recording group, previous/new route, actor/approver/reason/
 * incident/correlation and timestamp.
 */
export function executeRollback(
  machine: RolloutStateMachine,
  input: RollbackCommandInput,
): RollbackResult {
  // --- Gate 1: metadata is complete (fail-closed, no route change) ---
  const missing = missingMetadataFields(input.metadata);
  if (missing.length > 0) {
    return reject(
      'missing-metadata',
      `Rollback rejected: missing required metadata field(s): ${missing.join(', ')}`,
      missing,
    );
  }

  // --- Gate 2: the group must be declared by the plan ---
  const group = machine.getGroup(input.groupId);
  if (!group) {
    return reject(
      'unknown-group',
      `Rollback rejected: group "${input.groupId}" is not declared by the plan`,
    );
  }

  const liveRoute = machine.routeOf(input.groupId);

  // --- Gate 3: a confirmed prior route must exist for THIS group ---
  const confirmedRoute = selectConfirmedRoute({
    groupId: input.groupId,
    liveRoute,
    history: input.history,
  });
  if (confirmedRoute === undefined) {
    return reject(
      'no-confirmed-route',
      `Rollback rejected: no confirmed prior route found for group "${input.groupId}"`,
    );
  }

  // --- Gate 4: atomic route switch via the state machine ---
  // The state machine rejects an illegal transition by throwing; translate
  // that into a fail-closed rejection so the caller never sees a partial
  // route change.
  let transitionResult;
  try {
    transitionResult = machine.transition({
      groupId: input.groupId,
      toState: 'rollback-active',
      approver: input.metadata.approver,
      effectiveAt: input.effectiveAt,
      correlationId: input.metadata.correlationId,
    });
  } catch (error) {
    return reject(
      'illegal-state',
      `Rollback rejected: ${(error as Error).message}`,
    );
  }

  const { group: updated, transition } = transitionResult;
  // Post-condition: the state machine holds `degraded` after a rollback.
  const health: RolloutHealthStatus = updated.health;

  // --- Emit redacted rollback evidence (records the CONFIRMED route) ---
  const evidence = buildRollbackEvidence({
    evidenceId: input.evidenceId ?? `rollback-${input.groupId}-${input.metadata.correlationId}`,
    planId: transition.planId,
    targetEnvironmentId: transition.targetEnvironmentId,
    groupId: input.groupId,
    previousRoute: transition.previousRoute,
    confirmedRoute,
    metadata: input.metadata,
    collectedAt: input.effectiveAt,
  });

  if (input.store) {
    input.store.append(evidence);
  }

  return Object.freeze({
    ok: true as const,
    groupId: input.groupId,
    previousRoute: transition.previousRoute,
    confirmedRoute,
    health,
    transition,
    evidence,
  });
}

// ---------------------------------------------------------------------------
// Redacted rollback evidence builder
// ---------------------------------------------------------------------------

/**
 * Build a REDACTED `rollback-plan` evidence entry. The reason string is run
 * through the shared redaction guard so no secret material can leak into the
 * audit trail. Status is `degraded` (a rollback holds the group `degraded`).
 */
export function buildRollbackEvidence(input: {
  evidenceId: string;
  planId: string;
  targetEnvironmentId: string;
  groupId: string;
  previousRoute: WriteRoute;
  confirmedRoute: WriteRoute;
  metadata: RollbackMetadata;
  collectedAt: string;
}): EvidenceLedgerEntry {
  const payload = {
    details: {
      rolloutGroupId: input.groupId,
      previousRoute: input.previousRoute,
      newRoute: input.confirmedRoute,
      actor: input.metadata.actor,
      approver: input.metadata.approver,
      reason: input.metadata.reason,
      incidentId: input.metadata.incidentId,
      heldHealth: 'degraded' as const,
    },
  };
  // Guard the free-form fields (reason/incident/actor) against secret leakage.
  assertRedactedPayload(payload);

  return Object.freeze({
    evidenceId: input.evidenceId,
    planId: input.planId,
    targetEnvironmentId: input.targetEnvironmentId,
    kind: 'rollback-plan' as const,
    status: 'degraded' as const,
    collectedAt: input.collectedAt,
    correlationId: input.metadata.correlationId,
    payload: Object.freeze({
      details: Object.freeze({ ...payload.details }),
    }),
  });
}

/**
 * Convenience: build the confirmed route transition record (before/after) for
 * external audit consumers that want the rollback expressed as a standalone
 * {@link RouteTransition} onto the confirmed route (in addition to the state
 * machine's `-> rollback-active` transition). This does NOT mutate the state
 * machine; it is a pure record builder for audit export.
 */
export function buildConfirmedRouteTransition(input: {
  planId: string;
  targetEnvironmentId: string;
  groupId: string;
  previousRoute: WriteRoute;
  confirmedRoute: WriteRoute;
  approver: string;
  effectiveAt: string;
  correlationId: string;
}): RouteTransition {
  return createRouteTransition({
    planId: input.planId,
    targetEnvironmentId: input.targetEnvironmentId,
    groupId: input.groupId,
    previousRoute: input.previousRoute,
    newRoute: input.confirmedRoute,
    approver: input.approver,
    effectiveAt: input.effectiveAt,
    correlationId: input.correlationId,
  });
}

export { REQUIRED_METADATA_FIELDS };
