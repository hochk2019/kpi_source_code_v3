import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import {
  createCutoverPlan,
  createRolloutGroup,
} from '../../server-v4/src/cutover/cutoverControlPlane.ts';
import {
  RolloutStateMachine,
  WriteRouter,
  createRouteTable,
  isLegalTransition,
  routeForState,
} from '../../server-v4/src/cutover/rolloutStateMachine.ts';

/**
 * Property 8: Transition route có audit và PostgreSQL primary.
 *
 * "For any approved transition của một rollout group có fresh gate pass, audit
 *  SHALL ghi group, effective time, previous/new route và approver; for all
 *  write requests của group đang ở `postgres-primary`, primary write SHALL
 *  được gửi đến PostgreSQL store và không được silently fallback sang SQLite."
 *
 * **Validates: Requirements 6.1, 6.2**
 *
 * Bất biến được chứng minh (>= 100 iterations, fake stores/clock thuần,
 * không DB thật / secret thật):
 *   1. Mọi transition HỢP LỆ (approved) tạo RouteTransition audit đầy đủ:
 *      planId, targetEnvironmentId, groupId, previousRoute, newRoute,
 *      approver, effectiveAt (effective time), correlationId — và các giá trị
 *      route khớp với state trước/sau.
 *   2. Transition TRÁI PHÉP bị từ chối (throw), state không đổi, không audit.
 *   3. Group ở `postgres-primary` -> WriteRouter route sang `postgres`; khi
 *      dispatch qua store adapters chỉ có PostgreSQL store được gọi, SQLite
 *      store KHÔNG bao giờ được gọi (không fallback ngầm).
 *   4. Group do client truyền vào bị bỏ qua (anti-spoofing): kết quả resolve
 *      chỉ phụ thuộc route table, không phụ thuộc field `group` giả mạo.
 *   5. Coverage không xác định -> `blocked` (không route ngầm).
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

// Chuỗi transition HỢP LỆ đưa một group từ `planned` tới đích mong muốn.
// Bám sát LEGAL_TRANSITIONS trong rolloutStateMachine.ts.
const PATH_TO = {
  planned: [],
  'backfill-verified': ['backfill-verified'],
  'dual-write-baking': ['backfill-verified', 'dual-write-baking'],
  'promotion-ready': ['backfill-verified', 'dual-write-baking', 'promotion-ready'],
  'postgres-primary': [
    'backfill-verified',
    'dual-write-baking',
    'promotion-ready',
    'postgres-primary',
  ],
  'rollback-active': [
    'backfill-verified',
    'dual-write-baking',
    'promotion-ready',
    'postgres-primary',
    'rollback-active',
  ],
  'retirement-ready': [
    'backfill-verified',
    'dual-write-baking',
    'promotion-ready',
    'postgres-primary',
    'retirement-ready',
  ],
  'final-postgres-only': [
    'backfill-verified',
    'dual-write-baking',
    'promotion-ready',
    'postgres-primary',
    'retirement-ready',
    'final-postgres-only',
  ],
};

// ---------------------------------------------------------------------------
// Fake store adapters — chỉ để chứng minh KHÔNG có fallback SQLite ngầm.
// Dispatcher dịch route -> store adapter, tách khỏi router để một "fallback"
// ngầm (nếu tồn tại) sẽ lộ ra là một call vào sqlite fake.
// ---------------------------------------------------------------------------

function createStoreSpies() {
  const calls = { sqlite: 0, postgres: 0 };
  return {
    calls,
    sqlite: { write: () => (calls.sqlite += 1) },
    postgres: { write: () => (calls.postgres += 1) },
  };
}

/**
 * Dispatch một write theo route đã resolve. Chỉ ánh xạ tường minh:
 *   - `postgres`          -> postgres store
 *   - `sqlite`            -> sqlite store
 *   - `sqlite-dual-write` -> cả hai (bake shadow), hợp lệ theo thiết kế
 * Nếu blocked thì KHÔNG gọi store nào.
 */
