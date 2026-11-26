import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import DataImporterFilterPresetControls from "@/components/dataImporter/DataImporterFilterPresetControls.jsx";

afterEach(() => {
  cleanup();
});

function createProps(overrides = {}) {
  return {
    selectedPresetId: "preset-1",
    savedPresets: [
      { id: "preset-1", name: "Preset A" },
      { id: "preset-2", name: "Preset B" },
    ],
    presetBusy: false,
    presetSaving: false,
    presetLoading: false,
    presetError: "",
    appliedPreset: { id: "preset-1", name: "Preset A" },
    appliedPresetUpdatedAt: "10/03/2026 19:30",
    onSelectPreset: vi.fn(),
    onApplySelectedPreset: vi.fn(),
    onSavePresetAsNew: vi.fn(),
    onOverwriteSelectedPreset: vi.fn(),
    onDeleteSelectedPreset: vi.fn(),
    onRefreshPresetList: vi.fn(),
    onClearPresetError: vi.fn(),
    ...overrides,
  };
}

async function openMenu(user) {
  await user.click(screen.getByRole("button", { name: "Bộ lọc đã lưu" }));
}

describe("DataImporterFilterPresetControls", () => {
  it("renders the saved preset menu and forwards all interactions", async () => {
    const user = userEvent.setup();
    const props = createProps();

    render(<DataImporterFilterPresetControls {...props} />);
    await openMenu(user);

    expect(screen.getByRole("combobox")).toHaveValue("preset-1");
    expect(
      screen.getByText((_, node) =>
        node?.textContent === "Đang áp dụng: Preset A • Cập nhật 10/03/2026 19:30",
      ),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "preset-2" } });
    fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
    fireEvent.click(screen.getByRole("button", { name: "Lưu bộ lọc mới" }));
    fireEvent.click(screen.getByRole("button", { name: "Ghi đè" }));
    fireEvent.click(screen.getByRole("button", { name: "Xoá bộ lọc" }));
    fireEvent.click(screen.getByRole("button", { name: "Đồng bộ" }));

    expect(props.onSelectPreset).toHaveBeenCalledWith("preset-2");
    expect(props.onApplySelectedPreset).toHaveBeenCalledTimes(1);
    expect(props.onSavePresetAsNew).toHaveBeenCalledTimes(1);
    expect(props.onOverwriteSelectedPreset).toHaveBeenCalledTimes(1);
    expect(props.onDeleteSelectedPreset).toHaveBeenCalledTimes(1);
    expect(props.onRefreshPresetList).toHaveBeenCalledTimes(1);
  });

  it("hiển thị thông báo thân thiện thay cho lỗi gốc của máy chủ", async () => {
    const user = userEvent.setup();
    const props = createProps({ presetError: "Filter presets runtime chưa sẵn sàng." });

    render(<DataImporterFilterPresetControls {...props} />);
    await openMenu(user);

    expect(screen.getByRole("alert")).toHaveTextContent(
      /Chưa tải được bộ lọc đã lưu\. Tính năng này tạm thời chưa dùng được\./i,
    );
    expect(screen.queryByText(/runtime chưa sẵn sàng/i)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
    expect(props.onClearPresetError).toHaveBeenCalledTimes(1);
  });

  it("hides overwrite and delete actions when no preset is selected", async () => {
    const user = userEvent.setup();
    render(
      <DataImporterFilterPresetControls
        {...createProps({
          selectedPresetId: "",
          appliedPreset: null,
          appliedPresetUpdatedAt: "",
        })}
      />,
    );
    await openMenu(user);

    expect(screen.queryByRole("button", { name: "Ghi đè" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Xoá bộ lọc" })).toBeNull();
    expect(screen.queryByText(/Đang áp dụng:/i)).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("disables actions and shows loading labels when preset work is busy", async () => {
    const user = userEvent.setup();
    render(
      <DataImporterFilterPresetControls
        {...createProps({
          presetBusy: true,
          presetSaving: true,
          presetLoading: true,
        })}
      />,
    );
    await openMenu(user);

    expect(screen.getByRole("button", { name: "Áp dụng" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Đang lưu…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Ghi đè" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Xoá bộ lọc" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Đồng bộ…" })).toBeDisabled();
  });
});
