import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import {
  createCutoverPlan,
  createRolloutGroup,
  createEvidenceEntry,
  createInMemoryAuditEvidenceStore,
} from '../../server-v4/src/cutover/cutoverControlPlane.ts';
import {
  evaluateFreshGate,
  evaluateGroupGate,
  classifyEntry,
  buildApprovalAudit,
  ENVIRONMENT_REQUIRED_KINDS,
  GROUP_REQUIRED_KINDS,
  DECLARATION_REQUIRED_KIND,
} from '../../server-v4/src/cutover/freshGateEvaluator.ts';

/**
 * Property 9: Fresh gate là complete, fresh và fail-closed.
 *
 * "For all approval evidence sets, promotion SHALL được phép only if every
 *  required evidence kind tồn tại cho cùng plan và target environment, được
 *  thu thập sau plan start, và không có status `blocked` hoặc `degraded`;
 *  otherwise every rollout group SHALL bị từ chối promotion với
 *  unmet-condition list."
 *
 * **Validates: Requirements 6.3, 10.1, 10.2, 10.3**
 *
 * Đối tượng: evaluateFreshGate / evaluateGroupGate / classifyEntry /
 * buildApprovalAudit + hằng ENVIRONMENT_REQUIRED_KINDS / GROUP_REQUIRED_KINDS /
 * DECLARATION_REQUIRED_KIND (server-v4/src/cutover/freshGateEvaluator.ts,
 * Task 6.3).
 *
 * Bất biến được chứng minh (>= 100 iterations, fake plan + evidence store thuần,
 * KHÔNG DB thật / secret thật; timestamp dựng từ fc.integer +
 * new Date(ms).toISOString()):
 *   1. gate.pass ⟺ (có declared group) VÀ mọi group mọi required kind đạt:
 *      complete (đủ kind) + fresh (collectedAt > plan.startedAt, <= now, trong
 *      maxAge, không future) + cùng plan/target + status pass; đối chiếu với
 *      một oracle độc lập tính lại từng (group, kind).
 *   2. Group authorized ⟺ oracle authorized; unmet reason đúng loại
 *      (missing/stale/cross-plan/cross-target/blocked/degraded).
 *   3. Adverse fresh evidence (blocked/degraded) INVALIDATE group dù có
 *      passing entry cùng kind.
 *   4. authorizedGroups ⊆ declared groups; approval audit redacted; empty plan
 *      luôn fail-closed.
 *   5. classifyEntry khớp oracle phân loại đơn entry.
 */

const NUM_RUNS = 200;

const PLAN_ID = 'planA';
const OTHER_PLAN_ID = 'planB';
const TARGET = 'envProd';
const OTHER_TARGET = 'envStage';
const STARTED_MS = Date.parse('2026-01-01T00:00:00.000Z');
const NOW_MS = STARTED_MS + 24 * 60 * 60 * 1000; // now = start + 24h
const NOW_ISO = new Date(NOW_MS).toISOString();
const MAX_AGE_MS = 48 * 60 * 60 * 1000; // 48h window

const ADVERSE_REASON = { blocked: 'blocked', degraded: 'degraded' };

function iso(ms) {
  return new Date(ms).toISOString();
}

// ---------------------------------------------------------------------------
// Independent oracle: classify one entry against plan/target/freshness window.
// Mirrors the specification WITHOUT reusing the source implementation.
// Precedence: cross-plan -> cross-target -> stale -> adverse-status.
// ---------------------------------------------------------------------------
function oracleClassify(entry, plan) {
  if (entry.planId !== plan.planId) return 'cross-plan';
  if (entry.targetEnvironmentId !== plan.targetEnvironmentId) return 'cross-target';
  const collectedMs = Date.parse(entry.collectedAt);
  if (Number.isNaN(collectedMs)) return 'stale';
  if (collectedMs <= STARTED_MS) return 'stale'; // not strictly after plan start
  if (collectedMs > NOW_MS) return 'stale'; // future
  if (NOW_MS - collectedMs > MAX_AGE_MS) return 'stale'; // too old
  if (entry.status === 'blocked') return 'blocked';
  if (entry.status === 'degraded') return 'degraded';
  return undefined; // acceptable
}

/** Does an entry apply to a group (group-scoped) or to the environment? */
function oracleApplies(entry, groupId) {
  const g = entry.payload?.details?.rolloutGroupId;
  if (g === undefined) return true;
  return g === groupId;
}

