import { describe, expect, it, vi } from "vitest";
import { createHqAgencyCatalogApi } from "../src/lib/hqAgencyCatalogApi.js";
import { requestV4Json, V4WriteError } from "../src/lib/v4WriteRequest.js";

describe("hq agency catalog api client", () => {
  it("gọi đúng các route CRUD", async () => {
    const request = vi.fn().mockResolvedValue({ item: { id: "1" } });
    const api = createHqAgencyCatalogApi({ request });
    const values = { taxCode: "0999000021", fullName: "Công ty", shortName: "" };

    await api.list();
    await api.create(values);
    await api.update("id có space", values);
    await api.remove("id có space");

    expect(request.mock.calls).toEqual([
      ["GET", "/api/v4/hq-agencies/catalog"],
      ["POST", "/api/v4/hq-agencies/catalog", values],
      ["PUT", "/api/v4/hq-agencies/catalog/id%20c%C3%B3%20space", values],
      ["DELETE", "/api/v4/hq-agencies/catalog/id%20c%C3%B3%20space"],
    ]);
  });

  it("tổng quan, bổ sung nhanh, gán lại đại lý của MST (rỗng thì gỡ hẳn) — spec agency-machine-triage", async () => {
    const request = vi.fn().mockResolvedValue({});
    const api = createHqAgencyCatalogApi({ request });

    await api.overview();
    await api.seedInUse();
    await api.seedInUse(["FEG"]);
    await api.saveBinding({ mst: "0100000001", company: "Công ty A", agents: ["JNB", "KORNET"] });
    await api.saveBinding({ mst: "0100000001", company: "Công ty A", agents: [] });
    await api.addBinding({ mst: "0100000001", company: "", agent: "FCL" });

    expect(request.mock.calls).toEqual([
      ["GET", "/api/v4/hq-agencies/catalog/overview"],
      ["POST", "/api/v4/hq-agencies/catalog/seed-in-use", {}],
      ["POST", "/api/v4/hq-agencies/catalog/seed-in-use", { labels: ["FEG"] }],
      ["POST", "/api/v4/hq-agencies", { mst: "0100000001", company: "Công ty A", agents: ["JNB", "KORNET"] }],
      ["DELETE", "/api/v4/hq-agencies/0100000001"],
      ["POST", "/api/v4/hq-agencies", { mst: "0100000001", company: "", agents: ["FCL"], merge: true }],
    ]);
  });

  it("giữ status, code, message và details của lỗi server", async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: false,
      status: 409,
      json: async () => ({
        ok: false,
        error: {
          code: "hq_agency_duplicate_label",
          message: 'Đã có đại lý dùng tên "FCL" trên tờ khai.',
          details: { label: "FCL" },
        },
      }),
    });
    const api = createHqAgencyCatalogApi({
      request: (method, url, body) => requestV4Json(method, url, body, { fetchFn }),
    });

    await expect(api.create({})).rejects.toMatchObject({
      name: "V4WriteError",
      status: 409,
      code: "hq_agency_duplicate_label",
      message: 'Đã có đại lý dùng tên "FCL" trên tờ khai.',
      details: { label: "FCL" },
    });
    await expect(api.create({})).rejects.toBeInstanceOf(V4WriteError);
  });
});
