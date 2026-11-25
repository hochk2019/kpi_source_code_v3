import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, fireEvent } from "@testing-library/react";

vi.mock("@/lib/importColumnConfig.js", () => ({
  IMPORT_COLUMN_IDS: ["date", "company", "status"],
  IMPORT_SENSITIVE_COLUMNS: ["status", "history", "update"],
  getImportColumnConfig: vi.fn(() => ({
    hidden: ["status"],
    widths: { date: 160 },
  })),
  saveImportColumnConfig: vi.fn(async (config) => ({
    hidden: Array.isArray(config?.hidden) ? config.hidden : [],
    widths: config?.widths || {},
  })),
  subscribeImportColumnConfig: vi.fn(() => () => {}),
}));

vi.mock("@/shared/toast.js", () => ({
  toast: {
    info: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
  },
}));

import useDataImporterColumnConfig from "@/components/dataImporter/useDataImporterColumnConfig.jsx";
import {
  AUX_COLUMN_LABELS,
  IMPORT_TABLE_COLUMNS,
} from "@/components/dataImporter/dataImporterConfig.js";
import {
  getImportColumnConfig,
  saveImportColumnConfig,
  subscribeImportColumnConfig,
} from "@/lib/importColumnConfig.js";
import { toast } from "@/shared/toast.js";

const MSG_500 = "Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau.";
const defaultSave = async (config) => ({
  hidden: Array.isArray(config?.hidden) ? config.hidden : [],
  widths: config?.widths || {},
});

