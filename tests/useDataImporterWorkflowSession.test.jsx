import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/dataImporter/useDataImporterSavedSession.js", () => ({
  default: vi.fn(),
}));
vi.mock("@/components/dataImporter/useDataImporterListSnapshot.js", () => ({
  default: vi.fn(),
}));
vi.mock("@/components/dataImporter/useDataImporterReviewActions.js", () => ({
  default: vi.fn(),
}));
vi.mock("@/components/dataImporter/useDataImporterOverview.js", () => ({
  default: vi.fn(),
}));

import useDataImporterListSnapshot from "@/components/dataImporter/useDataImporterListSnapshot.js";
import useDataImporterOverview from "@/components/dataImporter/useDataImporterOverview.js";
import useDataImporterReviewActions from "@/components/dataImporter/useDataImporterReviewActions.js";
import useDataImporterSavedSession from "@/components/dataImporter/useDataImporterSavedSession.js";
import useDataImporterWorkflowSession from "@/components/dataImporter/useDataImporterWorkflowSession.js";

function createProps(overrides = {}) {
  return {
    actor: "guest",
    canReviewAlerts: true,
    hasUnsaved: false,
    mode: "saved",
    rawRows: [{ id: "row-1" }],
    selectedKeys: ["row-1"],
    showDeletedRows: false,
    fileRef: { current: { value: "" } },
    loadRules: vi.fn(),
    getDeclRows: vi.fn(),
    sortDeclRows: vi.fn((rows) => rows),
    ensureLicenseFields: vi.fn((row) => row),
    ensureCOFields: vi.fn((row) => row),
    updateBaselineSnapshot: vi.fn(),
    setRules: vi.fn(),
    setRawRows: vi.fn(),
    setRowSaveStatus: vi.fn(),
    setRowHistoryExpanded: vi.fn(),
    setRowHistoryEntries: vi.fn(),
    setMode: vi.fn(),
    setPage: vi.fn(),
    setQuery: vi.fn(),
    setSelectedFile: vi.fn(),
    setPreviewSource: vi.fn(),
    setSyncPreviewMeta: vi.fn(),
    setFilterNoStaff: vi.fn(),
    setFilterNoTeam: vi.fn(),
    setFilterDuplicate11: vi.fn(),
    setCoFilterMode: vi.fn(),
    setCoFilterMin: vi.fn(),
    setSelectedKeys: vi.fn(),
    setHasUnsaved: vi.fn(),
    fetchWithAuth: vi.fn(),
    refreshDeclRowsFromServer: vi.fn(),
    ensureEditableKeys: vi.fn((keys) => keys),
    keyOfRow: vi.fn((row) => row?.id ?? ""),
    formatDateRangeLabel: vi.fn(() => "range"),
    formatDisplayDate: vi.fn(() => "date"),
    ...overrides,
  };
}

describe("useDataImporterWorkflowSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    useDataImporterSavedSession.mockReturnValue({
      loadSavedRows: vi.fn(() => true),
    });

    useDataImporterListSnapshot.mockReturnValue({
      syncConfig: { lastRun: "2026-03-11T00:00:00.000Z" },
      alertSummary: { outstanding: 1 },
      alertEntries: [{ id: "alert-1" }],
      alertLoading: false,
      fetchSyncConfig: vi.fn(),
      fetchAlerts: vi.fn(),
    });

    useDataImporterReviewActions.mockReturnValue({
      handleRefreshAlerts: vi.fn(),
      handleMarkReviewed: vi.fn(),
      handleUnmarkReviewed: vi.fn(),
    });

    useDataImporterOverview.mockReturnValue({
      outstandingAlerts: [{ id: "alert-1" }],
      summaryCards: [{ label: "A" }],
      lastAlertEvaluated: "2026-03-11T00:00:00.000Z",
      syncLastRunLabel: "11/03",
      lastSyncSummary: { imported: 2 },
      lastSyncRangeLabel: "range",
      lastSyncRunAtLabel: "runAt",
    });
  });

  it("connects saved-session and list snapshot into review and overview hooks", () => {
    const props = createProps();

    const { result } = renderHook(() => useDataImporterWorkflowSession(props));

    const loadSavedRows = useDataImporterSavedSession.mock.results[0].value.loadSavedRows;
    const snapshot = useDataImporterListSnapshot.mock.results[0].value;

    expect(useDataImporterListSnapshot).toHaveBeenCalledWith({
      fetchWithAuth: props.fetchWithAuth,
      syncConfigEnabled: false,
    });
    expect(useDataImporterReviewActions).toHaveBeenCalledWith(
      expect.objectContaining({
        loadSavedRows,
        fetchAlerts: snapshot.fetchAlerts,
        refreshDeclRowsFromServer: props.refreshDeclRowsFromServer,
      }),
    );
    expect(useDataImporterOverview).toHaveBeenCalledWith(
      expect.objectContaining({
        alertSummary: { outstanding: 1 },
        alertEntries: [{ id: "alert-1" }],
        syncConfig: snapshot.syncConfig,
      }),
    );

    expect(result.current.loadSavedRows).toBe(loadSavedRows);
    expect(result.current.fetchAlerts).toBe(snapshot.fetchAlerts);
    expect(result.current.summaryCards).toEqual([{ label: "A" }]);
    expect(result.current.lastSyncSummary).toEqual({ imported: 2 });
  });

  it("canManageSync=true: truyền syncConfigEnabled xuống snapshot (quản lý sync)", () => {
    renderHook(() =>
      useDataImporterWorkflowSession(createProps({ canManageSync: true })),
    );

    expect(useDataImporterListSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ syncConfigEnabled: true }),
    );
  });

  it("does not expose legacy sync panel state", () => {
    const { result } = renderHook(() => useDataImporterWorkflowSession(createProps()));

    for (const key of [
      "syncForm",
      "handleRunSync",
      "handlePreviewSync",
      "handleResumeSync",
      "applyRangePreset",
      "syncHistory",
    ]) {
      expect(result.current).not.toHaveProperty(key);
    }
  });
});
