import express from "express";

import { describe, expect, it } from "vitest";

import { resolveApiRuntimeConfig } from "../apps/api/src/apiRuntimeConfig.js";
import { startApiServer } from "../apps/api/src/startApiServer.js";
import {
  assertPostgresReady,
  evaluatePostgresReadiness,
  fingerprint,
  resolvePostgresConfigIdentity,
  redactSecret,
  redactEndpoint,
  isSecureTlsMode,
} from "../apps/api/src/postgresReadiness.js";

const RAW_URL = "postgres://runtime:hunter2@db.internal:5432/kpi";

function postgresConfig(overrides = {}) {
  return resolveApiRuntimeConfig(
    {},
    {
      KPI_API_PERSISTENCE_MODE: "postgres",
      KPI_API_POSTGRES_URL: RAW_URL,
      KPI_API_POSTGRES_SECRET_REF: "secret-manager://kpi/pg-runtime",
      KPI_API_POSTGRES_SECRET_VERSION: "2026-01-01",
      KPI_API_POSTGRES_RESOURCE_ID: "pg://prod/kpi",
      KPI_API_POSTGRES_TLS_MODE: "verify-full",
      ...overrides,
    },
  );
}

// ---------------------------------------------------------------------------
// Config identity redaction
// ---------------------------------------------------------------------------

describe("apps/api postgres config identity", () => {
  it("parses the redacted secret reference, resource id, and tls mode", () => {
    const config = postgresConfig();
    expect(config.postgresSecretRef).toBe("secret-manager://kpi/pg-runtime");
    expect(config.postgresSecretVersion).toBe("2026-01-01");
    expect(config.postgresResourceId).toBe("pg://prod/kpi");
    expect(config.postgresTlsMode).toBe("verify-full");
  });

  it("leaves postgres identity fields null in the default sqlite path", () => {
    const config = resolveApiRuntimeConfig({}, {});
    expect(config.postgresSecretRef).toBeNull();
    expect(config.postgresSecretVersion).toBeNull();
    expect(config.postgresResourceId).toBeNull();
    expect(config.postgresTlsMode).toBeNull();
  });

  it("rejects an unsupported tls mode", () => {
    expect(() =>
      resolveApiRuntimeConfig({}, { KPI_API_POSTGRES_TLS_MODE: "plaintext" }),
    ).toThrow(/Invalid API postgres TLS mode/i);
  });

  it("returns null identity when persistence mode is not postgres", () => {
    expect(resolvePostgresConfigIdentity(resolveApiRuntimeConfig({}, {}))).toBeNull();
  });

  it("never exposes the raw connection url in the config identity", () => {
    const identity = resolvePostgresConfigIdentity(postgresConfig());
    expect(identity).not.toBeNull();
    expect(JSON.stringify(identity)).not.toContain("hunter2");
    expect(identity.endpoint.fingerprint).toBe(fingerprint(RAW_URL));
    expect(identity.secret.secretRef).toBe("secret-manager://kpi/pg-runtime");
  });
});

// ---------------------------------------------------------------------------
// Redaction primitives (mirror the control-plane contract)
// ---------------------------------------------------------------------------

