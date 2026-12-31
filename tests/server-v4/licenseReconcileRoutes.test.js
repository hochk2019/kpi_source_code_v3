import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

import { DEFAULT_ROLE, getPermissionTemplate } from "../../packages/domain/src/accountRoles.js";
import { buildV4App } from "../../server-v4/src/index.ts";
import { PUBLIC_VIEWER_ENV } from "../../server-v4/src/modules/auth/publicViewer.ts";
import { declarationsModule } from "../../server-v4/src/modules/declarations/declarations.module.ts";

// kpi-reconcile-and-rules B2 (design 4.4): POST /api/v4/declarations/reconcile/preview và /reconcile —
// cần phiên đăng nhập có quyền sửa tờ khai; khách và người chưa đăng nhập 401; backfill chỉ quản trị viên;
// chế độ SQLite (không có store đối chiếu) 501.
const PREVIEW = "/api/v4/declarations/reconcile/preview";
const APPLY = "/api/v4/declarations/reconcile";
const TEST_CSRF_TOKEN = "test-csrf-token";

// Bộ quy tắc thử loại trừ mã ZZT1; dấu là "rule-test@2026-12-01T03:00:00.000Z".
const RULE_SET = {
  id: "rule-test",
  name: "Bộ quy tắc thử",
  updatedAt: "2026-12-01T03:00:00.000Z",
  applyFrom: "",
  license: { defaultPoints: 1, codePoints: [], exclude: { codes: ["ZZT1"], agencies: [] } },
};
const STAMP = "rule-test@2026-12-01T03:00:00.000Z";

const candidate = (overrides = {}) => ({
  id: "d-1",
  key: "999000000011_",
  declaration_no: "999000000011",
  declared_at: "2026-11-05",
  tax_code: "0999000021",
  agency_text: "",
  reviewed: false,
  license_count: 2,
  source_codes: ["ZZT1", "ZZT2"],
  excluded_codes: [],
  rule_stamp: "",
  ...overrides,
});
// d-1 sẽ đổi (2 -> 1 giấy phép); d-2 đã đúng và đã mang dấu hiện tại.
const CANDIDATES = [
  candidate(),
  candidate({ id: "d-2", key: "999000000012_", declaration_no: "999000000012", excluded_codes: ["ZZT1"], license_count: 1, rule_stamp: STAMP }),
];

afterEach(() => {
  delete process.env[PUBLIC_VIEWER_ENV];
});

