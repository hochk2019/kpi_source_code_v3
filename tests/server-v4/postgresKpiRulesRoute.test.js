import { describe, expect, it, vi } from "vitest";
import request from "supertest";

import {
  ADMIN_ROLE,
  DEFAULT_ROLE,
  MANAGER_ROLE,
  getPermissionTemplate,
} from "../../packages/domain/src/accountRoles.js";
import { buildV4App } from "../../server-v4/src/index.ts";
import { kpiRulesModule } from "../../server-v4/src/modules/kpi-rules/kpi-rules.module.ts";
import { LEGACY_BUSINESS_HOT_PATH_KEYS } from "../../server-v4/src/persistence/businessSnapshotReader.ts";
import { createMemoryKpiRulesStore } from "../helpers/kpiRulesMemoryStore.js";

describe("server-v4 postgres KPI rules route wiring", () => {
  it("routes KPI rules through the async persistence seam without requiring a raw sync runtime reader", async () => {
    const kpiRulesReader = {
      getSourceKind: () => "dual-write",
      getHotPathKeys: () => LEGACY_BUSINESS_HOT_PATH_KEYS,
      getLegacyDbFile: () => ":memory:",
      readRuleCollection: vi.fn(async () => ({
        version: 2,
        activeId: "postgres-kpi",
        sets: [
          {
            id: "postgres-kpi",
            name: "Postgres KPI",
            groups: {
              group1: {
                key: "group1",
                title: "Nhom 1",
                codes: ["A11"],
              },
            },
          },
        ],
      })),
    };
    const app = buildV4App({
      dbFile: ":memory:",
      modules: [kpiRulesModule],
      persistence: {
        mode: "postgres",
        sourceKind: "dual-write",
        declarationsReader: createDeclarationsReader(),
        kpiRulesReader,
        kpiRulesStore: createKpiRulesStoreStub(),
        mstAssignmentsReader: createMstAssignmentsReader(),
        teamsReader: createTeamsReader(),
        projections: createProjectionPersistence(),
        dispose: async () => {},
      },
    });

    const response = await request(app).get("/api/v4/kpi-rules");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ok: true,
      data: {
        version: 2,
        activeId: "postgres-kpi",
        ruleSetCount: 1,
        sets: [
          expect.objectContaining({
            id: "postgres-kpi",
            name: "Postgres KPI",
          }),
        ],
        // B2: collection tra kem lich ap dung (rong khi chua co moc nao).
        timeline: [],
      },
    });
    expect(kpiRulesReader.readRuleCollection).toHaveBeenCalledTimes(1);
  });

  it("requires an authenticated session for KPI rule mutations", async () => {
    const app = buildV4App({
      modules: [kpiRulesModule],
      persistence: {
        mode: "postgres",
        sourceKind: "relational-store",
        kpiRulesReader: createKpiRulesReaderStub(),
        kpiRulesStore: createKpiRulesStoreStub(),
        authStore: createAuthStore([]),
        dispose: async () => {},
      },
    });

    const response = await request(app).post("/api/v4/kpi-rules").send({
      name: "March Draft",
    });

    expect(response.status).toBe(401);
    expect(response.body.error).toMatchObject({
      code: "auth_required",
    });
  });

  it("cho quản trị viên tạo bản nháp và đặt bộ quy tắc có hiệu lực", async () => {
    const store = createKpiRulesStoreStub();
    const authStore = createAuthStore([
      createAccount({
        username: "admin",
        role: ADMIN_ROLE,
        name: "Admin User",
      }),
      createAccount({
        username: "staff",
        role: DEFAULT_ROLE,
        name: "Staff User",
      }),
    ]);

    const app = buildV4App({
      modules: [kpiRulesModule],
      persistence: {
        mode: "postgres",
        sourceKind: "relational-store",
        kpiRulesReader: createKpiRulesReaderStub(),
        kpiRulesStore: store,
        authStore,
        dispose: async () => {},
      },
    });

    const forbiddenResponse = await request(app)
      .post("/api/v4/kpi-rules")
      .set(sessionHeaders("session-staff"))
      .send({
        name: "Forbidden Draft",
      });

    expect(forbiddenResponse.status).toBe(403);
    expect(forbiddenResponse.body.error).toMatchObject({
      code: "forbidden",
    });

    const createResponse = await request(app)
      .post("/api/v4/kpi-rules")
      .set(sessionHeaders("session-admin"))
      .send({
        name: "March Draft",
        description: "Draft for March KPI rollout",
        applyFrom: "2026-03-15",
        groups: {
          group1: {
            title: "March Group 1",
          },
        },
      });

    expect(createResponse.status).toBe(201);
    expect(createResponse.body.data).toMatchObject({
      activeId: "postgres-kpi",
      ruleSetCount: 2,
      ruleSet: expect.objectContaining({
        id: expect.any(String),
        name: "March Draft",
        description: "Draft for March KPI rollout",
        applyFrom: "2026-03-15T00:00:00.000Z",
      }),
    });
    // đổi có chủ đích: v4-save-paths 6.7 (bản nháp chỉ chèn một dòng trong giao dịch, không ghi lại cả tập)
    expect(store.writeRuleCollection).not.toHaveBeenCalled();
    expect(store.calls).toMatchObject({ insertRuleSet: 1, replaceAll: 0 });
    expect(store.state.collection).toMatchObject({
      activeId: "postgres-kpi",
      sets: expect.arrayContaining([
        expect.objectContaining({
          id: createResponse.body.data.ruleSet.id,
          name: "March Draft",
        }),
      ]),
    });

    const activateResponse = await request(app)
      .post(`/api/v4/kpi-rules/${createResponse.body.data.ruleSet.id}/activate`)
      .set(sessionHeaders("session-admin"))
      .send({});

    expect(activateResponse.status).toBe(200);
    expect(activateResponse.body.data).toMatchObject({
      activeId: createResponse.body.data.ruleSet.id,
      ruleSetCount: 2,
    });
    expect(store.calls.setActive).toBe(1);
    expect(store.state.collection.activeId).toBe(createResponse.body.data.ruleSet.id);
  });
});