function createProps(overrides = {}) {
  return {
    actor: "tester",
    isAdminRole: true,
    ...overrides,
  };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function openWithCompanyHidden(result) {
  act(() => {
    result.current.setColumnConfigOpen(true);
  });
  act(() => {
    result.current.handleToggleColumnDraft("company");
  });
}

function dragDateColumn(result, toX) {
  act(() => {
    result.current.registerHeaderRef("date", {
      getBoundingClientRect: () => ({ width: 160 }),
    });
  });
  const resizeHandle = result.current.renderResizeHandle("date");
  act(() => {
    resizeHandle.props.onMouseDown({
      clientX: 100,
      preventDefault() {},
      stopPropagation() {},
    });
  });
  return act(async () => {
    fireEvent.mouseMove(window, { clientX: toX });
    fireEvent.mouseUp(window, { clientX: toX });
  });
}

describe("useDataImporterColumnConfig", () => {
  let consoleErrorSpy = null;

  beforeEach(() => {
    consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy?.mockRestore();
    vi.clearAllMocks();
    saveImportColumnConfig.mockImplementation(defaultSave);
  });

  it("hydrates hidden columns, visible counts, and reacts to config subscription updates", () => {
    let notify = null;
    subscribeImportColumnConfig.mockImplementation((callback) => {
      notify = callback;
      return () => {};
    });

    const { result } = renderHook(() =>
      useDataImporterColumnConfig(createProps()),
    );

    expect(getImportColumnConfig).toHaveBeenCalledTimes(1);
    expect(result.current.columnHiddenSet).toEqual(new Set(["status"]));
    expect(result.current.visibleColumnCount).toBe(IMPORT_TABLE_COLUMNS.length - 1);
    expect(result.current.totalConfigColumns).toBe(
      IMPORT_TABLE_COLUMNS.length + Object.keys(AUX_COLUMN_LABELS).length,
    );

    act(() => {
      notify?.({
        hidden: ["company", "status"],
        widths: { company: 240 },
      });
    });

    expect(result.current.columnHiddenSet).toEqual(new Set(["company", "status"]));
    expect(result.current.visibleColumnCount).toBe(IMPORT_TABLE_COLUMNS.length - 2);
  });

  it("blocks sensitive columns for non-admin users and prevents hiding every base column", () => {
    const { result } = renderHook(() =>
      useDataImporterColumnConfig(createProps({ isAdminRole: false })),
    );

    act(() => {
      result.current.setColumnConfigOpen(true);
    });

    act(() => {
      result.current.setColumnDraftHidden(new Set(["status"]));
    });

    act(() => {
      result.current.handleToggleColumnDraft("status");
    });

    expect(toast.info).toHaveBeenCalledTimes(1);
    expect(toast.info).toHaveBeenCalledWith(
      "Chỉ tài khoản admin mới được thay đổi hiển thị của mục này.",
      { prefix: false },
    );
    expect(result.current.columnDraftHidden).toEqual(new Set(["status"]));

    act(() => {
      result.current.handleToggleColumnDraft("date");
    });

    expect(result.current.columnDraftHidden).toEqual(new Set(["status", "date"]));

    act(() => {
      result.current.handleToggleColumnDraft("company");
    });

    expect(result.current.columnDraftHidden).toEqual(new Set(["status", "date"]));
    expect(result.current.columnDraftError).toMatch(/ít nhất một cột/i);
    expect(saveImportColumnConfig).not.toHaveBeenCalled();
  });

  it("persists resized widths, applies hidden config changes, and resets to defaults", async () => {
    const { result } = renderHook(() =>
      useDataImporterColumnConfig(createProps()),
    );

    act(() => {
      result.current.setColumnConfigOpen(true);
    });

    act(() => {
      result.current.setColumnDraftHidden(new Set(["status"]));
    });

    await dragDateColumn(result, 150);

    expect(saveImportColumnConfig).toHaveBeenNthCalledWith(
      1,
      { widths: { date: 210 } },
      { actor: "tester" },
    );

    act(() => {
      result.current.handleToggleColumnDraft("company");
    });

    await act(async () => {
      await result.current.handleApplyColumnConfig();
    });

    expect(saveImportColumnConfig).toHaveBeenNthCalledWith(
      2,
      {
        hidden: ["status", "company"],
        widths: { date: 210 },
      },
      { actor: "tester" },
    );
    expect(toast.success).toHaveBeenCalledWith("Đã cập nhật cấu hình cột Import Data.", { prefix: false });
    expect(result.current.columnConfigOpen).toBe(false);

    await act(async () => {
      await result.current.handleResetColumnConfig();
    });

    expect(saveImportColumnConfig).toHaveBeenNthCalledWith(
      3,
      { hidden: [...new Set([...Object.keys(AUX_COLUMN_LABELS), "status"])], widths: {} },
      { actor: "tester" },
    );
    expect(toast.success).toHaveBeenCalledWith("Đã khôi phục cấu hình cột Import Data mặc định.", { prefix: false });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("shows the success toast and closes the dialog only after the save resolves", async () => {
    const pending = deferred();
    saveImportColumnConfig.mockImplementation(() => pending.promise);
    const { result } = renderHook(() => useDataImporterColumnConfig(createProps()));
    openWithCompanyHidden(result);

    let applyPromise;
    act(() => {
      applyPromise = result.current.handleApplyColumnConfig();
    });

    expect(saveImportColumnConfig).toHaveBeenCalledTimes(1);
    expect(toast.success).not.toHaveBeenCalled();
    expect(result.current.columnConfigOpen).toBe(true);

    await act(async () => {
      pending.resolve({ hidden: ["status", "company"], widths: {} });
      await applyPromise;
    });

    expect(toast.success).toHaveBeenCalledWith("Đã cập nhật cấu hình cột Import Data.", { prefix: false });
    expect(result.current.columnConfigOpen).toBe(false);
  });

  it("keeps the dialog and draft open with the server message when applying fails", async () => {
    saveImportColumnConfig.mockImplementation(async () => {
      throw new Error(MSG_500);
    });
    const { result } = renderHook(() => useDataImporterColumnConfig(createProps()));
    openWithCompanyHidden(result);

    await act(async () => {
      await result.current.handleApplyColumnConfig();
    });

    expect(result.current.columnDraftError).toBe(MSG_500);
    expect(result.current.columnConfigOpen).toBe(true);
    expect(result.current.columnDraftHidden).toEqual(new Set(["status", "company"]));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("shows the reset error toast without a success toast when resetting fails", async () => {
    saveImportColumnConfig.mockImplementation(async () => {
      throw new Error(MSG_500);
    });
    const { result } = renderHook(() => useDataImporterColumnConfig(createProps()));

    await act(async () => {
      await result.current.handleResetColumnConfig();
    });

    expect(toast.error).toHaveBeenCalledWith("Không thể khôi phục cấu hình cột. Vui lòng thử lại.", { prefix: false });
    expect(toast.success).not.toHaveBeenCalled();
    expect(result.current.columnWidths).toEqual({ date: 160 });
  });

  it("keeps the new width on screen and shows an error toast when saving the width fails", async () => {
    saveImportColumnConfig.mockImplementation(async () => {
      throw new Error(MSG_500);
    });
    const { result } = renderHook(() => useDataImporterColumnConfig(createProps()));

    await dragDateColumn(result, 150);

    expect(toast.error).toHaveBeenCalledWith("Không thể lưu chiều rộng cột. Vui lòng thử lại.", { prefix: false });
    expect(result.current.columnWidths).toEqual({ date: 210 });
  });

  it("ignores a second apply click while the first save is still pending", async () => {
    const pending = deferred();
    saveImportColumnConfig.mockImplementation(() => pending.promise);
    const { result } = renderHook(() => useDataImporterColumnConfig(createProps()));
    openWithCompanyHidden(result);

    let first;
    await act(async () => {
      first = result.current.handleApplyColumnConfig();
      await result.current.handleApplyColumnConfig();
      await result.current.handleResetColumnConfig();
    });

    expect(saveImportColumnConfig).toHaveBeenCalledTimes(1);

    await act(async () => {
      pending.resolve({ hidden: ["status", "company"], widths: {} });
      await first;
    });
    expect(toast.success).toHaveBeenCalledTimes(1);
  });
});
