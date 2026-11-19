/**
 * Automated release gate AGGREGATOR for the v4 production write cutover
 * (Task 7.3).
 *
 * This module is ADDITIVE and PURE. `evaluateReleaseGate` is a deterministic
 * function of its input. It NEVER spawns a shell, runs a solver, reads/writes
 * files, or performs any I/O. All external results (typecheck, lint, build,
 * unit tests, inventory/staging verifier, targeted runtimePersistence test,
 * safety PBT results, fresh-gate artifact) are provided to it as already
 * collected RESULT records. The gate only reasons over those records.
 *
 * It reuses {@link ./freshGateEvaluator}.evaluateFreshGate for the fresh-gate
 * artifact schema/scope/freshness validation so the release checkpoint and the
 * approval gate share exactly one freshness definition.
 *
 * Responsibilities (tasks.md 7.3 + "Release policy cho production promotion"):
 *   1. Code checks — typecheck, lint, build, unit tests, inventory/staging
 *      verifier (1.2), targeted runtimePersistence test. Each provided as a
 *      pass/fail RESULT + reason. Any fail (or missing required check) fails
 *      the gate.
 *   2. Mandatory safety PBT Property 1..13 (MANDATORY_PROPERTY_TASKS). The gate
 *      FAILS if any property lacks a `pass` result, UNLESS an APPROVED
 *      deterministic-equivalence record exists for that property (with
 *      property number + reason + test matrix/seed + approver).
 *   3. Fresh-gate artifact schema validation — validate
 *      planId/targetEnvironmentId/collectedAt/correlationId/fingerprint and
 *      reject stale/cross-plan/cross-target/blocked/degraded via
 *      evaluateFreshGate.
 *   4. Code checks vs operator evidence — historical docs/tests can NEVER
 *      satisfy production approval; an evidence record marked `historical`
 *      (or not collected after plan.startedAt) is rejected.
 *   5. No-push assertion — the result MUST assert automation contains no push
 *      command; a violated assertion fails the gate.
 *
 * Fail-closed: anything missing, stale, out-of-scope, historical, or adverse
 * causes `pass: false` with a redacted, specific reason. No secret material is
 * emitted; only ids, reasons, fingerprints and counts.
 */

import type { CutoverPlan } from './cutoverControlPlane.js';
import {
  evaluateFreshGate,
  type FreshGateInput,
  type FreshGateResult,
} from './freshGateEvaluator.js';

// ---------------------------------------------------------------------------
// Mandatory safety property policy
// ---------------------------------------------------------------------------

/**
 * The mandatory safety PBTs (Property 1..13) and their owning task ids. These
 * cannot be skipped to obtain production approval. A property may only be
 * satisfied by a `pass` result OR an approved deterministic-equivalence
 * record. Sourced from tasks.md ("Release policy cho production promotion":
 * 1.3, 2.4–2.6, 3.4–3.5, 4.4–4.6, 5.2, 6.4–6.6).
 */
export const MANDATORY_PROPERTY_TASKS: Readonly<
  Record<number, string>
> = Object.freeze({
  1: '1.3',
  2: '2.4',
  3: '2.5',
  4: '2.6',
  5: '3.4',
  6: '3.5',
  7: '4.4',
  8: '4.5',
  9: '4.6',
  10: '5.2',
  11: '6.4',
  12: '6.5',
  13: '6.6',
});

/** Ordered list of the mandatory property numbers (1..13). */
export const MANDATORY_PROPERTY_NUMBERS: readonly number[] = Object.freeze(
  Object.keys(MANDATORY_PROPERTY_TASKS)
    .map((n) => Number(n))
    .sort((a, b) => a - b),
);

// ---------------------------------------------------------------------------
// Code check results (provided; never spawned here)
// ---------------------------------------------------------------------------

/** The kinds of code check the gate aggregates. */
export type CodeCheckKind =
  | 'typecheck'
  | 'lint'
  | 'build'
  | 'unit-tests'
  | 'inventory-staging-verifier'
  | 'runtime-persistence-test';

/** Every code check kind that MUST be present and pass. */
export const REQUIRED_CODE_CHECKS: readonly CodeCheckKind[] = Object.freeze([
  'typecheck',
  'lint',
  'build',
  'unit-tests',
  'inventory-staging-verifier',
  'runtime-persistence-test',
]);

/**
 * A provided code-check result. `source` distinguishes freshly executed code
 * checks from operator/historical evidence: only `code-check` results can
 * satisfy a required code check. Anything `historical` is rejected.
 */
export interface CodeCheckResult {
  readonly kind: CodeCheckKind;
  readonly pass: boolean;
  /** Redacted reason (esp. when pass === false). Never carries secrets. */
  readonly reason: string;
  /** Provenance: only `code-check` counts toward production approval. */
  readonly source: 'code-check' | 'historical';
}

