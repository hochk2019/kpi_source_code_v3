/**
 * Cutover runtime composition + final no-fallback validator (Task 7.1).
 *
 * This module is STRICTLY ADDITIVE. It composes the pure cutover components
 * built in earlier waves into a single, feature/config-gated runtime path and
 * adds the final no-fallback safety validator. It does NOT change the
 * signature of `buildV4App`, `startApiServer`, `createRuntimePersistence`, or
 * `resolveServerV4Config`; it only *imports types* from the runtime config and
 * *composes* cutover value objects. There is no I/O and no operator action.
 *
 * Two capabilities:
 *   1. `composeCutoverRuntime` — wires control plane (RolloutStateMachine +
 *      WriteRouter over a versioned RouteTable), health projection, alerting,
 *      the fresh approval gate, the declaration guard and (optionally) a
 *      dual-write coordinator into one object, but ONLY when the feature/config
 *      gate is enabled. When the gate is OFF (the default), the returned
 *      runtime is `{ enabled: false }` and the caller's existing behavior is
 *      unchanged.
 *   2. `validateFinalNoFallback` — the core cutover safety invariant. When a
 *      group is at `final-postgres-only`, the runtime config MUST forbid any
 *      implicit SQLite fallback: persistence mode `postgres`, legacy SQLite
 *      fallback false/unset, a valid PostgreSQL secret/URL reference and NO
 *      `dbFile` demanded for the primary path. It is fail-closed: any
 *      configuration that could reach SQLite in final mode is rejected.
 *
 * SAFETY:
 *   - Gate defaults OFF: no config/env opt-in ⇒ cutover runtime inert.
 *   - Final mode fails closed: a fallback-permitting config in final mode is a
 *     hard error, never a silent downgrade to SQLite.
 *   - The SQLite retirement checker only *reports* `retirement-ready`; it never
 *     deletes files or data.
 */

import type {
  ServerV4Config,
  ServerV4PersistenceMode,
} from '../config/server-v4-config.js';
import type {
  CutoverPlan,
  RolloutGroup,
  RolloutState,
} from './cutoverControlPlane.js';
import {
  RolloutStateMachine,
  WriteRouter,
  createRouteTable,
  type RouteTable,
  type RouteTableRule,
} from './rolloutStateMachine.js';
import {
  projectEnvironmentHealth,
  type EnvironmentHealthSnapshot,
  type GroupProjectionInputs,
} from './healthProjection.js';
import { createAlertAdapter, type AlertAdapter, type AlertSink } from './alertAdapter.js';
import type { AuditEvidenceStore } from './cutoverControlPlane.js';
import { evaluateFreshGate, type FreshGateResult } from './freshGateEvaluator.js';
import type { DeclarationCutoverPolicy } from './declarationCutoverPolicy.js';
import {
  evaluateImporterWriteGuard,
  type GuardDecision,
  type ImporterWriteRequest,
} from './declarationMigrationGuard.js';

// ---------------------------------------------------------------------------
// Feature/config gate
// ---------------------------------------------------------------------------

/**
 * Config-shaped inputs that decide whether the cutover runtime activates.
 * Kept intentionally minimal and env-agnostic so callers can source it from
 * `KPI_API_*` env vars, a feature-flag service, or a test fixture.
 */
export interface CutoverFeatureConfig {
  /**
   * Master enable switch for the cutover runtime composition. Defaults to
   * `false` — when unset/false the composed runtime is inert and existing
   * behavior is unchanged.
   */
  readonly cutoverEnabled?: boolean;
  /** Effective persistence mode of the surrounding runtime. */
  readonly persistenceMode: ServerV4PersistenceMode;
}

/**
 * Resolve whether the cutover runtime should be active. The gate is OFF unless
 * `cutoverEnabled === true`. Persistence mode alone never turns it on, so a
 * plain `postgres` deploy without the flag keeps today's behavior.
 */
export function isCutoverRuntimeEnabled(config: CutoverFeatureConfig): boolean {
  return config.cutoverEnabled === true;
}

/**
 * Parse a raw environment-style value into the boolean feature flag. Accepts
 * `'1'`/`'true'` (case-insensitive) as enabled; everything else (including
 * undefined) is disabled. Provided as a convenience so callers do not sprinkle
 * ad-hoc truthiness checks around the gate.
 */
export function parseCutoverEnabledFlag(raw: string | undefined | null): boolean {
  if (typeof raw !== 'string') return false;
  const normalized = raw.trim().toLowerCase();
  return normalized === '1' || normalized === 'true';
}

// ---------------------------------------------------------------------------
// Composed runtime
// ---------------------------------------------------------------------------

