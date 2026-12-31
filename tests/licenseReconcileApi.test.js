import { describe, expect, it, vi } from "vitest";

import { createLicenseReconcileApi } from "@/components/dataImporter/reconcile/licenseReconcileApi.js";

describe("licenseReconcileApi", () => {
  it("gửi mã xác nhận đúng lượt xem trước kể cả khi số tờ thay đổi bằng nhau", async () => {
    const request = vi.fn().mockResolvedValue({ ok: true });
    const api = createLicenseReconcileApi({ request });
    const input = { keys: ["30933642290_"], expectedWillChange: 1, previewToken: "stored-preview" };
    await api.applyReconcile(input);
    expect(request).toHaveBeenCalledWith("POST", "/api/v4/declarations/reconcile", input);
  });

  it("previewReconcile gọi POST đúng URL với khoảng ngày", async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, willChange: 0 });
    const api = createLicenseReconcileApi({ request });
    await api.previewReconcile({ from: "2026-11-01", to: "2026-11-30" });
    expect(request).toHaveBeenCalledWith("POST", "/api/v4/declarations/reconcile/preview", {
      from: "2026-11-01",
      to: "2026-11-30",
    });
  });

  it("previewReconcile bỏ trống ngày thì không gửi trường đó; includeManual chỉ gửi khi true", async () => {
    const request = vi.fn().mockResolvedValue({ ok: true });
    const api = createLicenseReconcileApi({ request });
    await api.previewReconcile({ includeManual: true });
    expect(request).toHaveBeenCalledWith("POST", "/api/v4/declarations/reconcile/preview", {
      includeManual: true,
    });
    request.mockClear();
    await api.previewReconcile({ from: "", to: "", includeManual: false });
    expect(request).toHaveBeenCalledWith("POST", "/api/v4/declarations/reconcile/preview", {});
  });

  it("applyReconcile gọi POST đúng URL kèm expectedWillChange", async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, summary: { changed: 3 } });
    const api = createLicenseReconcileApi({ request });
    await api.applyReconcile({ from: "2026-11-01", expectedWillChange: 3, includeManual: true });
    expect(request).toHaveBeenCalledWith("POST", "/api/v4/declarations/reconcile", {
      from: "2026-11-01",
      expectedWillChange: 3,
      includeManual: true,
    });
  });

  it("lỗi từ request giữ nguyên status, code, message", async () => {
    const failure = Object.assign(new Error("Dữ liệu đã thay đổi."), { status: 409, code: "preview_stale" });
    const request = vi.fn().mockRejectedValue(failure);
    const api = createLicenseReconcileApi({ request });
    const error = await api.applyReconcile({ expectedWillChange: 1 }).catch((err) => err);
    expect(error.status).toBe(409);
    expect(error.code).toBe("preview_stale");
    expect(error.message).toBe("Dữ liệu đã thay đổi.");
  });
});
