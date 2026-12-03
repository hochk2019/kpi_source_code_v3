import { afterEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

import {
  ADMIN_ROLE,
  DEFAULT_ROLE,
  MANAGER_ROLE,
  getPermissionTemplate,
} from "../../packages/domain/src/accountRoles.js";
import { buildV4App } from "../../server-v4/src/index.ts";
import { PUBLIC_VIEWER_ENV } from "../../server-v4/src/modules/auth/publicViewer.ts";
import { teamsModule } from "../../server-v4/src/modules/teams/teams.module.ts";
import { LEGACY_BUSINESS_HOT_PATH_KEYS } from "../../server-v4/src/persistence/businessSnapshotReader.ts";

describe("server-v4 postgres teams route wiring", () => {
  it("routes team roster reads through the async persistence seam without requiring a raw sync runtime reader", async () => {
    const teamsReader = {
      getSourceKind: () => "dual-write",
      getHotPathKeys: () => LEGACY_BUSINESS_HOT_PATH_KEYS,
      getLegacyDbFile: () => ":memory:",
      readTeamRoster: vi.fn(async () => ({
        version: 1,
        teams: [
          {
            id: "team-blue-team",
            name: "Blue Team",
            members: [
              { id: "team-blue-team-lan", name: "Lan" },
              { id: "custom-member", name: "Minh", notes: "Lead" },
            ],
          },
        ],
      })),
    };
    const app = buildV4App({
      dbFile: ":memory:",
      modules: [teamsModule],
      persistence: {
        mode: "postgres",
        sourceKind: "dual-write",
        declarationsReader: createDeclarationsReader(),
        kpiRulesReader: createKpiRulesReader(),
        mstAssignmentsReader: createMstAssignmentsReader(),
        teamsReader,
        projections: createProjectionPersistence(),
        dispose: async () => {},
      },
    });

    const response = await request(app).get("/api/v4/teams");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ok: true,
      data: {
        version: 1,
        teams: [
          {
            id: "team-blue-team",
            memberCount: 2,
            members: [
              { id: "team-blue-team-lan", name: "Lan" },
              { id: "custom-member", name: "Minh", notes: "Lead" },
            ],
            name: "Blue Team",
          },
        ],
      },
    });
    expect(teamsReader.readTeamRoster).toHaveBeenCalledTimes(1);
  });

  it("requires an authenticated session for team roster mutations", async () => {
    const runtime = createTeamsRuntimeStub();
    const app = buildV4App({
      modules: [teamsModule],
      persistence: {
        mode: "postgres",
        sourceKind: "relational-store",
        teamsReader: runtime.reader,
        teamsStore: runtime.store,
        authStore: createAuthStore([]),
        dispose: async () => {},
      },
    });

    const response = await request(app).put("/api/v4/teams").send({
      version: 1,
      teams: [],
    });

    expect(response.status).toBe(401);
    expect(response.body.error).toMatchObject({
      code: "auth_required",
    });
  });

  it("owns full-roster replacement behind session-backed teamsEdit permission", async () => {
    const runtime = createTeamsRuntimeStub({
      version: 1,
      teams: [
        {
          id: "team-red-team",
          name: "Red Team",
          members: [{ id: "team-red-team-hoa", name: "Hoa" }],
        },
      ],
    });
    const authStore = createAuthStore([
      createAccount({
        username: "manager",
        role: MANAGER_ROLE,
        name: "Manager User",
      }),
      createAccount({
        username: "staff",
        role: DEFAULT_ROLE,
        name: "Staff User",
      }),
    ]);
    const app = buildV4App({
      modules: [teamsModule],
      persistence: {
        mode: "postgres",
        sourceKind: "relational-store",
        teamsReader: runtime.reader,
        teamsStore: runtime.store,
        authStore,
        dispose: async () => {},
      },
    });

    const forbiddenResponse = await request(app)
      .put("/api/v4/teams")
      .set(sessionHeaders("session-staff"))
      .send({
        version: 1,
        teams: [{ name: "Forbidden Team", members: [] }],
      });

    expect(forbiddenResponse.status).toBe(403);
    expect(forbiddenResponse.body.error).toMatchObject({
      code: "forbidden",
    });

    const replaceResponse = await request(app)
      .put("/api/v4/teams")
      .set(sessionHeaders("session-manager"))
      .send({
        version: 1,
        teams: [
          {
            name: "Blue Team",
            members: [
              { name: "Minh", notes: "Lead" },
              { id: "custom-member", name: "Lan" },
            ],
          },
          {
            id: "ops",
            name: "Operations",
            members: [{ name: "Dung" }],
          },
        ],
      });

    expect(replaceResponse.status).toBe(200);
    expect(replaceResponse.body).toEqual({
      ok: true,
      data: {
        version: 1,
        teams: [
          {
            id: "team-blue-team",
            name: "Blue Team",
            memberCount: 2,
            members: [
              { id: "custom-member", name: "Lan" },
              { id: "team-blue-team-minh", name: "Minh", notes: "Lead" },
            ],
          },
          {
            id: "team-ops",
            name: "Operations",
            memberCount: 1,
            members: [{ id: "team-ops-dung", name: "Dung" }],
          },
        ],
      },
    });
    // đổi có chủ đích: v4-save-paths 8.9 (lưu Tổ đội kèm đồng bộ gán MST, ghi tên người thao tác)
    expect(runtime.store.writeRoster).not.toHaveBeenCalled();
    expect(runtime.store.writeRosterWithSync).toHaveBeenCalledTimes(1);
    expect(runtime.store.writeRosterWithSync.mock.calls[0][1]).toEqual({ actor: "manager" });
    expect(runtime.store.writeRosterWithSync.mock.calls[0][0]).toEqual({
      version: 1,
      teams: [
        {
          id: "team-blue-team",
          name: "Blue Team",
          members: [
            { id: "custom-member", name: "Lan" },
            { id: "team-blue-team-minh", name: "Minh", notes: "Lead" },
          ],
        },
        {
          id: "team-ops",
          name: "Operations",
          members: [{ id: "team-ops-dung", name: "Dung" }],
        },
      ],
    });

    const listResponse = await request(app).get("/api/v4/teams");

    expect(listResponse.status).toBe(200);
    expect(listResponse.body).toEqual(replaceResponse.body);
    expect(runtime.reader.readTeamRoster).toHaveBeenCalledTimes(1);
  });
});

