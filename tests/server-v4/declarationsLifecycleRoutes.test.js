import { describe, expect, it } from "vitest";
import request from "supertest";

import { DEFAULT_ROLE, getPermissionTemplate } from "../../packages/domain/src/accountRoles.js";
import { buildV4App } from "../../server-v4/src/index.ts";
import { declarationsModule } from "../../server-v4/src/modules/declarations/declarations.module.ts";

const BASE = "/api/v4/declarations/imports";
const TEST_CSRF_TOKEN = "test-csrf-token";

const ROWS = [
  { so_tk: "10512345678", nhanh: "1", mst: "0100000001", reviewed: false },
  { so_tk: "10512345679", nhanh: "1", mst: "0100000002", reviewed: true },
];
const K1 = "10512345678_1";
const K2 = "10512345679_1";

describe("server-v4 POST /imports/delete and /imports/restore", () => {
  it("soft delete returns 200 with importEdit", async () => {
    const { app } = createApp();
    const res = await request(app).post(`${BASE}/delete`).set(headers("editor")).send({ keys: [K1], mode: "soft" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ok: true,
      result: { done: 1, notFound: 0, already: 0, reviewLocked: 0, outcomes: [{ key: K1, outcome: "done" }] },
    });
  });

  it("hard delete is 403 with importEdit and 200 with accountManage", async () => {
    const { app } = createApp();
    const denied = await request(app).post(`${BASE}/delete`).set(headers("editor")).send({ keys: [K1], mode: "hard" });
    expect(denied.status).toBe(403);
    expect(denied.body.error).toEqual({ code: "forbidden", message: "Chỉ quản trị viên được xoá vĩnh viễn tờ khai." });

    const ok = await request(app).post(`${BASE}/delete`).set(headers("admin")).send({ keys: [K1], mode: "hard" });
    expect(ok.status).toBe(200);
    expect(ok.body.result.done).toBe(1);
  });

  it("P3: hard delete với importEdit + dataOverride được phép (không cần accountManage)", async () => {
    const { app } = createApp();
    const res = await request(app).post(`${BASE}/delete`).set(headers("overrider")).send({ keys: [K1], mode: "hard" });
    expect(res.status).toBe(200);
    expect(res.body.result.done).toBe(1);
  });

  it("P3: tờ đã rà soát xoá mềm được với dataOverride, vẫn khoá với importEdit thường", async () => {
    const { app } = createApp();
    const res = await request(app).post(`${BASE}/delete`).set(headers("overrider")).send({ keys: [K2], mode: "soft" });
    expect(res.body.result.outcomes).toEqual([{ key: K2, outcome: "done" }]);
  });

  it("soft delete without edit permission is 403", async () => {
    const { app } = createApp();
    const res = await request(app).post(`${BASE}/delete`).set(headers("staff")).send({ keys: [K1], mode: "soft" });
    expect(res.status).toBe(403);
    expect(res.body.error.message).toBe("Bạn không có quyền xoá tờ khai.");
  });

  it("reviewed rows are review_locked for importEdit but deletable by accountManage", async () => {
    const { app } = createApp();
    const res = await request(app).post(`${BASE}/delete`).set(headers("editor")).send({ keys: [K1, K2], mode: "soft" });
    expect(res.status).toBe(200);
    expect(res.body.result).toMatchObject({ done: 1, reviewLocked: 1 });
    expect(res.body.result.outcomes).toEqual([
      { key: K1, outcome: "done" },
      { key: K2, outcome: "review_locked" },
    ]);

    const admin = await request(app).post(`${BASE}/delete`).set(headers("admin")).send({ keys: [K2], mode: "soft" });
    expect(admin.body.result.outcomes).toEqual([{ key: K2, outcome: "done" }]);
  });

  it("reports not_found for unknown keys", async () => {
    const { app } = createApp();
    const res = await request(app).post(`${BASE}/delete`).set(headers("editor")).send({ keys: ["99999999_9"], mode: "soft" });
    expect(res.status).toBe(200);
    expect(res.body.result).toMatchObject({ done: 0, notFound: 1 });
  });

  it("soft delete then restore removes the row from deleted-declarations", async () => {
    const { app } = createApp();
    await request(app).post(`${BASE}/delete`).set(headers("editor")).send({ keys: [K1], mode: "soft" });
    const before = await request(app).get(`${BASE}/deleted-declarations`).set(headers("editor"));
    expect(before.body.rows.map((row) => row.key)).toEqual([K1]);

    const restored = await request(app).post(`${BASE}/restore`).set(headers("editor")).send({ keys: [K1] });
    expect(restored.status).toBe(200);
    expect(restored.body.result.outcomes).toEqual([{ key: K1, outcome: "done" }]);

    const after = await request(app).get(`${BASE}/deleted-declarations`).set(headers("editor"));
    expect(after.body.rows).toEqual([]);

    const again = await request(app).post(`${BASE}/restore`).set(headers("editor")).send({ keys: [K1] });
    expect(again.body.result.already).toBe(1);
  });

  it("restore without edit permission is 403", async () => {
    const { app } = createApp();
    const res = await request(app).post(`${BASE}/restore`).set(headers("staff")).send({ keys: [K1] });
    expect(res.status).toBe(403);
    expect(res.body.error.message).toBe("Bạn không có quyền khôi phục tờ khai.");
  });

  it("returns 400 for empty keys or invalid mode, 401 without session", async () => {
    const { app } = createApp();
    const empty = await request(app).post(`${BASE}/delete`).set(headers("editor")).send({ keys: [], mode: "soft" });
    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe("invalid_request");
    const badMode = await request(app).post(`${BASE}/delete`).set(headers("editor")).send({ keys: [K1], mode: "x" });
    expect(badMode.status).toBe(400);
    const restoreEmpty = await request(app).post(`${BASE}/restore`).set(headers("editor")).send({ keys: [] });
    expect(restoreEmpty.status).toBe(400);

    const anon = await request(app)
      .post(`${BASE}/delete`)
      .set({ Cookie: `kpi_csrf=${TEST_CSRF_TOKEN}`, "X-CSRF-Token": TEST_CSRF_TOKEN })
      .send({ keys: [K1], mode: "soft" });
    expect(anon.status).toBe(401);
  });

  it("returns 503 lifecycle_unavailable with the noop store", async () => {
    const { app } = createApp({ noop: true });
    const del = await request(app).post(`${BASE}/delete`).set(headers("editor")).send({ keys: [K1], mode: "soft" });
    expect(del.status).toBe(503);
    expect(del.body.error.code).toBe("lifecycle_unavailable");
    const res = await request(app).post(`${BASE}/restore`).set(headers("editor")).send({ keys: [K1] });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("lifecycle_unavailable");
  });
});