describe("server-v4 POST /declarations/reconcile/preview", () => {
  it("hợp lệ: 200 với summary, sample, willChange; phạm vi khoảng ngày đi tới store", async () => {
    const { app, store } = createApp();
    const res = await request(app).post(PREVIEW).set(headers("editor")).send({ from: "2026-11-01", to: "2026-11-30" });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ok: true,
      previewToken: expect.stringMatching(/^[0-9a-f]{64}$/),
      summary: {
        checked: 2,
        changed: 1,
        stamped: 0,
        skippedNoSource: 0,
        skippedReviewed: 0,
        skippedManual: 0,
        skippedBeforeApplyFrom: 0,
        alreadyCurrent: 1,
        ruleStamp: STAMP,
        ruleSetName: "Bộ quy tắc thử",
        licenseImpact: {
          before: 2, after: 2, delta: 0, pending: 0,
          byStaff: [{ name: "Chưa gán", before: 2, after: 2, delta: 0 }],
          byTeam: [{ name: "Chưa gán", before: 2, after: 2, delta: 0 }],
        },
        failed: null,
      },
      sample: [
        {
          id: "d-1",
          key: "999000000011_",
          declaration_no: "999000000011",
          declarationNo: "999000000011",
          declared_at: "2026-11-05",
          staff: "Chưa gán", team: "Chưa gán", taxCode: "0999000021",
          beforePoints: 1, afterPoints: 1, sourceCodes: ["ZZT1", "ZZT2"], includedCodes: ["ZZT2"], pendingCodes: [],
          beforeExcluded: [],
          afterExcluded: ["ZZT1"],
          beforeCount: 2,
          afterCount: 1,
          stampOnly: false,
          overrodeManual: false,
          // B3 (spec kpi-date-effective-scoring): mỗi thay đổi mang dấu của snapshot đã đối chiếu nó.
          ruleStamp: STAMP,
        },
      ],
      willChange: 1,
    });
    expect(store.readCandidates.mock.calls[0][0]).toEqual({ kind: "range", from: "2026-11-01", to: "2026-11-30" });
    expect(store.applyChanges).not.toHaveBeenCalled();
  });

  it("xem trước theo quyền ghi tờ đã rà soát, từ chối dùng lại xác nhận cho phạm vi khác", async () => {
    const { app, store } = createApp();
    const body = { mode: "backfill" };
    expect((await request(app).post(PREVIEW).set(headers("editor")).send(body)).status).toBe(403);
    const preview = await request(app).post(PREVIEW).set(headers("admin")).send(body);
    expect(preview.status).toBe(200);
    const confirm = { ...body, expectedWillChange: preview.body.willChange, previewToken: preview.body.previewToken };
    const stale = await request(app).post(APPLY).set(headers("admin")).send({ ...confirm, mode: "period" });
    expect(stale.status).toBe(409);
    expect(store.applyChanges).not.toHaveBeenCalled();
    expect((await request(app).post(APPLY).set(headers("admin")).send(confirm)).status).toBe(200);
  });

  it("body rỗng: mọi tờ khai (from/to null); chuỗi ngày rỗng cũng coi như bỏ trống", async () => {
    const { app, store } = createApp();
    expect((await request(app).post(PREVIEW).set(headers("editor")).send({})).status).toBe(200);
    expect((await request(app).post(PREVIEW).set(headers("editor")).send({ from: "", to: null })).status).toBe(200);

    expect(store.readCandidates.mock.calls[0][0]).toEqual({ kind: "range", from: null, to: null });
    expect(store.readCandidates.mock.calls[1][0]).toEqual({ kind: "range", from: null, to: null });
  });

  it("danh sách khóa: phạm vi keys", async () => {
    const { app, store } = createApp();
    const res = await request(app).post(PREVIEW).set(headers("editor")).send({ keys: ["999000000011_", "999000000012_"] });

    expect(res.status).toBe(200);
    expect(store.readCandidates.mock.calls[0][0]).toEqual({ kind: "keys", keys: ["999000000011_", "999000000012_"] });
  });

  it("chưa đăng nhập: 401 auth_required, không đụng store", async () => {
    const { app, store } = createApp();
    const res = await request(app)
      .post(PREVIEW)
      .set({ Cookie: `kpi_csrf=${TEST_CSRF_TOKEN}`, "X-CSRF-Token": TEST_CSRF_TOKEN })
      .send({});

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ ok: false, error: { code: "auth_required", message: "Bạn cần đăng nhập để đối chiếu giấy phép." } });
    expect(store.readCandidates).not.toHaveBeenCalled();
  });

  it("khách (public viewer bật, không có phiên): vẫn 401 như chưa đăng nhập", async () => {
    process.env[PUBLIC_VIEWER_ENV] = "true";
    const { app, store } = createApp();
    const res = await request(app)
      .post(PREVIEW)
      .set({ Cookie: `kpi_csrf=${TEST_CSRF_TOKEN}`, "X-CSRF-Token": TEST_CSRF_TOKEN })
      .send({});

    expect(res.status).toBe(401);
    expect(res.body.error).toEqual({ code: "auth_required", message: "Bạn cần đăng nhập để đối chiếu giấy phép." });
    expect(store.readCandidates).not.toHaveBeenCalled();
  });

  it("người dùng không có quyền importEdit: 403 forbidden", async () => {
    const { app, store } = createApp();
    const res = await request(app).post(PREVIEW).set(headers("staff")).send({});

    expect(res.status).toBe(403);
    expect(res.body.error).toEqual({ code: "forbidden", message: "Bạn không có quyền đối chiếu giấy phép." });
    expect(store.readCandidates).not.toHaveBeenCalled();
  });

  it("body sai: 400 invalid_request (tháng 13, ngày không có thật, from sau to, quá 5.000 khóa, vừa khóa vừa khoảng ngày)", async () => {
    const { app, store } = createApp();
    const bodies = [
      { from: "2026-13-01" },
      { to: "2026-02-30" },
      { from: "01/11/2026" },
      { from: "2026-11-30", to: "2026-11-01" },
      { keys: Array.from({ length: 5001 }, (_, index) => `99900${index}_`) },
      { keys: ["999000000011_"], from: "2026-11-01" },
      { keys: "999000000011_" },
      { includeManual: "yes" },
    ];
    for (const body of bodies) {
      const res = await request(app).post(PREVIEW).set(headers("editor")).send(body);
      expect(res.status, JSON.stringify(body).slice(0, 60)).toBe(400);
      expect(res.body.error).toEqual({ code: "invalid_request", message: "Khoảng ngày hoặc danh sách tờ khai không hợp lệ." });
    }
    expect(store.readCandidates).not.toHaveBeenCalled();
  });

  it("chế độ SQLite (không có store đối chiếu): 501 not_supported kèm câu tiếng Việt", async () => {
    const { app } = createApp({ withStore: false });
    const res = await request(app).post(PREVIEW).set(headers("editor")).send({});

    expect(res.status).toBe(501);
    expect(res.body).toEqual({
      ok: false,
      error: { code: "not_supported", message: "Đối chiếu trên máy chủ chỉ dùng được khi máy chủ chạy PostgreSQL." },
    });
  });

  it("chưa có bộ quy tắc: 409 no_rule_set", async () => {
    const { app } = createApp({ ruleCollection: null });
    const res = await request(app).post(PREVIEW).set(headers("editor")).send({});

    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({ code: "no_rule_set", message: "Chưa có bộ quy tắc KPI đang áp dụng. Hãy lưu một bộ quy tắc trước." });
  });

  it("includeManual: tờ sửa tay vào diện đổi", async () => {
    const { app } = createApp({ candidates: [candidate({ rule_stamp: "manual" })] });
    const without = await request(app).post(PREVIEW).set(headers("editor")).send({});
    expect(without.body.summary).toMatchObject({ changed: 0, skippedManual: 1 });

    const withManual = await request(app).post(PREVIEW).set(headers("editor")).send({ includeManual: true });
    expect(withManual.body.summary).toMatchObject({ changed: 1, skippedManual: 0 });
    expect(withManual.body.sample[0].overrodeManual).toBe(true);
  });
});