const TEST_CSRF_TOKEN = "test-csrf-token";

function sessionHeaders(sessionToken) {
  return {
    Cookie: `kpi_session=${sessionToken}; kpi_csrf=${TEST_CSRF_TOKEN}`,
    "X-CSRF-Token": TEST_CSRF_TOKEN,
  };
}
function createDeclarationsReader() {
  return {
    getSourceKind: () => "dual-write",
    getHotPathKeys: () => LEGACY_BUSINESS_HOT_PATH_KEYS,
    getLegacyDbFile: () => ":memory:",
    readDeclarationRows: vi.fn(async () => []),
  };
}

function createMstAssignmentsReader() {
  return {
    getSourceKind: () => "dual-write",
    getHotPathKeys: () => LEGACY_BUSINESS_HOT_PATH_KEYS,
    getLegacyDbFile: () => ":memory:",
    readMstAssignmentRows: vi.fn(async () => []),
  };
}

function createTeamsReader() {
  return {
    getSourceKind: () => "dual-write",
    getHotPathKeys: () => LEGACY_BUSINESS_HOT_PATH_KEYS,
    getLegacyDbFile: () => ":memory:",
    readTeamRoster: vi.fn(async () => ({})),
  };
}

function createProjectionPersistence() {
  return {
    readValue: async () => null,
    writeValue: async () => {},
    deleteValue: async () => {},
    readScheduleEntries: async () => [],
    readMonthlyAggregateEntries: async () => [],
    readJobRunEntries: async () => [],
  };
}

