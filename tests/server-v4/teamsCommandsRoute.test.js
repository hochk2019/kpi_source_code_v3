import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

import {
  ADMIN_ROLE,
  DEFAULT_ROLE,
  MANAGER_ROLE,
  getPermissionTemplate,
} from "../../packages/domain/src/accountRoles.js";
import { PUBLIC_VIEWER_ENV } from "../../server-v4/src/modules/auth/publicViewer.ts";
import { buildV4App } from "../../server-v4/src/index.ts";
import { teamsModule } from "../../server-v4/src/modules/teams/teams.module.ts";

const SAMPLE_ROSTER = {
  version: 1,
  teams: [
    {
      id: "t1",
      name: "Tổ 1",
      lead: "m1",
      members: [{ id: "m1", name: "Minh", aliases: ["minh tv"] }],
    },
  ],
  departed: [],
};

describe("server-v4 teams commands routes", () => {
  const originalViewerEnv = process.env[PUBLIC_VIEWER_ENV];

  afterEach(() => {
    if (originalViewerEnv === undefined) {
      delete process.env[PUBLIC_VIEWER_ENV];
    } else {
      process.env[PUBLIC_VIEWER_ENV] = originalViewerEnv;
    }
  });

  it("POST /commands trả 401 khi chưa đăng nhập", async () => {
    const app = buildTestApp();

    const response = await request(app)
      .post("/api/v4/teams/commands")
      .send({ expectedRevision: 1, command: { type: "createTeam", name: "Tổ mới" } });

    expect(response.status).toBe(401);
    expect(response.body.error).toMatchObject({ code: "auth_required" });
  });

  it("POST /commands trả 403 khi tài khoản không có quyền quản lý tổ", async () => {
    const app = buildTestApp();

    const response = await request(app)
      .post("/api/v4/teams/commands")
      .set(sessionHeaders("session-staff"))
      .send({ expectedRevision: 1, command: { type: "createTeam", name: "Tổ mới" } });

    expect(response.status).toBe(403);
    expect(response.body.error).toMatchObject({ code: "forbidden" });
  });

  it("POST /commands hợp lệ gọi store.applyCommand với actor, today, now và trả kết quả", async () => {
    const store = createCommandsStore();
    const app = buildTestApp({ store });

    const response = await request(app)
      .post("/api/v4/teams/commands")
      .set(sessionHeaders("session-manager"))
      .send({ expectedRevision: 3, command: { type: "createTeam", name: "Tổ mới" } });

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.data).toMatchObject({
      roster: SAMPLE_ROSTER,
      mstSync: { status: "synced" },
      declarations: 0,
    });
    expect(store.applyCommand).toHaveBeenCalledTimes(1);
    const input = store.applyCommand.mock.calls[0][0];
    expect(input.command).toEqual({ type: "createTeam", name: "Tổ mới" });
    expect(input.expectedRevision).toBe(3);
    expect(input.actor).toBe("manager");
    expect(input.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(typeof input.now).toBe("string");
  });

  it("POST /commands trả 501 khi store không hỗ trợ lệnh", async () => {
    const app = buildTestApp({ store: createStoreWithoutCommands() });

    const response = await request(app)
      .post("/api/v4/teams/commands")
      .set(sessionHeaders("session-manager"))
      .send({ expectedRevision: 1, command: { type: "createTeam", name: "Tổ mới" } });

    expect(response.status).toBe(501);
    expect(response.body.error).toMatchObject({
      code: "not_supported",
      message: "Tính năng Tổ đội mới chỉ dùng được khi máy chủ chạy PostgreSQL.",
    });
  });

  it("POST /commands từ chối kiểu lệnh lạ (zod)", async () => {
    const app = buildTestApp();

    const response = await request(app)
      .post("/api/v4/teams/commands")
      .set(sessionHeaders("session-manager"))
      .send({ expectedRevision: 1, command: { type: "dropEverything" } });

    expect(response.status).toBe(400);
    expect(response.body.ok).toBe(false);
  });

  it("POST /commands từ chối khi thiếu expectedRevision (zod)", async () => {
    const app = buildTestApp();

    const response = await request(app)
      .post("/api/v4/teams/commands")
      .set(sessionHeaders("session-manager"))
      .send({ command: { type: "createTeam", name: "Tổ mới" } });

    expect(response.status).toBe(400);
    expect(response.body.ok).toBe(false);
  });

  it("POST /commands: TeamPlanError của store thành { ok: false, error: { code, message } } kèm status", async () => {
    const store = createCommandsStore();
    const { TeamPlanError } = await import("../../server-v4/src/modules/teams/teamRosterPlan.ts");
    store.applyCommand.mockRejectedValueOnce(new TeamPlanError(409, "roster_stale", "Dữ liệu tổ đội vừa thay đổi. Tải lại trang rồi thử lại."));
    const app = buildTestApp({ store });

    const response = await request(app)
      .post("/api/v4/teams/commands")
      .set(sessionHeaders("session-manager"))
      .send({ expectedRevision: 1, command: { type: "createTeam", name: "Tổ mới" } });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      ok: false,
      error: { code: "roster_stale", message: "Dữ liệu tổ đội vừa thay đổi. Tải lại trang rồi thử lại." },
    });
  });

  it("POST /move-preview hợp lệ trả willChange và skippedReviewed", async () => {
    const store = createCommandsStore();
    const app = buildTestApp({ store });

    const response = await request(app)
      .post("/api/v4/teams/move-preview")
      .set(sessionHeaders("session-manager"))
      .send({ memberId: "m1", toTeamId: "t2", from: "2026-11-01" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true, data: { willChange: 2, skippedReviewed: 1 } });
    expect(store.previewMove).toHaveBeenCalledWith({ memberId: "m1", toTeamId: "t2", from: "2026-11-01" });
  });

  it("POST /move-preview trả 401 khi chưa đăng nhập", async () => {
    const app = buildTestApp();

    const response = await request(app)
      .post("/api/v4/teams/move-preview")
      .send({ memberId: "m1", toTeamId: "t2", from: "2026-11-01" });

    expect(response.status).toBe(401);
    expect(response.body.error).toMatchObject({ code: "auth_required" });
  });

  it("GET /history trả danh sách sự kiện và nextBefore với giới hạn mặc định 50", async () => {
    const store = createCommandsStore();
    const app = buildTestApp({ store });

    const response = await request(app)
      .get("/api/v4/teams/history")
      .set(sessionHeaders("session-manager"));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ok: true,
      data: {
        events: [
          { id: 7, type: "team_created", payload: { teamId: "t2", name: "Tổ 2" }, actor: "manager", at: "2026-12-01T09:00:00.000Z" },
        ],
        nextBefore: 7,
      },
    });
    expect(store.readHistory).toHaveBeenCalledWith({ limit: 50, before: null });
  });

  it("GET /history từ chối limit 0 (zod)", async () => {
    const app = buildTestApp();

    const response = await request(app)
      .get("/api/v4/teams/history?limit=0")
      .set(sessionHeaders("session-manager"));

    expect(response.status).toBe(400);
    expect(response.body.ok).toBe(false);
  });

  it("khách chỉ-xem đọc được GET /history khi cờ public viewer bật", async () => {
    process.env[PUBLIC_VIEWER_ENV] = "true";
    const store = createCommandsStore();
    const app = buildTestApp({ store });

    const response = await request(app).get("/api/v4/teams/history");

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
  });

  it("GET /history trả 401 khi chưa đăng nhập và cờ public viewer tắt", async () => {
    delete process.env[PUBLIC_VIEWER_ENV];
    const app = buildTestApp();

    const response = await request(app).get("/api/v4/teams/history");

    expect(response.status).toBe(401);
    expect(response.body.error).toMatchObject({ code: "auth_required" });
  });

  // --- A2 (spec team-roster-manager-dates, design 2.6): chỉ quản trị viên được sửa ngày ---
  it("POST /commands changePeriodStart bởi tài khoản teamsEdit không phải admin: 403 admin_required, store không được gọi", async () => {
    const store = createCommandsStore();
    const app = buildTestApp({ store });

    const response = await request(app)
      .post("/api/v4/teams/commands")
      .set(sessionHeaders("session-manager"))
      .send({
        expectedRevision: 1,
        command: { type: "changePeriodStart", memberId: "m1", from: "2026-12-01", newFrom: "2026-11-20", updateDeclarations: true, expectedDeclarations: 0 },
      });

    expect(response.status).toBe(403);
    expect(response.body.error).toMatchObject({
      code: "admin_required",
      message: 'Bạn cần quyền "Thao tác dữ liệu nâng cao" để sửa ngày.',
    });
    expect(store.applyCommand).not.toHaveBeenCalled();
  });

  it("POST /commands changeLeaveDate bởi tài khoản teamsEdit không phải admin: 403 admin_required, store không được gọi", async () => {
    const store = createCommandsStore();
    const app = buildTestApp({ store });

    const response = await request(app)
      .post("/api/v4/teams/commands")
      .set(sessionHeaders("session-manager"))
      .send({
        expectedRevision: 1,
        command: { type: "changeLeaveDate", memberId: "m1", leftOn: "2026-11-30", newLeftOn: "2026-12-05" },
      });

    expect(response.status).toBe(403);
    expect(response.body.error).toMatchObject({
      code: "admin_required",
      message: 'Bạn cần quyền "Thao tác dữ liệu nâng cao" để sửa ngày.',
    });
    expect(store.applyCommand).not.toHaveBeenCalled();
  });

  it("POST /commands changePeriodStart bởi admin: 200, store.applyCommand được gọi đúng lệnh", async () => {
    const store = createCommandsStore();
    const app = buildTestApp({ store });

    const response = await request(app)
      .post("/api/v4/teams/commands")
      .set(sessionHeaders("session-admin"))
      .send({
        expectedRevision: 3,
        command: { type: "changePeriodStart", memberId: "m1", from: "2026-12-01", newFrom: "2026-11-20", updateDeclarations: true, expectedDeclarations: 0 },
      });

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(store.applyCommand).toHaveBeenCalledTimes(1);
    expect(store.applyCommand.mock.calls[0][0].command.type).toBe("changePeriodStart");
  });

  it("POST /commands moveMember bởi tài khoản teamsEdit không phải admin vẫn 200 (hành vi cũ không đổi)", async () => {
    const store = createCommandsStore();
    const app = buildTestApp({ store });

    const response = await request(app)
      .post("/api/v4/teams/commands")
      .set(sessionHeaders("session-manager"))
      .send({
        expectedRevision: 3,
        command: { type: "moveMember", memberId: "m1", toTeamId: "t2", from: "2026-11-01", updateDeclarations: true, expectedDeclarations: 0 },
      });

    expect(response.status).toBe(200);
    expect(store.applyCommand).toHaveBeenCalledTimes(1);
  });

  it("POST /date-change-preview bởi admin: 200 với đủ năm trường từ store", async () => {
    const store = createCommandsStore();
    const app = buildTestApp({ store });

    const response = await request(app)
      .post("/api/v4/teams/date-change-preview")
      .set(sessionHeaders("session-admin"))
      .send({ memberId: "m1", from: "2026-12-01", newFrom: "2026-11-20" });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ok: true,
      data: { willChange: 3, skippedReviewed: 1, fromDate: "2026-11-20", toDate: "2026-11-30", toTeam: "Tổ 2" },
    });
    expect(store.previewDateChange).toHaveBeenCalledWith({ memberId: "m1", from: "2026-12-01", newFrom: "2026-11-20" });
  });

  it("POST /date-change-preview bởi tài khoản teamsEdit không phải admin: 403 admin_required, store không được gọi", async () => {
    const store = createCommandsStore();
    const app = buildTestApp({ store });

    const response = await request(app)
      .post("/api/v4/teams/date-change-preview")
      .set(sessionHeaders("session-manager"))
      .send({ memberId: "m1", from: "2026-12-01", newFrom: "2026-11-20" });

    expect(response.status).toBe(403);
    expect(response.body.error).toMatchObject({
      code: "admin_required",
      message: 'Bạn cần quyền "Thao tác dữ liệu nâng cao" để sửa ngày.',
    });
    expect(store.previewDateChange).not.toHaveBeenCalled();
  });

  // --- admin-area-upgrade P2 (design 3.3): sửa ngày cần dataOverride hoặc accountManage ---
  it("P2: manager có teamsEdit + dataOverride gọi changePeriodStart qua được kiểm tra quyền", async () => {
    const store = createCommandsStore();
    const app = buildTestApp({ store });

    const response = await request(app)
      .post("/api/v4/teams/commands")
      .set(sessionHeaders("session-managerdo"))
      .send({
        expectedRevision: 1,
        command: { type: "changePeriodStart", memberId: "m1", from: "2026-12-01", newFrom: "2026-11-20", updateDeclarations: true, expectedDeclarations: 0 },
      });

    expect(response.status).toBe(200);
    expect(store.applyCommand).toHaveBeenCalledTimes(1);
  });

  it("P2: admin chỉ có teamsEdit (không dataOverride, không accountManage) bị 403 admin_required kèm câu P2", async () => {
    const store = createCommandsStore();
    const app = buildTestApp({ store });

    const response = await request(app)
      .post("/api/v4/teams/commands")
      .set(sessionHeaders("session-adminno"))
      .send({
        expectedRevision: 1,
        command: { type: "changePeriodStart", memberId: "m1", from: "2026-12-01", newFrom: "2026-11-20", updateDeclarations: true, expectedDeclarations: 0 },
      });

    expect(response.status).toBe(403);
    expect(response.body.error).toMatchObject({
      code: "admin_required",
      message: 'Bạn cần quyền "Thao tác dữ liệu nâng cao" để sửa ngày.',
    });
    expect(store.applyCommand).not.toHaveBeenCalled();
  });

  it("P2: manager có dataOverride xem trước đổi ngày được; admin không có quyền ghi đè bị chặn", async () => {
    const store = createCommandsStore();
    const app = buildTestApp({ store });

    const allowed = await request(app)
      .post("/api/v4/teams/date-change-preview")
      .set(sessionHeaders("session-managerdo"))
      .send({ memberId: "m1", from: "2026-12-01", newFrom: "2026-11-20" });
    expect(allowed.status).toBe(200);

    const denied = await request(app)
      .post("/api/v4/teams/date-change-preview")
      .set(sessionHeaders("session-adminno"))
      .send({ memberId: "m1", from: "2026-12-01", newFrom: "2026-11-20" });
    expect(denied.status).toBe(403);
    expect(denied.body.error).toMatchObject({ code: "admin_required" });
  });

  it("POST /date-change-preview trả 401 khi chưa đăng nhập", async () => {
    const app = buildTestApp();

    const response = await request(app)
      .post("/api/v4/teams/date-change-preview")
      .send({ memberId: "m1", from: "2026-12-01", newFrom: "2026-11-20" });

    expect(response.status).toBe(401);
    expect(response.body.error).toMatchObject({ code: "auth_required" });
  });

  it("POST /date-change-preview thiếu newFrom: 400 (zod)", async () => {
    const app = buildTestApp();

    const response = await request(app)
      .post("/api/v4/teams/date-change-preview")
      .set(sessionHeaders("session-admin"))
      .send({ memberId: "m1", from: "2026-12-01" });

    expect(response.status).toBe(400);
    expect(response.body.ok).toBe(false);
  });

  it("GET /overview bởi admin: canEditDates true", async () => {
    const app = buildTestApp();

    const response = await request(app)
      .get("/api/v4/teams/overview")
      .set(sessionHeaders("session-admin"));

    expect(response.status).toBe(200);
    expect(response.body.data.canEditDates).toBe(true);
  });

  it("GET /overview bởi tài khoản teamsEdit không phải admin: canEditDates false", async () => {
    const app = buildTestApp();

    const response = await request(app)
      .get("/api/v4/teams/overview")
      .set(sessionHeaders("session-manager"));

    expect(response.status).toBe(200);
    expect(response.body.data.canEdit).toBe(true);
    expect(response.body.data.canEditDates).toBe(false);
  });
});

