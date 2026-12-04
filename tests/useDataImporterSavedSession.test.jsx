import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";

import useDataImporterSavedSession from "@/components/dataImporter/useDataImporterSavedSession.js";

const dialogMocks = vi.hoisted(() => ({
  confirm: vi.fn(() => Promise.resolve(true)),
}));

vi.mock("@/hooks/useAppDialog.tsx", () => ({
  useAppDialog: () => dialogMocks,
}));

function createProps(overrides = {}) {
  const fileRef = overrides.fileRef ?? { current: { value: "selected.xlsx" } };

  return {
    fileRef,
    hasUnsaved: false,
    mode: "saved",
    rawRowsLength: 1,
    defaultCoFilterMin: 5,
    loadRules: vi.fn(() => ({ license: { exclude: { codes: ["E01"] } } })),
    getDeclRows: vi.fn(() => [
      { so_tk: "TK-002", date: "2025-01-02" },
      { so_tk: "TK-001", date: "2025-01-01" },
    ]),
    sortDeclRows: vi.fn((rows) => [...rows].sort((a, b) => a.so_tk.localeCompare(b.so_tk))),
    ensureLicenseFields: vi.fn((row) => ({ ...row, licenseReady: true })),
    ensureCOFields: vi.fn((row) => ({ ...row, coReady: true })),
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
    setFilterNoStaff: vi.fn(),
    setFilterNoTeam: vi.fn(),
    setFilterDuplicate11: vi.fn(),
    setCoFilterMode: vi.fn(),
    setCoFilterMin: vi.fn(),
    setSelectedKeys: vi.fn(),
    setHasUnsaved: vi.fn(),
    ...overrides,
  };
}