// ---------------------------------------------------------------------------
// Mandatory safety property results
// ---------------------------------------------------------------------------

/** A provided safety PBT property result. */
export interface PropertyResult {
  readonly property: number;
  readonly pass: boolean;
  readonly reason: string;
}

/**
 * An APPROVED deterministic-equivalence record that may stand in for a missing
 * PBT `pass`. Every field is mandatory; a record missing any field is invalid
 * and does not satisfy the property.
 */
export interface DeterministicEquivalenceRecord {
  readonly property: number;
  /** Technical reason a PBT could not run for this property. */
  readonly reason: string;
  /** Equivalent test matrix / fixtures identifier. */
  readonly testMatrix: string;
  /** Deterministic seed(s) that reproduce the equivalent run. */
  readonly seed: string;
  /** Release owner who approved the equivalence. */
  readonly approver: string;
  /** True only when the equivalent test itself passed. */
  readonly equivalentTestPassed: boolean;
}

// ---------------------------------------------------------------------------
// No-push assertion
// ---------------------------------------------------------------------------

/**
 * The no-push assertion over automation scripts. `containsPushCommand` must be
 * false; when true (or when the assertion was not performed), the gate fails.
 */
export interface NoPushAssertion {
  /** True if the scan for push commands was actually performed. */
  readonly asserted: boolean;
  /** True if any automation script contains a push command. */
  readonly containsPushCommand: boolean;
  /** Redacted detail (e.g. offending script id). */
  readonly detail: string;
}

// ---------------------------------------------------------------------------
// Gate input / output
// ---------------------------------------------------------------------------

export interface ReleaseGateInput {
  readonly plan: CutoverPlan;
  /** Freshly executed code checks (typecheck/lint/build/tests/...). */
  readonly codeChecks: readonly CodeCheckResult[];
  /** Mandatory safety PBT results (Property 1..13). */
  readonly propertyResults: readonly PropertyResult[];
  /** Approved deterministic-equivalence records replacing missing PBTs. */
  readonly equivalenceRecords?: readonly DeterministicEquivalenceRecord[];
  /**
   * Fresh-gate artifact evaluation input (reused verbatim by
   * evaluateFreshGate). Its evidence store is validated for
   * schema/scope/freshness. Optional pre-computed result may be injected for
   * tests; otherwise it is evaluated here.
   */
  readonly freshGate: FreshGateInput;
  /** No-push assertion over automation scripts. */
  readonly noPush: NoPushAssertion;
}

/** A single categorised gate failure. */
export interface ReleaseGateFailure {
  readonly category:
    | 'code-check'
    | 'mandatory-property'
    | 'fresh-gate'
    | 'operator-evidence'
    | 'no-push';
  /** Redacted, specific reason. Never carries secrets. */
  readonly reason: string;
}

export interface ReleaseGateResult {
  /** True only when every category passes fail-closed. */
  readonly pass: boolean;
  /** Categorised failures (empty when pass). */
  readonly failures: readonly ReleaseGateFailure[];
  /** Flattened human-readable reasons (mirrors failures[].reason). */
  readonly reasons: readonly string[];
  /**
   * The gate always asserts automation contains no push command. This mirrors
   * the input assertion and is false-only-when-verified true.
   */
  readonly noPushAsserted: boolean;
  /** The fresh-gate result used (for audit chaining). */
  readonly freshGateResult: FreshGateResult;
}

// ---------------------------------------------------------------------------
// Evaluation helpers
// ---------------------------------------------------------------------------

function evaluateCodeChecks(
  codeChecks: readonly CodeCheckResult[],
): ReleaseGateFailure[] {
  const failures: ReleaseGateFailure[] = [];
  // Only `code-check` provenance can satisfy a required check; historical
  // results never count toward production approval.
  const byKind = new Map<CodeCheckKind, CodeCheckResult[]>();
  for (const result of codeChecks) {
    const list = byKind.get(result.kind) ?? [];
    list.push(result);
    byKind.set(result.kind, list);
  }

  for (const kind of REQUIRED_CODE_CHECKS) {
    const results = byKind.get(kind) ?? [];
    const codeResults = results.filter((r) => r.source === 'code-check');
    if (codeResults.length === 0) {
      // Distinguish "only historical evidence supplied" from "nothing at all".
      if (results.length > 0) {
        failures.push({
          category: 'operator-evidence',
          reason: `code check "${kind}" only has historical evidence; historical docs/tests cannot satisfy production approval`,
        });
      } else {
        failures.push({
          category: 'code-check',
          reason: `required code check "${kind}" is missing`,
        });
      }
      continue;
    }
    const failed = codeResults.filter((r) => !r.pass);
    if (failed.length > 0) {
      failures.push({
        category: 'code-check',
        reason: `code check "${kind}" failed: ${failed[0].reason}`,
      });
    }
  }
  return failures;
}