const TEST_CSRF_TOKEN = "test-csrf-token";

function sessionHeaders(sessionToken) {
  return {
    Cookie: `kpi_session=${sessionToken}; kpi_csrf=${TEST_CSRF_TOKEN}`,
    "X-CSRF-Token": TEST_CSRF_TOKEN,
  };
}

function buildTestApp({ store = createCommandsStore(), authStore = createAuthStore() } = {}) {
  return buildV4App({
    modules: [teamsModule],
    persistence: {
      mode: "postgres",
      sourceKind: "relational-store",
      teamsReader: createReader(),
      teamsStore: store,
      authStore,
      dispose: async () => {},
    },
  });
}

function createReader() {
  return {
    getSourceKind: () => "relational-store",
    getHotPathKeys: () => [],
    getLegacyDbFile: () => null,
    readTeamRoster: vi.fn(async () => clone(SAMPLE_ROSTER)),
  };
}

function createCommandsStore() {
  return {
    writeRoster: vi.fn(async (roster) => clone(roster)),
    writeRosterWithSync: vi.fn(async (roster) => ({ roster: clone(roster), mstSync: { status: "synced", updatedRows: 0, historyCount: 0 } })),
    applyCommand: vi.fn(async () => ({
      roster: clone(SAMPLE_ROSTER),
      revision: 4,
      mstSync: { status: "synced", updatedRows: 0, historyCount: 0 },
      declarations: 0,
    })),
    previewMove: vi.fn(async () => ({ willChange: 2, skippedReviewed: 1 })),
    previewDateChange: vi.fn(async () => ({ willChange: 3, skippedReviewed: 1, fromDate: "2026-11-20", toDate: "2026-11-30", toTeam: "Tổ 2" })),
    readHistory: vi.fn(async () => ({
      events: [
        { id: 7, type: "team_created", payload: { teamId: "t2", name: "Tổ 2" }, actor: "manager", at: "2026-12-01T09:00:00.000Z" },
      ],
      nextBefore: 7,
    })),
    readOverviewFacts: vi.fn(async () => ({ runningMst: [], staffCounts: [] })),
  };
}

