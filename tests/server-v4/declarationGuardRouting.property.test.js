// @ts-nocheck
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import { createInMemoryAuditEvidenceStore } from '../../server-v4/src/cutover/cutoverControlPlane.ts';
import {
  createDeclarationCutoverPolicy,
  findMigratedMarker,
  policyCoversOperation,
  canonicalizeScopeKey,
} from '../../server-v4/src/cutover/declarationCutoverPolicy.ts';
import {
  evaluateImporterWriteGuard,
  assertImporterWriteAllowed,
  DeclarationMigrationGuardError,
} from '../../server-v4/src/cutover/declarationMigrationGuard.ts';

/**
 * Property 10: Declaration chỉ route khi guard đầy đủ.
 *
 * "For any declaration rollout state, readiness SHALL đúng khi và chỉ khi
 *  approved declaration policy và active `block-migrated` importer guard đều
 *  hiện diện; for any importer request nhắm bản ghi marked migrated, guard
 *  SHALL từ chối trước SQLite write và lưu correlation ID/reason; for any
 *  allowed declaration promotion, audit SHALL tham chiếu guard evidence,
 *  policy version và group."
 *
 * **Validates: Requirements 7.1, 7.2, 7.3, 7.4**
 *
 * Bất biến được chứng minh (>= 100 iterations, fake in-memory store + fake
 * importer store thuần, KHÔNG DB thật / secret thật):
 *   1. readiness iff (policy approved present) AND (guard === 'block-migrated').
 *   2. policy missing  -> block, reasonCode 'blocked-policy-missing', health
 *      'blocked' (fail-closed).
 *   3. operation ngoài scope -> block, 'blocked-operation-out-of-scope'.
 *   4. block-migrated + scope migrated -> block, 'blocked-migrated-scope';
 *      assertImporterWriteAllowed THROW trước khi importer store được gọi.
 *   5. guard off -> allow (degraded) nhưng vẫn ghi provenance evidence.
 *   6. Migrated status resolve CHỈ từ policy (canonicalize) — client scope
 *      candidate KHÔNG tự tuyên bố migrated; biến thể hoa/thường/space vẫn khớp.
 *   7. Mọi evidence redacted + reasonCode/health đúng; audit tham chiếu
 *      policyVersion + rolloutGroupId + operation + correlationId.
 */

const NUM_RUNS = 200;

const PLAN_ID = 'plan-10';
const TARGET_ENV = 'env-prod';
const GROUP_ID = 'declaration-importer';

// ---------------------------------------------------------------------------
// Fake importer (SQLite) store — chứng minh KHÔNG bị gọi khi guard block.
// Guard chạy TRƯỚC store write; assertImporterWriteAllowed throw => write bị
// bỏ qua hoàn toàn.
// ---------------------------------------------------------------------------

function createFakeImporterStore() {
  const calls = { writes: 0 };
  return {
    calls,
    commitImportedDeclarations() {
      calls.writes += 1;
      return { committed: true };
    },
  };
}

/**
 * Wire guard trước importer store write giống hướng dẫn trong module. Trả về
 * { wrote, decision } — `wrote` true chỉ khi guard cho phép và store thực sự
 * được gọi.
 */
function guardedImporterWrite(options, store) {
  try {
    const decision = assertImporterWriteAllowed(options);
    store.commitImportedDeclarations();
    return { wrote: true, decision, threw: false };
  } catch (err) {
    if (err instanceof DeclarationMigrationGuardError) {
      return { wrote: false, decision: err.decision, threw: true };
    }
    throw err;
  }
}

// readiness bất biến của Property 10 (định nghĩa control-plane thuần).
function declarationReadiness(policy) {
  return Boolean(policy) && policy.guardMode === 'block-migrated';
}

// ---------------------------------------------------------------------------
// Generators
// ---------------------------------------------------------------------------

// Token không rỗng, an toàn cho id/scope key.
const token = fc
  .string({ minLength: 1, maxLength: 10 })
  .map((s) => s.replace(/[^a-zA-Z0-9]/g, 'x'))
  .filter((s) => s.trim().length > 0);

