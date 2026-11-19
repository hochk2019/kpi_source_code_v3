import crypto from "node:crypto";

/**
 * PostgreSQL provisioning readiness + config-identity redaction for the
 * standalone API runtime (Task 2.1 of v4-production-write-cutover).
 *
 * SAFETY / fail-closed contract:
 *   - This module NEVER logs or returns a raw connection URL, password, or
 *     token. It only ever surfaces a managed secret *reference*, a version,
 *     and a one-way fingerprint.
 *   - Readiness is fail-closed: any missing secret reference, missing/unsafe
 *     TLS mode, unverified connectivity, or unverified least-privilege leaves
 *     the environment `blocked`. The PostgreSQL write route must not open
 *     until an explicit `ready` provisioning evidence exists.
 *
 * The redaction primitives here intentionally mirror the control-plane
 * contract in `server-v4/src/cutover/cutoverControlPlane.ts`
 * (redactSecret / redactEndpoint / fingerprint / assertRedactedPayload) so
 * that evidence produced at runtime is byte-compatible with the ledger.
 * apps/api runs as plain ESM JS (`node apps/api/src/cli.js`) and cannot import
 * the TypeScript control plane at runtime, so the contract is re-stated here.
 */

/** TLS modes considered encrypted-in-transit safe for a production route. */
const SECURE_TLS_MODES = Object.freeze(["require", "verify-ca", "verify-full"]);

/** Patterns that must never appear in a redacted evidence detail value. */
const FORBIDDEN_PAYLOAD_PATTERNS = Object.freeze([
  // connection URLs carrying credentials, e.g. postgres://user:pass@host
  /[a-z][a-z0-9+.-]*:\/\/[^/\s]*:[^/\s]*@/i,
  // inline credential assignments, e.g. `password=abc`, `token: xyz`.
  // A managed URI ref like `secret://kpi/pg` is NOT matched (the separator is
  // immediately followed by `//`, handled by the URL pattern above).
  /(password|passwd|pwd|secret|token|apikey|api_key)\s*[=:](?!\/\/)\s*\S/i,
]);

/**
 * Compute a stable, non-reversible fingerprint for a sensitive value.
 * Matches `fingerprint()` in the control-plane contract (sha256, 24 hex).
 * @param {string} value
 * @returns {string}
 */
export function fingerprint(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex").slice(0, 24);
}

/**
 * Build a redacted secret reference. The raw secret is fingerprinted and
 * discarded; the returned object never contains the secret value.
 * @param {{ secretRef: string, version: string, rawSecret: string }} input
 * @returns {{ secretRef: string, version: string, fingerprint: string }}
 */
export function redactSecret(input) {
  return Object.freeze({
    secretRef: input.secretRef,
    version: input.version,
    fingerprint: fingerprint(input.rawSecret),
  });
}

/**
 * Build a redacted endpoint identity from a full connection target. The raw
 * target is fingerprinted and discarded.
 * @param {{ resourceId: string, rawConnectionTarget: string }} input
 * @returns {{ resourceId: string, fingerprint: string }}
 */
export function redactEndpoint(input) {
  return Object.freeze({
    resourceId: input.resourceId,
    fingerprint: fingerprint(input.rawConnectionTarget),
  });
}

/**
 * Throw if a redacted payload appears to contain a raw secret, full credential
 * URL, or token. Used as a defensive guard before persisting/returning
 * evidence. Legitimate managed references (e.g. `secret://kpi/pg`) are allowed.
 * @param {{ details?: Record<string, string | number | boolean> }} payload
 */
export function assertRedactedPayload(payload) {
  const details = payload?.details;
  if (!details) return;
  for (const value of Object.values(details)) {
    if (typeof value !== "string") continue;
    for (const pattern of FORBIDDEN_PAYLOAD_PATTERNS) {
      if (pattern.test(value)) {
        throw new Error("Redaction violation: detail appears to contain secret material");
      }
    }
  }
}

/**
 * Resolve the redacted PostgreSQL config identity from resolved runtime config.
 * Never returns the raw URL; only a resource id + one-way fingerprint and the
 * secret reference metadata. Returns null when postgres mode is not selected.
 *
 * @param {object} config resolved api runtime config
 * @returns {null | {
 *   resourceId: string,
 *   tlsMode: string,
 *   endpoint: { resourceId: string, fingerprint: string } | null,
 *   secret: { secretRef: string, version: string } | null,
 * }}
 */
export function resolvePostgresConfigIdentity(config) {
  if (config?.persistenceMode !== "postgres") {
    return null;
  }

  const resourceId = config.postgresResourceId ?? "postgres://unnamed-target";
  const endpoint = config.postgresUrl
    ? redactEndpoint({ resourceId, rawConnectionTarget: config.postgresUrl })
    : null;
  const secret = config.postgresSecretRef
    ? Object.freeze({
        secretRef: config.postgresSecretRef,
        version: config.postgresSecretVersion ?? "unversioned",
      })
    : null;

  return Object.freeze({
    resourceId,
    tlsMode: config.postgresTlsMode ?? "disable",
    endpoint,
    secret,
  });
}

