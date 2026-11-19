import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/dataImporter/useDataImporterCoMismatches.js", () => ({
  default: vi.fn(),
}));

vi.mock("@/components/dataImporter/useDataImporterWorkflowSession.js", () => ({
  default: vi.fn(),
}));

import useDataImporterCoMismatches from "@/components/dataImporter/useDataImporterCoMismatches.js";
import useDataImporterSessionSyncBundle from "@/components/dataImporter/useDataImporterSessionSyncBundle.js";
import useDataImporterWorkflowSession from "@/components/dataImporter/useDataImporterWorkflowSession.js";

describe("useDataImporterSessionSyncBundle", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    useDataImporterCoMismatches.mockReturnValue({
      coMismatchKeySet: new Set(["a_1"]),
      handleRefreshCoDiscrepancy: vi.fn(),
    });

    useDataImporterWorkflowSession.mockReturnValue({
      loadSavedRows: vi.fn(),
      summaryCards: [{ label: "alerts" }],
    });
  });

  it("merges the C/O mismatch set with the workflow session result", () => {
    const props = {
      actor: "sam",
      canReviewAlerts: true,
      mode: "saved",
      rawRows: [{ id: "row-1" }],
      fetchWithAuth: vi.fn(),
    };

    const { result } = renderHook(() => useDataImporterSessionSyncBundle(props));

    expect(useDataImporterCoMismatches).toHaveBeenCalledWith({
      fetchWithAuth: props.fetchWithAuth,
    });
    expect(useDataImporterWorkflowSession).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: "sam",
        fetchWithAuth: props.fetchWithAuth,
      }),
    );

    expect(result.current.coMismatchKeySet.has("a_1")).toBe(true);
    expect(result.current.loadSavedRows).toBe(
      useDataImporterWorkflowSession.mock.results[0].value.loadSavedRows,
    );
    expect(result.current.summaryCards).toEqual([{ label: "alerts" }]);
  });
});
