/**
 * Health projection + read-only dashboard API for the v4 production write
 * cutover (Task 6.1).
 *
 * This module is ADDITIVE and PURE. It only *imports* stable contracts from
 * sibling cutover modules and derives a read-only health snapshot per rollout
 * group and per environment. It NEVER mutates the state machine, routing,
 * evidence store, or persistence composition, and performs no I/O.
 *
 * Responsibilities:
 *   - Aggregate rollout state from {@link RolloutStateMachine} (Task 4.1),
 *     bake evaluation from {@link ./bakeEvaluator} (Task 4.3), the declaration
 *     guard decision from {@link ./declarationMigrationGuard} (Task 5.1), and
 *     the evidence ledger from {@link ./cutoverControlPlane}.
 *   - Emit a {@link GroupHealthSnapshot} per group: persistence source, state,
 *     guard status, provisioning/schema/reconciliation/fresh-gate status, bake
 *     metrics, last evidence IDs, last route transition and rollback
 *     availability, plus a REDACTED reason.
 *   - Roll group snapshots up into an {@link EnvironmentHealthSnapshot}.
 *
 * HEALTH POLICY (fail-closed):
 *   - Health is a projection from the control plane — never inferred from a
 *     single flag.
 *   - A non-relational persistence source (route !== `postgres`) can NEVER be
 *     `ready`. The best it can report is `degraded` (dual-write baking / a
 *     transient overlay) and it is `blocked` when any gating evidence is
 *     blocked or coverage is unknown.
 *   - Any `blocked` evidence/overlay ⇒ `blocked`. Any `degraded` overlay with
 *     no `blocked` input ⇒ `degraded`. `ready` requires a postgres-primary
 *     route AND every gating status to pass.
 */

import {
  type AuditEvidenceStore,
  type AuditScopeKey,
  type CutoverPlan,
  type EvidenceKind,
  type EvidenceLedgerEntry,
  type RolloutGroup,
  type RolloutHealthStatus,
  type RolloutState,
  type RouteTransition,
  type WriteRoute,
} from './cutoverControlPlane.js';
import type { RolloutStateMachine } from './rolloutStateMachine.js';
import type { BakeEvaluation } from './bakeEvaluator.js';
import type { GuardDecision } from './declarationMigrationGuard.js';

// ---------------------------------------------------------------------------
// Gating status vocabulary
// ---------------------------------------------------------------------------

/**
 * Status of a single gating dimension surfaced on the dashboard.
 *   - `pass`     — fresh evidence exists and passed.
 *   - `blocked`  — evidence blocked, or a required gate failed.
 *   - `degraded` — evidence degraded (e.g. bake breach) but not blocking.
 *   - `unknown`  — no evidence for this dimension (fail-closed: treated as not
 *                  satisfying `ready`).
 *   - `n/a`      — dimension does not apply to this group (e.g. a group with
 *                  no declaration guard).
 */
export type GatingStatus = 'pass' | 'blocked' | 'degraded' | 'unknown' | 'n/a';

/** Guard status projected for a group. */
export type GuardStatus = 'active-allow' | 'active-block' | 'off' | 'n/a';

/** The evidence kinds that gate a group's readiness, in dashboard order. */
const GATING_EVIDENCE_KINDS = [
  'provisioning',
  'schema-migration',
  'reconciliation',
  'dual-write-bake',
] as const satisfies readonly EvidenceKind[];

// ---------------------------------------------------------------------------
// Snapshot shapes (read-only projections)
// ---------------------------------------------------------------------------

/** Read-only bake metric summary surfaced on the dashboard (redacted). */
export interface BakeMetricSummary {
  readonly pass: boolean;
  readonly health: RolloutHealthStatus;
  readonly sampleSize: number;
  readonly missingTelemetryCount: number;
  readonly breachCodes: readonly string[];
}

