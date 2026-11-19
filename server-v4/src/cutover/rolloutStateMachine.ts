/**
 * Rollout state machine + write router for the v4 production write cutover
 * (Task 4.1).
 *
 * This module is ADDITIVE. It only *imports* stable contracts from
 * {@link ./cutoverControlPlane} (RolloutGroup, RolloutHealthStatus,
 * CutoverPlan, RouteTransition, createRouteTransition, WriteRoute,
 * RolloutState). No existing symbol signature is changed.
 *
 * Responsibilities:
 *   - `RolloutStateMachine`: owns per-group lifecycle state (planned →
 *     backfill-verified → dual-write-baking → promotion-ready →
 *     postgres-primary, plus rollback-active / retirement-ready /
 *     final-postgres-only). It rejects illegal transitions and binds each
 *     group to the plan + route-table version. Every accepted transition
 *     yields an audited {@link RouteTransition}.
 *   - `WriteRouter`: resolves an operation/module to a rollout group STRICTLY
 *     via the plan's versioned route table — never from client/user input
 *     (anti group-spoofing). It returns the current write route
 *     (sqlite / sqlite-dual-write / postgres) for that group's live state.
 *
 * SAFETY:
 *   - Unknown operation/module coverage is `blocked`, never silently routed.
 *   - A `postgres-primary` group routes to PostgreSQL only; there is no
 *     implicit SQLite fallback here.
 *   - The group is derived from the route table; any caller-supplied group is
 *     ignored so a client cannot spoof its way onto another route.
 *
 * No I/O: this module is pure and deterministic (side-effect free).
 */

import {
  createRouteTransition,
  type CutoverPlan,
  type RolloutGroup,
  type RolloutHealthStatus,
  type RolloutState,
  type RouteTransition,
  type WriteRoute,
} from './cutoverControlPlane.js';

// ---------------------------------------------------------------------------
// Route table (versioned, plan-owned)
// ---------------------------------------------------------------------------

/**
 * A single route-table rule mapping an operation/module surface to a rollout
 * group. `module` is the write surface (e.g. `auth`, `declarations`),
 * `operation` optionally narrows to a specific write op. A rule with no
 * `operation` matches every operation for that module.
 */
export interface RouteTableRule {
  readonly module: string;
  readonly operation?: string;
  readonly groupId: string;
}

/** A versioned, immutable route table bound to a plan's routeTableVersion. */
export interface RouteTable {
  readonly version: string;
  readonly rules: readonly RouteTableRule[];
}

/**
 * Build a versioned route table. Rejects rules that reference a group not
 * declared by the plan and rejects duplicate (module, operation) keys so a
 * lookup is always unambiguous.
 */
export function createRouteTable(input: {
  version: string;
  rules: readonly RouteTableRule[];
  declaredGroupIds: readonly string[];
}): RouteTable {
  const declared = new Set(input.declaredGroupIds);
  const seen = new Set<string>();
  for (const rule of input.rules) {
    if (!declared.has(rule.groupId)) {
      throw new Error(
        `Route rule references undeclared group "${rule.groupId}" for module "${rule.module}"`,
      );
    }
    const key = ruleKey(rule.module, rule.operation);
    if (seen.has(key)) {
      throw new Error(`Duplicate route rule for ${key}`);
    }
    seen.add(key);
  }
  return Object.freeze({
    version: input.version,
    rules: Object.freeze(input.rules.map((rule) => Object.freeze({ ...rule }))),
  });
}

function ruleKey(module: string, operation?: string): string {
  return `${module}::${operation ?? '*'}`;
}

// ---------------------------------------------------------------------------
// State machine: legal transitions
// ---------------------------------------------------------------------------

/**
 * Allowed lifecycle transitions per the design "Quy tắc transition" table.
 * Any (from → to) pair not listed here is rejected as an illegal transition.
 */
