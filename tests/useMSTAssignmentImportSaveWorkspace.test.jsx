import React, { useState } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const storeMocks = vi.hoisted(() => ({
  getMSTMap: vi.fn(),
  upsertMSTRows: vi.fn(),
}));

vi.mock("@/lib/store.js", async () => {
  const actual = await vi.importActual("@/lib/store.js");
  return {
    ...actual,
    getMSTMap: storeMocks.getMSTMap,
    upsertMSTRows: storeMocks.upsertMSTRows,
  };
});

import useMSTAssignmentImportSaveWorkspace, {
  collectRowsMstEntries,
  collectSheetMstWarnings,
} from "@/components/mst-assignment/hooks/useMSTAssignmentImportSaveWorkspace.js";

function createRowState(row, meta = {}) {
  return {
    ...row,
    __originalKey: meta.originalKey ?? null,
    __isNew: Boolean(meta.isNew),
  };
}

function makeRowKey(row) {
  return `${row?.mst || ""}__${row?.effective_from || ""}__${row?.effective_to || ""}`;
}

function createHelpers() {
  return {
    createRowState,
    findCell: (row, key) => row?.[key],
    makeRowKey,
    normalizeStatusLabel: (value) => String(value || "").trim(),
    tidyMST: (value) => String(value || "").replace(/\D/g, ""),
    toISO: (value) => String(value || "").trim(),
  };
}

function createWorkbookFile(name = "mst-import.xlsx") {
  return {
    name,
    arrayBuffer: vi.fn(async () => new ArrayBuffer(16)),
  };
}

const SHEET_BASE = {
  company: "Công ty A",
  person_import: "Lan",
  person_export: "Bình",
  team: "OPS",
  effective_from: "2025-03-01",
  effective_to: "",
  status: "assigned",
};

async function importSheetRows(sheetRows) {
  const alertFn = vi.fn();
  const xlsx = {
    read: vi.fn(() => ({ SheetNames: ["Sheet1"], Sheets: { Sheet1: {} } })),
    utils: { sheet_to_json: vi.fn(() => sheetRows) },
  };
  const { result } = renderHook(() => {
    const [rows, setRows] = useState([]);
    const [, setRecentlyImportedKeys] = useState(new Set());
    const workspace = useMSTAssignmentImportSaveWorkspace({
      actor: "tester",
      applyFrom: "",
      helpers: createHelpers(),
      isReadOnly: false,
      refreshHistory: vi.fn(),
      rows,
      setOriginalRows: vi.fn(),
      setRecentlyImportedKeys,
      setRows,
      goToFirstPage: vi.fn(),
      alertFn,
      xlsx,
    });
    return { rows, ...workspace };
  });

  act(() => {
    result.current.fileRef.current = { files: [createWorkbookFile()], value: "mst-import.xlsx" };
  });
  await act(async () => {
    await result.current.onImportXLSX();
  });

  return { result, alertFn, xlsx };
}

function renderSaveHook({ rows: initialRows, confirmFn, persistRows = vi.fn(), originalRows }) {
  const alertFn = vi.fn();
  const { result } = renderHook(() => {
    const [rows, setRows] = useState(initialRows);
    const [, setOriginalRows] = useState([]);
    const [, setRecentlyImportedKeys] = useState(new Set());
    const workspace = useMSTAssignmentImportSaveWorkspace({
      actor: "tester",
      applyFrom: "",
      helpers: createHelpers(),
      isReadOnly: false,
      refreshHistory: vi.fn(),
      rows,
      originalRows,
      setOriginalRows,
      setRecentlyImportedKeys,
      setRows,
      goToFirstPage: vi.fn(),
      alertFn,
      confirmFn,
      loadRows: () => [],
      persistRows,
    });
    return { rows, ...workspace };
  });
  return { result, alertFn, persistRows };
}