function createKpiRulesReaderStub() {
  return {
    getSourceKind: () => "relational-store",
    getHotPathKeys: () => [],
    getLegacyDbFile: () => null,
    readRuleCollection: vi.fn(async () => ({
      version: 2,
      activeId: "postgres-kpi",
      sets: [
        {
          id: "postgres-kpi",
          name: "Postgres KPI",
          description: "Current active rules",
          applyFrom: "2026-03-01T00:00:00.000Z",
          updatedAt: "2026-03-01T09:00:00.000Z",
          groups: {
            group1: {
              key: "group1",
              title: "Nhom 1",
              description: "",
              codes: ["A11"],
              base: 0.5,
              perItem: 0.2,
              tierMode: "per_item",
              tiers: [],
            },
          },
          license: {
            defaultPoints: 0,
            codePoints: [],
            exclude: {
              codes: [],
              agencies: [],
            },
          },
          bonuses: {
            co: {
              enabled: false,
              label: "C/O",
              points: 0,
              perLine: 0,
            },
          },
        },
      ],
    })),
  };
}

// Kho giả có giao dịch, khởi đầu bằng đúng tập mà nguồn đọc giả trả về.
function createKpiRulesStoreStub() {
  return createMemoryKpiRulesStore({ version: 2, activeId: "postgres-kpi", sets: [{ id: "postgres-kpi", name: "Postgres KPI" }] });
}

function createAuthStore(accounts) {
  const sessions = new Map(accounts.map(({ username }) => {
    const token = `session-${username}`;
    return [token, { token, username, createdAt: Date.now(), expiresAt: Date.now() + 60_000 }];
  }));

  return {
    async listAccounts() {
      return clone(accounts);
    },
    async saveAccounts() {},
    async readSession(token) {
      return clone(sessions.get(token) ?? null);
    },
    async createSession(username) {
      const session = {
        token: `session-${username}`,
        username,
        createdAt: Date.now(),
        expiresAt: Date.now() + 60_000,
      };
      sessions.set(session.token, session);
      return clone(session);
    },
    async deleteSession(token) {
      sessions.delete(token);
    },
    async deleteSessionsForUser(username) {
      for (const [token, session] of sessions.entries()) {
        if (session.username === username) {
          sessions.delete(token);
        }
      }
    },
  };
}

function createAccount({ username, role, name }) {
  return {
    username,
    passwordHash: "unused-for-route-tests",
    role,
    name,
    permissions: getPermissionTemplate(role),
    memberId: null,
    memberName: null,
    teamId: null,
    teamName: null,
    updatedAt: "2026-03-14T00:00:00.000Z",
  };
}

function clone(value) {
  return value === null ? null : JSON.parse(JSON.stringify(value));
}