describe("useDataImporterSavedSession", () => {
  afterEach(() => {
    vi.clearAllMocks();
    dialogMocks.confirm.mockResolvedValue(true);
  });

  it("loads saved rows and resets the saved-session UI state", async () => {
    const props = createProps();
    const { result } = renderHook(() => useDataImporterSavedSession(props));

    let loaded = false;
    await act(async () => {
      loaded = await result.current.loadSavedRows();
    });

    expect(loaded).toBe(true);
    expect(props.loadRules).toHaveBeenCalledTimes(1);
    expect(props.setRules).toHaveBeenCalledWith({ license: { exclude: { codes: ["E01"] } } });
    expect(props.setRawRows).toHaveBeenCalledWith([
      { so_tk: "TK-001", date: "2025-01-01", licenseReady: true, coReady: true },
      { so_tk: "TK-002", date: "2025-01-02", licenseReady: true, coReady: true },
    ]);
    expect(props.updateBaselineSnapshot).toHaveBeenCalledWith([
      { so_tk: "TK-001", date: "2025-01-01", licenseReady: true, coReady: true },
      { so_tk: "TK-002", date: "2025-01-02", licenseReady: true, coReady: true },
    ]);
    expect(props.setRowSaveStatus).toHaveBeenCalledWith({});
    expect(props.setRowHistoryExpanded).toHaveBeenCalledWith({});
    expect(props.setRowHistoryEntries).toHaveBeenCalledWith({});
    expect(props.setMode).toHaveBeenCalledWith("saved");
    expect(props.setPage).toHaveBeenCalledWith(1);
    expect(props.setQuery).toHaveBeenCalledWith("");
    expect(props.setSelectedFile).toHaveBeenCalledWith("");
    expect(props.setFilterNoStaff).toHaveBeenCalledWith(false);
    expect(props.setFilterNoTeam).toHaveBeenCalledWith(false);
    expect(props.setFilterDuplicate11).toHaveBeenCalledWith(false);
    expect(props.setCoFilterMode).toHaveBeenCalledWith("all");
    expect(props.setCoFilterMin).toHaveBeenCalledWith(5);
    expect(props.setSelectedKeys).toHaveBeenCalledWith([]);
    expect(props.setHasUnsaved).toHaveBeenCalledWith(false);
    expect(props.fileRef.current.value).toBe("");
  });

  it("prompts before discarding unsaved saved-mode edits", async () => {
    dialogMocks.confirm.mockResolvedValue(false);
    const props = createProps({
      hasUnsaved: true,
      mode: "saved",
    });
    const { result } = renderHook(() => useDataImporterSavedSession(props));

    let loaded = true;
    await act(async () => {
      loaded = await result.current.loadSavedRows();
    });

    expect(loaded).toBe(false);
    expect(dialogMocks.confirm).toHaveBeenCalledTimes(1);
    expect(props.setRawRows).not.toHaveBeenCalled();
    expect(props.fileRef.current.value).toBe("");
  });

  it("auto-loads saved rows on mount and clears duplicate-only filter when leaving saved mode", async () => {
    const props = createProps({
      hasUnsaved: false,
      mode: "saved",
      rawRowsLength: 0,
    });
    const { rerender } = renderHook((hookProps) => useDataImporterSavedSession(hookProps), {
      initialProps: props,
    });

    await waitFor(() => {
      expect(props.setRawRows).toHaveBeenCalledTimes(1);
    });

    const nextProps = {
      ...props,
      mode: "preview",
      rawRowsLength: 2,
    };

    rerender(nextProps);

    await waitFor(() => {
      expect(props.setFilterDuplicate11).toHaveBeenCalledWith(false);
    });
  });

  it("giữ nguyên các filter khi tự nạp dữ liệu lúc mới mở trang (cng-bsed)", async () => {
    const props = createProps({ rawRowsLength: 0 });
    renderHook(() => useDataImporterSavedSession(props));

    await waitFor(() => {
      expect(props.setRawRows).toHaveBeenCalled();
    });

    expect(props.setFilterNoStaff).not.toHaveBeenCalled();
    expect(props.setFilterNoTeam).not.toHaveBeenCalled();
    expect(props.setFilterDuplicate11).not.toHaveBeenCalled();
    expect(props.setCoFilterMode).not.toHaveBeenCalled();
    expect(props.setCoFilterMin).not.toHaveBeenCalled();
  });

  it("giữ query gieo từ deep-link q khi tự nạp dữ liệu lúc mới mở trang (design 5.10)", async () => {
    const props = createProps({ rawRowsLength: 0 });
    renderHook(() => useDataImporterSavedSession(props));

    await waitFor(() => {
      expect(props.setRawRows).toHaveBeenCalled();
    });

    // query là một bộ lọc: preserveFilters=true của nhịp nạp đầu trang phải giữ nó lại,
    // không thì q một lần trên URL bị xoá trước khi người dùng kịp nhìn thấy.
    expect(props.setQuery).not.toHaveBeenCalled();
  });

  it("loadSavedRows với preserveFilters=true giữ cả query (query là một bộ lọc)", async () => {
    const props = createProps();
    const { result } = renderHook(() => useDataImporterSavedSession(props));

    await act(async () => {
      await result.current.loadSavedRows({ bypassConfirm: true, preserveFilters: true });
    });

    expect(props.setQuery).not.toHaveBeenCalled();
  });

  it("vẫn reset filter khi người dùng chủ động nạp lại danh sách đã lưu", async () => {
    const props = createProps();
    const { result } = renderHook(() => useDataImporterSavedSession(props));

    await act(async () => {
      await result.current.loadSavedRows();
    });

    expect(props.setFilterNoStaff).toHaveBeenCalledWith(false);
    expect(props.setFilterNoTeam).toHaveBeenCalledWith(false);
    expect(props.setCoFilterMode).toHaveBeenCalledWith("all");
  });

  describe("bo loc can doi chieu lai (C1)", () => {
    it("khong co preserveFilters: reset filterNeedsReconcile ve false", async () => {
      const setFilterNeedsReconcile = vi.fn();
      const props = createProps({ setFilterNeedsReconcile });
      const { result } = renderHook(() => useDataImporterSavedSession(props));

      await act(async () => {
        await result.current.loadSavedRows();
      });

      expect(setFilterNeedsReconcile).toHaveBeenCalledWith(false);
    });

    it("preserveFilters=true: khong reset filterNeedsReconcile", async () => {
      const setFilterNeedsReconcile = vi.fn();
      const props = createProps({ setFilterNeedsReconcile });
      const { result } = renderHook(() => useDataImporterSavedSession(props));

      await act(async () => {
        await result.current.loadSavedRows({ preserveFilters: true });
      });

      expect(setFilterNeedsReconcile).not.toHaveBeenCalled();
    });
  });

});
