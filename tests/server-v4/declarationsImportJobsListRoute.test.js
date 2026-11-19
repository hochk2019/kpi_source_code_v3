import { describe, expect, it } from "vitest";
import request from "supertest";

import { DEFAULT_ROLE, getPermissionTemplate } from "../../packages/domain/src/accountRoles.js";
import { buildV4App } from "../../server-v4/src/index.ts";
import { declarationsModule } from "../../server-v4/src/modules/declarations/declarations.module.ts";

const JOBS_ROUTE = "/api/v4/declarations/imports/jobs";
const TEST_CSRF_TOKEN = "test-csrf-token";

function minutesAgo(minutes) {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

function makeJob(overrides = {}) {
  const createdAt = overrides.createdAt ?? minutesAgo(5);
  return {
    id: "j",
    source: "ecus",
    fileName: null,
    rowCount: null,
    status: "completed",
    actor: "admin",
    reason: "manual",
    from: "",
    to: "",
    includeTaxCodes: [],
    excludeTaxCodes: [],
    createdAt,
    updatedAt: createdAt,
    startedAt: createdAt,
    finishedAt: createdAt,
    result: null,
    error: null,
    ownerUsername: "admin",
    commitPayload: null,
    ...overrides,
  };
}

const SEED_JOBS = [
  makeJob({ id: "a", source: "ecus", createdAt: minutesAgo(5) }),
  makeJob({ id: "b", source: "file", ownerUsername: "uploader", actor: "uploader", fileName: "b.xlsx", rowCount: 3, createdAt: minutesAgo(4) }),
  makeJob({ id: "c", source: "file", ownerUsername: "other", actor: "other", fileName: "c.xlsx", createdAt: minutesAgo(3), status: "failed" }),
];

describe("server-v4 GET /imports/jobs", () => {
  it("returns scope 'all' for syncManage accounts", async () => {
    const app = createApp(SEED_JOBS);
    const res = await request(app).get(JOBS_ROUTE).set(sessionHeaders("session-syncer"));

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, scope: "all", total: 3 });
    expect(res.body.jobs.map((job) => job.id)).toEqual(["c", "b", "a"]);
    expect(res.body.jobs[0]).not.toHaveProperty("ownerUsername");
  });

  it("returns scope 'own' with only own file jobs for importUpload-only accounts", async () => {
    const app = createApp(SEED_JOBS);
    const res = await request(app).get(JOBS_ROUTE).set(sessionHeaders("session-uploader"));

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, scope: "own", total: 1 });
    expect(res.body.jobs.map((job) => job.id)).toEqual(["b"]);
  });

  it("applies source, status and limit filters", async () => {
    const app = createApp(SEED_JOBS);
    const headers = sessionHeaders("session-syncer");

    const bySource = await request(app).get(`${JOBS_ROUTE}?source=ecus`).set(headers);
    expect(bySource.body.jobs.map((job) => job.id)).toEqual(["a"]);

    const byStatus = await request(app).get(`${JOBS_ROUTE}?status=failed`).set(headers);
    expect(byStatus.body.jobs.map((job) => job.id)).toEqual(["c"]);

    const limited = await request(app).get(`${JOBS_ROUTE}?limit=1`).set(headers);
    expect(limited.body.total).toBe(3);
    expect(limited.body.jobs).toHaveLength(1);
  });

  it("returns 403 in Vietnamese without importUpload or syncManage", async () => {
    const app = createApp(SEED_JOBS);
    const res = await request(app).get(JOBS_ROUTE).set(sessionHeaders("session-staff"));

    expect(res.status).toBe(403);
    expect(res.body).toEqual({
      ok: false,
      error: { code: "forbidden", message: "Bạn không có quyền xem lịch sử nhập liệu." },
    });
  });

  it("returns 401 without a session", async () => {
    const app = createApp(SEED_JOBS);
    const res = await request(app).get(JOBS_ROUTE);

    expect(res.status).toBe(401);
    expect(res.body.error).toMatchObject({ code: "auth_required" });
  });

  it.each(["limit=0", "limit=101", "source=x", "status=queued"])("returns 400 for %s", async (query) => {
    const app = createApp(SEED_JOBS);
    const res = await request(app).get(`${JOBS_ROUTE}?${query}`).set(sessionHeaders("session-syncer"));

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      ok: false,
      error: { code: "invalid_request", message: "Tham số lọc lịch sử không hợp lệ." },
    });
  });

  it("reports source 'ecus' for jobs stored without a source", async () => {
    const legacy = makeJob({ id: "legacy" });
    delete legacy.source;
    const app = createApp([legacy]);
    const res = await request(app).get(JOBS_ROUTE).set(sessionHeaders("session-syncer"));

    expect(res.status).toBe(200);
    expect(res.body.jobs[0]).toMatchObject({ id: "legacy", source: "ecus" });
  });
});

function createApp(seedJobs) {
  return buildV4App({
    modules: [declarationsModule],
    persistence: {
      mode: "postgres",
      sourceKind: "relational-store",
      declarationsReader: {
        getSourceKind: () => "relational-store",
        getHotPathKeys: () => [],
        getLegacyDbFile: () => null,
        readDeclarationRows: async () => [],
      },
      declarationsStore: {
        readEcusSyncConfig: async () => null,
      },
      declarationsImportJobStore: createInMemoryJobStore(seedJobs),
      authStore: createAuthStore([
        createAccount("uploader", { importUpload: true, syncManage: false }),
        createAccount("syncer", { importUpload: false, syncManage: true }),
        createAccount("staff", { importUpload: false, syncManage: false }),
      ]),
      dispose: async () => {},
    },
  });
}

function createAccount(username, permissionOverrides) {
  return {
    username,
    passwordHash: "unused-for-route-tests",
    role: DEFAULT_ROLE,
    name: username,
    permissions: { ...getPermissionTemplate(DEFAULT_ROLE), ...permissionOverrides },
    memberId: null,
    memberName: null,
    teamId: null,
    teamName: null,
    updatedAt: "2026-03-14T00:00:00.000Z",
  };
}

function createAuthStore(accounts) {
  const sessions = new Map(
    accounts.map((account) => [
      `session-${account.username}`,
      {
        token: `session-${account.username}`,
        username: account.username,
        createdAt: Date.now(),
        expiresAt: Date.now() + 60_000,
      },
    ]),
  );

  return {
    async listAccounts() {
      return clone(accounts);
    },
    async saveAccounts() {},
    async readSession(token) {
      return clone(sessions.get(token) ?? null);
    },
    async createSession() {
      throw new Error("not used");
    },
    async deleteSession(token) {
      sessions.delete(token);
    },
    async deleteSessionsForUser() {},
  };
}

function createInMemoryJobStore(seedJobs) {
  const jobs = new Map(seedJobs.map((job) => [job.id, clone(job)]));
  return {
    async writeJob(job) { jobs.set(job.id, clone(job)); },
    async readJob(id) { return jobs.get(id) ?? null; },
    async listJobs(limit = 50) { return [...jobs.values()].slice(0, limit); },
    async deleteJob(id) { jobs.delete(id); },
  };
}

function sessionHeaders(sessionToken) {
  return {
    Cookie: `kpi_session=${sessionToken}; kpi_csrf=${TEST_CSRF_TOKEN}`,
    "X-CSRF-Token": TEST_CSRF_TOKEN,
  };
}

function clone(value) {
  return value === null ? null : JSON.parse(JSON.stringify(value));
}
