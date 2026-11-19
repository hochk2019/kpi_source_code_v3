import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import {
  verifyInventoryStaging,
  isHardExcluded,
  normalizePath,
  HARD_EXCLUDED_PATHS,
} from '../../server-v4/src/cutover/inventoryStagingVerifier.ts';

/**
 * Property 1: Inventory và staging an toàn.
 *
 * "For all tập thay đổi sẵn có và quyết định inventory hợp lệ, mỗi thay đổi có
 *  đúng một entry chứa path, Git status, phạm vi và disposition; manifest stage
 *  chỉ chứa paths/hunks được phê duyệt, không bao giờ chứa `data/storage.sqlite`
 *  hoặc `backend-v4-start.log`, và commit bị từ chối khi một whitespace error
 *  chưa được resolved hoặc excluded."
 *
 * Validates: Requirements 1.1, 1.2, 1.3, 1.4
 *
 * Chạy tối thiểu 100 iterations (numRuns >= 100) với fake data thuần, không I/O.
 */

const NUM_RUNS = 200;

// ---------------------------------------------------------------------------
// Generators
// ---------------------------------------------------------------------------

const GIT_STATUSES = [
  'added',
  'modified',
  'deleted',
  'renamed',
  'copied',
  'untracked',
];

const DISPOSITIONS = ['include', 'exclude', 'defer'];

/** Normal (non hard-excluded) repo-relative path. */
const normalPathArb = fc
  .tuple(
    fc.constantFrom('server-v4/src', 'apps/api/src', 'docs', 'tests', 'config'),
    fc.stringMatching(/^[a-z][a-z0-9_-]{0,10}$/),
    fc.constantFrom('.ts', '.js', '.md', '.json'),
  )
  .map(([dir, name, ext]) => `${dir}/${name}${ext}`);

