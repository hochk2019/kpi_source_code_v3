import { describe, expect, it, vi } from "vitest";

import { KPI_ADJUSTMENT_SETTINGS_KEY } from "@/lib/kpiAdjustments/constants.js";
import {
  createKpiAdjustmentSettingsStore,
  normalizeAutoApproveSettings,
} from "@/lib/kpiAdjustments/settings.js";

function normalizeStr(value) {
  return String(value ?? "").trim();
}

function roundAdjustmentPoint(value, precision = 2) {
  if (!Number.isFinite(value)) return value;
  const factor = 10 ** precision;
  return Math.round(value * factor) / factor;
}

function createSettingsHarness(initialState = {}) {
  const storage = new Map(Object.entries(initialState));
  const refreshSharedKeys = vi.fn();
  const pushAuditLog = vi.fn();

  // đổi có chủ đích: v4-save-paths 5.10 (không còn ghi dự phòng qua setItem; lưu qua saveSettingsRemote rồi cập nhật cache)
  const saveSettingsRemote = vi.fn(async () => null);
  const store = createKpiAdjustmentSettingsStore({
    getItem: (key) => storage.get(key) ?? null,
    refreshSharedKeys,
    pushAuditLog,
    normalizeStr,
    roundAdjustmentPoint,
    saveSettingsRemote,
    updateCachedItem: (key, value) => storage.set(key, value),
  });

  return {
    getStoredJson: (key) => storage.get(key),
    pushAuditLog,
    refreshSharedKeys,
    saveSettingsRemote,
    store,
  };
}

