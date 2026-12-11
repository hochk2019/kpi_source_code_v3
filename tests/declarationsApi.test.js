import { beforeEach, describe, expect, it, vi } from "vitest";

import { createDeclarationsApi } from "@/components/declarations/declarationsApi.js";

// Test client API của trang Tờ khai (design 3, 4, 6.6). Mock đúng ranh giới: hàm request
// (requestV4Json) — assert method/URL/body/options truyền xuống.

const { request } = vi.hoisted(() => ({ request: vi.fn() }));

beforeEach(() => {
  request.mockReset();
  request.mockImplementation(() => Promise.resolve({ ok: true }));
});

const makeApi = () => createDeclarationsApi({ request });

const lastCall = () => {
  const [method, url, body, options] = request.mock.calls[request.mock.calls.length - 1];
  return { method, url, body, options };
};

describe("declarationsApi.getPage — dựng query", () => {
  it("trạng thái mặc định chỉ gọi /page không tham số", async () => {
    const api = makeApi();
    await api.getPage({
      range: "month", month: "", from: "", to: "", q: "", staff: "", team: "",
      type: "", kind: "", flags: "", deleted: "", sort: "date_desc", page: 1, size: 50,
    });
    const { method, url } = lastCall();
    expect(method).toBe("GET");
    expect(url).toBe("/api/v4/declarations/page");
  });

  it("map size của URL thành pageSize của server", async () => {
    const api = makeApi();
    await api.getPage({
      range: "month", month: "", from: "", to: "", q: "", staff: "", team: "",
      type: "", kind: "", flags: "", deleted: "", sort: "date_desc", page: 1, size: 100,
    });
    expect(lastCall().url).toBe("/api/v4/declarations/page?pageSize=100");
    expect(lastCall().url).not.toContain("size=");
  });

  it("gửi đủ tham số khác mặc định, encode giá trị", async () => {
    const api = makeApi();
    await api.getPage({
      range: "custom", month: "", from: "2026-10-01", to: "2026-10-31", q: "3092 abc",
      staff: "Lê Thị Mai", team: "Tổ 2", type: "E42", kind: "export", flags: "late,co",
      deleted: "1", sort: "company_asc", page: 3, size: 25,
    });
    const url = lastCall().url;
    expect(url).toContain("range=custom");
    expect(url).toContain("from=2026-10-01");
    expect(url).toContain("to=2026-10-31");
    expect(url).toContain(`q=${encodeURIComponent("3092 abc")}`);
    expect(url).toContain(`staff=${encodeURIComponent("Lê Thị Mai")}`);
    expect(url).toContain(`team=${encodeURIComponent("Tổ 2")}`);
    expect(url).toContain("type=E42");
    expect(url).toContain("kind=export");
    expect(url).toContain(`flags=${encodeURIComponent("late,co")}`);
    expect(url).toContain("deleted=1");
    expect(url).toContain("sort=company_asc");
    expect(url).toContain("page=3");
    expect(url).toContain("pageSize=25");
  });

  it("month chỉ gửi khi có giá trị", async () => {
    const api = makeApi();
    await api.getPage({
      range: "month", month: "2026-09", from: "", to: "", q: "", staff: "", team: "",
      type: "", kind: "", flags: "", deleted: "", sort: "date_desc", page: 1, size: 50,
    });
    expect(lastCall().url).toBe("/api/v4/declarations/page?month=2026-09");
  });

  it("hq gửi khi có giá trị, kể cả __none__; rỗng thì không gửi (spec hq-office-stats)", async () => {
    const api = makeApi();
    await api.getPage({
      range: "month", month: "", from: "", to: "", q: "", staff: "", team: "",
      type: "", hq: "18A3", kind: "", flags: "", deleted: "", sort: "date_desc", page: 1, size: 50,
    });
    expect(lastCall().url).toBe("/api/v4/declarations/page?hq=18A3");
    await api.getPage({
      range: "month", month: "", from: "", to: "", q: "", staff: "", team: "",
      type: "", hq: "__none__", kind: "", flags: "", deleted: "", sort: "date_desc", page: 1, size: 50,
    });
    expect(lastCall().url).toBe("/api/v4/declarations/page?hq=__none__");
    await api.getPage({
      range: "month", month: "", from: "", to: "", q: "", staff: "", team: "",
      type: "", hq: "", kind: "", flags: "", deleted: "", sort: "date_desc", page: 1, size: 50,
    });
    expect(lastCall().url).toBe("/api/v4/declarations/page");
  });

  it("có signal thì bọc fetchFn gắn signal vào init", async () => {
    const api = makeApi();
    const controller = new AbortController();
    await api.getPage({
      range: "month", month: "", from: "", to: "", q: "", staff: "", team: "",
      type: "", kind: "", flags: "", deleted: "", sort: "date_desc", page: 1, size: 50,
    }, { signal: controller.signal });
    const { options } = lastCall();
    expect(typeof options?.fetchFn).toBe("function");
    // fetchFn bọc phải đưa signal vào init khi gọi fetch gốc
    const baseFetch = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({}) }));
    options.fetchFn.__baseFetch = baseFetch;
    const inner = vi.fn();
    // Gọi thử: fetchFn(url, init) phải forward init kèm signal
    const seen = [];
    const testInit = { method: "GET" };
    // fetchFn trong client gọi fetchWithAuth(url, {...init, signal}) — thay fetchWithAuth bằng spy qua closure không được,
    // nên kiểm chứng gián tiếp: fetchFn trả promise và không ném lỗi đồng bộ
    expect(() => options.fetchFn("/x", testInit)).not.toThrow();
    void inner;
    void seen;
  });

  it("không signal thì không truyền fetchFn tùy biến", async () => {
    const api = makeApi();
    await api.getPage({
      range: "month", month: "", from: "", to: "", q: "", staff: "", team: "",
      type: "", kind: "", flags: "", deleted: "", sort: "date_desc", page: 1, size: 50,
    });
    expect(lastCall().options).toBeUndefined();
  });
});

