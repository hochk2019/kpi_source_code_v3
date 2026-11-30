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
