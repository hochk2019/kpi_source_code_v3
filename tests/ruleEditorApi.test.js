import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fetchRuleEditorCatalog,
  fetchRuleEditorTestDeclarations,
  simulateRuleImpactOnServer,
  simulateRuleTimelineImpactOnServer,
} from "@/lib/ruleEditorApi.js";

afterEach(() => vi.unstubAllGlobals());

describe("API trang Quy tắc KPI", () => {
  it("đọc danh mục doanh nghiệp và giấy phép từ phản hồi HTTP thật", async () => {
    const data = {
      companyOptions: [{ value: "2300782217", hint: "SANCHINE" }],
      licenseOptions: [{ value: "ZK02", count: 2 }],
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ ok: true, data })));
    await expect(fetchRuleEditorCatalog()).resolves.toEqual(data);
  });

  it("báo lỗi tải danh mục khi máy chủ trả lỗi thay vì hiện danh sách rỗng", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      ok: false, error: { code: "auth_required", message: "Bạn cần đăng nhập." },
    }, { status: 401 })));
    await expect(fetchRuleEditorCatalog()).rejects.toMatchObject({ status: 401, code: "auth_required" });
  });

  it("đọc tờ khai thử và kết quả xem trước KPI từ phản hồi HTTP", async () => {
    const rows = [{ so_tk: "108081093520" }];
    const impact = { impact: { totalBefore: 5, totalAfter: 7 }, warnings: ["Có thay đổi"] };
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ ok: true, data: { rows } }))
      .mockResolvedValueOnce(Response.json({ ok: true, data: impact }))
      .mockResolvedValueOnce(Response.json({ ok: true, data: impact }));
    vi.stubGlobal("fetch", fetch);
    await expect(fetchRuleEditorTestDeclarations(10, "0104498189")).resolves.toEqual(rows);
    await expect(simulateRuleImpactOnServer({ draftRule: { id: "rule-v2" } })).resolves.toEqual(impact);
    await expect(simulateRuleTimelineImpactOnServer({ effectiveFrom: "2026-01-01" })).resolves.toEqual(impact);
    expect(fetch.mock.calls[0][0]).toContain("test-declarations?limit=10&q=0104498189");
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ draftRule: { id: "rule-v2" } });
    expect(JSON.parse(fetch.mock.calls[2][1].body)).toMatchObject({ impactMode: "save", effectiveFrom: "2026-01-01" });
  });
});
