import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";

const dialogAlert = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/hooks/useAppDialog", () => ({
  useAppDialog: () => ({ alert: dialogAlert, confirm: vi.fn() }),
}));

import useDataImporterReviewActions from "@/components/dataImporter/useDataImporterReviewActions.js";

const ALERTS_REVIEW_ROUTE = "/api/v4/declarations/imports/alerts/review";
const ALERTS_UNREVIEW_ROUTE = "/api/v4/declarations/imports/alerts/unreview";

function okResponse(body) {
  return { ok: true, status: 200, json: async () => body };
}

function errorResponse(status, code, message) {
  return { ok: false, status, json: async () => ({ ok: false, error: { code, message } }) };
}

function createProps(overrides = {}) {
  return {
    actor: "tester",
    canReviewAlerts: true,
    mode: "saved",
    selectedKeys: ["row-1"],
    rawRows: [{ rowKey: "row-1", reviewed: true }],
    ensureEditableKeys: vi.fn((keys) => keys),
    keyOfRow: vi.fn((row) => row.rowKey),
    markDeclRowsReviewed: vi.fn(() => 1),
    unmarkDeclRowsReviewed: vi.fn(() => 1),
    fetchWithAuth: vi.fn(async () => okResponse({ ok: true, updated: 1 })),
    refreshDeclRowsFromServer: vi.fn(async () => []),
    setSelectedKeys: vi.fn(),
    setHasUnsaved: vi.fn(),
    loadSavedRows: vi.fn(),
    fetchAlerts: vi.fn(),
    ...overrides,
  };
}

describe("useDataImporterReviewActions", () => {
  afterEach(() => {
    dialogAlert.mockClear();
    vi.restoreAllMocks();
  });

  it("refreshes alert monitoring on demand", () => {
    const props = createProps();
    const { result } = renderHook(() => useDataImporterReviewActions(props));

    act(() => {
      result.current.handleRefreshAlerts();
    });

    expect(props.fetchAlerts).toHaveBeenCalledTimes(1);
  });

  it("marks selected declarations as reviewed and syncs the server state", async () => {
    const props = createProps({
      selectedKeys: ["row-1", "row-2"],
      fetchWithAuth: vi.fn(async () => okResponse({ ok: true, updated: 2 })),
    });
    const { result } = renderHook(() => useDataImporterReviewActions(props));

    await act(async () => {
      await result.current.handleMarkReviewed();
    });

    expect(props.ensureEditableKeys).toHaveBeenCalledWith(["row-1", "row-2"], "đánh dấu rà soát");
    expect(props.markDeclRowsReviewed).not.toHaveBeenCalled();
    expect(props.fetchWithAuth).toHaveBeenCalledTimes(1);
    expect(props.fetchWithAuth).toHaveBeenCalledWith(
      ALERTS_REVIEW_ROUTE,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ keys: ["row-1", "row-2"] }),
      })
    );
    expect(props.refreshDeclRowsFromServer).toHaveBeenCalledTimes(1);
    expect(props.setSelectedKeys).toHaveBeenCalledWith([]);
    expect(props.setHasUnsaved).toHaveBeenCalledWith(false);
    expect(props.loadSavedRows).toHaveBeenCalledWith({ bypassConfirm: true });
    expect(props.fetchAlerts).toHaveBeenCalledTimes(1);
    expect(dialogAlert).not.toHaveBeenCalled();
  });

  it("unmarks only reviewed rows and syncs the server state", async () => {
    const props = createProps({
      selectedKeys: ["row-1", "row-2"],
      rawRows: [
        { rowKey: "row-1", reviewed: true },
        { rowKey: "row-2", reviewed: false },
      ],
    });
    const { result } = renderHook(() => useDataImporterReviewActions(props));

    await act(async () => {
      await result.current.handleUnmarkReviewed();
    });

    expect(props.ensureEditableKeys).toHaveBeenCalledWith(["row-1", "row-2"], "bỏ đánh dấu rà soát");
    expect(props.unmarkDeclRowsReviewed).not.toHaveBeenCalled();
    expect(props.fetchWithAuth).toHaveBeenCalledTimes(1);
    expect(props.fetchWithAuth).toHaveBeenCalledWith(
      ALERTS_UNREVIEW_ROUTE,
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ keys: ["row-1"] }),
      })
    );
    expect(props.refreshDeclRowsFromServer).toHaveBeenCalledTimes(1);
    expect(props.setSelectedKeys).toHaveBeenCalledWith([]);
    expect(props.setHasUnsaved).toHaveBeenCalledWith(false);
    expect(props.loadSavedRows).toHaveBeenCalledWith({ bypassConfirm: true });
    expect(props.fetchAlerts).toHaveBeenCalledTimes(1);
    expect(dialogAlert).not.toHaveBeenCalled();
  });

  it("shows an error and does not refresh when the alerts API returns 403", async () => {
    const props = createProps({
      fetchWithAuth: vi.fn(async () => errorResponse(403, "", "Bạn không có quyền rà soát.")),
    });
    const { result } = renderHook(() => useDataImporterReviewActions(props));

    await act(async () => {
      await result.current.handleMarkReviewed();
    });

    expect(props.markDeclRowsReviewed).not.toHaveBeenCalled();
    expect(props.refreshDeclRowsFromServer).not.toHaveBeenCalled();
    expect(props.loadSavedRows).not.toHaveBeenCalled();
    expect(props.setSelectedKeys).not.toHaveBeenCalled();
    expect(dialogAlert).toHaveBeenCalledWith("Bạn không có quyền rà soát.");
  });
});
