import React, { useState } from "react";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const storeMocks = vi.hoisted(() => ({
  saveMSTRow: vi.fn(),
}));

vi.mock("@/lib/store.js", async () => {
  const actual = await vi.importActual("@/lib/store.js");
  return {
    ...actual,
    saveMSTRow: storeMocks.saveMSTRow,
  };
});

import useMSTAssignmentRowCommitWorkspace from "@/components/mst-assignment/hooks/useMSTAssignmentRowCommitWorkspace.js";

function makeRowKey(row) {
  return `${row?.mst || ""}__${row?.effective_from || ""}__${row?.effective_to || ""}`;
}

function createRowState(row, meta = {}) {
  const base = {
    mst: String(row?.mst || "").replace(/\D/g, ""),
    company: String(row?.company || "").trim(),
    person_import: String(row?.person_import || "").trim(),
    person_export: String(row?.person_export || "").trim(),
    team: String(row?.team || "").trim(),
    effective_from: row?.effective_from || "",
    effective_to: row?.effective_to || "",
  };

  return {
    ...base,
    status: base.person_import || base.person_export ? "assigned" : "pending",
    __originalKey: meta.originalKey ?? (meta.isNew ? null : makeRowKey(base)),
    __isNew: Boolean(meta.isNew),
  };
}

function createBaselineRow(overrides = {}) {
  return createRowState(
    {
      mst: "0101234567",
      company: "Công ty A",
      person_import: "",
      person_export: "",
      team: "OPS",
      effective_from: "2025-03-01",
      effective_to: "",
      ...overrides,
    },
    { originalKey: "0101234567__2025-03-01__", isNew: false }
  );
}

function renderWorkspace(overrides = {}) {
  const alertFn = overrides.alertFn ?? vi.fn();
  const refreshHistory = overrides.refreshHistory ?? vi.fn();

  const view = renderHook(() => {
    const [rows, setRows] = useState(overrides.rows ?? [createBaselineRow()]);
    const [originalRows, setOriginalRows] = useState(
      overrides.originalRows ?? [createBaselineRow()]
    );
    const [recentlyImportedKeys, setRecentlyImportedKeys] = useState(
      overrides.recentlyImportedKeys ?? new Set([makeRowKey((overrides.rows ?? [createBaselineRow()])[0])])
    );

    const workspace = useMSTAssignmentRowCommitWorkspace({
      actor: "tester",
      createRowState,
      isReadOnly: overrides.isReadOnly ?? false,
      makeRowKey,
      normalizeStatusLabel: (value) => String(value || "").trim().toLowerCase(),
      normalizeStr: (value) => String(value || "").trim(),
      originalRows,
      refreshHistory,
      setOriginalRows,
      setRecentlyImportedKeys,
      setRows,
      tidyMST: (value) => String(value || "").replace(/\D/g, ""),
      alertFn,
    });

    return {
      rows,
      originalRows,
      recentlyImportedKeys,
      alertFn,
      refreshHistory,
      ...workspace,
    };
  });

  return {
    ...view,
    alertFn,
    refreshHistory,
  };
}