/** Per-group health projection. All fields are safe to expose (redacted). */
export interface GroupHealthSnapshot {
  readonly planId: string;
  readonly targetEnvironmentId: string;
  readonly groupId: string;
  /** Current write route == persistence source for the group. */
  readonly persistenceSource: WriteRoute;
  readonly state: RolloutState;
  /** Overall projected health for the group. */
  readonly health: RolloutHealthStatus;
  readonly guardStatus: GuardStatus;
  readonly provisioningStatus: GatingStatus;
  readonly schemaStatus: GatingStatus;
  readonly reconciliationStatus: GatingStatus;
  readonly freshGateStatus: GatingStatus;
  /** Bake summary when the group has bake evidence, else undefined. */
  readonly bake?: BakeMetricSummary;
  /** Ledger IDs of the latest evidence entry per gating kind (redacted refs). */
  readonly lastEvidenceIds: Readonly<Record<string, string>>;
  /** Latest audited route transition for the group, when one exists. */
  readonly lastTransition?: RouteTransition;
  /** Whether a rollback route is available (a confirmed prior route exists). */
  readonly rollbackAvailable: boolean;
  /** Redacted, human-readable reason for the projected health. */
  readonly reason: string;
}

/** Environment-level rollup across all groups declared by the plan. */
export interface EnvironmentHealthSnapshot {
  readonly planId: string;
  readonly targetEnvironmentId: string;
  readonly health: RolloutHealthStatus;
  readonly groups: readonly GroupHealthSnapshot[];
  readonly generatedAt: string;
  readonly reason: string;
}

// ---------------------------------------------------------------------------
// Projection inputs
// ---------------------------------------------------------------------------

/** Per-group inputs the projector correlates with the state machine. */
export interface GroupProjectionInputs {
  /** Latest bake evaluation for the group, if any. */
  readonly bake?: BakeEvaluation;
  /** Latest declaration guard decision for the group, if any. */
  readonly guard?: GuardDecision;
  /** Latest audited route transition for the group, if any. */
  readonly lastTransition?: RouteTransition;
  /** A confirmed prior route the group could roll back to, if any. */
  readonly rollbackRoute?: WriteRoute;
}

export interface ProjectHealthInput {
  readonly plan: CutoverPlan;
  readonly machine: RolloutStateMachine;
  /** Immutable evidence ledger scoped to (planId, targetEnvironmentId). */
  readonly evidenceStore: AuditEvidenceStore;
  /** Per-group correlated inputs, keyed by groupId. */
  readonly groupInputs?: Readonly<Record<string, GroupProjectionInputs>>;
  /** ISO-8601 timestamp stamped on the environment snapshot. */
  readonly generatedAt: string;
}

// ---------------------------------------------------------------------------
// Health precedence helper
// ---------------------------------------------------------------------------

const HEALTH_RANK: Record<RolloutHealthStatus, number> = {
  ready: 0,
  degraded: 1,
  blocked: 2,
};

/** Return the worse (more severe) of two health statuses. */
function worse(a: RolloutHealthStatus, b: RolloutHealthStatus): RolloutHealthStatus {
  return HEALTH_RANK[a] >= HEALTH_RANK[b] ? a : b;
}

/** Map an evidence entry status to a gating status. */
function gatingFromEvidence(entry: EvidenceLedgerEntry | undefined): GatingStatus {
  if (!entry) return 'unknown';
  switch (entry.status) {
    case 'pass':
      return 'pass';
    case 'degraded':
      return 'degraded';
    case 'blocked':
    default:
      return 'blocked';
  }
}

/** A gating status contributes `blocked`/`degraded`/`ready` to the rollup. */
function healthFromGating(status: GatingStatus): RolloutHealthStatus {
  switch (status) {
    case 'pass':
    case 'n/a':
      return 'ready';
    case 'degraded':
      return 'degraded';
    case 'blocked':
    case 'unknown':
    default:
      // Unknown coverage is fail-closed: it must not report `ready`.
      return 'blocked';
  }
}

// ---------------------------------------------------------------------------
// Evidence lookup (latest per kind, in append order)
// ---------------------------------------------------------------------------

/** Find the latest evidence entry of a kind for a group (by groupId detail). */
function latestEvidence(
  entries: readonly EvidenceLedgerEntry[],
  kind: EvidenceKind,
  groupId: string,
): EvidenceLedgerEntry | undefined {
  let found: EvidenceLedgerEntry | undefined;
  for (const entry of entries) {
    if (entry.kind !== kind) continue;
    const entryGroup = entry.payload.details?.rolloutGroupId;
    // Match a group-scoped entry, or a plan-wide entry with no group detail.
    if (entryGroup !== undefined && entryGroup !== groupId) continue;
    found = entry; // keep the last in append order
  }
  return found;
}

// ---------------------------------------------------------------------------
// Guard status projection
// ---------------------------------------------------------------------------