function dispatch(resolution, stores) {
  if (resolution.blocked) return;
  switch (resolution.route) {
    case 'postgres':
      stores.postgres.write();
      return;
    case 'sqlite':
      stores.sqlite.write();
      return;
    case 'sqlite-dual-write':
      stores.sqlite.write();
      stores.postgres.write();
      return;
    default:
      throw new Error(`Unknown route in dispatch: ${resolution.route}`);
  }
}

// ---------------------------------------------------------------------------
// Generators
// ---------------------------------------------------------------------------

const idString = fc
  .string({ minLength: 1, maxLength: 12 })
  .map((s) => s.replace(/[^a-zA-Z0-9]/g, 'x'))
  .filter((s) => s.length > 0);

// ISO-8601 timestamp sinh từ epoch ms hợp lệ (tránh Invalid Date của fc.date
// tại biên trong fast-check v4).
const isoTimestamp = fc
  .integer({
    min: Date.parse('2026-01-01T00:00:00.000Z'),
    max: Date.parse('2027-01-01T00:00:00.000Z'),
  })
  .map((ms) => new Date(ms).toISOString());

// Một plan cố định 3 group + route table tương ứng.
const DECLARED = ['auth', 'declarations', 'kpi-rules'];

function buildMachine(groupStates) {
  const groups = DECLARED.map((groupId, i) =>
    createRolloutGroup({
      groupId,
      description: `${groupId} writes`,
      state: groupStates[i],
      // health `ready` để router không tự block vì health; ta test route.
      health: 'ready',
      route: routeForState(groupStates[i]),
    }),
  );
  const plan = createCutoverPlan({
    planId: 'plan-8',
    targetEnvironmentId: 'env-prod',
    startedAt: '2026-01-01T00:00:00.000Z',
    operatorOwner: 'ops',
    rollbackPolicyVersion: 'v1',
    routeTableVersion: 'rt-8',
    rolloutGroups: groups,
  });
  const machine = new RolloutStateMachine(plan);
  const table = createRouteTable({
    version: 'rt-8',
    declaredGroupIds: DECLARED,
    rules: [
      { module: 'auth', groupId: 'auth' },
      { module: 'declarations', operation: 'import', groupId: 'declarations' },
      { module: 'declarations', groupId: 'declarations' },
      { module: 'kpi-rules', groupId: 'kpi-rules' },
    ],
  });
  return { machine, table, plan };
}

// ---------------------------------------------------------------------------
// Property 1 + 2: transition hợp lệ có audit đầy đủ; trái phép bị từ chối.
// ---------------------------------------------------------------------------