/** Optional dual-write wiring surfaced by the composed runtime. */
export interface CutoverRuntimeComposition {
  readonly plan: CutoverPlan;
  readonly stateMachine: RolloutStateMachine;
  readonly router: WriteRouter;
  readonly routeTable: RouteTable;
  readonly alertAdapter: AlertAdapter;
  readonly evidenceStore: AuditEvidenceStore;
  /** Optional declaration policy governing the declaration group. */
  readonly declarationPolicy?: DeclarationCutoverPolicy;
  /** Project the environment-level health snapshot on demand. */
  projectHealth(inputs: {
    readonly generatedAt: string;
    readonly groupInputs?: Readonly<Record<string, GroupProjectionInputs>>;
  }): EnvironmentHealthSnapshot;
  /** Evaluate the fresh approval gate on demand. */
  evaluateGate(input: {
    readonly now: string;
    readonly maxAgeMs: number;
    readonly approver: string;
    readonly policyVersion: string;
    readonly correlationId: string;
    readonly declarationGroupIds?: readonly string[];
  }): FreshGateResult;
  /**
   * Evaluate the declaration migration guard for an importer write. Fail-closed
   * when the declaration policy is absent (guard treated as inactive/blocked).
   */
  guardImporterWrite(input: {
    readonly rolloutGroupId: string;
    readonly request: ImporterWriteRequest;
    readonly now?: () => string;
  }): GuardDecision;
}

/** Discriminated result of composing the cutover runtime. */
export type CutoverRuntime =
  | { readonly enabled: false; readonly reason: string }
  | ({ readonly enabled: true } & CutoverRuntimeComposition);

export interface ComposeCutoverRuntimeInput {
  readonly featureConfig: CutoverFeatureConfig;
  readonly plan: CutoverPlan;
  readonly routeRules: readonly RouteTableRule[];
  readonly evidenceStore: AuditEvidenceStore;
  readonly alertSink: AlertSink;
  readonly declarationPolicy?: DeclarationCutoverPolicy;
}

/**
 * Compose the cutover runtime path from already-built pure components. When the
 * feature gate is OFF, returns an inert `{ enabled: false }` result so the
 * surrounding runtime keeps its current behavior. When ON, wires the state
 * machine, router (over a plan-versioned route table), alerting, health
 * projection, fresh gate and declaration guard together.
 */
export function composeCutoverRuntime(input: ComposeCutoverRuntimeInput): CutoverRuntime {
  if (!isCutoverRuntimeEnabled(input.featureConfig)) {
    return Object.freeze({
      enabled: false as const,
      reason: 'cutover runtime disabled (feature gate off)',
    });
  }

  const routeTable = createRouteTable({
    version: input.plan.routeTableVersion,
    rules: input.routeRules,
    declaredGroupIds: input.plan.rolloutGroups.map((group) => group.groupId),
  });
  const stateMachine = new RolloutStateMachine(input.plan);
  const router = new WriteRouter(stateMachine, routeTable);
  const alertAdapter = createAlertAdapter(input.alertSink);

  const composition: CutoverRuntimeComposition = {
    plan: input.plan,
    stateMachine,
    router,
    routeTable,
    alertAdapter,
    evidenceStore: input.evidenceStore,
    declarationPolicy: input.declarationPolicy,
    projectHealth(healthInputs) {
      return projectEnvironmentHealth({
        plan: input.plan,
        machine: stateMachine,
        evidenceStore: input.evidenceStore,
        groupInputs: healthInputs.groupInputs,
        generatedAt: healthInputs.generatedAt,
      });
    },
    evaluateGate(gateInput) {
      return evaluateFreshGate({
        plan: input.plan,
        evidenceStore: input.evidenceStore,
        now: gateInput.now,
        maxAgeMs: gateInput.maxAgeMs,
        approver: gateInput.approver,
        policyVersion: gateInput.policyVersion,
        correlationId: gateInput.correlationId,
        declarationGroupIds: gateInput.declarationGroupIds,
      });
    },
    guardImporterWrite(guardInput) {
      return evaluateImporterWriteGuard({
        policy: input.declarationPolicy ?? null,
        planId: input.plan.planId,
        targetEnvironmentId: input.plan.targetEnvironmentId,
        rolloutGroupId: guardInput.rolloutGroupId,
        request: guardInput.request,
        store: input.evidenceStore,
        now: guardInput.now,
      });
    },
  };

  return Object.freeze({ enabled: true as const, ...composition });
}

// ---------------------------------------------------------------------------
// Final no-fallback validator (core safety invariant)
// ---------------------------------------------------------------------------

/** Reason codes explaining why final no-fallback validation failed. */
export type FinalNoFallbackViolationCode =
  | 'MODE_NOT_POSTGRES'
  | 'LEGACY_SQLITE_FALLBACK_ENABLED'
  | 'MISSING_POSTGRES_URL'
  | 'DBFILE_DEMANDED_FOR_PRIMARY';

export interface FinalNoFallbackViolation {
  readonly code: FinalNoFallbackViolationCode;
  readonly message: string;
}

export interface FinalNoFallbackResult {
  /** True only when the config forbids every implicit SQLite fallback. */
  readonly ok: boolean;
  readonly violations: readonly FinalNoFallbackViolation[];
}

/** The subset of {@link ServerV4Config} the final validator inspects. */
export type FinalModeConfig = Pick<
  ServerV4Config,
  'dbFile' | 'persistenceMode' | 'postgresUrl' | 'postgresLegacySqliteFallback'