const LEGAL_TRANSITIONS: Readonly<Record<RolloutState, readonly RolloutState[]>> =
  Object.freeze({
    planned: ['backfill-verified'],
    'backfill-verified': ['dual-write-baking'],
    'dual-write-baking': ['promotion-ready'],
    'promotion-ready': ['postgres-primary'],
    'postgres-primary': ['rollback-active', 'retirement-ready'],
    'rollback-active': ['dual-write-baking'],
    'retirement-ready': ['final-postgres-only'],
    'final-postgres-only': [],
  });

/** The write route a group uses while in each lifecycle state. */
const STATE_ROUTE: Readonly<Record<RolloutState, WriteRoute>> = Object.freeze({
  planned: 'sqlite',
  'backfill-verified': 'sqlite',
  'dual-write-baking': 'sqlite-dual-write',
  'promotion-ready': 'sqlite',
  'postgres-primary': 'postgres',
  'rollback-active': 'sqlite',
  'retirement-ready': 'postgres',
  'final-postgres-only': 'postgres',
});

export function isLegalTransition(from: RolloutState, to: RolloutState): boolean {
  return LEGAL_TRANSITIONS[from]?.includes(to) ?? false;
}

export function routeForState(state: RolloutState): WriteRoute {
  return STATE_ROUTE[state];
}

// ---------------------------------------------------------------------------
// RolloutStateMachine
// ---------------------------------------------------------------------------

export interface TransitionInput {
  readonly groupId: string;
  readonly toState: RolloutState;
  readonly approver: string;
  readonly effectiveAt: string;
  readonly correlationId: string;
}

export interface TransitionResult {
  readonly group: RolloutGroup;
  readonly transition: RouteTransition;
}

/**
 * Owns the per-group lifecycle for a single plan. It is the single source of
 * truth for a group's state, health and current write route. Illegal
 * transitions throw; the group set is fixed to the plan's declared groups.
 */
export class RolloutStateMachine {
  private readonly plan: CutoverPlan;
  private readonly groups: Map<string, RolloutGroup>;

  constructor(plan: CutoverPlan) {
    this.plan = plan;
    this.groups = new Map(
      plan.rolloutGroups.map((group) => [group.groupId, group] as const),
    );
  }

  /** The plan + route-table version this machine is bound to. */
  get routeTableVersion(): string {
    return this.plan.routeTableVersion;
  }

  /** Snapshot of a declared group, or undefined if the group is unknown. */
  getGroup(groupId: string): RolloutGroup | undefined {
    return this.groups.get(groupId);
  }

  /** All declared groups (defensive copy). */
  listGroups(): readonly RolloutGroup[] {
    return Object.freeze([...this.groups.values()]);
  }

  /** Current lifecycle state of a declared group; throws if unknown. */
  stateOf(groupId: string): RolloutState {
    return this.requireGroup(groupId).state;
  }

  /** Current write route of a declared group; throws if unknown. */
  routeOf(groupId: string): WriteRoute {
    return routeForState(this.requireGroup(groupId).state);
  }

  /**
   * Apply a lifecycle transition to a group. Rejects unknown groups and
   * illegal (from → to) transitions. On success the group is updated and an
   * audited {@link RouteTransition} is returned recording previous/new route,
   * approver and effective time. Health defaults to `degraded` after a
   * rollback (per design: hold until a fresh gate passes) and `ready` after a
   * promotion to `postgres-primary`; otherwise the health overlay is
   * preserved.
   */
  transition(input: TransitionInput): TransitionResult {
    const group = this.requireGroup(input.groupId);
    if (!isLegalTransition(group.state, input.toState)) {
      throw new Error(
        `Illegal rollout transition for group "${group.groupId}": ` +
          `${group.state} -> ${input.toState}`,
      );
    }

    const previousRoute = routeForState(group.state);
    const newRoute = routeForState(input.toState);
    const health = nextHealth(input.toState, group.health);

    const updated: RolloutGroup = Object.freeze({
      ...group,
      state: input.toState,
      route: newRoute,
      health,
    });
    this.groups.set(group.groupId, updated);

    const transition = createRouteTransition({
      planId: this.plan.planId,
      targetEnvironmentId: this.plan.targetEnvironmentId,
      groupId: group.groupId,
      previousRoute,
      newRoute,
      approver: input.approver,
      effectiveAt: input.effectiveAt,
      correlationId: input.correlationId,
    });

    return Object.freeze({ group: updated, transition });
  }

