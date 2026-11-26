import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import DataImporterSelectionActions from "@/components/dataImporter/DataImporterSelectionActions.jsx";

function renderActions(props = {}) {
  const handlers = {
    onSelectFiltered: vi.fn(),
    onMarkReviewed: vi.fn(),
    onUnmarkReviewed: vi.fn(),
    onDeleteSelected: vi.fn(),
    onHardDeleteSelected: vi.fn(),
    onApplyLicenseExclusion: vi.fn(),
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
      canReview
      canUnreview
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

    await user.click(screen.getByRole("button", { name: "Đánh dấu đã rà soát" }));
    await user.click(screen.getByRole("button", { name: "Bỏ đánh dấu đã rà soát" }));
    await user.click(screen.getByRole("button", { name: "Đối chiếu giấy phép" }));
    await user.click(screen.getByRole("button", { name: "Xuất Excel" }));
    await user.click(screen.getByRole("button", { name: "Đánh dấu xóa" }));
    await user.click(screen.getByRole("button", { name: "Xóa vĩnh viễn" }));
    await user.click(screen.getByRole("button", { name: "Bỏ chọn tất cả" }));

    expect(handlers.onMarkReviewed).toHaveBeenCalledTimes(1);
    expect(handlers.onUnmarkReviewed).toHaveBeenCalledTimes(1);
    expect(handlers.onApplyLicenseExclusion).toHaveBeenCalledTimes(1);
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
        canReview
        canEdit={false}
        canDelete={false}
        onMarkReviewed={vi.fn()}
      />,
    );

    expect(screen.getByRole("region", { name: "Hành động hàng loạt" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Đánh dấu xóa" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Xóa vĩnh viễn" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Đánh dấu đã rà soát" })).toBeInTheDocument();
  });

  it("khoá thao tác khi không đủ quyền", () => {
    render(
      <DataImporterSelectionActions
        selectedCount={2}
        filteredKeysLength={4}
        canReview={false}
        canUnreview={false}
        canEdit
        canDelete={false}
      />,
    );

    expect(screen.getByRole("button", { name: "Đánh dấu đã rà soát" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Bỏ đánh dấu đã rà soát" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Đánh dấu xóa" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Xóa vĩnh viễn" })).toBeDisabled();
  });
});
