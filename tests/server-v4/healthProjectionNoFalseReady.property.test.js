import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import {
  createCutoverPlan,
  createRolloutGroup,
  createEvidenceEntry,
  createInMemoryAuditEvidenceStore,
} from '../../server-v4/src/cutover/cutoverControlPlane.ts';
import {
  RolloutStateMachine,
  routeForState,
} from '../../server-v4/src/cutover/rolloutStateMachine.ts';
import {
  projectGroupHealth,
  projectEnvironmentHealth,
  handleHealthDashboard,
} from '../../server-v4/src/cutover/healthProjection.ts';

/**
 * Property 11: Health projection không báo ready sai.
 *
 * "For all group/environment states, health projection SHALL chứa persistence
 *  source, guard status, error/latency, reconciliation và fresh-gate status;
 *  for any non-relational current source, group health SHALL không là `ready`
 *  và SHALL là `blocked` hoặc `degraded` theo policy."
 *
 * **Validates: Requirements 8.1, 8.2**
 *
 * Đối tượng: projectGroupHealth / projectEnvironmentHealth /
 * handleHealthDashboard (server-v4/src/cutover/healthProjection.ts, Task 6.1).
 *
 * Bất biến được chứng minh (>= 100 iterations, fake plan/state machine/evidence
 * store thuần, KHÔNG DB thật / secret thật; timestamp dựng từ fc.integer +
 * new Date(ms).toISOString()):
 *   1. Mỗi GroupHealthSnapshot LUÔN có đủ field bắt buộc: persistenceSource,
 *      guardStatus, provisioning/schema/reconciliation/freshGate status, bake
 *      (error/latency summary khi có), reason redacted.
 *   2. ready ⟹ (route == postgres) VÀ mọi gating status pass VÀ không có
 *      blocked/degraded từ bake, guard, overlay. (Không false-ready.)
 *   3. Non-relational source (route != postgres) ⟹ KHÔNG BAO GIỜ ready
 *      (chỉ blocked hoặc degraded).
 *   4. Bất kỳ evidence blocked / unknown coverage / overlay blocked / guard
 *      blocked ⟹ group health = blocked.
 *   5. Bake degraded ⟹ group không ready.
 *   6. Environment health = worst-of across groups; dashboard 503 ⟺ blocked.
 */

const NUM_RUNS = 200;

const ALL_STATES = [
  'planned',
  'backfill-verified',
  'dual-write-baking',
  'promotion-ready',
  'postgres-primary',
  'rollback-active',
  'retirement-ready',
  'final-postgres-only',
];

const PLAN_ID = 'plan-6-4';
const TARGET = 'env-prod-target';
const STARTED_AT = '2026-02-01T00:00:00.000Z';

// ---------------------------------------------------------------------------
// Generators (input space intelligently constrained; no raw secrets)
// ---------------------------------------------------------------------------

// ISO-8601 timestamp sinh từ epoch ms hợp lệ (tránh Invalid Date của fc.date
// tại biên trong fast-check v4).
const isoTimestamp = fc
  .integer({
    min: Date.parse('2026-02-01T00:00:00.001Z'),
    max: Date.parse('2027-01-01T00:00:00.000Z'),
  })
  .map((ms) => new Date(ms).toISOString());

// ID an toàn cho redaction guard: chỉ chữ + số, không chứa token kiểu
// `password=`, `token:` ... nên không kích hoạt false-positive redaction.
const idString = fc
  .string({ minLength: 1, maxLength: 10 })
  .map((s) => s.replace(/[^a-zA-Z0-9]/g, 'x'))
  .filter((s) => s.length > 0);

const rolloutState = fc.constantFrom(...ALL_STATES);
const healthStatus = fc.constantFrom('ready', 'degraded', 'blocked');

// Evidence dimension: pass / degraded / blocked / thiếu (missing => unknown).
const evidenceStatusOrMissing = fc.constantFrom('pass', 'degraded', 'blocked', 'missing');

// Bake evaluation: pass / degraded / thiếu.
const bakeKind = fc.constantFrom('pass', 'degraded', 'missing');

// Guard decision: thiếu / allow-ready / off / block-blocked.
const guardKind = fc.constantFrom('missing', 'allow-ready', 'off', 'block');

// Một group ngẫu nhiên với đầy đủ overlay đa dạng.
const groupSpec = fc.record({
  groupId: idString,
  state: rolloutState,
  overlayHealth: healthStatus,
  provisioning: evidenceStatusOrMissing,
  schema: evidenceStatusOrMissing,
  reconciliation: evidenceStatusOrMissing,
  bake: bakeKind,
  guard: guardKind,
});

// Tập group với groupId duy nhất (plan reject duplicate).
const groupSpecs = fc
  .array(groupSpec, { minLength: 1, maxLength: 5 })
  .map((specs) => {
    const seen = new Set();
    const out = [];
    let i = 0;
    for (const s of specs) {
      let gid = s.groupId;
      while (seen.has(gid)) gid = `${s.groupId}${i++}`;
      seen.add(gid);
      out.push({ ...s, groupId: gid });
    }
    return out;
  });