function equivalenceIsValid(record: DeterministicEquivalenceRecord): boolean {
  return (
    Number.isInteger(record.property) &&
    typeof record.reason === 'string' &&
    record.reason.trim().length > 0 &&
    typeof record.testMatrix === 'string' &&
    record.testMatrix.trim().length > 0 &&
    typeof record.seed === 'string' &&
    record.seed.trim().length > 0 &&
    typeof record.approver === 'string' &&
    record.approver.trim().length > 0 &&
    record.equivalentTestPassed === true
  );
}

function evaluateMandatoryProperties(input: {
  propertyResults: readonly PropertyResult[];
  equivalenceRecords: readonly DeterministicEquivalenceRecord[];
}): ReleaseGateFailure[] {
  const failures: ReleaseGateFailure[] = [];
  const passedProps = new Set<number>();
  for (const r of input.propertyResults) {
    if (r.pass) passedProps.add(r.property);
  }
  const validEquivalence = new Set<number>();
  for (const record of input.equivalenceRecords) {
    if (equivalenceIsValid(record)) validEquivalence.add(record.property);
  }

  for (const property of MANDATORY_PROPERTY_NUMBERS) {
    if (passedProps.has(property)) continue;
    if (validEquivalence.has(property)) continue;
    // Provide the most specific reason available.
    const hasRecord = input.equivalenceRecords.some(
      (r) => r.property === property,
    );
    if (hasRecord) {
      failures.push({
        category: 'mandatory-property',
        reason: `mandatory Property ${property} (task ${MANDATORY_PROPERTY_TASKS[property]}) has an incomplete/unapproved deterministic-equivalence record`,
      });
    } else {
      failures.push({
        category: 'mandatory-property',
        reason: `mandatory Property ${property} (task ${MANDATORY_PROPERTY_TASKS[property]}) is missing a pass result and has no approved deterministic-equivalence record`,
      });
    }
  }
  return failures;
}

function evaluateNoPush(assertion: NoPushAssertion): ReleaseGateFailure[] {
  if (!assertion.asserted) {
    return [
      {
        category: 'no-push',
        reason: 'no-push assertion was not performed over automation scripts',
      },
    ];
  }
  if (assertion.containsPushCommand) {
    return [
      {
        category: 'no-push',
        reason: `automation contains a push command: ${assertion.detail}`,
      },
    ];
  }
  return [];
}

// ---------------------------------------------------------------------------
// Aggregator
// ---------------------------------------------------------------------------

/**
 * Evaluate the automated release gate. Pure and deterministic. Aggregates code
 * checks, mandatory safety properties, the fresh-gate artifact and the no-push
 * assertion, and returns a fail-closed {@link ReleaseGateResult}.
 */
export function evaluateReleaseGate(
  input: ReleaseGateInput,
): ReleaseGateResult {
  const failures: ReleaseGateFailure[] = [];

  // 1) Code checks (+ operator/historical evidence separation).
  failures.push(...evaluateCodeChecks(input.codeChecks));

  // 2) Mandatory safety PBT Property 1..13 (or approved equivalence).
  failures.push(
    ...evaluateMandatoryProperties({
      propertyResults: input.propertyResults,
      equivalenceRecords: input.equivalenceRecords ?? [],
    }),
  );

  // 3) Fresh-gate artifact schema/scope/freshness validation (reuses 6.3).
  const freshGateResult = evaluateFreshGate(input.freshGate);
  if (!freshGateResult.pass) {
    for (const unmet of freshGateResult.unmet) {
      failures.push({
        category: 'fresh-gate',
        reason: `fresh-gate artifact rejected for group "${unmet.groupId}" kind "${unmet.kind}": ${unmet.reason}`,
      });
    }
    // Guard against an empty-plan pass:false with no per-group unmet entries.
    if (freshGateResult.unmet.length === 0) {
      failures.push({
        category: 'fresh-gate',
        reason: 'fresh-gate artifact did not authorize any declared rollout group',
      });
    }
  }

  // 4) No-push assertion.
  failures.push(...evaluateNoPush(input.noPush));

  const reasons = failures.map((f) => f.reason);
  return Object.freeze({
    pass: failures.length === 0,
    failures: Object.freeze(failures),
    reasons: Object.freeze(reasons),
    // The result always asserts automation contains no push command; it is
    // true only when the input assertion verified it.
    noPushAsserted:
      input.noPush.asserted && !input.noPush.containsPushCommand,
    freshGateResult,
  });
}
