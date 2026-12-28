import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

import { DEFAULT_ROLE, MANAGER_ROLE, getPermissionTemplate } from "../../packages/domain/src/accountRoles.js";
import { buildV4App } from "../../server-v4/src/index.ts";
import { PUBLIC_VIEWER_ENV } from "../../server-v4/src/modules/auth/publicViewer.ts";
import { MstAssignmentsHttpError } from "../../server-v4/src/modules/mst-assignments/mstAssignmentChanges.ts";
import { mstAssignmentsModule } from "../../server-v4/src/modules/mst-assignments/mst-assignments.module.ts";
import { LEGACY_BUSINESS_HOT_PATH_KEYS } from "../../server-v4/src/persistence/businessSnapshotReader.ts";

describe("server-v4 postgres MST assignment route wiring", () => {
  it("routes mst-assignment reads through the async persistence seam without requiring a raw sync runtime reader", async () => {
    const mstAssignmentsReader = {
      getSourceKind: () => "dual-write",
      getHotPathKeys: () => LEGACY_BUSINESS_HOT_PATH_KEYS,
      getLegacyDbFile: () => ":memory:",
      readMstAssignmentRows: vi.fn(async () => [
        {
          mst: "0101234567",
          company: "Cong ty A",
          person_import: "Minh",
          person_export: "Bao",
          team: "Blue Team",
          effective_from: "2026-01-01",
          effective_to: "2026-01-31",
          status: "assigned",
        },
        {
          mst: "0101234567",
          company: "Cong ty A",
          person_import: "Minh",
          person_export: "Bao",
          team: "Blue Team",
          effective_from: "2026-02-01",
          effective_to: "",
          status: "assigned",
        },
      ]),
    };
    const app = buildV4App({
      dbFile: ":memory:",
      modules: [mstAssignmentsModule],
      persistence: {
        mode: "postgres",
        sourceKind: "dual-write",
        declarationsReader: createDeclarationsReader(),
        kpiRulesReader: createKpiRulesReader(),
        mstAssignmentsReader,
        teamsReader: createTeamsReader(),
        projections: createProjectionPersistence(),
        dispose: async () => {},
      },
    });

    const listResponse = await request(app).get("/api/v4/mst-assignments").query({ mst: "0101234567" });
    const resolveResponse = await request(app)
      .get("/api/v4/mst-assignments/resolve")
      .query({ mst: "0101234567", date: "2026-02-15" });

    expect(listResponse.status).toBe(200);
    expect(listResponse.body.data.items).toEqual([
      {
        mst: "0101234567",
        company: "Cong ty A",
        person_import: "Minh",
        person_export: "Bao",
        team: "Blue Team",
        effective_from: "2026-01-01",
        effective_to: "2026-01-31",
        status: "assigned",
      },
      {
        mst: "0101234567",
        company: "Cong ty A",
        person_import: "Minh",
        person_export: "Bao",
        team: "Blue Team",
        effective_from: "2026-02-01",
        effective_to: "",
        status: "assigned",
      },
    ]);
    expect(resolveResponse.status).toBe(200);
    expect(resolveResponse.body.data.assignment).toEqual({
      mst: "0101234567",
      company: "Cong ty A",
      person_import: "Minh",
      person_export: "Bao",
      team: "Blue Team",
      effective_from: "2026-02-01",
      effective_to: "",
      status: "assigned",
    });
    expect(mstAssignmentsReader.readMstAssignmentRows).toHaveBeenCalledTimes(2);
  });
});

function createDeclarationsReader() {
  return {
    getSourceKind: () => "dual-write",
    getHotPathKeys: () => LEGACY_BUSINESS_HOT_PATH_KEYS,
    getLegacyDbFile: () => ":memory:",
    readDeclarationRows: vi.fn(async () => []),
  };
}