describe("server-v4 POST /imports/duplicates/resolve and GET /imports/duplicates/marks", () => {
  const K3 = "10512345680_1";

  it("resolves a delete group and a review group in one request, then marks returns the review mark", async () => {
    const { app, fake } = createApp();
    const res = await request(app)
      .post(`${BASE}/duplicates/resolve`)
      .set(headers("editor"))
      .send({
        groups: [
          { resolution: "delete", prefix: "10512345678", keeperKey: K1, removeKeys: [K3], keeperPatch: { mst: "x" } },
          { resolution: "review", prefix: "10512345679", keys: ["10512345681_1"], note: "Chờ xác minh" },
        ],
      });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ok: true,
      result: { deleteGroups: 1, reviewGroups: 1, removed: 1, marked: 1, skippedReviewLocked: 0 },
    });
    expect(fake.deleted.has(K3)).toBe(true);

    const marks = await request(app).get(`${BASE}/duplicates/marks`).set(headers("staff"));
    expect(marks.status).toBe(200);
    expect(marks.body.ok).toBe(true);
    expect(marks.body.marks["10512345681_1"]).toMatchObject({ note: "Chờ xác minh", actor: "editor" });
  });

  it("returns 409 review_locked for importEdit when a group has a reviewed row, but accountManage passes", async () => {
    const { app, fake } = createApp();
    const body = { groups: [{ resolution: "delete", prefix: "p", keeperKey: K1, removeKeys: [K2] }] };
    const locked = await request(app).post(`${BASE}/duplicates/resolve`).set(headers("editor")).send(body);
    expect(locked.status).toBe(409);
    expect(locked.body.error.code).toBe("review_locked");
    expect(fake.deleted.size).toBe(0);

    const ok = await request(app).post(`${BASE}/duplicates/resolve`).set(headers("admin")).send(body);
    expect(ok.status).toBe(200);
    expect(ok.body.result.removed).toBe(1);
  });

  it("returns 400 for empty removeKeys, 403 without edit permission, 401 without session", async () => {
    const { app } = createApp();
    const bad = await request(app)
      .post(`${BASE}/duplicates/resolve`)
      .set(headers("editor"))
      .send({ groups: [{ resolution: "delete", prefix: "p", keeperKey: K1, removeKeys: [] }] });
    expect(bad.status).toBe(400);
    const good = { groups: [{ resolution: "review", prefix: "p", keys: [K1] }] };
    const denied = await request(app).post(`${BASE}/duplicates/resolve`).set(headers("staff")).send(good);
    expect(denied.status).toBe(403);
    const anon = await request(app)
      .post(`${BASE}/duplicates/resolve`)
      .set({ "X-CSRF-Token": TEST_CSRF_TOKEN, Cookie: `kpi_csrf=${TEST_CSRF_TOKEN}` })
      .send(good);
    expect(anon.status).toBe(401);
    const anonMarks = await request(app).get(`${BASE}/duplicates/marks`);
    expect(anonMarks.status).toBe(401);
  });

  it("returns 503 lifecycle_unavailable with the noop store", async () => {
    const { app } = createApp({ noop: true });
    const res = await request(app).get(`${BASE}/duplicates/marks`).set(headers("editor"));
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("lifecycle_unavailable");
  });
});