function createStoreWithoutCommands() {
  return {
    writeRoster: vi.fn(async (roster) => clone(roster)),
    writeRosterWithSync: vi.fn(async (roster) => ({ roster: clone(roster), mstSync: { status: "synced", updatedRows: 0, historyCount: 0 } })),
  };
}

function createAuthStore() {
  const accounts = [
    createAccount({ username: "manager", role: MANAGER_ROLE, name: "Manager User" }),
    createAccount({ username: "staff", role: DEFAULT_ROLE, name: "Staff User" }),
    createAccount({ username: "admin", role: ADMIN_ROLE, name: "Admin User" }),
    createAccount({ username: "managerdo", role: MANAGER_ROLE, name: "Manager Data Override", permissions: { dataOverride: true } }),
    createAccount({ username: "adminno", role: ADMIN_ROLE, name: "Admin No Override", permissions: { dataOverride: false, accountManage: false } }),
  ];
  const sessions = new Map([
    ["session-manager", { token: "session-manager", username: "manager", createdAt: Date.now(), expiresAt: Date.now() + 60_000 }],
    ["session-staff", { token: "session-staff", username: "staff", createdAt: Date.now(), expiresAt: Date.now() + 60_000 }],
    ["session-admin", { token: "session-admin", username: "admin", createdAt: Date.now(), expiresAt: Date.now() + 60_000 }],
    ["session-managerdo", { token: "session-managerdo", username: "managerdo", createdAt: Date.now(), expiresAt: Date.now() + 60_000 }],
    ["session-adminno", { token: "session-adminno", username: "adminno", createdAt: Date.now(), expiresAt: Date.now() + 60_000 }],
  ]);

  return {
    async listAccounts() {
      return clone(accounts);
    },
    async saveAccounts() {},
    async readSession(token) {
      return clone(sessions.get(token) ?? null);
    },
    async createSession(username) {
      const session = { token: `session-${username}`, username, createdAt: Date.now(), expiresAt: Date.now() + 60_000 };
      sessions.set(session.token, session);
      return clone(session);
    },
    async deleteSession(token) {
      sessions.delete(token);
    },
    async deleteSessionsForUser(username) {
      for (const [token, session] of sessions.entries()) {
        if (session.username === username) sessions.delete(token);
      }
    },
  };
}