function projectGuardStatus(guard: GuardDecision | undefined): GuardStatus {
  if (!guard) return 'n/a';
  if (guard.reasonCode === 'allowed-guard-off') return 'off';
  return guard.outcome === 'block' ? 'active-block' : 'active-allow';
}

// ---------------------------------------------------------------------------
// Group projection
// ---------------------------------------------------------------------------

/**
 * Project a single group's health from the control-plane inputs. Pure: it
 * reads the state machine and evidence store but mutates nothing.
 */
export function projectGroupHealth(input: {
  planId: string;
  targetEnvironmentId: string;
  group: RolloutGroup;
  machine: RolloutStateMachine;
  entries: readonly EvidenceLedgerEntry[];
  inputs: GroupProjectionInputs;
}): GroupHealthSnapshot {
  const { planId, targetEnvironmentId, group, machine, entries, inputs } = input;
  const state = machine.stateOf(group.groupId);
  const route = machine.routeOf(group.groupId);
  const scopedGroup = machine.getGroup(group.groupId) ?? group;

  const provisioning = latestEvidence(entries, 'provisioning', group.groupId);
  const schema = latestEvidence(entries, 'schema-migration', group.groupId);
  const reconciliation = latestEvidence(entries, 'reconciliation', group.groupId);
  const bakeEvidence = latestEvidence(entries, 'dual-write-bake', group.groupId);

  const provisioningStatus = gatingFromEvidence(provisioning);
  const schemaStatus = gatingFromEvidence(schema);
  const reconciliationStatus = gatingFromEvidence(reconciliation);

  // Bake status derives from the correlated evaluation when present, else the
  // ledger entry, else unknown.
  const bake = inputs.bake;
  let bakeSummary: BakeMetricSummary | undefined;
  if (bake) {
    bakeSummary = Object.freeze({
      pass: bake.pass,
      health: bake.health,
      sampleSize: bake.metrics.sampleSize,
      missingTelemetryCount: bake.metrics.missingTelemetryCount,
      breachCodes: Object.freeze(bake.breaches.map((b) => b.code)),
    });
  }

  // Fresh-gate status: all gating dimensions must pass to be `pass`.
  const gatingStatuses: GatingStatus[] = [
    provisioningStatus,
    schemaStatus,
    reconciliationStatus,
  ];
  if (bake) {
    gatingStatuses.push(bake.pass ? 'pass' : 'degraded');
  } else if (bakeEvidence) {
    gatingStatuses.push(gatingFromEvidence(bakeEvidence));
  } else {
    gatingStatuses.push('unknown');
  }

  const freshGateStatus: GatingStatus = deriveFreshGate(gatingStatuses);

  // Guard projection.
  const guardStatus = projectGuardStatus(inputs.guard);

  // ----- Health derivation (fail-closed) -----
  const reasons: string[] = [];
  let health: RolloutHealthStatus = 'ready';

  // 1. Roll up gating evidence health.
  for (const [label, status] of [
    ['provisioning', provisioningStatus],
    ['schema', schemaStatus],
    ['reconciliation', reconciliationStatus],
  ] as const) {
    const contributed = healthFromGating(status);
    if (contributed !== 'ready') {
      reasons.push(`${label}=${status}`);
    }
    health = worse(health, contributed);
  }

  // 2. Bake overlay.
  if (bake) {
    health = worse(health, bake.health);
    if (bake.health !== 'ready') {
      reasons.push(`bake=${bake.health}`);
    }
  }

  // 3. Guard overlay.
  if (inputs.guard) {
    health = worse(health, inputs.guard.health);
    if (inputs.guard.health !== 'ready') {
      reasons.push(`guard=${inputs.guard.reasonCode}`);
    }
  }

  // 4. State-machine overlay (an explicit blocked/degraded overlay wins).
  health = worse(health, scopedGroup.health);
  if (scopedGroup.health !== 'ready') {
    reasons.push(`overlay=${scopedGroup.health}`);
  }

  // 5. Non-relational persistence source can NEVER be `ready`.
  const isRelationalPrimary = route === 'postgres';
  if (!isRelationalPrimary && health === 'ready') {
    health = 'degraded';
    reasons.push(`non-relational-source=${route}`);
  }

  const lastEvidenceIds: Record<string, string> = {};
  if (provisioning) lastEvidenceIds.provisioning = provisioning.evidenceId;
  if (schema) lastEvidenceIds['schema-migration'] = schema.evidenceId;
  if (reconciliation) lastEvidenceIds.reconciliation = reconciliation.evidenceId;
  if (bakeEvidence) lastEvidenceIds['dual-write-bake'] = bakeEvidence.evidenceId;

  const reason =
    reasons.length === 0
      ? `ready: postgres-primary with all gates pass`
      : reasons.join('; ');

  return Object.freeze({
    planId,
    targetEnvironmentId,
    groupId: group.groupId,
    persistenceSource: route,
    state,
    health,
    guardStatus,
    provisioningStatus,
    schemaStatus,
    reconciliationStatus,
    freshGateStatus,
    bake: bakeSummary,
    lastEvidenceIds: Object.freeze(lastEvidenceIds),
    lastTransition: inputs.lastTransition,
    rollbackAvailable: inputs.rollbackRoute !== undefined,
    reason,
  });
}