// v4-save-paths 6.8: route ghi bộ quy tắc; chạy dưới cả đường dẫn chính và bí danh /api/v4/rules.
describe.each(["/api/v4/kpi-rules", "/api/v4/rules"])("KPI rule-set write routes at %s (v4-save-paths 6.8)", (base) => {
  const ruleSet = (id, name, extra = {}) => ({
    id, name, version: 3, applyFrom: "", groups: { group1: { key: "group1", tiers: [{ from: 1, to: 5, add: 2 }] } }, license: {}, bonuses: {}, ...extra,
  });

  function buildApp({ withHistory = true } = {}) {
    const store = createMemoryKpiRulesStore({ version: 2, activeId: "rule-v2", sets: [ruleSet("rule-v2", "Rule v2"), ruleSet("rule-x", "Rule X")] }, { withHistory });
    const reader = { ...createKpiRulesReaderStub(), readRuleCollection: vi.fn(async () => clone(store.state.collection)) };
    const authStore = createAuthStore([
      createAccount({ username: "admin", role: ADMIN_ROLE, name: "Admin User" }),
      createAccount({ username: "manager", role: MANAGER_ROLE, name: "Manager User" }),
      createAccount({ username: "staff", role: DEFAULT_ROLE, name: "Staff User" }),
    ]);
    const app = buildV4App({
      modules: [kpiRulesModule],
      persistence: { mode: "postgres", sourceKind: "relational-store", kpiRulesReader: reader, kpiRulesStore: store, authStore, dispose: async () => {} },
    });
    const as = (session) => ({
      put: (path, body) => request(app).put(base + path).set(sessionHeaders(session)).send(body),
      post: (path, body) => request(app).post(base + path).set(sessionHeaders(session)).send(body),
      delete: (path) => request(app).delete(base + path).set(sessionHeaders(session)),
      get: (path) => request(app).get(base + path).set(sessionHeaders(session)),
    });
    return { app, store, admin: as("session-admin"), manager: as("session-manager"), staff: as("session-staff") };
  }

  it("chặn mọi thao tác thay đổi bộ quy tắc và xem trước tác động của quản lý có quyền sửa cũ", async () => {
    const { manager, store } = buildApp();
    const snapshot = clone(store.state);
    const requests = [
      () => manager.post("/", { name: "Nháp" }),
      () => manager.post("/sets", { ruleSet: ruleSet("rule-new", "Bộ mới") }),
      () => manager.put("/sets/rule-v2", { ruleSet: ruleSet("rule-v2", "Tên mới") }),
      () => manager.delete("/sets/rule-x"),
      () => manager.post("/rule-x/activate", {}),
      () => manager.post("/collection/restore", { collection: { activeId: "rule-x", sets: [ruleSet("rule-x", "Rule X")] } }),
      () => manager.post("/rule-impact-simulate", { draftRule: ruleSet("rule-v2", "Thử") }),
      () => manager.post("/rule-timeline-impact", { effectiveFrom: "2030-06-15", draftRule: ruleSet("rule-v2", "Thử") }),
    ];
    for (const send of requests) {
      const response = await send();
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe("forbidden");
    }
    expect(store.state).toEqual(snapshot);
    expect(store.runInTransaction).not.toHaveBeenCalled();
    expect((await manager.get("/")).status).toBe(200);
    expect((await manager.get("/history")).status).toBe(200);
  });

  it("lưu bộ quy tắc: giữ ngày áp dụng và bậc điểm, phiên bản +1; lần hai cùng expectedVersion bị 409", async () => {
    const { admin, staff } = buildApp();
    // date-effective T8: rule-v2 là bộ đang áp dụng nên máy chủ đóng dấu applyFrom theo effectiveFrom.
    const body = { ruleSet: ruleSet("rule-v2", "Rule v2", { applyFrom: "2099-12-31" }), expectedVersion: 3, effectiveFrom: "2030-06-15" };

    const forbidden = await staff.put("/sets/rule-v2", body);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.message).toBe("Bạn không có quyền quản lý bộ quy tắc KPI.");

    const saved = await admin.put("/sets/rule-v2", body);
    expect(saved.status).toBe(200);
    expect(saved.body.data.collection.sets[0]).toMatchObject({ id: "rule-v2", applyFrom: "2030-06-15", version: 4, groups: { group1: { tiers: [{ from: 1, to: 5, add: 2 }] } } });
    expect(saved.body.data.ruleSet).toMatchObject({ id: "rule-v2", version: 4 });

    const stale = await admin.put("/sets/rule-v2", body);
    expect(stale.status).toBe(409);
    expect(stale.body.error).toMatchObject({ code: "version_conflict", message: 'Bộ quy tắc "Rule v2" đã được chỉnh sửa bởi người khác. Vui lòng tải lại và thử lại.' });
  });

  it("từ chối dữ liệu sai bằng câu tiếng Việt", async () => {
    const { admin } = buildApp();
    const mismatch = await admin.put("/sets/rule-x", { ruleSet: ruleSet("rule-v2", "Rule v2") });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.error.message).toBe("Mã bộ quy tắc không khớp đường dẫn.");

    const badDate = await admin.put("/sets/rule-v2", { ruleSet: ruleSet("rule-v2", "Rule v2", { applyFrom: "31/12/2099" }) });
    expect(badDate.status).toBe(400);
    expect(badDate.body.error).toMatchObject({ code: "invalid_request", message: "Ngày áp dụng phải theo dạng yyyy-mm-dd." });

    const anonymous = await request(buildApp().app).put(base + "/sets/rule-v2").send({ ruleSet: ruleSet("rule-v2", "Rule v2") });
    expect([401, 403]).toContain(anonymous.status);
  });

  it("thêm, đặt mặc định, xóa bộ quy tắc", async () => {
    const { admin, store } = buildApp();
    const created = await admin.post("/sets", { ruleSet: ruleSet("rule-new", "Bộ mới") });
    expect(created.status).toBe(201);
    expect(created.body.data.ruleSet).toMatchObject({ id: "rule-new", version: 4 });
    expect(created.body.data.collection.sets).toHaveLength(3);

    const duplicate = await admin.post("/sets", { ruleSet: ruleSet("rule-x", "Trùng") });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("rule_set_exists");

    const activated = await admin.post("/rule-x/activate", {});
    expect(activated.status).toBe(200);
    expect(activated.body.data).toMatchObject({ activeId: "rule-x", collection: { activeId: "rule-x" } });

    for (const id of ["rule-new", "rule-v2"]) {
      const removed = await admin.delete("/sets/" + id + "?expectedVersion=" + store.state.collection.sets.find((entry) => entry.id === id).version);
      expect(removed.status).toBe(200);
    }
    const last = await admin.delete("/sets/rule-x");
    expect(last.status).toBe(409);
    expect(last.body.error).toMatchObject({ code: "last_rule_set", message: "Không thể xóa bộ quy tắc cuối cùng." });
    expect(store.state.collection.sets.map((entry) => entry.id)).toEqual(["rule-x"]);
  });

  it("khôi phục toàn bộ: nhận file lớn hơn 100 KB, từ chối file trùng mã", async () => {
    const { admin, store } = buildApp();
    const big = await admin.post("/collection/restore", {
      collection: { version: 2, activeId: "a", sets: [ruleSet("a", "A", { pad: "x".repeat(1_000_000) }), ruleSet("b", "B")] },
    });
    expect(big.status).toBe(200);
    expect(big.body.data.collection.sets.map((entry) => entry.id)).toEqual(["a", "b"]);
    expect(store.state.history.map((entry) => entry.action)).toEqual(["restore_collection", "restore_collection"]);

    const duplicate = await admin.post("/collection/restore", { collection: { activeId: "a", sets: [ruleSet("a", "A"), ruleSet("a", "A2")] } });
    expect(duplicate.status).toBe(400);
    expect(duplicate.body.error).toMatchObject({ code: "duplicate_rule_id", message: 'File sao lưu có hai bộ quy tắc trùng mã "a".' });
  });

  it("lịch sử phiên bản đọc từ store; chế độ không lưu lịch sử trả 501", async () => {
    const { admin, staff } = buildApp();
    await admin.put("/sets/rule-v2", { ruleSet: ruleSet("rule-v2", "Rule v2", { applyFrom: "2099-12-31" }) });
    await admin.put("/sets/rule-x", { ruleSet: ruleSet("rule-x", "Rule X") });

    const history = await staff.get("/history?limit=20");
    expect(history.status).toBe(200);
    expect(history.body.ok).toBe(true);
    expect(history.body.history).toHaveLength(2);
    expect(history.body.history[0]).toMatchObject({ ruleId: "rule-x", version: 4, action: "save", actor: "admin", rules: { id: "rule-x" } });
    expect((await staff.get("/history?ruleId=rule-v2")).body.history).toHaveLength(1);

    const unsupported = await buildApp({ withHistory: false }).admin.get("/history");
    expect(unsupported.status).toBe(501);
    expect(unsupported.body).toEqual({ ok: false, error: "Chế độ lưu dự phòng (SQLite) chưa lưu lịch sử quy tắc." });
  });
});