const scopeKind = fc.constantFrom('declaration-key', 'branch', 'tax-code');
const guardMode = fc.constantFrom('off', 'block-migrated');

// Một marker có scopeKey đa dạng (thêm biến thể hoa/thường/space quanh key).
const rawScopeKeyVariants = token.chain((base) =>
  fc.constantFrom(
    base,
    base.toUpperCase(),
    base.toLowerCase(),
    `  ${base}  `,
    ` ${base.toUpperCase()}`,
  ),
);

const markerArb = fc.record({
  scopeKey: rawScopeKeyVariants,
  scopeKind,
  markerReference: token.map((t) => `marker-ref-${t}`),
});

// Danh sách marker (có thể rỗng) — de-dupe theo (kind, canonical key) để builder
// không throw duplicate.
const markersArb = fc.array(markerArb, { maxLength: 6 }).map((markers) => {
  const seen = new Set();
  const out = [];
  for (const m of markers) {
    const key = `${m.scopeKind}::${canonicalizeScopeKey(m.scopeKey)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(m);
  }
  return out;
});

// Danh sách operation phủ scope (không rỗng, unique sau trim).
const operationsArb = fc
  .uniqueArray(token.map((t) => `op-${t}`), { minLength: 1, maxLength: 5 });

// Xây policy từ input sinh ngẫu nhiên (hoặc null để mô phỏng policy missing).
function buildPolicy({ guardModeValue, operations, markers, policyVersion }) {
  return createDeclarationCutoverPolicy({
    policyVersion,
    planId: PLAN_ID,
    targetEnvironmentId: TARGET_ENV,
    rolloutGroupId: GROUP_ID,
    approvedBy: 'redacted-approver',
    approvedAt: '2026-02-01T00:00:00.000Z',
    guardMode: guardModeValue,
    effectiveOperations: operations,
    migratedMarkers: markers,
  });
}

// Reserved token: không tính là leak khi giá trị business trùng token cấu trúc.
const RESERVED_TOKENS = new Set([
  'rolloutGroupId',
  'operation',
  'reasonCode',
  'guardMode',
  'policyVersion',
  'migratedMarkerReference',
  'migratedScopeKind',
  'declaration-key',
  'branch',
  'tax-code',
  'off',
  'block-migrated',
  'none',
  GROUP_ID,
]);

// Khoa sinh ngau nhien co the la mot doan cua token cau truc (vd. "key" nam trong "declaration-key",
// seed -612224311): do khong phai lo du lieu, bo qua phep so cho cac khoa nhu vay.
const isStructuralFragment = (rawKey, details) => {
  const needle = rawKey.trim();
  const words = [...RESERVED_TOKENS, 'details', String(details?.reasonCode ?? '')];
  return words.some((word) => word.includes(needle));
};

// ---------------------------------------------------------------------------
// Property 10a — readiness iff policy approved + guard block-migrated.
// ---------------------------------------------------------------------------

describe('Property 10 — declaration readiness', () => {
  it('readiness đúng iff approved policy hiện diện VÀ guard block-migrated', () => {
    fc.assert(
      fc.property(
        fc.option(guardMode, { nil: undefined }),
        operationsArb,
        markersArb,
        token,
        (maybeMode, operations, markers, versionTok) => {
          // maybeMode === undefined mô phỏng policy missing.
          const policy =
            maybeMode === undefined
              ? null
              : buildPolicy({
                  guardModeValue: maybeMode,
                  operations,
                  markers,
                  policyVersion: `v-${versionTok}`,
                });

          const ready = declarationReadiness(policy);
          const expected = policy !== null && maybeMode === 'block-migrated';
          expect(ready).toBe(expected);
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});

// ---------------------------------------------------------------------------
// Property 10b — ma trận quyết định guard trên request đa dạng.
// ---------------------------------------------------------------------------

describe('Property 10 — guard decision matrix', () => {
  it('outcome/reasonCode/health/throw đúng; importer store không bị gọi khi block', () => {
    fc.assert(
      fc.property(
        // policy: null (missing) hoặc policy sinh ngẫu nhiên
        fc.option(guardMode, { nil: undefined }),
        operationsArb,
        markersArb,
        token, // policyVersion token
        // request:
        token, // correlationId
        // request operation: trong scope (index) hoặc ngoài scope (token lạ)
        fc.boolean(),
        fc.nat(),
        token, // out-of-scope operation raw
        // scopeCandidate: chọn từ marker (trùng, biến thể case/space) hoặc token lạ
        fc.boolean(),
        fc.nat(),
        scopeKind,
        token, // non-matching scope key raw
        (
          maybeMode,
          operations,
          markers,
          versionTok,
          correlationId,
          useInScopeOp,
          opIndex,
          outOfScopeOpRaw,
          useMigratedScope,
          markerIndex,
          fallbackKind,
          nonMatchKeyRaw,
        ) => {
          const policyMissing = maybeMode === undefined;
          const policy = policyMissing
            ? null
            : buildPolicy({
                guardModeValue: maybeMode,
                operations,
                markers,
                policyVersion: `v-${versionTok}`,
              });

          // ----- Chọn operation cho request -----
          let operation;
          if (useInScopeOp && operations.length > 0) {
            operation = operations[opIndex % operations.length];
          } else {
            // token lạ, đảm bảo KHÔNG nằm trong scope operations
            operation = `oos-${outOfScopeOpRaw}`;
            if (operations.includes(operation)) operation = `${operation}-x`;
          }

          // ----- Chọn scope candidate cho request -----
          // Client KHÔNG tự tuyên bố migrated: candidate chỉ mang (kind,key).
          let candidate;
          let candidateHitsMarker = false;
          let matchedMarkerRef;
          if (useMigratedScope && markers.length > 0) {
            const m = markers[markerIndex % markers.length];
            // Dùng chính scopeKey thô (đa dạng hoa/thường/space) — canonicalize
            // phía policy vẫn phải khớp marker đã canonical.
            candidate = { scopeKind: m.scopeKind, scopeKey: m.scopeKey };
            candidateHitsMarker = true;
            matchedMarkerRef = m.markerReference;
          } else {
            // scope key lạ; đảm bảo không trùng bất kỳ marker canonical nào.
            const canonNonMatch = canonicalizeScopeKey(`nomatch-${nonMatchKeyRaw}`);
            candidate = {
              scopeKind: fallbackKind,
              scopeKey: `nomatch-${nonMatchKeyRaw}`,
            };
            candidateHitsMarker = policy
              ? markers.some(
                  (m) =>
                    m.scopeKind === fallbackKind &&
                    canonicalizeScopeKey(m.scopeKey) === canonNonMatch,
                )
              : false;
          }

          const request = {
            operation,
            correlationId,
            scopeCandidates: [candidate],
          };

          const auditStore = createInMemoryAuditEvidenceStore();
          const importerStore = createFakeImporterStore();

          const opts = {
            policy,
            planId: PLAN_ID,
            targetEnvironmentId: TARGET_ENV,
            rolloutGroupId: GROUP_ID,
            request,
            store: auditStore,
          };

          const decision = evaluateImporterWriteGuard(opts);

          // ----- Xác định outcome kỳ vọng độc lập (oracle) -----
          const opInScope = policy ? policyCoversOperation(policy, operation) : false;
          const migratedMatch = policy
            ? findMigratedMarker(policy, [candidate])
            : undefined;

          let expectedReason;
          let expectedOutcome;
          let expectedHealth;
          if (policyMissing) {
            expectedReason = 'blocked-policy-missing';
            expectedOutcome = 'block';
            expectedHealth = 'blocked';
          } else if (!opInScope) {
            expectedReason = 'blocked-operation-out-of-scope';
            expectedOutcome = 'block';
            expectedHealth = 'blocked';
          } else if (policy.guardMode === 'off') {
            expectedReason = 'allowed-guard-off';
            expectedOutcome = 'allow';
            expectedHealth = 'degraded';
          } else if (migratedMatch) {
            expectedReason = 'blocked-migrated-scope';
            expectedOutcome = 'block';
            expectedHealth = 'blocked';
          } else {
            expectedReason = 'allowed-not-migrated';
            expectedOutcome = 'allow';
            expectedHealth = 'ready';
          }

          expect(decision.reasonCode).toBe(expectedReason);
          expect(decision.outcome).toBe(expectedOutcome);
          expect(decision.health).toBe(expectedHealth);

          // Marker match phải nhất quán với oracle canonicalize (Property 10.6).
          if (expectedReason === 'blocked-migrated-scope') {
            expect(decision.matchedMarker).toBeDefined();
            expect(decision.matchedMarker.markerReference).toBe(
              migratedMatch.markerReference,
            );
          }
          // Biến thể hoa/thường/space vẫn khớp khi candidate nhắm 1 marker.
          if (
            candidateHitsMarker &&
            !policyMissing &&
            opInScope &&
            policy.guardMode === 'block-migrated'
          ) {
            expect(decision.reasonCode).toBe('blocked-migrated-scope');
            expect(decision.matchedMarker.markerReference).toBe(matchedMarkerRef);
          }

          // ----- Evidence: đúng field, redacted, correlation/reason -----
          const ev = decision.evidence;
          expect(ev.kind).toBe('declaration-guard');
          expect(ev.correlationId).toBe(correlationId);
          expect(ev.planId).toBe(PLAN_ID);
          expect(ev.targetEnvironmentId).toBe(TARGET_ENV);
          expect(ev.payload.details.reasonCode).toBe(expectedReason);
          expect(ev.payload.details.operation).toBe(operation);
          expect(ev.payload.details.rolloutGroupId).toBe(GROUP_ID);
          if (policyMissing) {
            expect(ev.payload.details.guardMode).toBe('none');
            expect(ev.payload.details.policyVersion).toBe('none');
          } else {
            expect(ev.payload.details.guardMode).toBe(policy.guardMode);
            expect(ev.payload.details.policyVersion).toBe(policy.policyVersion);
          }

          // Evidence đã được append vào audit store (một entry).
          const entries = auditStore.list({
            planId: ev.planId,
            targetEnvironmentId: ev.targetEnvironmentId,
          });
          expect(entries.length).toBe(1);

          // ----- assert-throw + importer store KHÔNG bị gọi khi block -----
          const guarded = guardedImporterWrite(opts, importerStore);
          if (expectedOutcome === 'block') {
            expect(guarded.threw).toBe(true);
            expect(guarded.wrote).toBe(false);
            // KHÔNG có SQLite importer write nào xảy ra (fail-closed trước store).
            expect(importerStore.calls.writes).toBe(0);
          } else {
            expect(guarded.threw).toBe(false);
            expect(guarded.wrote).toBe(true);
            expect(importerStore.calls.writes).toBe(1);
          }

          // ----- Redaction: không leak scopeKey thô vào evidence JSON -----
          // (loại trừ reserved structural token để tránh false-positive khi
          //  giá trị generated trùng field name / reason code / literal enum).
          // `operation` được ghi hợp lệ vào evidence và có thể vô tình chứa
          // scopeKey (vd. operation "oos-xxx", scopeKey "xxx") → bỏ khỏi phép so.
          // `policyVersion` cũng vậy (đã so bằng policy.policyVersion ở trên; vd.
          // "v-xxx" với scopeKey "xxx", seed -2849855).
          // `migratedMarkerReference` cũng vậy (đã so bằng matchedMarker.markerReference ở trên; vd.
          // "marker-ref-xxx" với scopeKey "xxx", seed -1971857222).
          const maskedDetails = { ...ev.payload.details, operation: '<operation>', policyVersion: '<policyVersion>' };
          if ('migratedMarkerReference' in maskedDetails) maskedDetails.migratedMarkerReference = '<markerReference>';
          const serialized = JSON.stringify({ ...ev.payload, details: maskedDetails });
          const rawKey = candidate.scopeKey;
          if (rawKey.trim().length >= 3 && !isStructuralFragment(rawKey, maskedDetails)) {
            expect(serialized).not.toContain(rawKey);
          }
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});