describe("useMSTAssignmentRowCommitWorkspace", () => {
  beforeEach(() => {
    storeMocks.saveMSTRow.mockReset();
  });

  it("alerts when there is no new change to save", () => {
    const { result, alertFn } = renderWorkspace();

    act(() => {
      result.current.commitRow(result.current.rows[0]);
    });

    expect(storeMocks.saveMSTRow).not.toHaveBeenCalled();
    expect(alertFn).toHaveBeenCalledWith("Không có thay đổi mới để lưu.");
  });

  // đổi có chủ đích: v4-save-paths 8.24 (commitRow chờ kết quả lưu rồi mới báo)
  it("persists a changed row and refreshes working/original state", async () => {
    const changedRow = {
      ...createBaselineRow(),
      person_import: "Lan",
      status: "assigned",
    };

    storeMocks.saveMSTRow.mockReturnValue({
      ok: true,
      key: "0101234567__2025-03-01__",
      row: {
        ...changedRow,
      },
    });

    const { result, alertFn, refreshHistory } = renderWorkspace({
      rows: [changedRow],
    });

    await act(async () => {
      await result.current.commitRow(result.current.rows[0]);
    });

    expect(storeMocks.saveMSTRow).toHaveBeenCalledWith(
      expect.objectContaining({
        mst: "0101234567",
        person_import: "Lan",
        status: "assigned",
      }),
      expect.objectContaining({
        actor: "tester",
        detail: "Cập nhật gán MST từ tab Gán MST",
        originalKey: "0101234567__2025-03-01__",
      })
    );
    expect(result.current.rows[0]).toMatchObject({
      person_import: "Lan",
      status: "assigned",
      __isNew: false,
      __originalKey: "0101234567__2025-03-01__",
    });
    expect(result.current.originalRows[0]).toMatchObject({
      person_import: "Lan",
      __isNew: false,
      __originalKey: "0101234567__2025-03-01__",
    });
    expect(result.current.recentlyImportedKeys.has("0101234567__2025-03-01__")).toBe(true);
    expect(refreshHistory).toHaveBeenCalledTimes(1);
    expect(alertFn).toHaveBeenCalledWith("Đã lưu thay đổi cho dòng này.");
  });

  // đổi có chủ đích: v4-save-paths 8.24 (commitRow chờ kết quả lưu rồi mới báo)
  it("surfaces save conflicts without mutating the original baseline", async () => {
    const changedRow = {
      ...createBaselineRow(),
      effective_to: "2025-03-31",
    };

    storeMocks.saveMSTRow.mockReturnValue({
      ok: false,
      reason: "conflict",
    });

    const { result, alertFn, refreshHistory } = renderWorkspace({
      rows: [changedRow],
    });

    await act(async () => {
      await result.current.commitRow(result.current.rows[0]);
    });

    expect(alertFn).toHaveBeenCalledWith(
      "MST và ngày áp dụng trùng với dòng khác. Vui lòng đổi ngày áp dụng hoặc kiểm tra dữ liệu hiện có."
    );
    expect(refreshHistory).not.toHaveBeenCalled();
    expect(result.current.originalRows[0]).toMatchObject({
      effective_to: "",
      __originalKey: "0101234567__2025-03-01__",
    });
  });
});


// v4-save-paths 8.24: lưu từng dòng chờ máy chủ; mỗi kết quả một câu rõ ràng.
describe("useMSTAssignmentRowCommitWorkspace chờ máy chủ (v4-save-paths 8.24)", () => {
  const changedRow = () => ({ ...createBaselineRow(), person_import: "Lan", status: "assigned" });
  const KEY = "0101234567__2025-03-01__";
  const commit = async () => {
    const view = renderWorkspace({ rows: [changedRow()] });
    await act(async () => {
      await view.result.current.commitRow(view.result.current.rows[0]);
    });
    return view;
  };
  const alerts = (view) => view.alertFn.mock.calls.map(([text]) => text);

  it("chỉ báo đã lưu sau khi máy chủ xác nhận", async () => {
    let resolve;
    storeMocks.saveMSTRow.mockReturnValue(new Promise((done) => { resolve = done; }));
    const view = renderWorkspace({ rows: [changedRow()] });

    let pending;
    act(() => { pending = view.result.current.commitRow(view.result.current.rows[0]); });
    await act(async () => {});
    expect(view.alertFn).not.toHaveBeenCalled();

    await act(async () => {
      resolve({ ok: true, key: KEY, previousKey: KEY, row: changedRow(), hq: { saved: [], failed: [] } });
      await pending;
    });
    expect(alerts(view)).toEqual(["Đã lưu thay đổi cho dòng này."]);
  });

  it("dòng đã bị người khác sửa: báo tải lại trang, dữ liệu gốc không đổi", async () => {
    storeMocks.saveMSTRow.mockResolvedValue({ ok: false, reason: "stale" });
    const view = await commit();
    expect(alerts(view)).toEqual(["Dòng này đã được người khác chỉnh sửa. Vui lòng tải lại trang và thử lại."]);
    expect(view.result.current.originalRows[0].person_import).not.toBe("Lan");
    expect(view.refreshHistory).not.toHaveBeenCalled();
  });

  it("lỗi mạng hoặc máy chủ: hiện đúng câu của lỗi, dòng đang sửa giữ nguyên", async () => {
    storeMocks.saveMSTRow.mockRejectedValue(new Error("Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại."));
    const view = await commit();
    expect(alerts(view)).toEqual(["Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại."]);
    expect(view.result.current.rows[0].person_import).toBe("Lan");
  });

  it("dòng lưu được nhưng Đại lý HQ lỗi: câu thành công kèm lý do Đại lý HQ chưa lưu", async () => {
    storeMocks.saveMSTRow.mockResolvedValue({ ok: true, key: KEY, previousKey: KEY, row: changedRow(), hq: { saved: [], failed: [{ mst: "0101234567", message: "x" }] } });
    const view = await commit();
    expect(alerts(view)).toEqual(["Đã lưu thay đổi cho dòng này. Chưa lưu được Đại lý HQ: x."]);
  });
});