describe("kpiAdjustment settings helpers", () => {
  it("normalizes auto approve note and actor fields", () => {
    expect(
      normalizeAutoApproveSettings(
        {
          enabled: true,
          note: "  Duyet nhanh  ",
          updatedAt: "2026-04-02T10:00:00.000Z",
          updatedBy: "  lead  ",
        },
        { normalizeStr },
      ),
    ).toEqual({
      enabled: true,
      note: "Duyet nhanh",
      updatedAt: "2026-04-02T10:00:00.000Z",
      updatedBy: "lead",
    });
  });

  it("returns builtin defaults when storage is empty", () => {
    const { store } = createSettingsHarness();

    const settings = store.getKpiAdjustmentSettings();

    expect(settings.autoApprove).toEqual({
      enabled: false,
      note: null,
      updatedAt: null,
      updatedBy: null,
    });
    expect(settings.categories.tax_refund_customer).toEqual(
      expect.objectContaining({
        extraUnitPoints: 0.5,
      }),
    );
  });

  it("merges settings patches and records audit side effects", async () => {
    const { getStoredJson, pushAuditLog, saveSettingsRemote, store } = createSettingsHarness({
      [KPI_ADJUSTMENT_SETTINGS_KEY]: JSON.stringify({
        categories: {
          support_misc: {
            defaultMode: "dynamic",
            modeUnits: { dynamic: 0.2 },
          },
        },
        autoApprove: {
          enabled: false,
          note: null,
          updatedAt: null,
          updatedBy: null,
        },
      }),
    });

    const result = await store.saveKpiAdjustmentSettings(
      {
        categories: {
          support_misc: {
            modeUnits: { fixed: "12" },
          },
          tax_refund_customer: {
            extraUnitPoints: "0.75",
          },
        },
        autoApprove: {
          enabled: true,
          note: "  Duyet tu dong  ",
        },
      },
      {
        actor: "admin",
        permissions: { adjustApprove: true },
      },
    );

    expect(result.categories.support_misc).toEqual({
      defaultMode: "dynamic",
      modeUnits: {
        dynamic: 0.2,
        fixed: 12,
      },
    });
    expect(result.categories.tax_refund_customer).toEqual({
      extraUnitPoints: 0.75,
    });
    expect(result.autoApprove).toEqual(
      expect.objectContaining({
        enabled: true,
        note: "Duyet tu dong",
        updatedBy: "admin",
      }),
    );

    expect(JSON.parse(getStoredJson(KPI_ADJUSTMENT_SETTINGS_KEY))).toEqual(
      expect.objectContaining({
        categories: expect.objectContaining({
          support_misc: expect.objectContaining({
            defaultMode: "dynamic",
          }),
        }),
        autoApprove: expect.objectContaining({
          enabled: true,
          note: "Duyet tu dong",
        }),
        updatedBy: "admin",
      }),
    );
    expect(saveSettingsRemote).toHaveBeenCalledTimes(1);
    expect(pushAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "kpi.adjustment.defaults",
        meta: expect.objectContaining({
          autoApprove: true,
        }),
      }),
    );
  });

  it("saves through the v4 settings API and caches the server document", async () => {
    const storage = new Map([[KPI_ADJUSTMENT_SETTINGS_KEY, JSON.stringify({
      categories: { support_misc: { defaultMode: "dynamic", modeUnits: { dynamic: 0.2 } } },
      autoApprove: { enabled: false, note: null },
    })]]);
    const setItem = vi.fn();
    const serverDoc = {
      categories: { support_misc: { defaultMode: "dynamic", modeUnits: { dynamic: 0.2, fixed: 12 } } },
      autoApprove: { enabled: true, note: null, updatedAt: "2026-11-21T00:00:00.000Z", updatedBy: "admin" },
      updatedAt: "2026-11-21T00:00:00.000Z",
      updatedBy: "admin",
    };
    const saveSettingsRemote = vi.fn(async () => serverDoc);
    const store = createKpiAdjustmentSettingsStore({
      getItem: (key) => storage.get(key) ?? null,
      setItem,
      refreshSharedKeys: vi.fn(),
      pushAuditLog: vi.fn(),
      normalizeStr,
      roundAdjustmentPoint,
      saveSettingsRemote,
      updateCachedItem: (key, value) => storage.set(key, value),
    });

    const result = await store.saveKpiAdjustmentSettings(
      { categories: { support_misc: { modeUnits: { fixed: "12" } } }, autoApprove: { enabled: true } },
      { actor: "admin", permissions: { adjustApprove: true } },
    );

    expect(setItem).not.toHaveBeenCalled();
    expect(saveSettingsRemote).toHaveBeenCalledWith({
      categories: { support_misc: { modeUnits: { fixed: 12 } } },
      autoApprove: { enabled: true, note: null },
    });
    expect(JSON.parse(storage.get(KPI_ADJUSTMENT_SETTINGS_KEY))).toEqual(serverDoc);
    expect(result.autoApprove.enabled).toBe(true);
    expect(store.getKpiAdjustmentSettings().categories.support_misc.modeUnits).toEqual({ dynamic: 0.2, fixed: 12 });
  });

  it("propagates a failed v4 save and keeps the cached settings", async () => {
    const original = JSON.stringify({ categories: {}, autoApprove: { enabled: false, note: null } });
    const storage = new Map([[KPI_ADJUSTMENT_SETTINGS_KEY, original]]);
    const store = createKpiAdjustmentSettingsStore({
      getItem: (key) => storage.get(key) ?? null,
      setItem: vi.fn(),
      refreshSharedKeys: vi.fn(),
      pushAuditLog: vi.fn(),
      normalizeStr,
      roundAdjustmentPoint,
      saveSettingsRemote: vi.fn(async () => { throw new Error("HTTP 403"); }),
      updateCachedItem: (key, value) => storage.set(key, value),
    });

    await expect(
      store.saveKpiAdjustmentSettings({ autoApprove: { enabled: true } }, { actor: "admin", permissions: { adjustApprove: true } }),
    ).rejects.toThrow("HTTP 403");
    expect(storage.get(KPI_ADJUSTMENT_SETTINGS_KEY)).toBe(original);
  });
});

describe("kpiAdjustment settings: không ghi dự phòng (v4-save-paths 5.10)", () => {
  it("thiếu saveSettingsRemote thì báo lỗi, không ghi cache", async () => {
    const setItem = vi.fn();
    const updateCachedItem = vi.fn();
    const store = createKpiAdjustmentSettingsStore({
      getItem: () => null,
      setItem,
      refreshSharedKeys: vi.fn(),
      pushAuditLog: vi.fn(),
      normalizeStr,
      roundAdjustmentPoint,
      updateCachedItem,
    });

    await expect(
      store.saveKpiAdjustmentSettings({ autoApprove: { enabled: true } }, { actor: "admin", permissions: { adjustApprove: true } }),
    ).rejects.toThrow("saveSettingsRemote chưa được cấu hình.");
    expect(setItem).not.toHaveBeenCalled();
    expect(updateCachedItem).not.toHaveBeenCalled();
  });
});