describe("useMSTAssignmentImportSaveWorkspace", () => {
  beforeEach(() => {
    storeMocks.getMSTMap.mockReset();
    storeMocks.upsertMSTRows.mockReset();
  });

  it("imports workbook rows into the local working set and clears the selected file", async () => {
    const alertFn = vi.fn();
    const goToFirstPage = vi.fn();
    const workbookFile = createWorkbookFile();
    const xlsx = {
      read: vi.fn(() => ({
        SheetNames: ["Sheet1"],
        Sheets: { Sheet1: {} },
      })),
      utils: {
        sheet_to_json: vi.fn(() => [
          {
            mst: "0101234567",
            company: "Công ty A",
            person_import: "Lan",
            person_export: "Bình",
            team: "OPS",
            effective_from: "2025-03-01",
            effective_to: "",
            status: "assigned",
          },
        ]),
      },
    };

    const { result } = renderHook(() => {
      const [rows, setRows] = useState([
        createRowState(
          {
            mst: "0109999999",
            company: "Công ty Cũ",
            person_import: "Minh",
            person_export: "",
            team: "OPS",
            effective_from: "2025-01-01",
            effective_to: "",
            status: "pending",
          },
          { originalKey: "0109999999__2025-01-01__", isNew: false }
        ),
      ]);
      const [originalRows, setOriginalRows] = useState([]);
      const [recentlyImportedKeys, setRecentlyImportedKeys] = useState(new Set());

      const workspace = useMSTAssignmentImportSaveWorkspace({
        actor: "tester",
        applyFrom: "",
        helpers: createHelpers(),
        isReadOnly: false,
        refreshHistory: vi.fn(),
        rows,
        setOriginalRows,
        setRecentlyImportedKeys,
        setRows,
        goToFirstPage,
        alertFn,
        xlsx,
      });

      return {
        rows,
        originalRows,
        recentlyImportedKeys,
        ...workspace,
      };
    });

    act(() => {
      result.current.fileRef.current = {
        files: [workbookFile],
        value: "C:\\fakepath\\mst-import.xlsx",
      };
      result.current.handleFileChange({
        target: {
          files: [{ name: "mst-import.xlsx" }],
        },
      });
    });

    expect(result.current.selectedFileName).toBe("mst-import.xlsx");

    await act(async () => {
      await result.current.onImportXLSX();
    });

    await waitFor(() => {
      expect(result.current.rows).toHaveLength(2);
    });

    expect(result.current.rows[0]).toMatchObject({
      mst: "0101234567",
      company: "Công ty A",
      person_import: "Lan",
      status: "assigned",
      __isNew: true,
    });
    expect(goToFirstPage).toHaveBeenCalledTimes(1);
    expect(alertFn).toHaveBeenCalledWith("Đọc file thành công: 1 dòng. Bấm Lưu để ghi.");
    expect(result.current.recentlyImportedKeys.has("0101234567__2025-03-01__")).toBe(true);
    expect(result.current.fileRef.current.value).toBe("");
    expect(result.current.selectedFileName).toBe("");
  });

  // đổi có chủ đích: v4-save-paths 8.23 (onSave chờ máy chủ xác nhận rồi mới nạp lại bảng và báo thành công)
  it("saves the current working set and resets imported highlights", async () => {
    const alertFn = vi.fn();
    const refreshHistory = vi.fn();

    storeMocks.getMSTMap.mockReturnValue([
      {
        mst: "0101234567",
        company: "Công ty A",
        person_import: "Lan",
        person_export: "",
        team: "OPS",
        effective_from: "2025-03-01",
        effective_to: "",
        status: "assigned",
      },
    ]);

    const { result } = renderHook(() => {
      const [rows, setRows] = useState([
        createRowState(
          {
            mst: "0101234567",
            company: "Công ty A",
            person_import: "Lan",
            person_export: "",
            team: "OPS",
            effective_from: "2025-03-01",
            effective_to: "",
            status: "assigned",
          },
          { originalKey: null, isNew: true }
        ),
      ]);
      const [originalRows, setOriginalRows] = useState([]);
      const [recentlyImportedKeys, setRecentlyImportedKeys] = useState(
        new Set(["0101234567__2025-03-01__"])
      );

      const workspace = useMSTAssignmentImportSaveWorkspace({
        actor: "tester",
        applyFrom: "",
        helpers: createHelpers(),
        isReadOnly: false,
        refreshHistory,
        rows,
        setOriginalRows,
        setRecentlyImportedKeys,
        setRows,
        goToFirstPage: vi.fn(),
        alertFn,
      });

      return {
        rows,
        originalRows,
        recentlyImportedKeys,
        ...workspace,
      };
    });

    await act(async () => {
      await result.current.onSave();
    });

    expect(storeMocks.upsertMSTRows).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          mst: "0101234567",
          company: "Công ty A",
          __isNew: true,
        }),
      ],
      expect.objectContaining({
        actor: "tester",
        detail: "Cập nhật gán MST từ giao diện",
      })
    );
    expect(refreshHistory).toHaveBeenCalledTimes(1);
    expect(result.current.originalRows).toHaveLength(1);
    expect(result.current.originalRows[0]).toMatchObject({
      mst: "0101234567",
      __originalKey: "0101234567__2025-03-01__",
      __isNew: false,
    });
    expect(result.current.recentlyImportedKeys.size).toBe(0);
    expect(alertFn).toHaveBeenCalledWith("Lưu thành công!");
  });

  it("giữ dòng MST nghi sai, thêm số 0 đầu cho MST 9 chữ số và cảnh báo theo số dòng", async () => {
    const { result, alertFn, xlsx } = await importSheetRows([
      { ...SHEET_BASE, mst: "0101234567" },
      { ...SHEET_BASE, mst: "700798384" },
      { ...SHEET_BASE, mst: "123" },
    ]);

    await waitFor(() => {
      expect(result.current.rows).toHaveLength(3);
    });
    expect(result.current.rows.map((row) => row.mst).sort()).toEqual(["0101234567", "0700798384", "123"]);
    expect(alertFn).toHaveBeenCalledWith(
      "Đọc file thành công: 3 dòng. Bấm Lưu để ghi. Cảnh báo MST (2 dòng, vẫn giữ trong bảng): Dòng 3: 700798384 → 0700798384 (đã thêm số 0 đầu); Dòng 4: 123 (nghi sai định dạng)."
    );
    expect(xlsx.read).toHaveBeenCalledWith(expect.anything(), { type: "array", cellNF: true });
  });

  it("bỏ gạch của MST chi nhánh 13 số và giữ thông báo cũ khi không có MST nghi sai", async () => {
    const { result, alertFn, xlsx } = await importSheetRows([{ ...SHEET_BASE, mst: "0105817335-001" }]);

    await waitFor(() => {
      expect(result.current.rows).toHaveLength(1);
    });
    expect(result.current.rows[0].mst).toBe("0105817335001");
    expect(alertFn).toHaveBeenCalledWith("Đọc file thành công: 1 dòng. Bấm Lưu để ghi.");
    expect(xlsx.read).toHaveBeenCalledWith(expect.anything(), { type: "array", cellNF: true });
  });

  it("báo không có dữ liệu khi mọi dòng thiếu MST", async () => {
    const { alertFn } = await importSheetRows([{ ...SHEET_BASE, mst: "" }]);

    expect(alertFn).toHaveBeenCalledWith("Không thấy dữ liệu hợp lệ trong file.");
  });

  const newRow = (overrides) => createRowState({ ...SHEET_BASE, ...overrides }, { isNew: true });

  it("hỏi xác nhận khi lưu dòng mới có MST nghi sai; chọn Hủy thì không lưu", async () => {
    const confirmFn = vi.fn(async () => false);
    const { result, alertFn, persistRows } = renderSaveHook({
      rows: [newRow({ mst: "123", company: "Cty B" })],
      confirmFn,
    });

    await act(async () => {
      await result.current.onSave();
    });

    expect(confirmFn).toHaveBeenCalledTimes(1);
    expect(confirmFn.mock.calls[0][0].startsWith("Có 1 MST nghi sai định dạng: Cty B: 123.")).toBe(true);
    expect(confirmFn.mock.calls[0][1]).toEqual({ title: "MST nghi sai định dạng", confirmLabel: "Vẫn lưu" });
    expect(persistRows).not.toHaveBeenCalled();
    expect(alertFn).not.toHaveBeenCalledWith("Lưu thành công!");
  });

  it("chọn Vẫn lưu thì lưu như khi không có cảnh báo", async () => {
    const confirmFn = vi.fn(async () => true);
    const { result, alertFn, persistRows } = renderSaveHook({
      rows: [newRow({ mst: "123", company: "Cty B" })],
      confirmFn,
    });

    await act(async () => {
      await result.current.onSave();
    });

    expect(confirmFn).toHaveBeenCalledTimes(1);
    expect(persistRows).toHaveBeenCalledTimes(1);
    expect(alertFn).toHaveBeenCalledWith("Lưu thành công!");
  });

  it("không hỏi xác nhận cho dòng cũ giữ nguyên MST hoặc dòng mới có MST hợp lệ", async () => {
    const oldRow = createRowState({ ...SHEET_BASE, mst: "123" }, { originalKey: "123__2025-03-01__", isNew: false });
    const oldConfirm = vi.fn();
    const oldCase = renderSaveHook({ rows: [oldRow], confirmFn: oldConfirm });

    await act(async () => {
      await oldCase.result.current.onSave();
    });

    const validConfirm = vi.fn();
    const validCase = renderSaveHook({ rows: [newRow({ mst: "0101234567" })], confirmFn: validConfirm });

    await act(async () => {
      await validCase.result.current.onSave();
    });

    expect(oldConfirm).not.toHaveBeenCalled();
    expect(oldCase.persistRows).toHaveBeenCalledTimes(1);
    expect(validConfirm).not.toHaveBeenCalled();
    expect(validCase.persistRows).toHaveBeenCalledTimes(1);
  });
});

