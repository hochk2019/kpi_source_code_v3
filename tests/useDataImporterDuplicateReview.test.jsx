import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";

import useDataImporterDuplicateReview from "@/components/dataImporter/useDataImporterDuplicateReview.js";

const dialogMocks = vi.hoisted(() => ({
  alert: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/hooks/useAppDialog.tsx", () => ({
  useAppDialog: () => dialogMocks,
}));

function createGroup(rawPrefix, keys, keeperKey = keys[0]) {
  return {
    rawPrefix,
    prefix: `Group ${rawPrefix}`,
    keeperKey,
    items: keys.map((key) => ({
      key,
      label: `Label ${key}`,
      row: { rowKey: key },
    })),
  };
}

function createProps(overrides = {}) {
  return {
    actor: "tester",
    mode: "saved",
    isReadOnlyForEdits: false,
    isAdminRole: false,
    duplicate11Details: [createGroup("grp-1", ["row-1", "row-2"])],
    rawRows: [
      { rowKey: "row-1", fieldA: "A1" },
      { rowKey: "row-2", fieldA: "A2" },
    ],
    editingRestrictionMessage: "Bạn không có quyền xử lý nhóm này.",
    duplicateMergeFields: [{ key: "fieldA" }],
    keyOfRow: vi.fn((row) => row.rowKey),
    isRowEditable: vi.fn(() => true),
    clearDuplicateReviewFlags: vi.fn(),
    applyMergeField: vi.fn((keeper, source, field) => {
      keeper[field] = source[field];
    }),
    pushAuditLog: vi.fn(),
    loadSavedRows: vi.fn(),
    fetchAlerts: vi.fn(),
    fetchWithAuth: vi.fn(async () =>
      new Response(JSON.stringify({ ok: true, result: { removed: 1 } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    ),
    refreshDeclRowsFromServer: vi.fn(async () => []),
    ...overrides,
  };
}

describe("useDataImporterDuplicateReview", () => {
  afterEach(() => {
    vi.clearAllMocks();
    dialogMocks.alert.mockResolvedValue();
  });

  it("builds default duplicate plan state and updates keeper-driven merges", () => {
    const props = createProps();
    const { result } = renderHook(() => useDataImporterDuplicateReview(props));

    expect(result.current.duplicate11Plan).toEqual({
      "grp-1": {
        keeperKey: "row-1",
        merges: { fieldA: "row-1" },
        resolution: "delete",
        note: "",
      },
    });
    expect(result.current.duplicate11PlannedDeleteGroups).toBe(1);
    expect(result.current.duplicate11PlannedReviewGroups).toBe(0);
    expect(result.current.duplicate11PlannedRemovalCount).toBe(1);

    act(() => {
      result.current.handleChangeDuplicateKeeper("grp-1", "row-2");
    });

    expect(result.current.duplicate11Plan["grp-1"]).toEqual({
      keeperKey: "row-2",
      merges: { fieldA: "row-2" },
      resolution: "delete",
      note: "",
    });
  });

  it("opens and closes the duplicate review dialog while resetting confirmation state", () => {
    const props = createProps();
    const { result } = renderHook(() => useDataImporterDuplicateReview(props));

    act(() => {
      result.current.handleDeleteDuplicates11();
      result.current.setDuplicateReviewConfirmed(true);
    });

    expect(result.current.duplicateReviewOpen).toBe(true);
    expect(result.current.duplicateReviewConfirmed).toBe(true);

    act(() => {
      result.current.handleDuplicateReviewOpenChange(false);
    });

    expect(result.current.duplicateReviewOpen).toBe(false);
    expect(result.current.duplicateReviewConfirmed).toBe(false);
  });

  it("posts delete and review groups to resolveDuplicates, refreshes and never saves rows", async () => {
    const props = createProps({
      duplicate11Details: [
        createGroup("grp-delete", ["row-1", "row-2"]),
        createGroup("grp-review", ["row-3", "row-4"], "row-3"),
      ],
      rawRows: [
        { rowKey: "row-1", fieldA: "A1", duplicate_review_pending: true },
        { rowKey: "row-2", fieldA: "A2" },
        { rowKey: "row-3", fieldA: "B3" },
        { rowKey: "row-4", fieldA: "B4" },
      ],
      duplicateMergeFields: [{ key: "fieldA" }, { key: "kpi" }, { key: "reviewed" }],
    });
    const { result } = renderHook(() => useDataImporterDuplicateReview(props));

    act(() => {
      result.current.handleChangeDuplicateMerge("grp-delete", "fieldA", "row-2");
      result.current.handleChangeDuplicateResolution("grp-review", "review");
      result.current.handleChangeDuplicateNote("grp-review", "Can review");
    });

    await act(async () => {
      await result.current.handleConfirmDuplicateRemoval();
    });

    expect(props.fetchWithAuth).toHaveBeenCalledTimes(1);
    const [url, init] = props.fetchWithAuth.mock.calls[0];
    expect(url).toBe("/api/v4/declarations/imports/duplicates/resolve");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({
      groups: [
        {
          resolution: "delete",
          prefix: "grp-delete",
          keeperKey: "row-1",
          removeKeys: ["row-2"],
          keeperPatch: { fieldA: "A2" },
          keeperReviewed: false,
        },
        { resolution: "review", prefix: "grp-review", keys: ["row-3", "row-4"], note: "Can review" },
      ],
    });
    expect(props.refreshDeclRowsFromServer).toHaveBeenCalledTimes(1);
    expect(props.pushAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "decl.duplicate.resolve",
        meta: expect.objectContaining({
          groups: expect.arrayContaining([
            expect.objectContaining({ prefix: "grp-delete", resolution: "delete" }),
            expect.objectContaining({ prefix: "grp-review", resolution: "review", note: "Can review" }),
          ]),
        }),
      })
    );
    expect(props.loadSavedRows).toHaveBeenCalledWith({ bypassConfirm: true });
    expect(props.fetchAlerts).toHaveBeenCalledTimes(1);
    expect(dialogMocks.alert).toHaveBeenCalledWith(
      "Đã xóa 1 bản ghi trong 1 nhóm, 1 nhóm được đánh dấu cần rà soát."
    );
  });

  it("gửi key canonical so_tk_nhanh (suffix rỗng không thành so_tk__nhanh)", async () => {
    const props = createProps({
      duplicate11Details: [createGroup("grp-s", ["105_1", "106_1"])],
      rawRows: [
        { so_tk: "105", so_tk_suffix: "", nhanh: "1", fieldA: "A" },
        { so_tk: "106", so_tk_suffix: "", nhanh: "1", fieldA: "B" },
      ],
      keyOfRow: vi.fn((row) => `${row.so_tk}_${row.nhanh}`),
    });
    const { result } = renderHook(() => useDataImporterDuplicateReview(props));

    await act(async () => {
      await result.current.handleConfirmDuplicateRemoval();
    });

    const body = JSON.parse(props.fetchWithAuth.mock.calls[0][1].body);
    expect(body.groups[0].keeperKey).toBe("105_1");
    expect(body.groups[0].removeKeys).toEqual(["106_1"]);
    expect(JSON.stringify(body)).not.toContain("__");
  });

  it("shows the review-locked message on 409 and does not refresh", async () => {
    const props = createProps({
      fetchWithAuth: vi.fn(async () =>
        new Response(JSON.stringify({ error: { code: "review_locked", message: "x" } }), {
          status: 409,
          headers: { "Content-Type": "application/json" },
        })
      ),
    });
    const { result } = renderHook(() => useDataImporterDuplicateReview(props));

    await act(async () => {
      await result.current.handleConfirmDuplicateRemoval();
    });

    expect(dialogMocks.alert).toHaveBeenCalledWith("Tờ khai đã rà soát chỉ quản trị viên mới được chỉnh sửa.");
    expect(props.refreshDeclRowsFromServer).not.toHaveBeenCalled();
    expect(props.loadSavedRows).not.toHaveBeenCalled();
    expect(props.fetchAlerts).not.toHaveBeenCalled();
  });
  it("blocks duplicate deletion when isReadOnlyForEdits", async () => {
    const props = createProps({ isReadOnlyForEdits: true });
    const { result } = renderHook(() => useDataImporterDuplicateReview(props));

    await act(async () => {
      await result.current.handleDeleteDuplicates11();
    });

    expect(dialogMocks.alert).toHaveBeenCalledWith(
      expect.stringContaining("không có quyền"),
    );
    expect(result.current.duplicateReviewOpen).toBe(false);
  });

  it("blocks duplicate deletion when mode is source", async () => {
    const props = createProps({ mode: "source" });
    const { result } = renderHook(() => useDataImporterDuplicateReview(props));

    await act(async () => {
      await result.current.handleDeleteDuplicates11();
    });

    expect(dialogMocks.alert).toHaveBeenCalledWith(
      expect.stringContaining("Chỉ có thể"),
    );
    expect(result.current.duplicateReviewOpen).toBe(false);
  });

  it("blocks duplicate deletion when duplicate11Details is empty", async () => {
    const props = createProps({ duplicate11Details: [] });
    const { result } = renderHook(() => useDataImporterDuplicateReview(props));

    await act(async () => {
      await result.current.handleDeleteDuplicates11();
    });

    expect(dialogMocks.alert).toHaveBeenCalledWith(
      expect.stringContaining("Không có nhóm"),
    );
    expect(result.current.duplicateReviewOpen).toBe(false);
  });

  it("handleCloseDuplicateReview resets both flags to false", () => {
    const props = createProps();
    const { result } = renderHook(() => useDataImporterDuplicateReview(props));

    act(() => {
      result.current.handleDeleteDuplicates11();
      result.current.setDuplicateReviewConfirmed(true);
    });

    expect(result.current.duplicateReviewOpen).toBe(true);
    expect(result.current.duplicateReviewConfirmed).toBe(true);

    act(() => {
      result.current.handleCloseDuplicateReview();
    });

    expect(result.current.duplicateReviewOpen).toBe(false);
    expect(result.current.duplicateReviewConfirmed).toBe(false);
  });
});

