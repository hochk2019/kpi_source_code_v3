import { describe, expect, it, vi } from "vitest";
import request from "supertest";

import { DEFAULT_ROLE, MANAGER_ROLE, getPermissionTemplate } from "../../packages/domain/src/accountRoles.js";
import { buildV4App } from "../../server-v4/src/index.ts";
import { kpiRulesModule } from "../../server-v4/src/modules/kpi-rules/kpi-rules.module.ts";

// Spec unknown-type-codes R2.1 + design mục 4: GET /api/v4/kpi-rules/unknown-type-codes.

const RULES = {
  version: 2,
  activeId: "active",
  sets: [
    {
      id: "active",
      name: "Active",
      updatedAt: "2026-12-01T00:00:00.000Z",
      groups: { g1: { key: "g1", title: "Nhóm 1", codes: ["A11"], base: 1, perItem: 0, tiers: [] } },
      license: { defaultPoints: 0, codePoints: [], exclude: { codes: [], agencies: [] } },
      bonuses: { co: { enabled: false, points: 0, perLine: 0 } },
    },
  ],
  timeline: [],
};

function buildApp({ counts } = {}) {
  const readTypeCodeCounts = vi.fn(async () =>
    counts ?? [
      { code: "A11", ymd: "2026-12-01", count: 40 },
      { code: "E54", ymd: "2026-12-09", count: 1 },
      { code: "X99", ymd: "2026-11-02", count: 2 },
      { code: "X99", ymd: "2026-11-20", count: 3 },
    ],
  );
  const app = buildV4App({
    modules: [kpiRulesModule],
    persistence: {
      mode: "postgres",
      sourceKind: "relational-store",
      kpiRulesReader: {
        getSourceKind: () => "relational-store",
        getHotPathKeys: () => [],
        getLegacyDbFile: () => null,
        readRuleCollection: vi.fn(async () => JSON.parse(JSON.stringify(RULES))),
      },
      typeCodeCountsSource: { readTypeCodeCounts },
      authStore: createAuthStore(),
      dispose: async () => {},
    },
  });
  return { app, readTypeCodeCounts };
}

describe("GET /api/v4/kpi-rules/unknown-type-codes", () => {
  it("401 khi chưa đăng nhập", async () => {
    const { app } = buildApp();
    const response = await request(app).get("/api/v4/kpi-rules/unknown-type-codes");
    expect(response.status).toBe(401);
  });

  it("403 với tài khoản không có quyền sửa quy tắc", async () => {
    const { app, readTypeCodeCounts } = buildApp();
    const response = await request(app).get("/api/v4/kpi-rules/unknown-type-codes").set(sessionHeaders("session-staff"));
    expect(response.status).toBe(403);
    expect(readTypeCodeCounts).not.toHaveBeenCalled();
  });

  it("200 với danh sách mã chưa phân loại đã sắp xếp và tổng số tờ", async () => {
    const { app } = buildApp();
    const response = await request(app).get("/api/v4/kpi-rules/unknown-type-codes").set(sessionHeaders("session-manager"));
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ok: true,
      total: 6,
      items: [
        { code: "X99", count: 5, firstDate: "2026-11-02", lastDate: "2026-11-20" },
        { code: "E54", count: 1, firstDate: "2026-12-09", lastDate: "2026-12-09" },
      ],
    });
  });

  it("nguồn đếm lỗi thì trả 500 có thông báo, không làm sập máy chủ", async () => {
    const { app, readTypeCodeCounts } = buildApp();
    readTypeCodeCounts.mockRejectedValueOnce(new Error("db down"));
    const response = await request(app).get("/api/v4/kpi-rules/unknown-type-codes").set(sessionHeaders("session-manager"));
    expect(response.status).toBe(500);
    expect(response.body.ok).toBe(false);
    const again = await request(app).get("/api/v4/kpi-rules/unknown-type-codes").set(sessionHeaders("session-manager"));
    expect(again.status).toBe(200);
  });
});

const TEST_CSRF_TOKEN = "test-csrf-token";

function sessionHeaders(sessionToken) {
  return { Cookie: `kpi_session=${sessionToken}; kpi_csrf=${TEST_CSRF_TOKEN}`, "X-CSRF-Token": TEST_CSRF_TOKEN };
}

function createAccount(username, role) {
  return {
    username,
    passwordHash: "unused-for-route-tests",
    role,
    name: username,
    permissions: getPermissionTemplate(role),
    memberId: null,
    memberName: null,
    teamId: null,
    teamName: null,
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
}

function createAuthStore() {
  const accounts = [createAccount("manager", MANAGER_ROLE), createAccount("staff", DEFAULT_ROLE)];
  const sessions = new Map(
    ["manager", "staff"].map((username) => [
      `session-${username}`,
      { token: `session-${username}`, username, createdAt: Date.now(), expiresAt: Date.now() + 60_000 },
    ]),
  );
  return {
    async listAccounts() {
      return JSON.parse(JSON.stringify(accounts));
    },
    async saveAccounts() {},
    async readSession(token) {
      const session = sessions.get(token);
      return session ? { ...session } : null;
    },
    async createSession() {
      return null;
    },
    async deleteSession() {},
    async deleteSessionsForUser() {},
  };
}
