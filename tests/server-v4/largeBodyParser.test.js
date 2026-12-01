import { describe, expect, it } from "vitest";
import request from "supertest";

import { buildV4App } from "../../server-v4/src/index.ts";
import { declarationsModule } from "../../server-v4/src/modules/declarations/declarations.module.ts";
import { SESSION_COOKIE_NAME } from "../../server-v4/src/modules/auth/authShared.ts";

const FILE_COMMIT = "/api/v4/declarations/imports/file-commit";
const FILE_PREVIEW = "/api/v4/declarations/imports/file-preview";
const OTHER_ROUTE = "/api/v4/declarations/imports/ecus-commit";
const COOKIE = `${SESSION_COOKIE_NAME}=session-1`;

function createApp() {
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
      declarationsStore: {},
      authStore: {},
      dispose: async () => {},
    },
  });
}

function jsonOfSize(bytes) {
  return JSON.stringify({ pad: "x".repeat(bytes) });
}

function post(app, path, body, withCookie = true) {
  const req = request(app).post(path).set("Content-Type", "application/json");
  if (withCookie) req.set("Cookie", COOKIE);
  return req.send(body);
}

describe("largeBodyParser", () => {
  it("accepts a 2MB body on file-commit and file-preview (not 413)", async () => {
    const app = createApp();
    const body = jsonOfSize(2 * 1024 * 1024);
    expect((await post(app, FILE_COMMIT, body)).status).not.toBe(413);
    expect((await post(app, FILE_PREVIEW, body)).status).not.toBe(413);
  });

  it("rejects a body over 8MB with a Vietnamese JSON 413", async () => {
    const res = await post(createApp(), FILE_COMMIT, jsonOfSize(9 * 1024 * 1024));
    expect(res.status).toBe(413);
    expect(res.body).toEqual({
      ok: false,
      error: {
        code: "payload_too_large",
        message: "Dữ liệu gửi lên vượt giới hạn 8 MB. Vui lòng tách file thành nhiều phần nhỏ hơn.",
      },
    });
  });

  it("returns 401 auth_required without a session cookie", async () => {
    const res = await post(createApp(), FILE_COMMIT, jsonOfSize(1024), false);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("auth_required");
    expect(res.body.error.message).toBe("Bạn cần đăng nhập để import tờ khai từ file Excel.");
  });

  it("keeps the default 100KB limit on other routes and names that limit (not 8 MB)", async () => {
    const res = await post(createApp(), OTHER_ROUTE, jsonOfSize(200 * 1024));
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("payload_too_large");
    expect(res.body.error.message).toBe(
      "Dữ liệu gửi lên vượt giới hạn 100 KB. Vui lòng chia thành nhiều lần lưu nhỏ hơn rồi thử lại.",
    );
  });

  it("returns 400 invalid_json for malformed JSON", async () => {
    const res = await post(createApp(), FILE_COMMIT, "{not json");
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      ok: false,
      error: {
        code: "invalid_json",
        message: "Dữ liệu gửi lên không đúng định dạng JSON.",
      },
    });
  });
});
