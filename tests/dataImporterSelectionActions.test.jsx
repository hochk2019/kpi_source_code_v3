import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import DataImporterSelectionActions from "@/components/dataImporter/DataImporterSelectionActions.jsx";

function renderActions(props = {}) {
  const handlers = {
    onSelectFiltered: vi.fn(),
    onDeleteSelected: vi.fn(),
    onHardDeleteSelected: vi.fn(),
    onExportSelected: vi.fn(),
    onClearSelection: vi.fn(),
    ...props,
  };

  render(
    <DataImporterSelectionActions
      selectedCount={3}
      filteredKeysLength={8}
      filteredSelected={false}
      shouldUseServerSearch={false}
      canEdit
      canDelete
      {...handlers}
    />,
  );

  return handlers;
}

afterEach(() => {
  cleanup();
});

describe("DataImporterSelectionActions", () => {
  it("hiển thị số lượng đã chọn và gọi đúng callback cho từng thao tác", async () => {
    const user = userEvent.setup();
    const handlers = renderActions();

    expect(screen.getByRole("region", { name: "Hành động hàng loạt" })).toBeInTheDocument();
    expect(screen.getByText(/đã chọn/i)).toBeInTheDocument();
    expect(screen.getByText("3/8")).toBeInTheDocument();

    // Thao tác đánh dấu rà soát đã bị ẩn khỏi thanh hành động hàng loạt.
    expect(screen.queryByRole("button", { name: "Đánh dấu đã rà soát" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Bỏ đánh dấu đã rà soát" })).not.toBeInTheDocument();

    // Đối chiếu giấy phép browser-side đã bị xoá (design 6.4): không còn nút trên thanh hành động.
    expect(screen.queryByRole("button", { name: "Đối chiếu giấy phép" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Xuất Excel" }));
    await user.click(screen.getByRole("button", { name: "Đánh dấu xóa" }));
    await user.click(screen.getByRole("button", { name: "Xóa vĩnh viễn" }));
    await user.click(screen.getByRole("button", { name: "Bỏ chọn tất cả" }));

    expect(handlers.onExportSelected).toHaveBeenCalledTimes(1);
    expect(handlers.onDeleteSelected).toHaveBeenCalledTimes(1);
    expect(handlers.onHardDeleteSelected).toHaveBeenCalledTimes(1);
    expect(handlers.onClearSelection).toHaveBeenCalledTimes(1);
  });

  it("ẩn hoàn toàn thanh thao tác khi chưa chọn dòng nào", () => {
    render(
      <DataImporterSelectionActions
        selectedCount={0}
        filteredKeysLength={0}
        canEdit
        canDelete
      />,
    );

    expect(screen.queryByRole("region", { name: "Hành động hàng loạt" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Đánh dấu đã rà soát" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Xuất Excel" })).not.toBeInTheDocument();
  });

  it("không có thao tác huỷ diệt khi canEdit = false", () => {
    render(
      <DataImporterSelectionActions
        selectedCount={2}
        filteredKeysLength={4}
        canEdit={false}
        canDelete={false}
      />,
    );

    expect(screen.getByRole("region", { name: "Hành động hàng loạt" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Đánh dấu xóa" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Xóa vĩnh viễn" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Đánh dấu đã rà soát" })).not.toBeInTheDocument();
  });

  it("khoá thao tác khi không đủ quyền", () => {
    render(
      <DataImporterSelectionActions
        selectedCount={2}
        filteredKeysLength={4}
        canEdit
        canDelete={false}
      />,
    );

    expect(screen.queryByRole("button", { name: "Đánh dấu đã rà soát" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Bỏ đánh dấu đã rà soát" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Đánh dấu xóa" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Xóa vĩnh viễn" })).toBeDisabled();
  });
});