function createAccount({ username, role, name, permissions }) {
  return {
    username,
    passwordHash: "unused-for-route-tests",
    role,
    name,
    permissions: permissions ? { ...getPermissionTemplate(role), ...permissions } : getPermissionTemplate(role),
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


describe("server-v4 teams commands — kind nhóm quản lý (manager-dates 5.1)", () => {
  it("POST /commands createTeam với kind management: kind tới được store.applyCommand nguyên vẹn", async () => {
    const store = createCommandsStore();
    const app = buildTestApp({ store });

    const response = await request(app)
      .post("/api/v4/teams/commands")
      .set(sessionHeaders("session-manager"))
      .send({ expectedRevision: 3, command: { type: "createTeam", name: "Ban quản lý", kind: "management" } });

    expect(response.status).toBe(200);
    const input = store.applyCommand.mock.calls[0][0];
    expect(input.command).toEqual({ type: "createTeam", name: "Ban quản lý", kind: "management" });
  });

  it("POST /commands createTeam không kind: vẫn qua được như cũ", async () => {
    const store = createCommandsStore();
    const app = buildTestApp({ store });

    const response = await request(app)
      .post("/api/v4/teams/commands")
      .set(sessionHeaders("session-manager"))
      .send({ expectedRevision: 3, command: { type: "createTeam", name: "Tổ mới" } });

    expect(response.status).toBe(200);
    expect(store.applyCommand.mock.calls[0][0].command).toEqual({ type: "createTeam", name: "Tổ mới" });
  });
});