function createKpiRulesReader() {
  return {
    getSourceKind: () => "dual-write",
    getHotPathKeys: () => LEGACY_BUSINESS_HOT_PATH_KEYS,
    getLegacyDbFile: () => ":memory:",
    readRuleCollection: vi.fn(async () => ({})),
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

function createTeamsReader() {
  return {
    getSourceKind: () => "dual-write",
    getHotPathKeys: () => LEGACY_BUSINESS_HOT_PATH_KEYS,
    getLegacyDbFile: () => ":memory:",
    readTeamRoster: vi.fn(async () => ({})),
  };
}

// v4-save-paths 8.12, 8.13: đường ghi gán MST qua API miền.
describe("server-v4 MST assignment write routes (v4-save-paths 8.12)", () => {
  const CSRF = "test-csrf-token";
  const headers = (session) => ({ Cookie: `kpi_session=${session}; kpi_csrf=${CSRF}`, "X-CSRF-Token": CSRF });
  const row = (overrides = {}) => ({
    mst: "0101234567", company: "Công ty A", person_import: "Phương", person_export: "Hạnh", team: "Team 1",
    effective_from: "2026-01-01", effective_to: "", status: "Đã gán nhân viên", ...overrides,
  });
  const HISTORY = [
    { id: "mst-evt-2", mst: "0107654321", field: "person_import", from: "", to: "Bảo", actor: "manager", timestamp: "2026-11-24T03:11:00.000Z", rowKey: "0107654321____", type: "create" },
    { id: "mst-evt-1", mst: "0101234567", field: "person_import", from: "A", to: "B", actor: "manager", timestamp: "2026-11-24T03:10:00.000Z", rowKey: "0101234567__2026-01-01__", type: "update" },
  ];

  function createApp({ withStore = true, discoveryCandidates = null } = {}) {
    const registeredRows = [row({ mst: "0999000012", company: "Công ty mới", person_import: "", person_export: "", team: "", effective_from: "", effective_to: "", status: "Chưa gán nhân viên" })];
    const store = {
      applyChanges: vi.fn(async () => ({ created: 1, updated: 0, deleted: 0, historyCount: 3, rows: [row()] })),
      syncCompanyNames: vi.fn(async () => ({ updated: 2, rows: [row({ company: "Tên mới" })] })),
      registerDiscoveredTaxCodes: vi.fn(async () => ({ added: ["0999000012"], rows: registeredRows })),
    };
    const periodsReader = discoveryCandidates
      ? { readDiscoveredTaxCodes: vi.fn(async () => JSON.parse(JSON.stringify(discoveryCandidates))) }
      : null;
    const account = (username, role) => ({
      username, passwordHash: "unused", role, name: username, permissions: getPermissionTemplate(role),
      memberId: null, memberName: null, teamId: null, teamName: null, updatedAt: "2026-03-14T00:00:00.000Z",
    });
    const accounts = [account("manager", MANAGER_ROLE), account("staff", DEFAULT_ROLE)];
    const authStore = {
      listAccounts: async () => JSON.parse(JSON.stringify(accounts)),
      saveAccounts: async () => {},
      readSession: async (token) => (token?.startsWith("session-") ? { token, username: token.slice(8), createdAt: Date.now(), expiresAt: Date.now() + 60_000 } : null),
      createSession: async () => null,
      deleteSession: async () => {},
      deleteSessionsForUser: async () => {},
    };
    const app = buildV4App({
      dbFile: ":memory:",
      modules: [mstAssignmentsModule],
      persistence: {
        mode: "postgres",
        sourceKind: "relational-store",
        declarationsReader: createDeclarationsReader(),
        kpiRulesReader: createKpiRulesReader(),
        mstAssignmentsReader: {
          getSourceKind: () => "relational-store", getHotPathKeys: () => [], getLegacyDbFile: () => null,
          readMstAssignmentRows: vi.fn(async () => []),
          readHistoryEntries: vi.fn(async () => HISTORY),
        },
        ...(withStore ? { mstAssignmentsStore: store } : {}),
        ...(periodsReader ? { mstPeriodsReader: periodsReader } : {}),
        teamsReader: createTeamsReader(),
        authStore,
        projections: createProjectionPersistence(),
        dispose: async () => {},
      },
    });
    return { app, store, periodsReader, registeredRows };
  }
  const batch = (app, session, body) => {
    const call = request(app).post("/api/v4/mst-assignments/batch");
    return (session ? call.set(headers(session)) : call).send(body);
  };
  const createBody = { changes: [{ op: "create", row: row() }] };

  it("POST /batch: người có quyền lưu được, trả số dòng và toàn bộ danh sách", async () => {
    const { app, store } = createApp();
    const response = await batch(app, "session-manager", createBody);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true, data: { created: 1, updated: 0, deleted: 0, historyCount: 3, rows: [row()] } });
    expect(store.applyChanges.mock.calls[0][0]).toMatchObject({ actor: "manager", changes: [{ op: "create", row: row() }] });
  });

  it("POST /batch: chưa đăng nhập 401, thiếu quyền 403, lô rỗng 400", async () => {
    const { app, store } = createApp();
    const anonymous = await batch(app, null, createBody);
    expect([401, 403]).toContain(anonymous.status);

    const forbidden = await batch(app, "session-staff", createBody);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error).toEqual({ code: "forbidden", message: "Bạn không có quyền cập nhật gán MST." });

    const empty = await batch(app, "session-manager", { changes: [] });
    expect(empty.status).toBe(400);
    expect(empty.body.error).toEqual({ code: "invalid_request", message: "Không có thay đổi để lưu." });
    expect(store.applyChanges).not.toHaveBeenCalled();
  });

  it("POST /batch: lỗi theo dòng của store giữ mã, câu và vị trí dòng", async () => {
    const { app, store } = createApp();
    const details = { index: 0, mst: "0101234567", effective_from: "2026-01-01", effective_to: "" };
    store.applyChanges.mockRejectedValueOnce(new MstAssignmentsHttpError(409, "mst_row_stale", "Dòng MST 0101234567 đã được người khác chỉnh sửa. Vui lòng tải lại trang và thử lại.", details));
    const stale = await batch(app, "session-manager", createBody);
    expect(stale.status).toBe(409);
    expect(stale.body).toEqual({ ok: false, error: { code: "mst_row_stale", message: "Dòng MST 0101234567 đã được người khác chỉnh sửa. Vui lòng tải lại trang và thử lại.", details } });

    store.applyChanges.mockRejectedValueOnce(new MstAssignmentsHttpError(404, "mst_row_not_found", "Không tìm thấy bản ghi gốc của MST 0101234567 (01/01/2026–không giới hạn). Hãy tải lại trang trước khi cập nhật.", details));
    const missing = await batch(app, "session-manager", createBody);
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("mst_row_not_found");
  });

  it("POST /batch nhận lô lớn hơn 100 KB (bảng sau khi import)", async () => {
    const { app } = createApp();
    const changes = Array.from({ length: 600 }, (_, index) => ({ op: "create", row: row({ mst: String(1000000000 + index), company: "Công ty ".padEnd(180, "x") }) }));
    expect(JSON.stringify({ changes }).length).toBeGreaterThan(110_000);
    const response = await batch(app, "session-manager", { changes, source: "import" });
    expect(response.status).toBe(200);
  });

  it("không có store ghi (chế độ lưu dự phòng): 501, không báo thành công giả", async () => {
    const { app } = createApp({ withStore: false });
    const response = await batch(app, "session-manager", createBody);
    expect(response.status).toBe(501);
    expect(response.body.error).toEqual({ code: "persistence_unsupported", message: "Chế độ lưu dự phòng (SQLite) chưa hỗ trợ lưu gán MST." });
  });

  it("POST /company-sync đổi tên công ty theo MST", async () => {
    const { app, store } = createApp();
    const response = await request(app).post("/api/v4/mst-assignments/company-sync").set(headers("session-manager")).send({ items: [{ mst: "0101234567", company: "Tên mới" }] });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true, data: { updated: 2, rows: [row({ company: "Tên mới" })] } });
    expect(store.syncCompanyNames).toHaveBeenCalledWith({ items: [{ mst: "0101234567", company: "Tên mới" }], actor: "manager" });

    const forbidden = await request(app).post("/api/v4/mst-assignments/company-sync").set(headers("session-staff")).send({ items: [{ mst: "0101234567", company: "Tên mới" }] });
    expect(forbidden.status).toBe(403);
  });

  it("POST /discover dryRun counts valid and invalid candidates without calling the store", async () => {
    const candidates = [
      { mst: "0999000012", company: "Công ty mới" },
      { mst: "9999999999998", company: "Công ty dùng thử" },
    ];
    const { app, store, periodsReader } = createApp({ discoveryCandidates: candidates });

    const response = await request(app).post("/api/v4/mst-assignments/discover").set(headers("session-manager")).send({ dryRun: true });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true, data: { found: 1, added: 0, skippedInvalid: 1, dryRun: true } });
    expect(periodsReader.readDiscoveredTaxCodes).toHaveBeenCalledTimes(1);
    expect(store.registerDiscoveredTaxCodes).not.toHaveBeenCalled();
  });

  it("POST /discover rejects users without manage permission", async () => {
    const candidates = [{ mst: "0999000012", company: "Công ty mới" }];
    const { app, store, periodsReader } = createApp({ discoveryCandidates: candidates });

    const response = await request(app).post("/api/v4/mst-assignments/discover").set(headers("session-staff")).send({ dryRun: true });

    expect(response.status).toBe(403);
    expect(response.body.error).toEqual({ code: "forbidden", message: "Bạn không có quyền cập nhật gán MST." });
    expect(periodsReader.readDiscoveredTaxCodes).not.toHaveBeenCalled();
    expect(store.registerDiscoveredTaxCodes).not.toHaveBeenCalled();
  });

  it("POST /discover registers candidates with source scan and returns refreshed rows", async () => {
    const candidates = [
      { mst: "0999000012", company: "Công ty mới" },
      { mst: "9999999999998", company: "Công ty dùng thử" },
    ];
    const { app, store, registeredRows } = createApp({ discoveryCandidates: candidates });

    const response = await request(app).post("/api/v4/mst-assignments/discover").set(headers("session-manager")).send({});

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ok: true,
      data: { found: 1, added: 1, skippedInvalid: 1, dryRun: false, rows: registeredRows },
    });
    expect(store.registerDiscoveredTaxCodes).toHaveBeenCalledWith({
      items: [{ mst: "0999000012", company: "Công ty mới" }],
      actor: "manager",
      source: "scan",
      now: expect.any(String),
    });
  });

  it("GET /history: ai đã đăng nhập cũng đọc được, lọc theo MST", async () => {
    const { app } = createApp();
    const all = await request(app).get("/api/v4/mst-assignments/history").set(headers("session-staff"));
    expect(all.status).toBe(200);
    expect(all.body).toEqual({ ok: true, data: { history: HISTORY } });

    const one = await request(app).get("/api/v4/mst-assignments/history").query({ mst: "0101234567" }).set(headers("session-staff"));
    expect(one.body.data.history).toEqual([HISTORY[1]]);

    const anonymous = await request(app).get("/api/v4/mst-assignments/history");
    expect(anonymous.status).toBe(401);
  });

  it("catalog module khai báo đúng các route ghi", () => {
    const routes = mstAssignmentsModule.routeGroups.flatMap((group) => group.routes.map((route) => `${route.method} ${route.path}`));
    expect(routes).toEqual(["GET /", "GET /resolve", "GET /overview", "GET /detail", "POST /batch", "POST /company-sync", "POST /discover", "POST /reapply/preview", "POST /reapply", "GET /history"]);
  });

  it("catalog module khai báo các route đọc overview và detail", () => {
    const routes = mstAssignmentsModule.routeGroups.flatMap((group) => group.routes.map((route) => `${route.method} ${route.path}`));
    expect(routes).toEqual(expect.arrayContaining(["GET /overview", "GET /detail"]));
  });
});