/**
 * Oracle: evaluate one required kind for a group over the entries.
 * Returns { ok:true } or { ok:false, reason }.
 * Fail-closed precedence matches source: missing -> adverse -> acceptable ->
 * latest non-acceptable reason.
 */
function oracleEvaluateKind(entries, kind, groupId, plan) {
  const applicable = entries.filter(
    (e) => e.kind === kind && oracleApplies(e, groupId),
  );
  if (applicable.length === 0) return { ok: false, reason: 'missing' };

  // Any fresh, in-scope, adverse entry invalidates the group.
  for (const entry of applicable) {
    if (entry.planId !== plan.planId) continue;
    if (entry.targetEnvironmentId !== plan.targetEnvironmentId) continue;
    const reason = oracleClassify(entry, plan);
    if (reason === 'blocked' || reason === 'degraded') {
      return { ok: false, reason };
    }
  }

  let acceptable = false;
  let lastReason = 'missing';
  for (const entry of applicable) {
    const reason = oracleClassify(entry, plan);
    if (reason === undefined) acceptable = true;
    else lastReason = reason;
  }
  if (acceptable) return { ok: true };
  return { ok: false, reason: lastReason };
}

function oracleRequiredKinds(groupId, declarationGroupIds) {
  const kinds = [...ENVIRONMENT_REQUIRED_KINDS, ...GROUP_REQUIRED_KINDS];
  if (declarationGroupIds.has(groupId)) kinds.push(DECLARATION_REQUIRED_KIND);
  return kinds;
}

function oracleGroupAuthorized(entries, groupId, plan, declarationGroupIds) {
  const required = oracleRequiredKinds(groupId, declarationGroupIds);
  const unmet = [];
  for (const kind of required) {
    const r = oracleEvaluateKind(entries, kind, groupId, plan);
    if (!r.ok) unmet.push({ kind, reason: r.reason });
  }
  return { authorized: unmet.length === 0, unmet };
}

// ---------------------------------------------------------------------------
// Generators (fake, pure — no DB, no secrets). All ids restricted to safe
// alnum so redaction guards never false-positive.
// ---------------------------------------------------------------------------

const safeId = fc.stringMatching(/^[a-z][a-z0-9]{0,7}$/);

// Freshness buckets producing deterministic classify outcomes.
const FRESH_MS = STARTED_MS + 12 * 60 * 60 * 1000; // fresh: after start, within maxAge
const collectedAtArb = fc.oneof(
  fc.constant({ label: 'fresh', ms: FRESH_MS }),
  fc.constant({ label: 'at-start', ms: STARTED_MS }), // stale (not strictly after)
  fc.constant({ label: 'before-start', ms: STARTED_MS - 60_000 }), // stale
  fc.constant({ label: 'future', ms: NOW_MS + 60_000 }), // stale (future)
  fc.constant({ label: 'too-old', ms: NOW_MS - (MAX_AGE_MS + 60_000) }), // stale
);

const kindArb = fc.constantFrom(
  ...ENVIRONMENT_REQUIRED_KINDS,
  ...GROUP_REQUIRED_KINDS,
  DECLARATION_REQUIRED_KIND,
);

const statusArb = fc.constantFrom('pass', 'blocked', 'degraded');
const planIdArb = fc.constantFrom(PLAN_ID, OTHER_PLAN_ID);
const targetArb = fc.constantFrom(TARGET, OTHER_TARGET);

/** A random evidence spec (may be group-scoped or plan-wide). */
function entrySpecArb(groupIds) {
  return fc.record({
    kind: kindArb,
    status: statusArb,
    planId: planIdArb,
    targetEnvironmentId: targetArb,
    collected: collectedAtArb,
    // undefined => environment/plan-wide entry; else group-scoped
    group: fc.oneof(fc.constant(undefined), fc.constantFrom(...groupIds)),
  });
}

function buildPlan(groupIds) {
  return createCutoverPlan({
    planId: PLAN_ID,
    targetEnvironmentId: TARGET,
    startedAt: iso(STARTED_MS),
    operatorOwner: 'opowner',
    rollbackPolicyVersion: 'rbkv1',
    routeTableVersion: 'rtv1',
    rolloutGroups: groupIds.map((id) =>
      createRolloutGroup({ groupId: id, description: `grp ${id}` }),
    ),
  });
}

