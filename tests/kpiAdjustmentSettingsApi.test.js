import { describe, expect, it, vi } from "vitest";

import {
  KPI_ADJUSTMENT_SETTINGS_ROUTE,
  buildSettingsMergePatch,
  putKpiAdjustmentSettings,
} from "@/lib/kpiAdjustments/settingsApi.js";

const auto = (enabled = false, note = null) => ({ enabled, note, updatedAt: null, updatedBy: null });

// Áp merge patch giống `applyObjectPatch` của server-v4 (null = xóa, object = gộp, rỗng thì bỏ).
function applyPatch(target, patch) {
  const next = { ...target };
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete next[key];
    else if (value && typeof value === "object" && !Array.isArray(value)) {
      const nested = applyPatch(next[key] && typeof next[key] === "object" ? next[key] : {}, value);
      if (Object.keys(nested).length) next[key] = nested;
      else delete next[key];
    } else next[key] = value;
  }
  return next;
}

describe("buildSettingsMergePatch", () => {
  it("sends only changed fields, null for removed fields and nested nulls for removed categories", () => {
    const before = {
      categories: {
        support_misc: { defaultMode: "dynamic", modeUnits: { dynamic: 0.2, fixed: 10 } },
        license_support: { licensePoints: { ZB03: 1.5 } },
      },
      autoApprove: auto(),
    };
    const after = {
      categories: {
        support_misc: { modeUnits: { dynamic: 0.2, fixed: 12 } },
      },
      autoApprove: auto(),
    };

    expect(buildSettingsMergePatch(before, after)).toEqual({
      categories: {
        support_misc: { defaultMode: null, modeUnits: { fixed: 12 } },
        license_support: { licensePoints: { ZB03: null } },
      },
    });
  });

  it("includes autoApprove only when enabled or note changes", () => {
    const base = { categories: {}, autoApprove: auto(false, null) };
    expect(buildSettingsMergePatch(base, { categories: {}, autoApprove: auto(false, null) })).toEqual({ categories: {} });
    expect(buildSettingsMergePatch(base, { categories: {}, autoApprove: auto(true, null) })).toEqual({
      categories: {},
      autoApprove: { enabled: true, note: null },
    });
    expect(buildSettingsMergePatch(base, { categories: {}, autoApprove: auto(false, "x") }).autoApprove).toEqual({
      enabled: false,
      note: "x",
    });
  });

  it("applied with server merge semantics turns the old categories into the new ones", () => {
    const before = {
      support_misc: { defaultUnit: 3, modeUnits: { fixed: 10, dynamic: 2 } },
      license_support: { licensePoints: { ZB03: 1.5 } },
    };
    const after = {
      support_misc: { modeUnits: { fixed: 11 } },
      tax_refund_customer: { extraUnitPoints: 0.75 },
    };
    const patch = buildSettingsMergePatch({ categories: before, autoApprove: auto() }, { categories: after, autoApprove: auto() });
    expect(applyPatch(before, patch.categories)).toEqual(after);
  });
});

describe("putKpiAdjustmentSettings", () => {
  it("PUTs the patch to the v4 settings route and returns the saved document", async () => {
    const doc = { categories: {}, autoApprove: auto(true) };
    const fetchFn = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ok: true, data: doc }) }));

    await expect(putKpiAdjustmentSettings({ autoApprove: { enabled: true, note: null } }, { fetchFn })).resolves.toEqual(doc);
    expect(fetchFn).toHaveBeenCalledWith(KPI_ADJUSTMENT_SETTINGS_ROUTE, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ autoApprove: { enabled: true, note: null } }),
    });
  });

  it("throws the server message on failure and a generic message without a body", async () => {
    const forbidden = vi.fn(async () => ({
      ok: false,
      status: 403,
      json: async () => ({ ok: false, error: { code: "forbidden", message: "Bạn không có quyền." } }),
    }));
    await expect(putKpiAdjustmentSettings({}, { fetchFn: forbidden })).rejects.toThrow("Bạn không có quyền.");

    const broken = vi.fn(async () => ({ ok: false, status: 502, json: async () => { throw new Error("no json"); } }));
    await expect(putKpiAdjustmentSettings({}, { fetchFn: broken })).rejects.toThrow("HTTP 502");
  });

  it("returns null when the response has no settings document", async () => {
    const fetchFn = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) }));
    await expect(putKpiAdjustmentSettings({}, { fetchFn })).resolves.toBeNull();
  });
});