/** A hard-excluded path, sometimes with a backslash separator / ./ prefix. */
const hardExcludedPathArb = fc
  .tuple(
    fc.constantFrom(...HARD_EXCLUDED_PATHS),
    fc.constantFrom('plain', 'backslash', 'dotslash'),
  )
  .map(([p, style]) => {
    if (style === 'backslash') return p.replace(/\//g, '\\');
    if (style === 'dotslash') return `./${p}`;
    return p;
  });

const gitStatusArb = fc.constantFrom(...GIT_STATUSES);
const dispositionArb = fc.constantFrom(...DISPOSITIONS);
/** Occasionally emit an invalid disposition to exercise MISSING_DISPOSITION. */
const anyDispositionArb = fc.oneof(
  { weight: 9, arbitrary: dispositionArb },
  { weight: 1, arbitrary: fc.constantFrom('maybe', '', 'INCLUDE') },
);

function inventoryEntryArb(pathArb, dispArb = anyDispositionArb) {
  return fc.record({
    path: pathArb,
    gitStatus: gitStatusArb,
    scope: fc.constantFrom('control-plane', 'readiness', 'data', 'tests'),
    disposition: dispArb,
    reason: fc.option(fc.string({ maxLength: 12 }), { nil: undefined }),
  });
}

const whitespaceFindingArb = (pathArb) =>
  fc.record({
    path: pathArb,
    hunkId: fc.option(fc.constantFrom('h1', 'h2', 'h3'), { nil: undefined }),
    resolved: fc.boolean(),
  });

const stagedUnitArb = (pathArb) =>
  fc.record({
    path: pathArb,
    hunkId: fc.option(fc.constantFrom('h1', 'h2', 'h3'), { nil: undefined }),
  });

/** A full, adversarial verifier input mixing normal + hard-excluded paths. */
const inputArb = fc.record({
  inventory: fc.array(
    inventoryEntryArb(fc.oneof(normalPathArb, hardExcludedPathArb)),
    { maxLength: 8 },
  ),
  stagingManifest: fc.array(
    stagedUnitArb(fc.oneof(normalPathArb, hardExcludedPathArb)),
    { maxLength: 8 },
  ),
  whitespaceFindings: fc.array(
    whitespaceFindingArb(fc.oneof(normalPathArb, hardExcludedPathArb)),
    { maxLength: 6 },
  ),
});

// ---------------------------------------------------------------------------
// Helpers mirroring verifier semantics (independent re-derivation)
// ---------------------------------------------------------------------------

function stagedKey(unit) {
  return `${normalizePath(unit.path)}\u0000${unit.hunkId ?? ''}`;
}

// ---------------------------------------------------------------------------
// Properties
// ---------------------------------------------------------------------------

describe('Property 1: Inventory và staging an toàn', () => {
  it('never approves or stages a hard-excluded file (Req 1.3)', () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const result = verifyInventoryStaging(input);
        // Neither excluded file ever appears in approvedPaths.
        for (const approved of result.artifact.approvedPaths) {
          expect(isHardExcluded(approved)).toBe(false);
        }
        // Any hard-excluded include -> a HARD_EXCLUDED_INCLUDE violation + block.
        const hasIncludedHardExcluded = input.inventory.some(
          (e) => e.disposition === 'include' && isHardExcluded(e.path),
        );
        if (hasIncludedHardExcluded) {
          expect(result.ok).toBe(false);
          expect(result.violations.map((v) => v.code)).toContain(
            'HARD_EXCLUDED_INCLUDE',
          );
        }
        // Any hard-excluded staged path -> a HARD_EXCLUDED_STAGED violation + block.
        const hasStagedHardExcluded = input.stagingManifest.some((u) =>
          isHardExcluded(u.path),
        );
        if (hasStagedHardExcluded) {
          expect(result.ok).toBe(false);
          expect(result.violations.map((v) => v.code)).toContain(
            'HARD_EXCLUDED_STAGED',
          );
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('flags duplicate inventory entries; ok requires exactly one entry per change (Req 1.1)', () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const result = verifyInventoryStaging(input);
        const counts = new Map();
        for (const e of input.inventory) {
          const k = normalizePath(e.path);
          counts.set(k, (counts.get(k) ?? 0) + 1);
        }
        const hasDuplicate = [...counts.values()].some((n) => n > 1);
        if (hasDuplicate) {
          expect(result.violations.map((v) => v.code)).toContain(
            'DUPLICATE_INVENTORY_ENTRY',
          );
          expect(result.ok).toBe(false);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('staging manifest only passes when every staged path is an approved include (Req 1.2)', () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const result = verifyInventoryStaging(input);
        if (!result.ok) return; // only reason about accepted inputs
        // On accept, every staged unit must correspond to an approved include path.
        const approved = new Set(result.artifact.approvedPaths);
        for (const unit of input.stagingManifest) {
          const p = normalizePath(unit.path);
          expect(isHardExcluded(p)).toBe(false);
          expect(approved.has(p)).toBe(true);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('blocks commit iff an unresolved whitespace error remains staged (Req 1.4)', () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const result = verifyInventoryStaging(input);
        // Re-derive with the SAME key semantics as the verifier:
        //  - `stagedExact`     : a staged unit matches the finding's path+hunk
        //  - `stagedWholeFile` : a whole-file staged entry (empty hunkId) exists
        // A hunk-level staged entry does NOT cover a whole-file finding.
        const stagedKeys = new Set(
          input.stagingManifest.map((u) => stagedKey(u)),
        );
        const expectedBlocking = (input.whitespaceFindings ?? []).filter(
          (f) => {
            if (f.resolved) return false;
            const exact = stagedKeys.has(stagedKey(f));
            const whole = stagedKeys.has(stagedKey({ path: f.path }));
            return exact || whole;
          },
        );
        // The artifact's whitespaceBlocking count matches independent re-derivation.
        expect(result.artifact.whitespaceBlocking).toBe(expectedBlocking.length);
        if (expectedBlocking.length > 0) {
          expect(result.ok).toBe(false);
          expect(result.violations.map((v) => v.code)).toContain(
            'UNRESOLVED_WHITESPACE',
          );
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('ok is consistent: ok === commitAllowed === (zero violations) === verdict allow', () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const result = verifyInventoryStaging(input);
        expect(result.commitAllowed).toBe(result.ok);
        expect(result.violations.length === 0).toBe(result.ok);
        expect(result.artifact.verdict).toBe(result.ok ? 'allow' : 'block');
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('is a pure function: identical inputs yield identical verdicts', () => {
    fc.assert(
      fc.property(inputArb, (input) => {
        const a = verifyInventoryStaging(input);
        const b = verifyInventoryStaging(input);
        expect(a.ok).toBe(b.ok);
        expect(a.violations.map((v) => v.code).sort()).toEqual(
          b.violations.map((v) => v.code).sort(),
        );
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it('a well-formed inventory with an approved, whitespace-clean staging always allows (positive coverage)', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(normalPathArb, { minLength: 1, maxLength: 6 }),
        (paths) => {
          const inventory = paths.map((p, i) => ({
            path: p,
            gitStatus: 'modified',
            scope: 'control-plane',
            // Make the first path an approved include; rest excluded/deferred.
            disposition: i === 0 ? 'include' : i % 2 ? 'exclude' : 'defer',
          }));
          const input = {
            inventory,
            stagingManifest: [{ path: paths[0] }],
            whitespaceFindings: [],
          };
          const result = verifyInventoryStaging(input);
          expect(result.ok).toBe(true);
          expect(result.artifact.verdict).toBe('allow');
        },
      ),
      { numRuns: NUM_RUNS },
    );
  });
});