/** Build a store + the raw entry list from specs. */
function buildStore(specs) {
  const store = createInMemoryAuditEvidenceStore();
  const entries = [];
  specs.forEach((spec, i) => {
    const details = { note: 'ok' };
    if (spec.group !== undefined) details.rolloutGroupId = spec.group;
    const entry = createEvidenceEntry({
      evidenceId: `ev${i}`,
      planId: spec.planId,
      targetEnvironmentId: spec.targetEnvironmentId,
      kind: spec.kind,
      status: spec.status,
      collectedAt: iso(spec.collected.ms),
      correlationId: `corr${i}`,
      payload: { details },
    });
    // Only in-scope entries reach the evaluator (store is scope-keyed).
    if (spec.planId === PLAN_ID && spec.targetEnvironmentId === TARGET) {
      store.append(entry);
      entries.push(entry);
    }
  });
  return { store, entries };
}

// ---------------------------------------------------------------------------
// Helper: seed a full, fresh, passing set for a group (for adversarial tests).
// ---------------------------------------------------------------------------
function completeSpecsForGroup(groupId, declaration) {
  const specs = [];
  for (const kind of ENVIRONMENT_REQUIRED_KINDS) {
    specs.push({ kind, status: 'pass', planId: PLAN_ID, targetEnvironmentId: TARGET, collected: { ms: FRESH_MS }, group: undefined });
  }
  const groupKinds = [...GROUP_REQUIRED_KINDS];
  if (declaration) groupKinds.push(DECLARATION_REQUIRED_KIND);
  for (const kind of groupKinds) {
    specs.push({ kind, status: 'pass', planId: PLAN_ID, targetEnvironmentId: TARGET, collected: { ms: FRESH_MS }, group: groupId });
  }
  return specs;
}