// ---------------------------------------------------------------------------
// Fake builders (pure, in-memory)
// ---------------------------------------------------------------------------

function makeEvidence(kind, groupId, status, collectedAt) {
  return createEvidenceEntry({
    evidenceId: `${kind}-${groupId}`,
    planId: PLAN_ID,
    targetEnvironmentId: TARGET,
    kind,
    status,
    collectedAt,
    correlationId: `corr-${kind}-${groupId}`,
    payload: { details: { rolloutGroupId: groupId } },
  });
}

function makeBake(kind, groupId) {
  if (kind === 'missing') return undefined;
  const degraded = kind === 'degraded';
  return {
    planId: PLAN_ID,
    targetEnvironmentId: TARGET,
    groupId,
    pass: !degraded,
    health: degraded ? 'degraded' : 'ready',
    breaches: degraded
      ? [{ code: 'error-ratio-exceeded', observed: 0.2, threshold: 0.05 }]
      : [],
    alert: degraded,
    metrics: { sampleSize: 100, missingTelemetryCount: 0 },
  };
}

function makeGuard(kind, groupId) {
  switch (kind) {
    case 'missing':
      return undefined;
    case 'off':
      return {
        outcome: 'allow',
        reasonCode: 'allowed-guard-off',
        health: 'ready',
        evidence: makeEvidence('declaration-guard', groupId, 'pass', STARTED_AT),
      };
    case 'block':
      return {
        outcome: 'block',
        reasonCode: 'blocked-migrated-record',
        health: 'blocked',
        evidence: makeEvidence('declaration-guard', groupId, 'blocked', STARTED_AT),
      };
    case 'allow-ready':
    default:
      return {
        outcome: 'allow',
        reasonCode: 'allowed-not-migrated',
        health: 'ready',
        evidence: makeEvidence('declaration-guard', groupId, 'pass', STARTED_AT),
      };
  }
}

/** Build plan + machine + evidence store + per-group inputs from specs. */
function buildScenario(specs, timestamps) {
  const groups = specs.map((s) =>
    createRolloutGroup({
      groupId: s.groupId,
      description: `${s.groupId} writes`,
      state: s.state,
      health: s.overlayHealth,
      route: routeForState(s.state),
    }),
  );
  const plan = createCutoverPlan({
    planId: PLAN_ID,
    targetEnvironmentId: TARGET,
    startedAt: STARTED_AT,
    operatorOwner: 'release-owner',
    rollbackPolicyVersion: 'rbp-1',
    routeTableVersion: 'rt-1',
    rolloutGroups: groups,
  });
  const machine = new RolloutStateMachine(plan);
  const store = createInMemoryAuditEvidenceStore();

  const groupInputs = {};
  let tIdx = 0;
  for (const s of specs) {
    const at = timestamps[tIdx % timestamps.length] ?? STARTED_AT;
    tIdx += 1;
    for (const [kind, status] of [
      ['provisioning', s.provisioning],
      ['schema-migration', s.schema],
      ['reconciliation', s.reconciliation],
    ]) {
      if (status !== 'missing') {
        store.append(makeEvidence(kind, s.groupId, status, at));
      }
    }
    groupInputs[s.groupId] = {
      bake: makeBake(s.bake, s.groupId),
      guard: makeGuard(s.guard, s.groupId),
    };
  }
  return { plan, machine, store, groupInputs };
}

const REQUIRED_STATUSES = ['pass', 'blocked', 'degraded', 'unknown', 'n/a'];
const HEALTH_RANK = { ready: 0, degraded: 1, blocked: 2 };

// ---------------------------------------------------------------------------
// Property tests
// ---------------------------------------------------------------------------