/** Derive the aggregate fresh-gate status from the gating dimensions. */
function deriveFreshGate(statuses: readonly GatingStatus[]): GatingStatus {
  let worstRank = 0; // pass
  const rank: Record<GatingStatus, number> = {
    pass: 0,
    'n/a': 0,
    degraded: 1,
    unknown: 2,
    blocked: 3,
  };
  for (const s of statuses) {
    worstRank = Math.max(worstRank, rank[s]);
  }
  if (worstRank === 0) return 'pass';
  if (worstRank === 1) return 'degraded';
  if (worstRank === 2) return 'unknown';
  return 'blocked';
}

// ---------------------------------------------------------------------------
// Environment projection (dashboard entrypoint)
// ---------------------------------------------------------------------------

/**
 * Project the full environment health snapshot. This is the read-only
 * dashboard entrypoint: it takes the plan + state machine + evidence store and
 * returns per-group snapshots rolled up to an environment health. It mutates
 * nothing and performs no I/O.
 */
export function projectEnvironmentHealth(input: ProjectHealthInput): EnvironmentHealthSnapshot {
  const scope: AuditScopeKey = {
    planId: input.plan.planId,
    targetEnvironmentId: input.plan.targetEnvironmentId,
  };
  const entries = input.evidenceStore.list(scope);
  const groupInputs = input.groupInputs ?? {};

  const groups: GroupHealthSnapshot[] = input.plan.rolloutGroups.map((group) =>
    projectGroupHealth({
      planId: input.plan.planId,
      targetEnvironmentId: input.plan.targetEnvironmentId,
      group,
      machine: input.machine,
      entries,
      inputs: groupInputs[group.groupId] ?? {},
    }),
  );

  let health: RolloutHealthStatus = groups.length === 0 ? 'blocked' : 'ready';
  const blockedGroups: string[] = [];
  const degradedGroups: string[] = [];
  for (const g of groups) {
    health = worse(health, g.health);
    if (g.health === 'blocked') blockedGroups.push(g.groupId);
    else if (g.health === 'degraded') degradedGroups.push(g.groupId);
  }

  let reason: string;
  if (groups.length === 0) {
    reason = 'blocked: plan declares no rollout groups';
  } else if (blockedGroups.length > 0) {
    reason = `blocked: ${blockedGroups.join(', ')}`;
  } else if (degradedGroups.length > 0) {
    reason = `degraded: ${degradedGroups.join(', ')}`;
  } else {
    reason = 'ready: all groups postgres-primary and gates pass';
  }

  return Object.freeze({
    planId: input.plan.planId,
    targetEnvironmentId: input.plan.targetEnvironmentId,
    health,
    groups: Object.freeze(groups),
    generatedAt: input.generatedAt,
    reason,
  });
}

// ---------------------------------------------------------------------------
// Read-only dashboard handler (framework-agnostic)
// ---------------------------------------------------------------------------

/** A framework-agnostic read-only dashboard response. */
export interface DashboardResponse {
  readonly status: number;
  readonly body: EnvironmentHealthSnapshot;
}

/**
 * Pure dashboard handler: returns the environment snapshot with an HTTP-style
 * status derived from health (200 ready, 200 degraded, 503 blocked). This is a
 * pure function returning a plain object — wiring it into an Express route is a
 * separate additive module and does NOT change {@link buildV4App}'s signature.
 */
export function handleHealthDashboard(input: ProjectHealthInput): DashboardResponse {
  const body = projectEnvironmentHealth(input);
  const status = body.health === 'blocked' ? 503 : 200;
  return Object.freeze({ status, body });
}

export { GATING_EVIDENCE_KINDS };