describe("server-v4 POST /declarations/reconcile", () => {
  it("hợp lệ: 200 với summary; store ghi với dấu của bộ quy tắc, mode period và tên người thực hiện", async () => {
    const { app, store } = createApp();
    const res = await request(app).post(APPLY).set(headers("editor")).send({ from: "2026-11-01", to: "2026-11-30", expectedWillChange: 1 });

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.summary).toMatchObject({ checked: 2, changed: 1, stamped: 0, alreadyCurrent: 1, ruleStamp: STAMP, failed: null });
    expect(res.body).not.toHaveProperty("sample");
    expect(store.applyChanges).toHaveBeenCalledTimes(1);
    expect(store.applyChanges.mock.calls[0][0]).toMatchObject({ ruleStamp: STAMP, mode: "period", actor: "editor" });
    expect(store.applyChanges.mock.calls[0][0].changes.map((change) => change.id)).toEqual(["d-1"]);
  });

  it("expectedWillChange lệch: 409 preview_stale, không ghi gì", async () => {
    const { app, store } = createApp();
    const res = await request(app).post(APPLY).set(headers("editor")).send({ expectedWillChange: 7 });

    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      code: "preview_stale",
      message: "Dữ liệu đã thay đổi kể từ lúc xem trước. Hãy xem trước lại rồi đối chiếu.",
    });
    expect(store.applyChanges).not.toHaveBeenCalled();
  });

  it("mode backfill: người chỉ có importEdit 403; quản trị viên 200 và store nhận mode backfill", async () => {
    const { app, store } = createApp();
    const denied = await request(app).post(APPLY).set(headers("editor")).send({ mode: "backfill", expectedWillChange: 1 });
    expect(denied.status).toBe(403);
    expect(denied.body.error).toEqual({ code: "forbidden", message: "Chỉ quản trị viên được đối chiếu toàn bộ dữ liệu." });
    expect(store.readCandidates).not.toHaveBeenCalled();

    const ok = await request(app).post(APPLY).set(headers("admin")).send({ mode: "backfill", expectedWillChange: 1 });
    expect(ok.status).toBe(200);
    expect(store.applyChanges.mock.calls[0][0]).toMatchObject({ mode: "backfill", actor: "admin" });
  });

  it("P5: mode backfill với importEdit + dataOverride được phép (không cần accountManage)", async () => {
    const { app, store } = createApp();
    const res = await request(app).post(APPLY).set(headers("overrider")).send({ mode: "backfill", expectedWillChange: 1 });
    expect(res.status).toBe(200);
    expect(store.applyChanges.mock.calls[0][0]).toMatchObject({ mode: "backfill", actor: "overrider" });
  });

  it("danh sách khóa: mode keys", async () => {
    const { app, store } = createApp();
    const res = await request(app).post(APPLY).set(headers("editor")).send({ keys: ["999000000011_"], expectedWillChange: 1 });

    expect(res.status).toBe(200);
    expect(store.readCandidates.mock.calls[0][0]).toEqual({ kind: "keys", keys: ["999000000011_"] });
    expect(store.applyChanges.mock.calls[0][0]).toMatchObject({ mode: "keys" });
  });

  it("thiếu hoặc sai expectedWillChange, mode lạ: 400 invalid_request", async () => {
    const { app, store } = createApp();
    for (const body of [{}, { expectedWillChange: -1 }, { expectedWillChange: 1.5 }, { expectedWillChange: 1, mode: "import" }]) {
      const res = await request(app).post(APPLY).set(headers("editor")).send(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(res.body.error.code).toBe("invalid_request");
    }
    expect(store.applyChanges).not.toHaveBeenCalled();
  });

  it("chưa đăng nhập 401, thiếu quyền 403, chế độ SQLite 501", async () => {
    const { app } = createApp();
    const anon = await request(app)
      .post(APPLY)
      .set({ Cookie: `kpi_csrf=${TEST_CSRF_TOKEN}`, "X-CSRF-Token": TEST_CSRF_TOKEN })
      .send({ expectedWillChange: 0 });
    expect(anon.status).toBe(401);
    expect(anon.body.error.code).toBe("auth_required");

    const denied = await request(app).post(APPLY).set(headers("staff")).send({ expectedWillChange: 0 });
    expect(denied.status).toBe(403);

    const sqlite = createApp({ withStore: false });
    const unsupported = await request(sqlite.app).post(APPLY).set(headers("editor")).send({ expectedWillChange: 0 });
    expect(unsupported.status).toBe(501);
    expect(unsupported.body.error.code).toBe("not_supported");
  });
});