  private requireGroup(groupId: string): RolloutGroup {
    const group = this.groups.get(groupId);
    if (!group) {
      throw new Error(`Unknown rollout group "${groupId}" (not declared by plan)`);
    }
    return group;
  }
}

/**
 * Derive the health overlay implied by entering a state. Promotion to
 * `postgres-primary` yields `ready`; a rollback yields `degraded` and holds it;
 * all other transitions preserve the previous overlay.
 */
function nextHealth(
  toState: RolloutState,
  previous: RolloutHealthStatus,
): RolloutHealthStatus {
  if (toState === 'postgres-primary') return 'ready';
  if (toState === 'rollback-active') return 'degraded';
  return previous;
}

// ---------------------------------------------------------------------------
// WriteRouter
// ---------------------------------------------------------------------------

/** A resolved routing decision for a write request. */
export interface RouteResolution {
  readonly groupId: string;
  readonly route: WriteRoute;
  readonly health: RolloutHealthStatus;
  /** True when the route table has no coverage for the requested surface. */
  readonly blocked: boolean;
  /** Present only when blocked; explains why. */
  readonly reason?: string;
}

/**
 * A write request as seen by the router. The `group` is intentionally NOT part
 * of this shape: the router resolves the group from the plan's route table so
 * a client cannot spoof its way onto another group's route.
 */
export interface WriteRequest {
  readonly module: string;
  readonly operation?: string;
}

/**
 * Resolves each operation/module to a rollout group via the plan's versioned
 * route table, then to the group's current write route. It never trusts a
 * caller-supplied group. Unknown coverage resolves to a `blocked` decision.
 */
export class WriteRouter {
  private readonly machine: RolloutStateMachine;
  private readonly table: RouteTable;

  constructor(machine: RolloutStateMachine, table: RouteTable) {
    if (table.version !== machine.routeTableVersion) {
      throw new Error(
        `Route table version "${table.version}" does not match plan route ` +
          `table version "${machine.routeTableVersion}"`,
      );
    }
    this.machine = machine;
    this.table = table;
  }

  /**
   * Resolve a write request to a route. Resolution order:
   *   1. exact (module, operation) rule,
   *   2. module-wide rule (no operation),
   * else the surface is uncovered and the decision is `blocked`.
   * A caller-supplied group is ignored by construction.
   */
  resolve(request: WriteRequest): RouteResolution {
    const groupId = this.resolveGroupId(request);
    if (groupId === undefined) {
      return Object.freeze({
        groupId: '',
        route: 'sqlite',
        health: 'blocked',
        blocked: true,
        reason:
          `No route-table coverage for module "${request.module}"` +
          (request.operation ? ` operation "${request.operation}"` : ''),
      });
    }

    const group = this.machine.getGroup(groupId);
    if (!group) {
      // Route table referenced a group the state machine does not know.
      return Object.freeze({
        groupId,
        route: 'sqlite',
        health: 'blocked',
        blocked: true,
        reason: `Route table group "${groupId}" is not declared by the plan`,
      });
    }

    const blocked = group.health === 'blocked';
    return Object.freeze({
      groupId,
      route: routeForState(group.state),
      health: group.health,
      blocked,
      reason: blocked ? `Group "${groupId}" health is blocked` : undefined,
    });
  }

  private resolveGroupId(request: WriteRequest): string | undefined {
    let moduleWide: string | undefined;
    for (const rule of this.table.rules) {
      if (rule.module !== request.module) continue;
      if (rule.operation === undefined) {
        moduleWide = rule.groupId;
        continue;
      }
      if (rule.operation === request.operation) {
        return rule.groupId;
      }
    }
    return moduleWide;
  }
}