describe('Property 8 — transition route audit', () => {
  it('mọi transition hợp lệ tạo RouteTransition audit đầy đủ + route khớp state', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...ALL_STATES.filter((s) => s !== 'planned')),
        idString,
        isoTimestamp,
        idString,
        (targetState, approver, effectiveAt, correlationId) => {
          // Group `auth` bắt đầu ở `planned`, các group khác không liên quan.
          const { machine, plan } = buildMachine(['planned', 'planned', 'planned']);
          const path = PATH_TO[targetState];

          let lastTransition;
          for (const step of path) {
            const before = machine.stateOf('auth');
            expect(isLegalTransition(before, step)).toBe(true);
            const result = machine.transition({
              groupId: 'auth',
              toState: step,
              approver,
              effectiveAt,
              correlationId,
            });
            lastTransition = result.transition;

            // Audit đầy đủ mọi field.
            const t = result.transition;
            expect(t.planId).toBe(plan.planId);
            expect(t.targetEnvironmentId).toBe(plan.targetEnvironmentId);
            expect(t.groupId).toBe('auth');
            expect(t.approver).toBe(approver);
            expect(t.effectiveAt).toBe(effectiveAt);
            expect(t.correlationId).toBe(correlationId);
            // previous/new route khớp trước/sau state.
            expect(t.previousRoute).toBe(routeForState(before));
            expect(t.newRoute).toBe(routeForState(step));
            expect(machine.stateOf('auth')).toBe(step);
          }

          if (path.length > 0) {
            expect(lastTransition.newRoute).toBe(routeForState(targetState));
            expect(machine.stateOf('auth')).toBe(targetState);
          }
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  it('transition trái phép bị từ chối, state không đổi, không audit', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...ALL_STATES),
        fc.constantFrom(...ALL_STATES),
        idString,
        isoTimestamp,
        idString,
        (fromState, toState, approver, effectiveAt, correlationId) => {
          fc.pre(!isLegalTransition(fromState, toState));
          const { machine } = buildMachine([fromState, 'planned', 'planned']);
          expect(() =>
            machine.transition({
              groupId: 'auth',
              toState,
              approver,
              effectiveAt,
              correlationId,
            }),
          ).toThrow();
          // State giữ nguyên sau khi bị từ chối.
          expect(machine.stateOf('auth')).toBe(fromState);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 3: postgres-primary route sang postgres, KHÔNG fallback SQLite.
// Property 4: anti group-spoofing. Property 5: unknown coverage -> blocked.
// ---------------------------------------------------------------------------

describe('Property 8 — postgres-primary routing & anti-spoofing', () => {
  it('group postgres-primary route sang postgres, SQLite store không bao giờ được gọi', () => {
    fc.assert(
      fc.property(
        // state cho mỗi group trong DECLARED
        fc.tuple(
          fc.constantFrom(...ALL_STATES),
          fc.constantFrom(...ALL_STATES),
          fc.constantFrom(...ALL_STATES),
        ),
        // module hợp lệ + operation optional + group giả mạo (bị bỏ qua)
        fc.constantFrom('auth', 'declarations', 'kpi-rules'),
        fc.option(fc.constantFrom('import', 'update', 'delete', 'create'), { nil: undefined }),
        fc.option(idString, { nil: undefined }),
        (states, moduleName, operation, spoofGroup) => {
          const { machine, table } = buildMachine(states);
          const router = new WriteRouter(machine, table);
          const stores = createStoreSpies();

          // Request có kèm `group` giả mạo — router PHẢI bỏ qua.
          const request = { module: moduleName, operation, group: spoofGroup };
          const resolution = router.resolve(request);

          // Anti-spoof cứng: resolve KHÔNG kèm group phải cho cùng kết quả.
          const clean = router.resolve({ module: moduleName, operation });
          expect(resolution.groupId).toBe(clean.groupId);
          expect(resolution.route).toBe(clean.route);
          expect(resolution.blocked).toBe(clean.blocked);

          // Group được resolve đúng theo route table (không theo spoofGroup).
          const expectedGroupId =
            moduleName === 'declarations' && operation === 'import'
              ? 'declarations'
              : moduleName;
          // Anti-spoof: group resolve CHỈ từ route table, không phụ thuộc
          // field `group` giả mạo do client truyền vào.
          expect(resolution.groupId).toBe(expectedGroupId);

          dispatch(resolution, stores);

          const groupState = machine.stateOf(resolution.groupId);
          if (groupState === 'postgres-primary') {
            expect(resolution.route).toBe('postgres');
            // KHÔNG fallback SQLite ngầm khi ở primary.
            expect(stores.calls.sqlite).toBe(0);
            expect(stores.calls.postgres).toBe(1);
          }
          // Route luôn khớp state của group đã resolve.
          expect(resolution.route).toBe(routeForState(groupState));
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });

  it('coverage không xác định -> blocked, không gọi store nào', () => {
    fc.assert(
      fc.property(
        idString.filter((m) => !['auth', 'declarations', 'kpi-rules'].includes(m)),
        fc.option(idString, { nil: undefined }),
        (unknownModule, operation) => {
          const { machine, table } = buildMachine([
            'postgres-primary',
            'postgres-primary',
            'postgres-primary',
          ]);
          const router = new WriteRouter(machine, table);
          const stores = createStoreSpies();
          const resolution = router.resolve({ module: unknownModule, operation });
          expect(resolution.blocked).toBe(true);
          dispatch(resolution, stores);
          expect(stores.calls.sqlite).toBe(0);
          expect(stores.calls.postgres).toBe(0);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});
