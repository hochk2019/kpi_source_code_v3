import { describe, expect, it, vi } from "vitest";
import request from "supertest";

import { MANAGER_ROLE, getPermissionTemplate } from "../../packages/domain/src/accountRoles.js";
import { buildV4App } from "../../server-v4/src/index.ts";
import { declarationsModule } from "../../server-v4/src/modules/declarations/declarations.module.ts";
import { computeRawRowsHash } from "../../server-v4/src/modules/declarations/declarationsImportPreviewPayload.ts";

const PREVIEW_ROUTE = "/api/v4/declarations/imports/ecus-preview";
const COMMIT_ROUTE = "/api/v4/declarations/imports/ecus-commit";
const TEST_CSRF_TOKEN = "test-csrf-token";

function makeRawRows(count) {
  return Array.from({ length: count }, (_, i) => ({
    so_tk: `1051234${String(i).padStart(4, "0")}`,
    nhanh: "1",
    mst: "0101234567",
    date: "2026-02-14",
    loai_hinh: "A11",
    num_items: 1,
  }));
}

function createApp({ rawRows }) {
  const fetch = vi.fn(async (range) => ({ rawRows, fetched: rawRows.length, limited: false, range }));
  const store = {
    readEcusSyncConfig: vi.fn(async () => null),
    commitImportedDeclarations: vi.fn(async () => {}),
  };
  const app = buildV4App({
    modules: [declarationsModule],
    persistence: {
      mode: "postgres",
      sourceKind: "relational-store",
      declarationsReader: {
        getSourceKind: () => "relational-store",
        getHotPathKeys: () => [],
        getLegacyDbFile: () => null,
        readDeclarationRows: vi.fn(async () => []),
      },
      declarationsStore: store,
      declarationsImportJobStore: {
        async writeJob() {},
        async readJob() { return null; },
        async listJobs() { return []; },
        async deleteJob() {},
      },
      authStore: createAuthStore([createAccount("manager", { syncManage: true })]),
      dispose: async () => {},
    },
    declarations: { ecusImportRunner: { fetch } },
  });
  return { app, fetch };
}

describe("POST /imports/ecus-preview contract (E4)", () => {
  it("rowsLimit trims rows only; summary, previewHash and legacy fields stay intact", async () => {
    const rawRows = makeRawRows(5);
    const { app } = createApp({ rawRows });

    const res = await request(app)
      .post(PREVIEW_ROUTE)
      .set(sessionHeaders("session-manager"))
      .send({ from: "2026-02-14", to: "2026-02-21", rowsLimit: 2 });

    expect(res.status).toBe(200);
    const { preview } = res.body;
    expect(preview.source).toBe("ecus");
    expect(preview.rows).toHaveLength(2);
    expect(preview.rowsTruncated).toBe(true);
    expect(preview.summary).toMatchObject({ received: 5, toInsert: 5 });
    expect(preview.previewHash).toBe(computeRawRowsHash(rawRows));
    expect(preview).toMatchObject({
      limited: false,
      fetched: 5,
      range: { from: "2026-02-14", to: "2026-02-21" },
      issues: [],
      issuesTruncated: false,
    });
    expect(preview.rows[0].action).toBe("insert");
  });

  it("previewHash equals the hash the commit verifies (no preview_stale)", async () => {
    const rawRows = makeRawRows(3);
    const { app } = createApp({ rawRows });
    const preview = await request(app)
      .post(PREVIEW_ROUTE)
      .set(sessionHeaders("session-manager"))
      .send({ rawRows });

    const commit = await request(app)
      .post(COMMIT_ROUTE)
      .set(sessionHeaders("session-manager"))
      .send({ rawRows, previewHash: preview.body.preview.previewHash });

    expect(commit.status).toBe(200);
    expect(commit.body.result).toMatchObject({ imported: 3 });
  });

  it("forwards requestTimeout and limit to the runner", async () => {
    const { app, fetch } = createApp({ rawRows: makeRawRows(1) });

    const res = await request(app)
      .post(PREVIEW_ROUTE)
      .set(sessionHeaders("session-manager"))
      .send({ from: "2026-02-14", to: "2026-02-21", requestTimeout: 120, limit: 50 });

    expect(res.status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1]).toMatchObject({ requestTimeout: 120, limit: 50 });
  });

  it("rejects out-of-range requestTimeout / rowsLimit with 400 before calling the runner", async () => {
    const { app, fetch } = createApp({ rawRows: [] });

    for (const body of [{ requestTimeout: 5 }, { requestTimeout: 601 }, { rowsLimit: 0 }, { rowsLimit: 5001 }]) {
      const res = await request(app).post(PREVIEW_ROUTE).set(sessionHeaders("session-manager")).send(body);
      expect(res.status).toBe(400);
      expect(res.body.error).toMatchObject({ code: "VALIDATION_FAILED" });
    }
    expect(fetch).not.toHaveBeenCalled();
  });
});

function createAccount(username, permissionOverrides) {
  return {
    username,
    passwordHash: "unused-for-route-tests",
    role: MANAGER_ROLE,
    name: username,
    permissions: { ...getPermissionTemplate(MANAGER_ROLE), ...permissionOverrides },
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
    async listAccounts() { return JSON.parse(JSON.stringify(accounts)); },
    async saveAccounts() {},
    async readSession(token) { return sessions.get(token) ?? null; },
    async createSession() { throw new Error("not used"); },
    async deleteSession(token) { sessions.delete(token); },
    async deleteSessionsForUser() {},
  };
}

function sessionHeaders(sessionToken) {
  return {
    Cookie: `kpi_session=${sessionToken}; kpi_csrf=${TEST_CSRF_TOKEN}`,
    "X-CSRF-Token": TEST_CSRF_TOKEN,
  };
}
