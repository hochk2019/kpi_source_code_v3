import { describe, expect, it, vi } from "vitest";

import createDataImporterListProps from "@/components/dataImporter/dataImporterListProps.js";

describe("dataImporterListProps", () => {
  it("builds list controls props and paging callbacks", () => {
    const setPage = vi.fn();
    const onOpenColumnConfig = vi.fn();
    const props = createDataImporterListProps({
      columnDraftHidden: new Set(["c1", "c2", "c3", "c4"]),
      totalConfigColumns: 4,
      isReadOnlyForEdits: false,
      mode: "saved",
      canEdit: true,
      rawRowsLength: 10,
      rowDiffMap: new Map([["k1", { before: {}, after: {} }]]),
      reconcileFrom: "2026-11-01",
      reconcileTo: "2026-11-30",
      onReconcileApplied: vi.fn(),
      selectedPresetId: "preset-1",
      hasDuplicate11Rows: true,
      deleteEnabled: true,
      filteredKeyCount: 4,
      total: 24,
      maxPage: 6,
      query: "A12",
      setPage,
      onOpenColumnConfig,
      queryFilterControlsProps: { query: "A12" },
      selectionActionsProps: { selectedCount: 2 },
    });

    expect(props.columnDraftVisibleCount).toBe(1);
    const list = props.listControlsPanelProps;
    expect(list).toMatchObject({
      mode: "saved",
      total: 24,
      query: "A12",
      onOpenColumnConfig,
      queryFilterControlsProps: { query: "A12" },
      selectionActionsProps: { selectedCount: 2 },
    });
    expect(list.filterPresetControlsProps.selectedPresetId).toBe("preset-1");
    expect(list.duplicateWorkflowControlsProps).toMatchObject({
      canResolveDuplicates11: true,
      filteredKeyCount: 4,
      reconcileFrom: "2026-11-01",
      reconcileTo: "2026-11-30",
    });
    expect(typeof list.duplicateWorkflowControlsProps.onReconcileApplied).toBe("function");
    expect(list.gridToolbarControlsProps.canSave).toBe(true);

    list.gridToolbarControlsProps.onPreviousPage();
    list.gridToolbarControlsProps.onNextPage();
    expect(setPage.mock.calls[0][0](3)).toBe(2);
    expect(setPage.mock.calls[1][0](5)).toBe(6);
  });

  it("F9: không có thay đổi đang chờ thì nút Lưu chỉnh sửa tắt dù danh sách có dữ liệu", () => {
    const base = {
      isReadOnlyForEdits: false,
      mode: "saved",
      canEdit: true,
      rawRowsLength: 10,
      setPage: vi.fn(),
    };

    // Không truyền rowDiffMap: trước đây nút bật sai vì chỉ nhìn số dòng.
    expect(
      createDataImporterListProps({ ...base }).listControlsPanelProps.gridToolbarControlsProps.canSave,
    ).toBe(false);

    // rowDiffMap rỗng cũng tắt.
    expect(
      createDataImporterListProps({ ...base, rowDiffMap: new Map() }).listControlsPanelProps
        .gridToolbarControlsProps.canSave,
    ).toBe(false);

    // Có ít nhất một dòng đang sửa dở thì mới bật.
    expect(
      createDataImporterListProps({ ...base, rowDiffMap: new Map([["k1", {}]]) }).listControlsPanelProps
        .gridToolbarControlsProps.canSave,
    ).toBe(true);
  });

  it("read-only saved mode cannot save or resolve duplicates; sync preview is passed through", () => {
    const props = createDataImporterListProps({
      totalConfigColumns: 3,
      isReadOnlyForEdits: true,
      mode: "preview",
      previewSource: "sync",
      rawRowsLength: 0,
      hasDuplicate11Rows: true,
      deleteEnabled: false,
      setPage: vi.fn(),
    });

    expect(props.columnDraftVisibleCount).toBe(3);
    expect(props.listControlsPanelProps.previewSource).toBe("sync");
    expect(props.listControlsPanelProps.gridToolbarControlsProps.canSave).toBe(false);
    expect(props.listControlsPanelProps.duplicateWorkflowControlsProps.canResolveDuplicates11).toBe(false);
  });

  it("isViewer: ẩn bộ lọc đã lưu và cấu hình cột (dữ liệu riêng tài khoản)", () => {
    const onOpenColumnConfig = vi.fn();
    const props = createDataImporterListProps({
      isViewer: true,
      selectedPresetId: "preset-1",
      savedPresets: [{ id: "preset-1" }],
      onOpenColumnConfig,
      setPage: vi.fn(),
    });

    expect(props.listControlsPanelProps.filterPresetControlsProps).toBeNull();
    expect(props.listControlsPanelProps.onOpenColumnConfig).toBeNull();
  });
});
