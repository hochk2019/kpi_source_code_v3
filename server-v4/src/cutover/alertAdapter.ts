/**
 * Alert adapter for the v4 production write cutover (Task 6.1).
 *
 * This module is ADDITIVE and side-effect-light. When a rollout group's
 * projected health transitions INTO `blocked` or `degraded`, the adapter emits
 * a REDACTED {@link AlertIntent}. The adapter only *creates* the intent and
 * hands it to an injected {@link AlertSink}; it never sends anything to an
 * external system, opens a socket, or reads a secret.
 *
 * SAFETY:
 *   - Alert payloads carry only `groupId`, `targetEnvironmentId`, `health`,
 *     a `reason`, `correlationId`, optional `evidenceIds`/`runbookUrl`/`owner`.
 *     Raw secrets, tokens, or connection URLs must never be placed here — the
 *     builder runs a redaction guard over the reason and detail strings.
 *   - Only transitions into a worse health (ready→degraded, ready→blocked,
 *     degraded→blocked) or a *re-entry while still* blocked/degraded (when the
 *     reason changed) raise an alert. Recovering to `ready` does NOT raise an
 *     alert intent (it is a positive signal, surfaced elsewhere).
 */

import {
  assertRedactedPayload,
  type RolloutHealthStatus,
} from './cutoverControlPlane.js';
import type { GroupHealthSnapshot } from './healthProjection.js';

// ---------------------------------------------------------------------------
// Alert intent (redacted, transport-agnostic)
// ---------------------------------------------------------------------------

/** Severity mapped from health: `blocked` ⇒ critical, `degraded` ⇒ warning. */
export type AlertSeverity = 'critical' | 'warning';

/**
 * A redacted alert intent. It is a description of an alert that SHOULD be
 * raised; producing it does not deliver it anywhere.
 */
export interface AlertIntent {
  readonly groupId: string;
  readonly targetEnvironmentId: string;
  readonly planId: string;
  /** The health the group transitioned INTO. Always blocked or degraded. */
  readonly health: Extract<RolloutHealthStatus, 'blocked' | 'degraded'>;
  readonly severity: AlertSeverity;
  /** Redacted, human-readable trigger reason. */
  readonly reason: string;
  readonly correlationId: string;
  /** Ledger evidence IDs backing the alert (redacted references only). */
  readonly evidenceIds: readonly string[];
  /** Optional runbook link for the on-call responder. */
  readonly runbookUrl?: string;
  /** Optional owning team/role for routing. */
  readonly owner?: string;
}

/** A sink that receives alert intents. Injected so tests can capture them. */
export interface AlertSink {
  emit(intent: AlertIntent): void;
}

/** Simple in-memory sink useful for tests and as a reference implementation. */
export function createRecordingAlertSink(): AlertSink & {
  readonly intents: readonly AlertIntent[];
} {
  const intents: AlertIntent[] = [];
  return {
    get intents(): readonly AlertIntent[] {
      return Object.freeze([...intents]);
    },
    emit(intent: AlertIntent): void {
      intents.push(intent);
    },
  };
}

// ---------------------------------------------------------------------------
// Severity + transition logic
// ---------------------------------------------------------------------------

const HEALTH_RANK: Record<RolloutHealthStatus, number> = {
  ready: 0,
  degraded: 1,
  blocked: 2,
};

function severityFor(
  health: Extract<RolloutHealthStatus, 'blocked' | 'degraded'>,
): AlertSeverity {
  return health === 'blocked' ? 'critical' : 'warning';
}

/**
 * Decide whether a transition should raise an alert. Alerts fire when health
 * gets worse, or when it stays blocked/degraded but the reason changed (a new
 * distinct trigger). Transitions to `ready` never raise an alert.
 */
export function shouldAlert(input: {
  previousHealth: RolloutHealthStatus;
  nextHealth: RolloutHealthStatus;
  previousReason?: string;
  nextReason?: string;
}): boolean {
  const { previousHealth, nextHealth, previousReason, nextReason } = input;
  if (nextHealth === 'ready') return false;
  if (HEALTH_RANK[nextHealth] > HEALTH_RANK[previousHealth]) return true;
  // Same non-ready health: alert again only if the trigger changed.
  if (HEALTH_RANK[nextHealth] === HEALTH_RANK[previousHealth]) {
    return previousReason !== nextReason;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Intent builder
// ---------------------------------------------------------------------------

export interface BuildAlertIntentInput {
  readonly snapshot: GroupHealthSnapshot;
  readonly correlationId: string;
  readonly runbookUrl?: string;
  readonly owner?: string;
}

/**
 * Build a redacted alert intent from a group health snapshot. Throws if the
 * snapshot health is `ready` (no alert applies) or if the reason string
 * appears to carry secret material.
 */
export function buildAlertIntent(input: BuildAlertIntentInput): AlertIntent {
  const { snapshot } = input;
  if (snapshot.health === 'ready') {
    throw new Error('Cannot build an alert intent for a `ready` snapshot');
  }
  const health = snapshot.health;
  const evidenceIds = Object.values(snapshot.lastEvidenceIds);

  // Defensive redaction guard over the free-form reason string.
  assertRedactedPayload({ details: { reason: snapshot.reason } });

  return Object.freeze({
    groupId: snapshot.groupId,
    targetEnvironmentId: snapshot.targetEnvironmentId,
    planId: snapshot.planId,
    health,
    severity: severityFor(health),
    reason: snapshot.reason,
    correlationId: input.correlationId,
    evidenceIds: Object.freeze([...evidenceIds]),
    runbookUrl: input.runbookUrl,
    owner: input.owner,
  });
}

// ---------------------------------------------------------------------------
// Adapter
// ---------------------------------------------------------------------------

/** Per-group context the adapter needs to build a routed alert. */
export interface AlertContext {
  readonly correlationId: string;
  readonly runbookUrl?: string;
  readonly owner?: string;
}

/**
 * The alert adapter compares a previous and next group health snapshot and,
 * when a `blocked`/`degraded` transition occurs, builds a redacted alert intent
 * and emits it to the injected sink. It returns the emitted intent (or
 * undefined when no alert was warranted). It never delivers externally.
 */
export function createAlertAdapter(sink: AlertSink) {
  return {
    /**
     * Evaluate a single group transition. `previous` may be undefined for the
     * first observation (treated as prior health `ready`).
     */
    onGroupTransition(input: {
      previous?: GroupHealthSnapshot;
      next: GroupHealthSnapshot;
      context: AlertContext;
    }): AlertIntent | undefined {
      const previousHealth = input.previous?.health ?? 'ready';
      const previousReason = input.previous?.reason;
      const raise = shouldAlert({
        previousHealth,
        nextHealth: input.next.health,
        previousReason,
        nextReason: input.next.reason,
      });
      if (!raise) return undefined;
      const intent = buildAlertIntent({
        snapshot: input.next,
        correlationId: input.context.correlationId,
        runbookUrl: input.context.runbookUrl,
        owner: input.context.owner,
      });
      sink.emit(intent);
      return intent;
    },
  };
}

export type AlertAdapter = ReturnType<typeof createAlertAdapter>;
