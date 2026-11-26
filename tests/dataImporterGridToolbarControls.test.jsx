import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import DataImporterGridToolbarControls from "@/components/dataImporter/DataImporterGridToolbarControls.jsx";

afterEach(() => {
  cleanup();
});

function createProps(overrides = {}) {
  return {
    viewMode: "table",
    onChangeViewMode: vi.fn(),
    freezeColumnsEnabled: false,
    onChangeFreezeColumnsEnabled: vi.fn(),
    effectiveCardColumns: 3,
    cardGridColumnOptions: ["auto", 1, 2, 3, 4],
    onChangeCardGridColumns: vi.fn(),
    canEdit: true,
    canSave: true,
    onSaveAll: vi.fn(),
    onOpenColumnConfig: vi.fn(),
    ...overrides,
  };
}

async function openMenu(user) {
  await user.click(screen.getByRole("button", { name: "Tuỳ chọn hiển thị" }));
}

describe("DataImporterGridToolbarControls", () => {
  it("menu Hiển thị đổi kiểu xem, giữ cột cố định và mở cấu hình cột", async () => {
    const user = userEvent.setup();
    const props = createProps();

    render(<DataImporterGridToolbarControls {...props} />);
    await openMenu(user);

    fireEvent.click(screen.getByRole("button", { name: "Thẻ" }));
    expect(props.onChangeViewMode).toHaveBeenCalledWith("card");

    fireEvent.click(screen.getByRole("switch"));
    expect(props.onChangeFreezeColumnsEnabled).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByRole("button", { name: "Cấu hình cột hiển thị" }));
    expect(props.onOpenColumnConfig).toHaveBeenCalledTimes(1);
  });

  it("hiển thị chọn bố cục thẻ khi ở chế độ card", async () => {
    const user = userEvent.setup();
    const props = createProps({ viewMode: "card" });

    render(<DataImporterGridToolbarControls {...props} />);
    await openMenu(user);

    expect(screen.queryByText("Giữ cột cố định")).toBeNull();
    fireEvent.change(screen.getByRole("combobox", { name: "Bố cục thẻ" }), {
      target: { value: "4" },
    });
    expect(props.onChangeCardGridColumns).toHaveBeenCalledWith("4");
  });

  it("Lưu chỉnh sửa gọi onSaveAll và bị khoá khi canSave = false", async () => {
    const user = userEvent.setup();
    const onSaveAll = vi.fn();
    const { unmount } = render(
      <DataImporterGridToolbarControls {...createProps({ onSaveAll, canSave: true })} />,
    );
    await user.click(screen.getByRole("button", { name: "Lưu tất cả chỉnh sửa" }));
    expect(onSaveAll).toHaveBeenCalledTimes(1);
    unmount();

    render(<DataImporterGridToolbarControls {...createProps({ canSave: false })} />);
    expect(screen.getByRole("button", { name: "Chưa có thay đổi nào cần lưu" })).toBeDisabled();
  });

  it("không hiển thị nút Lưu khi canEdit = false", () => {
    render(<DataImporterGridToolbarControls {...createProps({ canEdit: false })} />);
    expect(screen.queryByRole("button", { name: /Lưu/ })).toBeNull();
  });
});
