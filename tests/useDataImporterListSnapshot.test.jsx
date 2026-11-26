import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import useDataImporterListSnapshot from "@/components/dataImporter/useDataImporterListSnapshot.js";
import useDataImporterCoMismatches from "@/components/dataImporter/useDataImporterCoMismatches.js";

function jsonResponse(payload, ok = true) {
  return { ok, status: ok ? 200 : 500, json: async () => payload };
}

describe("useDataImporterListSnapshot", () => {
  it("loads ECUS config (lastRun/lastSummary) and alerts on mount", async () => {
    const fetchWithAuth = vi.fn(async (url) => {
      if (url.endsWith("/ecus-config")) {
        return jsonResponse({ config: { lastRun: "2026-03-10T00:00:00.000Z", lastSummary: { fetched: 3 } } });
      }
      if (url.endsWith("/alerts")) {
        return jsonResponse({ alerts: [{ id: "a1" }], summary: { outstanding: 1, totalTracked: 4 } });
      }
      throw new Error(`unexpected ${url}`);
    });

    const { result } = renderHook(() => useDataImporterListSnapshot({ fetchWithAuth }));

    await waitFor(() => expect(result.current.alertEntries).toEqual([{ id: "a1" }]));
    expect(result.current.alertSummary).toEqual({ outstanding: 1, totalTracked: 4 });
    expect(result.current.syncConfig.lastSummary).toEqual({ fetched: 3 });
  });

  it("keeps defaults when requests fail", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchWithAuth = vi.fn(async () => jsonResponse({}, false));

    const { result } = renderHook(() => useDataImporterListSnapshot({ fetchWithAuth }));

    await waitFor(() => expect(fetchWithAuth).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.alertLoading).toBe(false));
    expect(result.current.syncConfig).toBeNull();
    expect(result.current.alertEntries).toEqual([]);
    errorSpy.mockRestore();
  });

  it("syncConfigEnabled=false: chỉ tải alerts, không gọi ecus-config (khách/không quyền sync)", async () => {
    const fetchWithAuth = vi.fn(async (url) => {
      if (url.endsWith("/alerts")) {
        return jsonResponse({ alerts: [], summary: { outstanding: 0, totalTracked: 0 } });
      }
      throw new Error(`unexpected ${url}`);
    });

    const { result } = renderHook(() =>
      useDataImporterListSnapshot({ fetchWithAuth, syncConfigEnabled: false }),
    );

    await waitFor(() => expect(fetchWithAuth).toHaveBeenCalledTimes(1));
    expect(fetchWithAuth.mock.calls[0][0]).toContain("/alerts");
    expect(result.current.syncConfig).toBeNull();

    await result.current.fetchSyncConfig();
    expect(fetchWithAuth).toHaveBeenCalledTimes(1);
  });
});

describe("useDataImporterCoMismatches", () => {
  it("exposes mismatch keys from the latest C/O discrepancy state and refreshes on demand", async () => {
    const fetchWithAuth = vi.fn(async () =>
      jsonResponse({ state: { mismatches: [{ key: "1_0" }, { key: "2_0" }, {}] } }),
    );

    const { result } = renderHook(() => useDataImporterCoMismatches({ fetchWithAuth }));

    await waitFor(() => expect(result.current.coMismatchKeySet.size).toBe(2));
    expect(result.current.coMismatchKeySet.has("1_0")).toBe(true);

    await result.current.handleRefreshCoDiscrepancy();
    expect(fetchWithAuth).toHaveBeenCalledTimes(2);
  });

  it("enabled=false: không fetch trạng thái C/O (khách/không quyền sync)", async () => {
    const fetchWithAuth = vi.fn(async () =>
      jsonResponse({ state: { mismatches: [{ key: "1_0" }] } }),
    );

    const { result } = renderHook(() =>
      useDataImporterCoMismatches({ fetchWithAuth, enabled: false }),
    );

    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(fetchWithAuth).not.toHaveBeenCalled();
    expect(result.current.coMismatchKeySet.size).toBe(0);

    await result.current.handleRefreshCoDiscrepancy();
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });
});