describe("server-v4 teams overview route", () => {
  const originalViewerEnv = process.env[PUBLIC_VIEWER_ENV];

  afterEach(() => {
    if (originalViewerEnv === undefined) {
      delete process.env[PUBLIC_VIEWER_ENV];
    } else {
      process.env[PUBLIC_VIEWER_ENV] = originalViewerEnv;
    }
  });

  it("khách chỉ-xem đọc được overview: canEdit false và accountByMember null", async () => {
    process.env[PUBLIC_VIEWER_ENV] = "true";
    const app = buildOverviewApp();

    const response = await request(app).get("/api/v4/teams/overview");

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.data.canEdit).toBe(false);
    expect(response.body.data.accountByMember).toBeNull();
    expect(response.body.data.roster.teams[0].id).toBe("team-t1");
    expect(response.body.data.mstByMember).toEqual({});
    expect(response.body.data.attention).toBeDefined();
    expect(response.body.data.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("trả 401 khi chưa đăng nhập và cờ public viewer tắt", async () => {
    delete process.env[PUBLIC_VIEWER_ENV];
    const app = buildOverviewApp();

    const response = await request(app).get("/api/v4/teams/overview");

    expect(response.status).toBe(401);
    expect(response.body.error).toMatchObject({ code: "auth_required" });
  });

  it("tài khoản có accountManage nhận được accountByMember và membersWithoutAccount", async () => {
    const app = buildOverviewApp();

    const response = await request(app)
      .get("/api/v4/teams/overview")
      .set(sessionHeaders("session-admin"));

    expect(response.status).toBe(200);
    expect(response.body.data.canEdit).toBe(true);
    expect(response.body.data.accountByMember).toEqual({ m1: "minh.tv" });
    expect(response.body.data.attention.membersWithoutAccount).toEqual([
      { memberId: "m2", name: "Lan" },
    ]);
  });

  it("tài khoản teamsEdit nhưng không accountManage: canEdit true, accountByMember null", async () => {
    const app = buildOverviewApp();

    const response = await request(app)
      .get("/api/v4/teams/overview")
      .set(sessionHeaders("session-manager"));

    expect(response.status).toBe(200);
    expect(response.body.data.canEdit).toBe(true);
    expect(response.body.data.accountByMember).toBeNull();
  });

  it("store thiếu readOverviewFacts: vẫn 200 với mstByMember và các danh sách attention rỗng", async () => {
    process.env[PUBLIC_VIEWER_ENV] = "true";
    const app = buildOverviewApp({ stripFacts: true });

    const response = await request(app).get("/api/v4/teams/overview");

    expect(response.status).toBe(200);
    expect(response.body.data.roster.teams[0].id).toBe("team-t1");
    expect(response.body.data.mstByMember).toEqual({});
    expect(response.body.data.attention).toEqual({
      unknownStaff: [],
      departedWithMst: [],
      unknownMstStaff: [],
      teamsWithoutLead: [],
      membersWithoutAccount: [],
    });
  });
});

const OVERVIEW_ROSTER = {
  version: 1,
  teams: [
    {
      id: "t1",
      name: "Tổ 1",
      lead: "m1",
      members: [
        { id: "m1", name: "Minh", aliases: [] },
        { id: "m2", name: "Lan" },
      ],
    },
  ],
  departed: [],
};

function buildOverviewApp({ stripFacts = false } = {}) {
  const store = {
    writeRoster: vi.fn(async (roster) => clone(roster)),
    writeRosterWithSync: vi.fn(async (roster) => ({ roster: clone(roster), mstSync: { status: "synced", updatedRows: 0, historyCount: 0 } })),
    readOverviewFacts: vi.fn(async () => ({ runningMst: [], staffCounts: [] })),
  };
  if (stripFacts) {
    delete store.readOverviewFacts;
  }
  return buildV4App({
    modules: [teamsModule],
    persistence: {
      mode: "postgres",
      sourceKind: "relational-store",
      teamsReader: {
        getSourceKind: () => "relational-store",
        getHotPathKeys: () => [],
        getLegacyDbFile: () => null,
        readTeamRoster: vi.fn(async () => clone(OVERVIEW_ROSTER)),
      },
      teamsStore: store,
      authStore: createOverviewAuthStore(),
      dispose: async () => {},
    },
  });
}

function createOverviewAuthStore() {
  const accounts = [
    {
      ...createAccount({ username: "admin", role: ADMIN_ROLE, name: "Admin User" }),
      memberId: null,
    },
    {
      ...createAccount({ username: "manager", role: MANAGER_ROLE, name: "Manager User" }),
      memberId: null,
    },
    {
      ...createAccount({ username: "minh.tv", role: DEFAULT_ROLE, name: "Minh" }),
      memberId: "m1",
    },
  ];
  const sessions = new Map([
    ["session-admin", { token: "session-admin", username: "admin", createdAt: Date.now(), expiresAt: Date.now() + 60_000 }],
    ["session-manager", { token: "session-manager", username: "manager", createdAt: Date.now(), expiresAt: Date.now() + 60_000 }],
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

function createTeamsRuntimeStub(initialRoster = { version: 1, teams: [] }) {
  let roster = clone(initialRoster);

  return {
    reader: {
      getSourceKind: () => "relational-store",
      getHotPathKeys: () => [],
      getLegacyDbFile: () => null,
      readTeamRoster: vi.fn(async () => clone(roster)),
    },
    store: {
      writeRoster: vi.fn(async (nextRoster) => {
        roster = clone(nextRoster);
        return clone(roster);
      }),
      writeRosterWithSync: vi.fn(async (nextRoster) => {
        roster = clone(nextRoster);
        return { roster: clone(roster), mstSync: { status: "synced", updatedRows: 0, historyCount: 0 } };
      }),
    },
  };
}

function createAuthStore(accounts) {
  const sessions = new Map([
    [
      "session-manager",
      {
        token: "session-manager",
        username: "manager",
        createdAt: Date.now(),
        expiresAt: Date.now() + 60_000,
      },
    ],
    [
      "session-staff",
      {
        token: "session-staff",
        username: "staff",
        createdAt: Date.now(),
        expiresAt: Date.now() + 60_000,
      },
    ],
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