// mst-assignment-periods A5 (design 4.4): GET /overview — phiên đăng nhập hoặc khách chỉ-xem; không có reader thì 501.
describe("server-v4 MST assignment GET /overview (mst-assignment-periods A5)", () => {
  const CSRF = "test-csrf-token";
  const headers = (session) => ({ Cookie: `kpi_session=${session}; kpi_csrf=${CSRF}`, "X-CSRF-Token": CSRF });
  // Giai đoạn mở cả hai đầu nên state "assigned" đúng với mọi ngày chạy test.
  const OVERVIEW_INPUTS = {
    periods: [
      {
        mst: "0101234567", company: "Công ty A", person_import: "Hương", person_export: "Minh", team: "Tổ 1",
        effective_from: "", effective_to: "", status: "assigned",
        origin: "manual", created_at: "2026-01-01 08:00:00+00",
        agency: { agents: ["Đại lý A"], company: "Công ty binding" },
      },
    ],
    declarationStats: [{ mst: "0101234567", total: 12, unassigned: 0, first_date: "2026-01-05", last_date: "2026-11-20" }],
    lastEvents: [{ mst: "0101234567", occurred_at: "2026-11-20T08:00:00.000Z", actor_username: "admin" }],
    unassignedDeclarations: 24,
    unknownTaxCodes: 7,
  };

  const originalEnv = process.env[PUBLIC_VIEWER_ENV];
  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env[PUBLIC_VIEWER_ENV];
    } else {
      process.env[PUBLIC_VIEWER_ENV] = originalEnv;
    }
  });

  function createOverviewApp({ withReader = true } = {}) {
    const periodsReader = { readOverviewInputs: vi.fn(async () => JSON.parse(JSON.stringify(OVERVIEW_INPUTS))) };
    const account = (username, role) => ({
      username, passwordHash: "unused", role, name: username, permissions: getPermissionTemplate(role),
      memberId: null, memberName: null, teamId: null, teamName: null, updatedAt: "2026-03-14T00:00:00.000Z",
    });
    const accounts = [account("manager", MANAGER_ROLE), account("staff", DEFAULT_ROLE)];
    const authStore = {
      listAccounts: async () => JSON.parse(JSON.stringify(accounts)),
      saveAccounts: async () => {},
      readSession: async (token) => (token?.startsWith("session-") ? { token, username: token.slice(8), createdAt: Date.now(), expiresAt: Date.now() + 60_000 } : null),
      createSession: async () => null,
      deleteSession: async () => {},
      deleteSessionsForUser: async () => {},
    };
    const app = buildV4App({
      dbFile: ":memory:",
      modules: [mstAssignmentsModule],
      persistence: {
        mode: "postgres",
        sourceKind: "relational-store",
        declarationsReader: createDeclarationsReader(),
        kpiRulesReader: createKpiRulesReader(),
        mstAssignmentsReader: {
          getSourceKind: () => "relational-store", getHotPathKeys: () => [], getLegacyDbFile: () => null,
          readMstAssignmentRows: vi.fn(async () => []),
          readHistoryEntries: vi.fn(async () => []),
        },
        teamsReader: createTeamsReader(),
        authStore,
        projections: createProjectionPersistence(),
        dispose: async () => {},
        ...(withReader ? { mstPeriodsReader: periodsReader } : {}),
      },
    });
    return { app, periodsReader };
  }

  it("đã đăng nhập: 200, payload đúng shape design 4.4", async () => {
    delete process.env[PUBLIC_VIEWER_ENV];
    const { app, periodsReader } = createOverviewApp();
    const response = await request(app).get("/api/v4/mst-assignments/overview").set(headers("session-staff"));

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.data.items).toEqual([
      {
        mst: "0101234567",
        company: "Công ty A",
        state: "assigned",
        missing: null,
        current: { effective_from: "", effective_to: "", person_import: "Hương", person_export: "Minh", team: "Tổ 1" },
        latest: { effective_from: "", effective_to: "", person_import: "Hương", person_export: "Minh", team: "Tổ 1" },
        periodCount: 1,
        origin: "manual",
        lastChangedAt: "2026-11-20T08:00:00.000Z",
        lastChangedBy: "admin",
        agency: { agents: ["Đại lý A"], company: "Công ty binding" },
        declarations: { total: 12, unassigned: 0, firstDate: "2026-01-05", lastDate: "2026-11-20" },
      },
    ]);
    expect(response.body.data.counts).toEqual({ total: 1, assigned: 1, partial: 0, pending: 0, expired: 0, conflict: 0, not_required: 0, review: 0 });
    expect(response.body.data.unassignedDeclarations).toBe(24);
    expect(response.body.data.unknownTaxCodes).toBe(7);
    expect(response.body.data.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(periodsReader.readOverviewInputs).toHaveBeenCalledTimes(1);
  });

  it("chưa đăng nhập, public viewer tắt: 401 auth_required", async () => {
    delete process.env[PUBLIC_VIEWER_ENV];
    const { app, periodsReader } = createOverviewApp();
    const response = await request(app).get("/api/v4/mst-assignments/overview");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("auth_required");
    expect(periodsReader.readOverviewInputs).not.toHaveBeenCalled();
  });

  it("chưa đăng nhập, public viewer bật: 200", async () => {
    process.env[PUBLIC_VIEWER_ENV] = "true";
    const { app } = createOverviewApp();
    const response = await request(app).get("/api/v4/mst-assignments/overview");

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.data.items).toHaveLength(1);
  });

  it("không có reader (chế độ SQLite): 501 not_supported kèm câu tiếng Việt", async () => {
    delete process.env[PUBLIC_VIEWER_ENV];
    const { app } = createOverviewApp({ withReader: false });
    const response = await request(app).get("/api/v4/mst-assignments/overview").set(headers("session-manager"));

    expect(response.status).toBe(501);
    expect(response.body.error).toEqual({ code: "not_supported", message: "Chức năng này cần cơ sở dữ liệu PostgreSQL." });
  });
});