/** Whether a TLS mode string denotes encrypted-in-transit. */
export function isSecureTlsMode(tlsMode) {
  return SECURE_TLS_MODES.includes(String(tlsMode ?? "").trim().toLowerCase());
}

/**
 * Evaluate fail-closed PostgreSQL provisioning readiness and emit redacted
 * provisioning evidence. Does NOT connect to PostgreSQL itself; a caller may
 * inject already-collected probe results (connectivity, least-privilege) so
 * that no real secret/URL is required at evaluation time.
 *
 * @param {object} params
 * @param {object} params.config resolved api runtime config
 * @param {string} params.planId
 * @param {string} params.targetEnvironmentId
 * @param {string} params.correlationId
 * @param {string} [params.collectedAt] ISO timestamp (defaults to now)
 * @param {"verified"|"failed"|"not-verified"} [params.connectivity]
 * @param {"verified"|"failed"|"not-verified"} [params.leastPrivilege]
 * @returns {{
 *   status: "ready" | "blocked",
 *   checks: Record<string, { ok: boolean, reason?: string }>,
 *   evidence: object,
 * }}
 */
export function evaluatePostgresReadiness(params) {
  const {
    config,
    planId,
    targetEnvironmentId,
    correlationId,
    collectedAt = new Date().toISOString(),
    connectivity = "not-verified",
    leastPrivilege = "not-verified",
  } = params ?? {};

  const identity = resolvePostgresConfigIdentity(config);

  /** @type {Record<string, { ok: boolean, reason?: string }>} */
  const checks = {};

  checks.mode = config?.persistenceMode === "postgres"
    ? { ok: true }
    : { ok: false, reason: "persistence mode is not postgres" };

  checks.secretReference = identity?.secret?.secretRef
    ? { ok: true }
    : { ok: false, reason: "missing managed secret reference" };

  checks.connectionTarget = identity?.endpoint
    ? { ok: true }
    : { ok: false, reason: "missing postgres connection target" };

  checks.tls = isSecureTlsMode(identity?.tlsMode)
    ? { ok: true }
    : { ok: false, reason: `tls mode "${identity?.tlsMode ?? "disable"}" is not encrypted-in-transit` };

  checks.connectivity = connectivity === "verified"
    ? { ok: true }
    : { ok: false, reason: `connectivity ${connectivity}` };

  checks.leastPrivilege = leastPrivilege === "verified"
    ? { ok: true }
    : { ok: false, reason: `least-privilege ${leastPrivilege}` };

  const failed = Object.entries(checks).filter(([, result]) => !result.ok);
  const status = failed.length === 0 ? "ready" : "blocked";

  const details = {
    persistenceMode: String(config?.persistenceMode ?? "unknown"),
    tlsMode: String(identity?.tlsMode ?? "disable"),
    tlsSecure: isSecureTlsMode(identity?.tlsMode),
    connectivity: String(connectivity),
    leastPrivilege: String(leastPrivilege),
    secretRef: identity?.secret?.secretRef ?? "none",
    secretVersion: identity?.secret?.version ?? "none",
    endpointResourceId: identity?.endpoint?.resourceId ?? "none",
    endpointFingerprint: identity?.endpoint?.fingerprint ?? "none",
  };
  if (failed.length > 0) {
    details.failedChecks = failed.map(([name]) => name).join(",");
  }

  const evidence = Object.freeze({
    evidenceId: `prov-${correlationId}`,
    planId,
    targetEnvironmentId,
    kind: "provisioning",
    status,
    collectedAt,
    correlationId,
    payload: Object.freeze({
      endpoint: identity?.endpoint ?? undefined,
      secret: identity?.secret
        ? Object.freeze({ ...identity.secret, fingerprint: "redacted-managed-ref" })
        : undefined,
      details: Object.freeze(details),
    }),
  });

  // Defensive: never emit evidence that smuggles a raw secret/URL.
  assertRedactedPayload(evidence.payload);

  return Object.freeze({ status, checks: Object.freeze(checks), evidence });
}

/**
 * Assert that PostgreSQL provisioning is `ready`, throwing a fail-closed error
 * otherwise. The thrown message references failed check names only and never
 * the connection string or secret value.
 *
 * @param {ReturnType<typeof evaluatePostgresReadiness>} readiness
 */
export function assertPostgresReady(readiness) {
  if (readiness.status === "ready") {
    return;
  }
  const failed = Object.entries(readiness.checks)
    .filter(([, result]) => !result.ok)
    .map(([name, result]) => `${name}: ${result.reason ?? "failed"}`)
    .join("; ");
  throw new Error(
    `PostgreSQL provisioning is blocked (fail-closed). Unmet readiness checks: ${failed}`,
  );
}