describe("collectRowsMstEntries", () => {
  it("lấy dòng mới, ghi nhãn thay thế khi thiếu tên công ty", () => {
    expect(collectRowsMstEntries([{ mst: "1", company: "", __isNew: true }])).toEqual([
      { where: "(chưa có tên công ty)", raw: "1" },
    ]);
  });

  it("bỏ dòng cũ giữ nguyên MST, giữ dòng cũ đã đổi MST", () => {
    expect(
      collectRowsMstEntries([
        { mst: "123", company: "A", __originalKey: "123__2025-03-01__", __isNew: false },
        { mst: "456", company: "B", __originalKey: "123__2025-03-01__", __isNew: false },
      ]),
    ).toEqual([{ where: "B", raw: "456" }]);
  });
});

describe("collectSheetMstWarnings", () => {
  const findCell = (row, key) => row[key];

  it("đánh số dòng theo index + 2 khi thiếu __rowNum__", () => {
    const warnings = collectSheetMstWarnings([{ mst: "0101234567" }, { mst: "01012345678" }, { mst: "" }], findCell);

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({ where: "Dòng 3", raw: "01012345678", kind: "invalid" });
  });

  it("dùng __rowNum__ + 1 của SheetJS khi có", () => {
    const row = { mst: "123" };
    Object.defineProperty(row, "__rowNum__", { value: 9 });

    expect(collectSheetMstWarnings([row], findCell)[0]).toMatchObject({ where: "Dòng 10" });
  });

  it("không ném lỗi với null", () => {
    expect(collectSheetMstWarnings(null, findCell)).toEqual([]);
  });
});