// mst-assignment-periods A6 (design 4.5): GET /detail — phiên đăng nhập hoặc khách chỉ-xem.
describe("server-v4 MST assignment GET /detail (mst-assignment-periods A6)", () => {
  const CSRF = "test-csrf-token";
  const headers = (session) => ({ Cookie: `kpi_session=${session}; kpi_csrf=${CSRF}`, "X-CSRF-Token": CSRF });
  const MST = "0101234567";
  const AGENCY = { agents: ["Đại lý A"], company: "Công ty binding" };
  const P1 = {
    mst: MST, company: "Công ty A", person_import: "Hương", person_export: "Minh", team: "Tổ 1",
    effective_from: "2026-01-01", effective_to: "2026-06-30", status: "assigned",
    origin: "manual", created_at: "2026-01-01 08:00:00+00", agency: AGENCY,
  };
  const P2 = {
    mst: MST, company: "Công ty A", person_import: "Mai", person_export: "", team: "Tổ 2",
    effective_from: "2026-07-15", effective_to: "", status: "partial",
    origin: "manual", created_at: "2026-07-15 08:00:00+00", agency: AGENCY,
  };
  const DETAIL_DECLARATIONS = [
    { declared_at: "2026-02-01", is_export: false, staff: "Hương", agency: " Đại lý A ", company: " Công ty Playwright " },
    { declared_at: "2026-02-02", is_export: false, staff: "", agency: "", company: "" },
    { declared_at: "2026-02-03", is_export: false, staff: "Lê Thị Mai", agency: "", company: "" },
    { declared_at: "2026-07-05", is_export: false, staff: "Ai đó", agency: "Đại lý A", company: "Công ty Playwright" },
    { declared_at: "2026-08-01", is_export: true, staff: "Ai đó", agency: "", company: "" },
  ];
  const DETAIL_HISTORY = [
    { id: "mst-evt-1", mst: MST, field: "person_import", from: "", to: "Mai", actor: "admin", timestamp: "2026-11-24T03:10:00.000Z", rowKey: "0101234567__2026-07-15__", type: "update" },
  ];

  const originalEnv = process.env[PUBLIC_VIEWER_ENV];
  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env[PUBLIC_VIEWER_ENV];
    } else {
      process.env[PUBLIC_VIEWER_ENV] = originalEnv;
    }
  });

  function createDetailApp({ withReader = true, periods = [P1, P2] } = {}) {
    const periodsReader = {
      readOverviewInputs: vi.fn(async () => ({ periods: [], declarationStats: [], lastEvents: [], unassignedDeclarations: 0, unknownTaxCodes: 0 })),
      readPeriodsForTaxCode: vi.fn(async () => JSON.parse(JSON.stringify(periods))),
      readDeclarationsForTaxCode: vi.fn(async () => JSON.parse(JSON.stringify(DETAIL_DECLARATIONS))),
    };
    const account = (username, role) => ({
      username, passwordHash: "unused", role, name: username, permissions: getPermissionTemplate(role),
      memberId: null, memberName: null, teamId: null, teamName: null, updatedAt: "2026-03-14T00:00:00.000Z",
    });
    const accounts = [account("manager", MANAGER_ROLE), account("staff", DEFAULT_ROLE)];
    const authStore = {
      listAccounts: async () => JSON.parse(JSON.stringify(accounts)),
      saveAccounts: async () => {},
      readSession: async (token) => (token?.startsWith("session-") ? { token, username: token.slice(8), createdAt: Date.now(), expiresAt: Date.now() + 60_000 } : null),
      createSession: async () => null,
      deleteSession: async () => {},
      deleteSessionsForUser: async () => {},
    };
    const mstAssignmentsReader = {
      getSourceKind: () => "relational-store", getHotPathKeys: () => [], getLegacyDbFile: () => null,
      readMstAssignmentRows: vi.fn(async () => []),
      readHistoryEntries: vi.fn(async () => []),
      readHistoryEntriesForTaxCode: vi.fn(async () => JSON.parse(JSON.stringify(DETAIL_HISTORY))),
    };
    const teamsReader = {
      ...createTeamsReader(),
      readTeamRoster: vi.fn(async () => ({
        version: 1,
        teams: [
          { id: "team-1", name: "Tổ 1", members: [{ id: "m1", name: "Hương" }, { id: "m2", name: "Minh" }] },
          { id: "team-2", name: "Tổ 2", members: [{ id: "m3", name: "Mai" }] },
        ],
      })),
    };
    const app = buildV4App({
      dbFile: ":memory:",
      modules: [mstAssignmentsModule],
      persistence: {
        mode: "postgres",
        sourceKind: "relational-store",
        declarationsReader: createDeclarationsReader(),
        kpiRulesReader: createKpiRulesReader(),
        mstAssignmentsReader,
        teamsReader,
        authStore,
        projections: createProjectionPersistence(),
        dispose: async () => {},
        ...(withReader ? { mstPeriodsReader: periodsReader } : {}),
      },
    });
    return { app, periodsReader, mstAssignmentsReader, teamsReader };
  }

  it("đã đăng nhập: 200, payload detail đúng đếm số, gaps, suggested, history và thứ tự giai đoạn", async () => {
    delete process.env[PUBLIC_VIEWER_ENV];
    const { app, periodsReader, mstAssignmentsReader, teamsReader } = createDetailApp();
    const response = await request(app).get("/api/v4/mst-assignments/detail").query({ mst: MST }).set(headers("session-staff"));

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    const data = response.body.data;
    expect(data.mst).toBe(MST);
    expect(data.company).toBe("Công ty A");
    expect(data.periods.map((period) => period.effective_from)).toEqual(["2026-07-15", "2026-01-01"]);
    expect(data.periods[0].declarations).toEqual({ total: 1, unassigned: 0, mismatch: 0 });
    expect(data.periods[1].declarations).toEqual({ total: 3, unassigned: 1, mismatch: 1 });
    expect(data.periods[0]).not.toHaveProperty("created_at");
    expect(data.gaps).toEqual([{ from: "2026-07-01", to: "2026-07-14", declarations: 1 }]);
    expect(data.agency).toEqual(AGENCY);
    expect(data.suggested).toEqual({ agency: "Đại lý A", company: "Công ty Playwright" });
    expect(data.history).toEqual(DETAIL_HISTORY);
    expect(periodsReader.readPeriodsForTaxCode).toHaveBeenCalledWith(MST);
    expect(periodsReader.readDeclarationsForTaxCode).toHaveBeenCalledWith(MST);
    expect(mstAssignmentsReader.readHistoryEntriesForTaxCode).toHaveBeenCalledWith(MST, 200);
    expect(teamsReader.readTeamRoster).toHaveBeenCalledTimes(1);
  });

  it("MST không có giai đoạn: 404 mst_not_found, không đọc tờ khai hay roster", async () => {
    delete process.env[PUBLIC_VIEWER_ENV];
    const { app, periodsReader, teamsReader } = createDetailApp({ periods: [] });
    const response = await request(app).get("/api/v4/mst-assignments/detail").query({ mst: "0999999999" }).set(headers("session-staff"));

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("mst_not_found");
    expect(response.body.error.message).toContain("0999999999");
    expect(periodsReader.readDeclarationsForTaxCode).not.toHaveBeenCalled();
    expect(teamsReader.readTeamRoster).not.toHaveBeenCalled();
  });

  it("chưa đăng nhập, public viewer tắt: 401 trước cả kiểm tra reader", async () => {
    delete process.env[PUBLIC_VIEWER_ENV];
    const { app, periodsReader } = createDetailApp({ withReader: false });
    const response = await request(app).get("/api/v4/mst-assignments/detail").query({ mst: MST });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("auth_required");
    expect(periodsReader.readPeriodsForTaxCode).not.toHaveBeenCalled();
  });

  it("chưa đăng nhập, public viewer bật: 200", async () => {
    process.env[PUBLIC_VIEWER_ENV] = "true";
    const { app } = createDetailApp();
    const response = await request(app).get("/api/v4/mst-assignments/detail").query({ mst: MST });

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.data.mst).toBe(MST);
  });

  it("không có reader (chế độ SQLite): 501 not_supported kèm câu tiếng Việt", async () => {
    delete process.env[PUBLIC_VIEWER_ENV];
    const { app } = createDetailApp({ withReader: false });
    const response = await request(app).get("/api/v4/mst-assignments/detail").query({ mst: MST }).set(headers("session-manager"));

    expect(response.status).toBe(501);
    expect(response.body.error).toEqual({ code: "not_supported", message: "Chức năng này cần cơ sở dữ liệu PostgreSQL." });
  });
});

