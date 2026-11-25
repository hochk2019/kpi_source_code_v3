import { describe, expect, it, vi } from "vitest";
import request from "supertest";

import { DEFAULT_ROLE, MANAGER_ROLE, getPermissionTemplate } from "../../packages/domain/src/accountRoles.js";
import { buildV4App } from "../../server-v4/src/index.ts";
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

  function createApp({ withStore = true } = {}) {
    const store = {
      applyChanges: vi.fn(async () => ({ created: 1, updated: 0, deleted: 0, historyCount: 3, rows: [row()] })),
      syncCompanyNames: vi.fn(async () => ({ updated: 2, rows: [row({ company: "Tên mới" })] })),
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
          readHistoryEntries: vi.fn(async () => HISTORY),
        },
        ...(withStore ? { mstAssignmentsStore: store } : {}),
        teamsReader: createTeamsReader(),
        authStore,
        projections: createProjectionPersistence(),
        dispose: async () => {},
      },
    });
    return { app, store };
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
    expect(routes).toEqual(["GET /", "GET /resolve", "POST /batch", "POST /company-sync", "GET /history"]);
  });
});