describe("KPI rules catalog (v4-save-paths 6.8)", () => {
  it("khai báo các route ghi mới", () => {
    const routes = kpiRulesModule.routeGroups.flatMap((group) => group.routes).map((route) => route.method + " " + route.path);
    expect(routes).toEqual(expect.arrayContaining(["POST /sets", "PUT /sets/:ruleId", "DELETE /sets/:ruleId", "POST /collection/restore"]));
  });
});

// spec kpi-reconcile-and-rules B4 (design 5.3): xem trước đối chiếu theo bản nháp bộ quy tắc — chỉ đọc,
// dùng chính nháp làm bộ quy tắc với dấu 'draft', phạm vi từ ngày áp dụng của nháp.
describe("reconcile-preview route (spec kpi-reconcile-and-rules B4)", () => {
  function buildAppWithReconcile() {
    const store = createMemoryKpiRulesStore({ version: 2, activeId: "rule-v2", sets: [{ id: "rule-v2", name: "Rule v2" }] });
    const reader = { ...createKpiRulesReaderStub(), readRuleCollection: vi.fn(async () => clone(store.state.collection)) };
    const licenseReconcileStore = {
      readCandidates: vi.fn(async () => []),
      applyChanges: vi.fn(async () => ({ changed: 0, stamped: 0 })),
      markManual: vi.fn(async () => 0),
    };
    const authStore = createAuthStore([
      createAccount({ username: "admin", role: ADMIN_ROLE, name: "Admin User" }),
      createAccount({ username: "manager", role: MANAGER_ROLE, name: "Manager User" }),
      createAccount({ username: "staff", role: DEFAULT_ROLE, name: "Staff User" }),
    ]);
    const app = buildV4App({
      modules: [kpiRulesModule],
      persistence: {
        mode: "postgres",
        sourceKind: "relational-store",
        kpiRulesReader: reader,
        kpiRulesStore: store,
        authStore,
        licenseReconcileStore,
        dispose: async () => {},
      },
    });
    return { app, licenseReconcileStore };
  }

  const draftBody = {
    ruleSet: {
      id: "rule-v2",
      name: "Nháp thử",
      applyFrom: "2026-11-01",
      groups: {},
      license: { defaultPoints: 1, codePoints: [], exclude: { codes: ["ZZT1"], agencies: [] } },
      bonuses: {},
    },
  };

  it("POST reconcile-preview với bản nháp: 200, dùng applyFrom của nháp, không ghi gì", async () => {
    const { app, licenseReconcileStore } = buildAppWithReconcile();

    const response = await request(app)
      .post("/api/v4/kpi-rules/sets/rule-v2/reconcile-preview")
      .set(sessionHeaders("session-admin"))
      .send(draftBody);

    expect(response.status).toBe(200);
    expect(licenseReconcileStore.readCandidates).toHaveBeenCalledWith(
      { kind: "from", from: "2026-11-01" },
      expect.objectContaining({ limit: expect.any(Number) }),
    );
    expect(licenseReconcileStore.applyChanges).not.toHaveBeenCalled();
    expect(response.body.data).toMatchObject({
      willChange: 0,
      summary: expect.objectContaining({ ruleStamp: "draft", failed: null }),
    });
  });

  it.each(["session-manager", "session-staff"])("không đủ quyền sửa quy tắc với %s: 403 và không đọc ứng viên", async (session) => {
    const { app, licenseReconcileStore } = buildAppWithReconcile();

    const response = await request(app)
      .post("/api/v4/kpi-rules/sets/rule-v2/reconcile-preview")
      .set(sessionHeaders(session))
      .send(draftBody);

    expect(response.status).toBe(403);
    expect(licenseReconcileStore.readCandidates).not.toHaveBeenCalled();
  });
});