// mst-assignment-periods C1 (design 4.7): POST /reapply/preview ai đăng nhập cũng xem được;
// POST /reapply cần quyền quản lý; body 1–500 MST.
describe("server-v4 MST assignment reapply routes (mst-assignment-periods C1)", () => {
  const CSRF = "test-csrf-token";
  const headers = (session) => ({ Cookie: `kpi_session=${session}; kpi_csrf=${CSRF}`, "X-CSRF-Token": CSRF });
  const PLAN = {
    total: 6,
    willChange: 2,
    unchanged: 3,
    skippedNoAssignee: 1,
    skippedReviewed: 0,
    skippedManual: 0,
    manualOverridden: 0,
    changes: [
      { id: "d-1", key: "10512345678_01", mst: "0999000011", beforeStaff: "Nguyễn Thị Hương", afterStaff: "Lê Thị Mai", beforeTeam: "Tổ 1", afterTeam: "Tổ 2" },
    ],
    samples: [
      { so_tk: "10512345678", date: "2026-07-20", isExport: false, currentStaff: "Nguyễn Thị Hương", nextStaff: "Lê Thị Mai", currentTeam: "Tổ 1", nextTeam: "Tổ 2" },
    ],
  };

  function createReapplyApp({ withStore = true } = {}) {
    const reapplyStore = {
      previewReapply: vi.fn(async () => JSON.parse(JSON.stringify(PLAN))),
      applyReapply: vi.fn(async () => ({ changed: 2 })),
    };
    const account = (username, role) => ({
      username, passwordHash: "unused", role, name: username, permissions: getPermissionTemplate(role),
      memberId: null, memberName: null, teamId: null, teamName: null, updatedAt: "2026-03-14T00:00:00.000Z",
    });
    const accounts = [account("manager", MANAGER_ROLE), account("staff", DEFAULT_ROLE)];
    const authStore = {
      listAccounts: async () => JSON.parse(JSON.stringify(accounts)),
      saveAccounts: async () => {},
      readSession: async (token) => (token?.startsWith("session-") ? { token, username: token.slice(8), createdAt: Date.now(), expiresAt: Date.now() + 60_000 } : null),
      createSession: async () => null,
      deleteSession: async () => {},
      deleteSessionsForUser: async () => {},
    };
    const app = buildV4App({
      dbFile: ":memory:",
      modules: [mstAssignmentsModule],
      persistence: {
        mode: "postgres",
        sourceKind: "relational-store",
        declarationsReader: createDeclarationsReader(),
        kpiRulesReader: createKpiRulesReader(),
        mstAssignmentsReader: {
          getSourceKind: () => "relational-store", getHotPathKeys: () => [], getLegacyDbFile: () => null,
          readMstAssignmentRows: vi.fn(async () => []),
          readHistoryEntries: vi.fn(async () => []),
        },
        teamsReader: createTeamsReader(),
        authStore,
        projections: createProjectionPersistence(),
        dispose: async () => {},
        ...(withStore ? { mstReapplyStore: reapplyStore } : {}),
      },
    });
    return { app, reapplyStore };
  }

  const preview = (app, session, body) => {
    const call = request(app).post("/api/v4/mst-assignments/reapply/preview");
    return (session ? call.set(headers(session)) : call).send(body);
  };
  const apply = (app, session, body) => {
    const call = request(app).post("/api/v4/mst-assignments/reapply");
    return (session ? call.set(headers(session)) : call).send(body);
  };

  it("POST /reapply/preview: đăng nhập không cần mstEdit vẫn 200; response không lộ id tờ khai", async () => {
    const { app, reapplyStore } = createReapplyApp();
    const response = await preview(app, "session-staff", { msts: ["0999000011"], from: "2026-07-01", to: "2026-07-31" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ok: true,
      data: {
        total: 6,
        willChange: 2,
        unchanged: 3,
        skippedNoAssignee: 1,
        skippedReviewed: 0,
        skippedManual: 0,
        skippedOperatorDecision: 0,
        manualOverridden: 0,
        samples: PLAN.samples,
      },
    });
    expect(response.body.data).not.toHaveProperty("changes");
    expect(reapplyStore.previewReapply).toHaveBeenCalledWith({
      msts: ["0999000011"],
      from: "2026-07-01",
      to: "2026-07-31",
      includeManual: false,
    });
  });

  it("POST /reapply/preview: bỏ trống khoảng ngày thì from/to là null", async () => {
    const { app, reapplyStore } = createReapplyApp();
    const response = await preview(app, "session-staff", { msts: ["0999000011"] });

    expect(response.status).toBe(200);
    expect(reapplyStore.previewReapply).toHaveBeenCalledWith({ msts: ["0999000011"], from: null, to: null, includeManual: false });
  });

  it("POST /reapply/preview: chưa đăng nhập 401 (isPublicViewerRequest chỉ áp cho GET nên khách không xem trước được)", async () => {
    const { app, reapplyStore } = createReapplyApp();
    const response = await preview(app, null, { msts: ["0999000011"] });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("auth_required");
    expect(reapplyStore.previewReapply).not.toHaveBeenCalled();
  });

  it("POST /reapply: người có quyền lưu được, store nhận expectedWillChange và actor", async () => {
    const { app, reapplyStore } = createReapplyApp();
    const response = await apply(app, "session-manager", { msts: ["0999000011"], expectedWillChange: 2 });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true, data: { changed: 2 } });
    expect(reapplyStore.applyReapply).toHaveBeenCalledWith({
      msts: ["0999000011"],
      from: null,
      to: null,
      includeManual: false,
      expectedWillChange: 2,
      expectedChangeFingerprint: undefined,
      actor: "manager",
      now: expect.any(String),
    });
  });

  it("includeManual true đi qua cả preview lẫn apply tới store; giá trị không phải boolean bị từ chối 400", async () => {
    const { app, reapplyStore } = createReapplyApp();

    const previewed = await preview(app, "session-staff", { msts: ["0999000011"], includeManual: true });
    expect(previewed.status).toBe(200);
    expect(reapplyStore.previewReapply).toHaveBeenCalledWith({ msts: ["0999000011"], from: null, to: null, includeManual: true });

    const applied = await apply(app, "session-manager", { msts: ["0999000011"], expectedWillChange: 2, includeManual: true });
    expect(applied.status).toBe(200);
    expect(reapplyStore.applyReapply).toHaveBeenCalledWith(expect.objectContaining({ includeManual: true, expectedWillChange: 2 }));

    const rejected = await apply(app, "session-manager", { msts: ["0999000011"], expectedWillChange: 2, includeManual: "yes" });
    expect(rejected.status).toBe(400);
    expect(reapplyStore.applyReapply).toHaveBeenCalledTimes(1);
  });

  it("POST /reapply: thiếu quyền mstEdit 403, store không được gọi", async () => {
    const { app, reapplyStore } = createReapplyApp();
    const response = await apply(app, "session-staff", { msts: ["0999000011"], expectedWillChange: 2 });

    expect(response.status).toBe(403);
    expect(response.body.error).toEqual({ code: "forbidden", message: "Bạn không có quyền cập nhật gán MST." });
    expect(reapplyStore.applyReapply).not.toHaveBeenCalled();
  });

  it("POST /reapply: dữ liệu đã đổi từ lúc xem trước thì 409 reapply_stale giữ nguyên câu tiếng Việt", async () => {
    const { app, reapplyStore } = createReapplyApp();
    reapplyStore.applyReapply.mockRejectedValueOnce(
      new MstAssignmentsHttpError(409, "reapply_stale", "Dữ liệu đã thay đổi từ lúc xem trước. Xem lại rồi áp dụng."),
    );
    const response = await apply(app, "session-manager", { msts: ["0999000011"], expectedWillChange: 2 });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      ok: false,
      error: { code: "reapply_stale", message: "Dữ liệu đã thay đổi từ lúc xem trước. Xem lại rồi áp dụng." },
    });
  });

  it("body 0 hoặc 501 MST: 400 ở cả preview lẫn apply", async () => {
    const { app, reapplyStore } = createReapplyApp();
    const tooMany = Array.from({ length: 501 }, (_, index) => `0999000${`${index}`.padStart(4, "0")}`);

    for (const msts of [[], tooMany]) {
      const previewResponse = await preview(app, "session-staff", { msts });
      expect(previewResponse.status).toBe(400);
      expect(previewResponse.body.error.code).toBe("invalid_request");

      const applyResponse = await apply(app, "session-manager", { msts, expectedWillChange: 0 });
      expect(applyResponse.status).toBe(400);
      expect(applyResponse.body.error.code).toBe("invalid_request");
    }
    expect(reapplyStore.previewReapply).not.toHaveBeenCalled();
    expect(reapplyStore.applyReapply).not.toHaveBeenCalled();
  });

  it("không có reapplyStore (chế độ SQLite): 501 not_supported kèm câu tiếng Việt", async () => {
    const { app } = createReapplyApp({ withStore: false });
    const previewResponse = await preview(app, "session-staff", { msts: ["0999000011"] });
    expect(previewResponse.status).toBe(501);
    expect(previewResponse.body.error).toEqual({ code: "not_supported", message: "Chức năng này cần cơ sở dữ liệu PostgreSQL." });

    const applyResponse = await apply(app, "session-manager", { msts: ["0999000011"], expectedWillChange: 0 });
    expect(applyResponse.status).toBe(501);
    expect(applyResponse.body.error).toEqual({ code: "not_supported", message: "Chức năng này cần cơ sở dữ liệu PostgreSQL." });
  });
});