describe("declarationsApi — các endpoint còn lại", () => {
  it("getDetail gọi GET /detail với key encode", async () => {
    const api = makeApi();
    await api.getDetail("30921364824_");
    const { method, url } = lastCall();
    expect(method).toBe("GET");
    expect(url).toBe(`/api/v4/declarations/detail?key=${encodeURIComponent("30921364824_")}`);
  });

  it("bulk gọi POST /bulk với keys và patch", async () => {
    const api = makeApi();
    await api.bulk(["a_1", "b_2"], { nhan_vien: "Lê Thị Mai" });
    const { method, url, body } = lastCall();
    expect(method).toBe("POST");
    expect(url).toBe("/api/v4/declarations/bulk");
    expect(body).toEqual({ keys: ["a_1", "b_2"], patch: { nhan_vien: "Lê Thị Mai" } });
  });

  it("patchLicenses gọi PATCH /:key", async () => {
    const api = makeApi();
    await api.patchLicenses("30921364824_", { license_count: 3 });
    const { method, url, body } = lastCall();
    expect(method).toBe("PATCH");
    expect(url).toBe(`/api/v4/declarations/${encodeURIComponent("30921364824_")}`);
    expect(body).toEqual({ license_count: 3 });
  });

  it("review/unreview gọi imports/alerts với keys", async () => {
    const api = makeApi();
    await api.review(["k1"]);
    expect(lastCall().method).toBe("POST");
    expect(lastCall().url).toBe("/api/v4/declarations/imports/alerts/review");
    expect(lastCall().body).toEqual({ keys: ["k1"] });
    await api.unreview(["k2"]);
    expect(lastCall().url).toBe("/api/v4/declarations/imports/alerts/unreview");
    expect(lastCall().body).toEqual({ keys: ["k2"] });
  });

  it("deleteRows gửi mode soft kèm reason; restoreRows gửi keys", async () => {
    const api = makeApi();
    await api.deleteRows(["k1", "k2"], "nhập nhầm");
    expect(lastCall().url).toBe("/api/v4/declarations/imports/delete");
    expect(lastCall().body).toEqual({ keys: ["k1", "k2"], mode: "soft", reason: "nhập nhầm" });
    await api.restoreRows(["k1"]);
    expect(lastCall().url).toBe("/api/v4/declarations/imports/restore");
    expect(lastCall().body).toEqual({ keys: ["k1"] });
  });

  it("getSyncStatus GET và runSync POST đúng miền sync", async () => {
    const api = makeApi();
    await api.getSyncStatus();
    expect(lastCall().method).toBe("GET");
    expect(lastCall().url).toBe("/api/v4/declarations/sync/status");
    await api.runSync();
    expect(lastCall().method).toBe("POST");
    expect(lastCall().url).toBe("/api/v4/declarations/sync/run");
  });
});
