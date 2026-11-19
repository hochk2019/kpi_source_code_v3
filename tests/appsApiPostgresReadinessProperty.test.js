import fc from "fast-check";

import { describe, expect, it } from "vitest";

import { resolveApiRuntimeConfig } from "../apps/api/src/apiRuntimeConfig.js";
import {
  assertPostgresReady,
  evaluatePostgresReadiness,
} from "../apps/api/src/postgresReadiness.js";

/**
 * Property 2 — Provisioning failure fail-closed (Task 2.4 of
 * v4-production-write-cutover).
 *
 * Invariant under test for `evaluatePostgresReadiness` / `assertPostgresReady`:
 *   - Readiness dimensions: mode, secretReference, connectionTarget,
 *     TLS-secure, connectivity-verified, leastPrivilege-verified.
 *   - If ANY dimension fails, the environment is `blocked`, `assertPostgresReady`
 *     throws (fail-closed), the failing evidence is retained, and promotion
 *     (readiness pass) is refused.
 *   - Only when EVERY dimension passes is the status `ready`.
 *   - Evidence is always redacted: it never leaks a raw connection URL or the
 *     raw secret value, regardless of which dimensions pass or fail.
 *
 * The generators build only *config-layer-valid* inputs (so
 * `resolveApiRuntimeConfig` never throws); a dimension is failed by omitting a
 * field or selecting an insecure-but-valid value, matching how a real runtime
 * would receive incomplete provisioning input.
 *
 * **Validates: Requirements 2.3**
 */

const RAW_SECRET = "hunter2-super-secret";
const RAW_URL = `postgres://runtime:${RAW_SECRET}@db.internal:5432/kpi`;

// Insecure-but-config-valid TLS modes (accepted by resolveApiRuntimeConfig but
// not encrypted-in-transit) used to exercise the TLS dimension failing.
const INSECURE_TLS_MODES = ["disable", "allow", "prefer"];
const SECURE_TLS_MODES = ["require", "verify-ca", "verify-full"];

const probeArb = fc.constantFrom("verified", "failed", "not-verified");

/**
 * Arbitrary describing whether each readiness dimension should pass.
 * Every generated combination maps to a config that resolveApiRuntimeConfig
 * accepts without throwing.
 */
const dimensionsArb = fc.record({
  // mode: postgres = pass; sqlite-dual-write = fail (still config-valid)
  modePass: fc.boolean(),
  secretPass: fc.boolean(),
  connectionPass: fc.boolean(),
  tlsPass: fc.boolean(),
  connectivity: probeArb,
  leastPrivilege: probeArb,
  secureTls: fc.constantFrom(...SECURE_TLS_MODES),
  insecureTls: fc.constantFrom(...INSECURE_TLS_MODES),
});

function buildConfig(dims) {
  const env = {
    KPI_API_PERSISTENCE_MODE: dims.modePass ? "postgres" : "sqlite-dual-write",
    KPI_API_POSTGRES_TLS_MODE: dims.tlsPass ? dims.secureTls : dims.insecureTls,
  };
  if (dims.secretPass) {
    env.KPI_API_POSTGRES_SECRET_REF = "secret-manager://kpi/pg-runtime";
    env.KPI_API_POSTGRES_SECRET_VERSION = "2026-01-01";
  }
  if (dims.connectionPass) {
    env.KPI_API_POSTGRES_URL = RAW_URL;
    env.KPI_API_POSTGRES_RESOURCE_ID = "pg://prod/kpi";
  }
  return resolveApiRuntimeConfig({}, env);
}

function expectedAllPass(dims) {
  return (
    dims.modePass &&
    dims.secretPass &&
    dims.connectionPass &&
    dims.tlsPass &&
    dims.connectivity === "verified" &&
    dims.leastPrivilege === "verified"
  );
}

describe("Property 2: provisioning failure fail-closed", () => {
  const scope = {
    planId: "plan-a",
    targetEnvironmentId: "env-prod",
    correlationId: "corr-1",
    collectedAt: "2026-01-01T00:00:00.000Z",
  };

  it("is ready iff every dimension passes; any failure => blocked + throw", () => {
    fc.assert(
      fc.property(dimensionsArb, (dims) => {
        const readiness = evaluatePostgresReadiness({
          config: buildConfig(dims),
          ...scope,
          connectivity: dims.connectivity,
          leastPrivilege: dims.leastPrivilege,
        });

        const allPass = expectedAllPass(dims);

        if (allPass) {
          // Every dimension green => ready, evidence ready, no throw.
          expect(readiness.status).toBe("ready");
          expect(readiness.evidence.status).toBe("ready");
          expect(readiness.evidence.payload.details.failedChecks).toBeUndefined();
          expect(() => assertPostgresReady(readiness)).not.toThrow();
        } else {
          // Any dimension red => blocked (fail-closed), throws, retains
          // the failing check names as evidence, and refuses promotion.
          expect(readiness.status).toBe("blocked");
          expect(readiness.evidence.status).toBe("blocked");
          const failedNames = Object.entries(readiness.checks)
            .filter(([, r]) => !r.ok)
            .map(([name]) => name);
          expect(failedNames.length).toBeGreaterThan(0);
          expect(readiness.evidence.payload.details.failedChecks).toBe(
            failedNames.join(","),
          );
          expect(() => assertPostgresReady(readiness)).toThrow(/fail-closed/i);
        }
      }),
      { numRuns: 300 },
    );
  });

  it("never leaks the raw secret or connection url in evidence, for any dimension combination", () => {
    fc.assert(
      fc.property(dimensionsArb, (dims) => {
        const readiness = evaluatePostgresReadiness({
          config: buildConfig(dims),
          ...scope,
          connectivity: dims.connectivity,
          leastPrivilege: dims.leastPrivilege,
        });
        const serialized = JSON.stringify(readiness);
        expect(serialized).not.toContain(RAW_SECRET);
        expect(serialized).not.toContain("db.internal");
        expect(serialized).not.toContain(RAW_URL);
      }),
      { numRuns: 300 },
    );
  });

  it("each individual dimension, failed in isolation, forces blocked + throw", () => {
    // A focused generator: start from an all-pass baseline and knock out
    // exactly one dimension, proving every single dimension is load-bearing.
    const singleFailureArb = fc.constantFrom(
      "mode",
      "secret",
      "connection",
      "tls",
      "connectivity",
      "leastPrivilege",
    );

    fc.assert(
      fc.property(
        singleFailureArb,
        fc.constantFrom(...INSECURE_TLS_MODES),
        fc.constantFrom("failed", "not-verified"),
        (failedDim, insecureTls, badProbe) => {
          const dims = {
            modePass: failedDim !== "mode",
            secretPass: failedDim !== "secret",
            connectionPass: failedDim !== "connection",
            tlsPass: failedDim !== "tls",
            connectivity: failedDim === "connectivity" ? badProbe : "verified",
            leastPrivilege: failedDim === "leastPrivilege" ? badProbe : "verified",
            secureTls: "verify-full",
            insecureTls,
          };

          const readiness = evaluatePostgresReadiness({
            config: buildConfig(dims),
            ...scope,
            connectivity: dims.connectivity,
            leastPrivilege: dims.leastPrivilege,
          });

          expect(readiness.status).toBe("blocked");
          expect(() => assertPostgresReady(readiness)).toThrow(/fail-closed/i);
        },
      ),
      { numRuns: 200 },
    );
  });
});