describe("redaction primitives", () => {
  it("redactSecret discards the raw secret", () => {
    const redacted = redactSecret({ secretRef: "ref", version: "v1", rawSecret: "top-secret" });
    expect(redacted.fingerprint).toBe(fingerprint("top-secret"));
    expect(JSON.stringify(redacted)).not.toContain("top-secret");
  });

  it("redactEndpoint discards the raw target", () => {
    const endpoint = redactEndpoint({ resourceId: "pg://prod", rawConnectionTarget: RAW_URL });
    expect(JSON.stringify(endpoint)).not.toContain("hunter2");
    expect(endpoint.fingerprint).toBe(fingerprint(RAW_URL));
  });

  it("classifies tls modes", () => {
    expect(isSecureTlsMode("verify-full")).toBe(true);
    expect(isSecureTlsMode("require")).toBe(true);
    expect(isSecureTlsMode("disable")).toBe(false);
    expect(isSecureTlsMode("prefer")).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Readiness evaluation (fail-closed)
// ---------------------------------------------------------------------------

describe("evaluatePostgresReadiness", () => {
  const scope = {
    planId: "plan-a",
    targetEnvironmentId: "env-prod",
    correlationId: "corr-1",
    collectedAt: "2026-01-01T00:00:00.000Z",
  };

  it("is ready only when every provisioning check passes", () => {
    const readiness = evaluatePostgresReadiness({
      config: postgresConfig(),
      ...scope,
      connectivity: "verified",
      leastPrivilege: "verified",
    });
    expect(readiness.status).toBe("ready");
    expect(readiness.evidence.status).toBe("ready");
    expect(() => assertPostgresReady(readiness)).not.toThrow();
  });

  it("blocks when connectivity/least-privilege are not verified (default fail-closed)", () => {
    const readiness = evaluatePostgresReadiness({ config: postgresConfig(), ...scope });
    expect(readiness.status).toBe("blocked");
    expect(readiness.checks.connectivity.ok).toBe(false);
    expect(readiness.checks.leastPrivilege.ok).toBe(false);
    expect(() => assertPostgresReady(readiness)).toThrow(/fail-closed/i);
  });

  it("blocks when tls is not encrypted-in-transit", () => {
    const readiness = evaluatePostgresReadiness({
      config: postgresConfig({ KPI_API_POSTGRES_TLS_MODE: "prefer" }),
      ...scope,
      connectivity: "verified",
      leastPrivilege: "verified",
    });
    expect(readiness.status).toBe("blocked");
    expect(readiness.checks.tls.ok).toBe(false);
  });

  it("blocks when the managed secret reference is missing", () => {
    const readiness = evaluatePostgresReadiness({
      config: postgresConfig({ KPI_API_POSTGRES_SECRET_REF: "" }),
      ...scope,
      connectivity: "verified",
      leastPrivilege: "verified",
    });
    expect(readiness.status).toBe("blocked");
    expect(readiness.checks.secretReference.ok).toBe(false);
  });

  it("emits redacted evidence with a correlation id and no raw secret/url", () => {
    const readiness = evaluatePostgresReadiness({
      config: postgresConfig(),
      ...scope,
      connectivity: "verified",
      leastPrivilege: "verified",
    });
    const serialized = JSON.stringify(readiness.evidence);
    expect(serialized).not.toContain("hunter2");
    expect(readiness.evidence.correlationId).toBe("corr-1");
    expect(readiness.evidence.kind).toBe("provisioning");
    expect(readiness.evidence.planId).toBe("plan-a");
    expect(readiness.evidence.payload.details.endpointFingerprint).toBe(fingerprint(RAW_URL));
  });
});

// ---------------------------------------------------------------------------
// Startup fail-closed integration
// ---------------------------------------------------------------------------

describe("startApiServer postgres readiness gate", () => {
  it("refuses to start in postgres mode when readiness is required but unverified", async () => {
    await expect(
      startApiServer({
        persistenceMode: "postgres",
        postgresUrl: RAW_URL,
        postgresSecretRef: "secret-manager://kpi/pg-runtime",
        postgresTlsMode: "verify-full",
        requirePostgresReadiness: true,
        disableSignalHandlers: true,
        buildApp() {
          return express();
        },
      }),
    ).rejects.toThrow(/fail-closed/i);
  });

  it("starts and exposes redacted provisioning evidence when the probe verifies readiness", async () => {
    const runtime = await startApiServer({
      persistenceMode: "postgres",
      postgresUrl: RAW_URL,
      postgresSecretRef: "secret-manager://kpi/pg-runtime",
      postgresSecretVersion: "2026-01-01",
      postgresResourceId: "pg://prod/kpi",
      postgresTlsMode: "verify-full",
      requirePostgresReadiness: true,
      cutoverPlanId: "plan-a",
      targetEnvironmentId: "env-prod",
      postgresProvisioningProbe: {
        correlationId: "corr-42",
        connectivity: "verified",
        leastPrivilege: "verified",
        collectedAt: "2026-01-01T00:00:00.000Z",
      },
      disableSignalHandlers: true,
      buildApp() {
        return express();
      },
    });

    try {
      expect(runtime.provisioningEvidence.status).toBe("ready");
      expect(runtime.provisioningEvidence.correlationId).toBe("corr-42");
      expect(JSON.stringify(runtime.provisioningEvidence)).not.toContain("hunter2");
    } finally {
      await runtime.close();
    }
  });

  it("does not gate the default sqlite path", async () => {
    const runtime = await startApiServer({
      disableSignalHandlers: true,
      buildApp() {
        return express();
      },
    });

    try {
      expect(runtime.provisioningEvidence).toBeNull();
      expect(runtime.config.persistenceMode).toBe("sqlite-dual-write");
    } finally {
      await runtime.close();
    }
  });
});