// ===========================================================================
// Property 9a — gate result matches the independent oracle for arbitrary sets.
// ===========================================================================
describe('Property 9: Fresh gate là complete, fresh và fail-closed', () => {
  it('gate.pass ⟺ mọi declared group mọi required kind đạt; unmet reason đúng (oracle-checked)', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(safeId, { minLength: 1, maxLength: 4 }),
        fc.array(fc.boolean(), { minLength: 1, maxLength: 4 }), // declaration flags per group
        (groupIds, declFlags) => {
          const declarationGroupIds = new Set(
            groupIds.filter((_, i) => declFlags[i % declFlags.length]),
          );
          const plan = buildPlan(groupIds);

          return fc.assert(
            fc.property(
              fc.array(entrySpecArb(groupIds), { minLength: 0, maxLength: 24 }),
              (specs) => {
                const { store, entries } = buildStore(specs);
                const result = evaluateFreshGate({
                  plan,
                  evidenceStore: store,
                  now: NOW_ISO,
                  maxAgeMs: MAX_AGE_MS,
                  approver: 'approverX',
                  policyVersion: 'polv1',
                  correlationId: 'gateCorr',
                  declarationGroupIds: [...declarationGroupIds],
                });

                // Oracle expectation per group.
                const expected = groupIds.map((gid) =>
                  oracleGroupAuthorized(entries, gid, plan, declarationGroupIds),
                );
                const expectedPass =
                  groupIds.length > 0 && expected.every((e) => e.authorized);

                // Invariant 1: overall pass ⟺ oracle.
                expect(result.pass).toBe(expectedPass);

                // Invariant 2: per-group authorization + unmet reasons match.
                for (let i = 0; i < groupIds.length; i++) {
                  const grp = result.groups.find((g) => g.groupId === groupIds[i]);
                  expect(grp).toBeDefined();
                  expect(grp.authorized).toBe(expected[i].authorized);

                  const gotReasons = grp.unmet
                    .map((u) => `${u.kind}:${u.reason}`)
                    .sort();
                  const wantReasons = expected[i].unmet
                    .map((u) => `${u.kind}:${u.reason}`)
                    .sort();
                  expect(gotReasons).toEqual(wantReasons);

                  // Every unmet condition carries the group id + a redacted detail.
                  for (const u of grp.unmet) {
                    expect(u.groupId).toBe(groupIds[i]);
                    expect(typeof u.detail).toBe('string');
                  }
                }

                // Invariant 4: authorizedGroups ⊆ declared groups; audit fields.
                for (const g of result.authorizedGroups) {
                  expect(groupIds).toContain(g);
                }
                expect(result.approvalAudit.authorizedGroups).toEqual(
                  result.authorizedGroups,
                );
                expect(result.approvalAudit.planId).toBe(PLAN_ID);
                expect(result.approvalAudit.targetEnvironmentId).toBe(TARGET);
                expect(result.approvalAudit.evaluatedAt).toBe(NOW_ISO);

                // flattened unmet == union of group unmet.
                const flat = result.groups.flatMap((g) => g.unmet.length);
                const totalUnmet = flat.reduce((a, b) => a + b, 0);
                expect(result.unmet.length).toBe(totalUnmet);
                return true;
              },
            ),
            { numRuns: 8 },
          );
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  // =========================================================================
  // Property 9b — adverse fresh evidence invalidates a group even when a fresh
  // passing entry for the same kind also exists.
  // =========================================================================
  it('adverse fresh evidence (blocked/degraded) invalidate group dù có passing entry cùng kind', () => {
    fc.assert(
      fc.property(
        safeId,
        fc.boolean(),
        fc.constantFrom('blocked', 'degraded'),
        fc.constantFrom(...ENVIRONMENT_REQUIRED_KINDS, ...GROUP_REQUIRED_KINDS),
        (groupId, declaration, adverse, targetKind) => {
          const plan = buildPlan([groupId]);
          const declarationGroupIds = new Set(declaration ? [groupId] : []);
          const specs = completeSpecsForGroup(groupId, declaration);

          // Inject an ADDITIONAL adverse fresh in-scope entry for targetKind.
          const isEnvKind = ENVIRONMENT_REQUIRED_KINDS.includes(targetKind);
          specs.push({
            kind: targetKind,
            status: adverse,
            planId: PLAN_ID,
            targetEnvironmentId: TARGET,
            collected: { ms: FRESH_MS },
            group: isEnvKind ? undefined : groupId,
          });

          const { store, entries } = buildStore(specs);
          const grp = evaluateGroupGate({
            entries,
            groupId,
            plan,
            nowMs: NOW_MS,
            maxAgeMs: MAX_AGE_MS,
            declarationGroupIds,
          });

          // The group must NOT be authorized; unmet must include the adverse
          // reason for exactly the injected kind.
          expect(grp.authorized).toBe(false);
          const hit = grp.unmet.find((u) => u.kind === targetKind);
          expect(hit).toBeDefined();
          expect(hit.reason).toBe(ADVERSE_REASON[adverse]);
          return true;
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  // =========================================================================
  // Property 9c — classifyEntry matches the oracle for single entries across
  // all plan/target/freshness/status combinations.
  // =========================================================================
  it('classifyEntry khớp oracle cho entry đơn (plan/target/freshness/status đa dạng)', () => {
    fc.assert(
      fc.property(
        planIdArb,
        targetArb,
        statusArb,
        collectedAtArb,
        (planId, targetEnvironmentId, status, collected) => {
          const plan = buildPlan(['g']);
          const entry = createEvidenceEntry({
            evidenceId: 'ev0',
            planId,
            targetEnvironmentId,
            kind: 'provisioning',
            status,
            collectedAt: iso(collected.ms),
            correlationId: 'c0',
            payload: { details: { note: 'ok' } },
          });
          const got = classifyEntry({
            entry,
            plan,
            nowMs: NOW_MS,
            maxAgeMs: MAX_AGE_MS,
          });
          const want = oracleClassify(entry, plan);
          expect(got).toBe(want);
          return true;
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  // =========================================================================
  // Property 9d — empty plan is fail-closed and approval audit is redacted.
  // =========================================================================
  it('empty plan luôn fail-closed; buildApprovalAudit redacted với authorizedGroups ⊆ declared', () => {
    fc.assert(
      fc.property(
        fc.array(entrySpecArb(['g']), { minLength: 0, maxLength: 8 }),
        (specs) => {
          const plan = buildPlan([]); // no declared groups
          const { store } = buildStore(specs);
          const result = evaluateFreshGate({
            plan,
            evidenceStore: store,
            now: NOW_ISO,
            maxAgeMs: MAX_AGE_MS,
            approver: 'approverX',
            policyVersion: 'polv1',
            correlationId: 'gateCorr',
          });
          // Empty plan can never pass; no authorized groups.
          expect(result.pass).toBe(false);
          expect(result.authorizedGroups).toEqual([]);

          // buildApprovalAudit runs the redaction guard: a raw secret must throw.
          expect(() =>
            buildApprovalAudit({
              planId: PLAN_ID,
              targetEnvironmentId: TARGET,
              approver: 'password=supersecret',
              evaluatedAt: NOW_ISO,
              policyVersion: 'polv1',
              authorizedGroups: [],
              correlationId: 'c',
            }),
          ).toThrow();
          return true;
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});