// v4-save-paths 8.23: lưu bảng Gán MST chờ máy chủ; lỗi hiện kèm lý do; Đại lý HQ lỗi một phần được báo riêng.
describe("useMSTAssignmentImportSaveWorkspace.onSave chờ máy chủ (v4-save-paths 8.23)", () => {
  const savedRow = () => createRowState({ ...SHEET_BASE, mst: "0101234567" }, { originalKey: "0101234567__2025-03-01__", isNew: false });
  const save = async (options) => {
    const view = renderSaveHook({ rows: [savedRow()], confirmFn: vi.fn(async () => true), ...options });
    await act(async () => {
      await view.result.current.onSave();
    });
    return view;
  };

  it("chỉ báo Lưu thành công sau khi máy chủ xác nhận; gửi dữ liệu lúc tải trang làm mốc so sánh", async () => {
    let resolve;
    const persistRows = vi.fn(() => new Promise((done) => { resolve = done; }));
    const originalRows = [savedRow()];
    const view = renderSaveHook({ rows: [savedRow()], persistRows, originalRows });

    let pending;
    act(() => { pending = view.result.current.onSave(); });
    await act(async () => {});
    expect(view.alertFn).not.toHaveBeenCalled();
    expect(persistRows.mock.calls[0][1]).toEqual({ actor: "tester", detail: "Cập nhật gán MST từ giao diện", baseline: originalRows });

    await act(async () => {
      resolve({ mst: { changed: 1 }, hq: { saved: [], failed: [], declarationsError: null } });
      await pending;
    });
    expect(view.alertFn.mock.calls.map(([text]) => text)).toEqual(["Lưu thành công!"]);
  });

  it("máy chủ từ chối: báo Lưu thất bại kèm lý do, bảng đang sửa giữ nguyên", async () => {
    const persistRows = vi.fn(async () => { throw new Error("Bạn không có quyền cập nhật gán MST."); });
    const { alertFn, result } = await save({ persistRows });
    expect(alertFn.mock.calls.map(([text]) => text)).toEqual(["Lưu thất bại: Bạn không có quyền cập nhật gán MST."]);
    expect(result.current.rows).toHaveLength(1);
  });

  it("gán MST lưu được, Đại lý HQ lỗi cho một MST: báo rõ MST và lý do, không báo Lưu thành công", async () => {
    const persistRows = vi.fn(async () => ({ mst: { changed: 1 }, hq: { saved: [], failed: [{ mst: "0101234567", message: "Bạn không có quyền quản lý Đại lý HQ." }], declarationsError: null } }));
    const { alertFn } = await save({ persistRows });
    expect(alertFn.mock.calls.map(([text]) => text)).toEqual([
      "Đã lưu gán MST. Chưa lưu được Đại lý HQ cho 1 MST: 0101234567 – Bạn không có quyền quản lý Đại lý HQ.. Vui lòng thử lại.",
    ]);
  });

  it("Đại lý HQ lưu được nhưng chưa cập nhật lên tờ khai: báo riêng", async () => {
    const persistRows = vi.fn(async () => ({ mst: { changed: 1 }, hq: { saved: ["0101234567"], failed: [], declarationsError: "mất mạng" } }));
    const { alertFn } = await save({ persistRows });
    expect(alertFn.mock.calls.map(([text]) => text)).toEqual(["Đã lưu gán MST và Đại lý HQ. Chưa cập nhật được Đại lý HQ trên tờ khai (mất mạng). Vui lòng thử lại."]);
  });
});