function createApp({ withStore = true, candidates = CANDIDATES, ruleCollection = { version: 2, activeId: "rule-test", sets: [RULE_SET] } } = {}) {
  const store = {
    readCandidates: vi.fn(async (_scope, page) => clone(candidates).filter((row) => row.id > page.afterId).slice(0, page.limit)),
    applyChanges: vi.fn(async (input) => ({ changed: input.changes.length, stamped: input.stamps.length })),
    markManual: vi.fn(async (ids) => ids.length),
  };
  const persistence = {
    mode: "postgres",
    sourceKind: "relational-store",
    declarationsReader: {
      getSourceKind: () => "relational-store",
      getHotPathKeys: () => [],
      getLegacyDbFile: () => null,
      readDeclarationRows: async () => [],
    },
    declarationsStore: { readEcusSyncConfig: async () => null },
    kpiRulesReader: {
      getSourceKind: () => "relational-store",
      getHotPathKeys: () => [],
      getLegacyDbFile: () => null,
      readRuleCollection: async () => clone(ruleCollection),
    },
    authStore: createAuthStore([
      createAccount("editor", { importEdit: true, accountManage: false }),
      createAccount("admin", { importEdit: true, accountManage: true }),
      createAccount("staff", { importEdit: false, accountManage: false }),
      createAccount("overrider", { importEdit: true, accountManage: false, dataOverride: true }),
    ]),
    dispose: async () => {},
  };
  if (withStore) persistence.licenseReconcileStore = store;
  return { app: buildV4App({ modules: [declarationsModule], persistence }), store };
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
  return JSON.parse(JSON.stringify(value));
}
