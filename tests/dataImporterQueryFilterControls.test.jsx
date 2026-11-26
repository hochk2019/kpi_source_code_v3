import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import DataImporterQueryFilterControls from "@/components/dataImporter/DataImporterQueryFilterControls.jsx";

afterEach(() => {
  cleanup();
});

function createProps(overrides = {}) {
  return {
    query: "",
    mainSearchHelpTextId: "search-help",
    datePreset: "none",
    dateRangePresets: [
      { key: "7d", label: "7 ngày gần nhất" },
      { key: "30d", label: "30 ngày gần nhất" },
    ],
    searchRange: { from: "", to: "" },
    filterNoStaff: false,
    filterNoTeam: false,
    coFilterMode: "all",
    coFilterMin: 0,
    coFilterActive: false,
    coFilterMatches: 0,
    coFilterOptions: [
      { value: "all", label: "Tất cả" },
      { value: "matched", label: "Đạt C/O" },
      { value: "min", label: "Tối thiểu" },
    ],
    onQueryChange: vi.fn(),
    onClearQuery: vi.fn(),
    onDatePresetChange: vi.fn(),
    onSearchRangeFromChange: vi.fn(),
    onSearchRangeToChange: vi.fn(),
    onClearSearchRange: vi.fn(),
    onFilterNoStaffChange: vi.fn(),
    onFilterNoTeamChange: vi.fn(),
    onCoFilterModeChange: vi.fn(),
    onCoFilterMinChange: vi.fn(),
    ...overrides,
  };
}

describe("DataImporterQueryFilterControls", () => {
  it("ô tìm kiếm gọi onQueryChange và onClearQuery", async () => {
    const user = userEvent.setup();
    const props = createProps({ query: "A11" });

    render(<DataImporterQueryFilterControls {...props} />);

    const input = screen.getByRole("searchbox", { name: "Tìm nhanh danh sách tờ khai" });
    fireEvent.change(input, { target: { value: "B22" } });
    expect(props.onQueryChange).toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /xoá|xóa|clear/i }));
  });

  it("menu Thời gian forward các thao tác ngày", async () => {
    const user = userEvent.setup();
    const props = createProps({ searchRange: { from: "2026-01-01", to: "2026-01-31" } });

    render(<DataImporterQueryFilterControls {...props} />);
    await user.click(screen.getByRole("button", { name: "Lọc theo khoảng thời gian" }));

    fireEvent.change(screen.getByRole("combobox", { name: "Chọn nhanh khoảng thời gian" }), {
      target: { value: "30d" },
    });
    expect(props.onDatePresetChange).toHaveBeenCalledWith("30d");

    fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: "2026-02-01" } });
    expect(props.onSearchRangeFromChange).toHaveBeenCalledWith("2026-02-01");

    fireEvent.change(screen.getByLabelText("Đến ngày"), { target: { value: "2026-02-28" } });
    expect(props.onSearchRangeToChange).toHaveBeenCalledWith("2026-02-28");

    fireEvent.click(screen.getByRole("button", { name: "Xóa lọc ngày" }));
    expect(props.onClearSearchRange).toHaveBeenCalledTimes(1);
  });

  it("menu Bộ lọc forward checkbox và lọc C/O", async () => {
    const user = userEvent.setup();
    const props = createProps({
      filterNoStaff: true,
      coFilterMode: "min",
      coFilterActive: true,
      coFilterMatches: 5,
      extraFilterContent: <button type="button">extra-filter</button>,
    });

    render(<DataImporterQueryFilterControls {...props} />);
    await user.click(screen.getByRole("button", { name: /Bộ lọc/ }));

    fireEvent.click(screen.getByRole("checkbox", { name: "Chưa gán nhân viên" }));
    expect(props.onFilterNoStaffChange).toHaveBeenCalledWith(false);

    fireEvent.click(screen.getByRole("checkbox", { name: "Chưa gán tổ đội" }));
    expect(props.onFilterNoTeamChange).toHaveBeenCalledWith(true);

    fireEvent.change(screen.getByRole("combobox", { name: "Lọc C/O" }), {
      target: { value: "matched" },
    });
    expect(props.onCoFilterModeChange).toHaveBeenCalledWith("matched");

    fireEvent.change(screen.getByRole("spinbutton", { name: "Tối thiểu dòng C/O" }), {
      target: { value: "3" },
    });
    expect(props.onCoFilterMinChange).toHaveBeenCalledWith("3");

    expect(screen.getByText(/Đáp ứng C\/O: 5 tờ khai/)).toBeInTheDocument();
    expect(screen.getByText("extra-filter")).toBeInTheDocument();
  });

  it("hiển thị số bộ lọc đang bật trên nhãn nút", () => {
    render(
      <DataImporterQueryFilterControls
        {...createProps({ filterNoStaff: true, coFilterActive: true, extraFilterActiveCount: 1 })}
      />,
    );

    expect(screen.getByRole("button", { name: "Bộ lọc tờ khai" })).toHaveTextContent("Bộ lọc (3)");
  });
});