describe('Property 11: Health projection không báo ready sai', () => {
  it('mỗi group snapshot có đủ field bắt buộc; ready ⟹ postgres + mọi gate pass; non-relational không bao giờ ready', () => {
    fc.assert(
      fc.property(
        groupSpecs,
        fc.array(isoTimestamp, { minLength: 1, maxLength: 5 }),
        (specs, timestamps) => {
          const { plan, machine, store, groupInputs } = buildScenario(specs, timestamps);
          const entries = store.list({ planId: PLAN_ID, targetEnvironmentId: TARGET });

          for (const s of specs) {
            const snap = projectGroupHealth({
              planId: PLAN_ID,
              targetEnvironmentId: TARGET,
              group: plan.rolloutGroups.find((g) => g.groupId === s.groupId),
              machine,
              entries,
              inputs: groupInputs[s.groupId],
            });

            // --- Invariant 1: field bắt buộc luôn hiện diện ---
            expect(snap.persistenceSource).toBe(routeForState(s.state));
            expect(REQUIRED_STATUSES).toContain(snap.provisioningStatus);
            expect(REQUIRED_STATUSES).toContain(snap.schemaStatus);
            expect(REQUIRED_STATUSES).toContain(snap.reconciliationStatus);
            expect(REQUIRED_STATUSES).toContain(snap.freshGateStatus);
            expect(['active-allow', 'active-block', 'off', 'n/a']).toContain(snap.guardStatus);
            expect(['ready', 'degraded', 'blocked']).toContain(snap.health);
            expect(typeof snap.reason).toBe('string');
            expect(snap.reason.length).toBeGreaterThan(0);
            // error/latency summary khi có bake evidence.
            if (s.bake !== 'missing') {
              expect(snap.bake).toBeDefined();
              expect(typeof snap.bake.sampleSize).toBe('number');
            }

            const isPostgres = routeForState(s.state) === 'postgres';

            // --- Invariant 3: non-relational source KHÔNG BAO GIỜ ready ---
            if (!isPostgres) {
              expect(snap.health).not.toBe('ready');
              expect(['blocked', 'degraded']).toContain(snap.health);
            }

            // --- Invariant 2 + 4 + 5: không false-ready ---
            // Health rollup của source gồm: gating evidence
            // provisioning/schema/reconciliation, bake overlay (chỉ khi có
            // bake), guard overlay (chỉ khi có guard) và state overlay. bake
            // vắng mặt KHÔNG hạ health (chỉ hạ freshGateStatus hiển thị), nên
            // ready KHÔNG bắt buộc freshGateStatus === 'pass'.
            if (snap.health === 'ready') {
              // Chỉ postgres route mới được ready.
              expect(isPostgres).toBe(true);
              // Ba gating evidence bắt buộc phải pass (không
              // blocked/degraded/unknown) — nếu không health đã bị hạ.
              expect(snap.provisioningStatus).toBe('pass');
              expect(snap.schemaStatus).toBe('pass');
              expect(snap.reconciliationStatus).toBe('pass');
              // Overlay không được xấu.
              expect(s.overlayHealth).toBe('ready');
              // Bake nếu tồn tại thì không được degraded (bake vắng mặt được
              // phép — không fold vào health).
              expect(s.bake).not.toBe('degraded');
              // Guard không được block.
              expect(s.guard).not.toBe('block');
            }

            // --- Invariant 4: input xấu ⟹ blocked ---
            const anyBlockedInput =
              snap.provisioningStatus === 'blocked' ||
              snap.schemaStatus === 'blocked' ||
              snap.reconciliationStatus === 'blocked' ||
              snap.provisioningStatus === 'unknown' ||
              snap.schemaStatus === 'unknown' ||
              snap.reconciliationStatus === 'unknown' ||
              s.overlayHealth === 'blocked' ||
              s.guard === 'block';
            if (anyBlockedInput) {
              expect(snap.health).toBe('blocked');
            }

            // --- Invariant 5: bake degraded ⟹ không ready ---
            if (s.bake === 'degraded') {
              expect(snap.health).not.toBe('ready');
            }
          }
          return true;
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  it('environment health = worst-of across groups; dashboard 503 ⟺ blocked, ngược lại 200', () => {
    fc.assert(
      fc.property(
        groupSpecs,
        fc.array(isoTimestamp, { minLength: 1, maxLength: 5 }),
        (specs, timestamps) => {
          const { plan, machine, store, groupInputs } = buildScenario(specs, timestamps);

          const envInput = {
            plan,
            machine,
            evidenceStore: store,
            groupInputs,
            generatedAt: STARTED_AT,
          };
          const env = projectEnvironmentHealth(envInput);

          // generatedAt + field bắt buộc cấp environment.
          expect(env.generatedAt).toBe(STARTED_AT);
          expect(env.groups.length).toBe(specs.length);

          // --- Invariant 6: worst-of ---
          let worstRank = HEALTH_RANK.ready;
          for (const g of env.groups) {
            worstRank = Math.max(worstRank, HEALTH_RANK[g.health]);
          }
          expect(HEALTH_RANK[env.health]).toBe(worstRank);

          // Nếu tồn tại group blocked thì env blocked; nếu không blocked mà có
          // degraded thì env degraded; nếu tất cả ready thì env ready.
          const anyBlocked = env.groups.some((g) => g.health === 'blocked');
          const anyDegraded = env.groups.some((g) => g.health === 'degraded');
          if (anyBlocked) expect(env.health).toBe('blocked');
          else if (anyDegraded) expect(env.health).toBe('degraded');
          else expect(env.health).toBe('ready');

          // --- Dashboard status ---
          const dash = handleHealthDashboard(envInput);
          expect(dash.body).toStrictEqual(env);
          if (env.health === 'blocked') expect(dash.status).toBe(503);
          else expect(dash.status).toBe(200);

          // env ready ⟹ mọi group ready ⟹ mọi group postgres (không false-ready).
          if (env.health === 'ready') {
            for (const g of env.groups) {
              expect(g.health).toBe('ready');
              expect(g.persistenceSource).toBe('postgres');
            }
          }
          return true;
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});