function createFakeLifecycle() {
  const deleted = new Set();
  const known = new Set([K1, K2]);
  const marks = {};
  const outcomeFor = (key, fn) => (known.has(key) ? fn() : "not_found");
  return {
    deleted,
    store: {
      async softDelete(targets) {
        return targets.map((t) => ({
          key: t.key,
          outcome: outcomeFor(t.key, () => (deleted.has(t.key) ? "already" : (deleted.add(t.key), "done"))),
        }));
      },
      async restore(keys) {
        return keys.map((key) => ({
          key,
          outcome: outcomeFor(key, () => (deleted.delete(key) ? "done" : "already")),
        }));
      },
      async hardDelete(keys) {
        return keys.map((key) => ({ key, outcome: outcomeFor(key, () => (known.delete(key), "done")) }));
      },
      async resolveDuplicates(groups, actor) {
        const result = { deleteGroups: 0, reviewGroups: 0, removed: 0, marked: 0, skippedReviewLocked: 0 };
        for (const group of groups) {
          if (group.resolution === "delete") {
            result.deleteGroups += 1;
            for (const key of group.removeKeys) deleted.add(key);
            result.removed += group.removeKeys.length;
          } else {
            result.reviewGroups += 1;
            for (const key of group.keys) {
              marks[key] = { note: group.note ?? "", actor: actor.username, updatedAt: "2026-05-13T03:00:00.000Z" };
              result.marked += 1;
            }
          }
        }
        return result;
      },
      async readDuplicateReviewMarks() {
        return { ...marks };
      },
    },
  };
}

function createApp({ noop = false } = {}) {
  const fake = createFakeLifecycle();
  const persistence = {
    mode: "postgres",
    sourceKind: "relational-store",
    declarationsReader: {
      getSourceKind: () => "relational-store",
      getHotPathKeys: () => [],
      getLegacyDbFile: () => null,
      readDeclarationRows: async () => clone(ROWS),
    },
    declarationsStore: {
      readEcusSyncConfig: async () => null,
      listDeletedDeclarations: async () => [...fake.deleted].map((key) => ({ key })),
    },
    authStore: createAuthStore([
      createAccount("editor", { importEdit: true, accountManage: false }),
      createAccount("admin", { importEdit: true, accountManage: true }),
      createAccount("staff", { importEdit: false, accountManage: false }),
      createAccount("overrider", { importEdit: true, accountManage: false, dataOverride: true }),
    ]),
    dispose: async () => {},
  };
  if (!noop) persistence.declarationLifecycleStore = fake.store;
  return { app: buildV4App({ modules: [declarationsModule], persistence }), fake };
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
      { token: `session-${account.username}`, username: account.username, createdAt: Date.now(), expiresAt: Date.now() + 60_000 },
    ]),
  );
  return {
    async listAccounts() { return clone(accounts); },
    async saveAccounts() {},
    async readSession(token) { return clone(sessions.get(token) ?? null); },
    async createSession() { throw new Error("not used"); },
    async deleteSession(token) { sessions.delete(token); },
    async deleteSessionsForUser() {},
  };
}

function headers(user) {
  return {
    Cookie: `kpi_session=session-${user}; kpi_csrf=${TEST_CSRF_TOKEN}`,
    "X-CSRF-Token": TEST_CSRF_TOKEN,
  };
}

function clone(value) {
  return value === null ? null : JSON.parse(JSON.stringify(value));
}