>;

/**
 * Validate that a runtime config used while any group is `final-postgres-only`
 * cannot reach SQLite. Fail-closed: it returns every violation it finds rather
 * than the first, so operators see the full picture, and `ok` is true only when
 * there are zero violations.
 *
 * Rules (design "Final mode không fallback"):
 *   - persistence mode MUST be `postgres`;
 *   - `postgresLegacySqliteFallback` MUST be false/unset;
 *   - a PostgreSQL URL/secret reference MUST be present;
 *   - `dbFile` MUST NOT be demanded for the primary path (must be null/blank).
 */
export function validateFinalNoFallback(
  config: FinalModeConfig,
): FinalNoFallbackResult {
  const violations: FinalNoFallbackViolation[] = [];

  if (config.persistenceMode !== 'postgres') {
    violations.push({
      code: 'MODE_NOT_POSTGRES',
      message:
        `Final mode requires persistenceMode="postgres" but got ` +
        `"${config.persistenceMode}"`,
    });
  }

  if (config.postgresLegacySqliteFallback === true) {
    violations.push({
      code: 'LEGACY_SQLITE_FALLBACK_ENABLED',
      message:
        'Final mode forbids postgresLegacySqliteFallback; it must be false/unset',
    });
  }

  if (typeof config.postgresUrl !== 'string' || config.postgresUrl.trim() === '') {
    violations.push({
      code: 'MISSING_POSTGRES_URL',
      message: 'Final mode requires a valid PostgreSQL URL/secret reference',
    });
  }

  if (typeof config.dbFile === 'string' && config.dbFile.trim() !== '') {
    violations.push({
      code: 'DBFILE_DEMANDED_FOR_PRIMARY',
      message:
        'Final mode must not open/require a dbFile for the primary path; ' +
        'a configured dbFile implies a latent SQLite route',
    });
  }

  return Object.freeze({
    ok: violations.length === 0,
    violations: Object.freeze(violations),
  });
}

/**
 * Assert the final no-fallback invariant, throwing (fail-closed) if any group is
 * `final-postgres-only` while the config could still reach SQLite. When no group
 * is in final mode this is a no-op — non-final deployments keep their behavior.
 */
export function assertFinalNoFallback(input: {
  readonly config: FinalModeConfig;
  readonly groups: readonly RolloutGroup[];
}): FinalNoFallbackResult {
  const hasFinalGroup = input.groups.some(
    (group) => group.state === 'final-postgres-only',
  );
  const result = validateFinalNoFallback(input.config);
  if (hasFinalGroup && !result.ok) {
    const detail = result.violations.map((v) => `${v.code}: ${v.message}`).join('; ');
    throw new Error(`Final no-fallback validation failed: ${detail}`);
  }
  return result;
}

// ---------------------------------------------------------------------------
// SQLite retirement checker (report-only)
// ---------------------------------------------------------------------------

/** Preconditions that must all hold before SQLite may be retired. */
export interface RetirementReadinessInput {
  /** All declared rollout groups. */
  readonly groups: readonly RolloutGroup[];
  /** Retention window has fully elapsed for every group. */
  readonly retentionSatisfied: boolean;
  /** A backup + restore drill passed against the target. */
  readonly restoreDrillPassed: boolean;
  /** The fresh approval gate passed with in-scope, fresh evidence. */
  readonly freshGatePassed: boolean;
  /** No outstanding items remain in the repair queue. */
  readonly repairQueueDrained: boolean;
}

export type RetirementReadiness =
  | { readonly status: 'retirement-ready' }
  | { readonly status: 'not-ready'; readonly unmet: readonly string[] };

/**
 * Report whether SQLite retirement preconditions are met. This is REPORT-ONLY:
 * it never deletes a file or any data. Retirement requires every group at
 * `postgres-primary` or `final-postgres-only`, retention satisfied, a passed
 * restore drill, a passed fresh gate and a drained repair queue.
 */
export function checkSqliteRetirementReady(
  input: RetirementReadinessInput,
): RetirementReadiness {
  const unmet: string[] = [];

  const terminalStates: readonly RolloutState[] = [
    'postgres-primary',
    'retirement-ready',
    'final-postgres-only',
  ];
  const allPromoted = input.groups.every((group) =>
    terminalStates.includes(group.state),
  );
  if (input.groups.length === 0) unmet.push('no rollout groups declared');
  if (!allPromoted) unmet.push('not every group is postgres-primary or later');
  if (!input.retentionSatisfied) unmet.push('retention window not satisfied');
  if (!input.restoreDrillPassed) unmet.push('backup/restore drill not passed');
  if (!input.freshGatePassed) unmet.push('fresh approval gate not passed');
  if (!input.repairQueueDrained) unmet.push('repair queue not drained');

  if (unmet.length === 0) {
    return Object.freeze({ status: 'retirement-ready' as const });
  }
  return Object.freeze({
    status: 'not-ready' as const,
    unmet: Object.freeze(unmet),
  });
}
