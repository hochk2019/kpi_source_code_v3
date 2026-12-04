import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import MstToolbar from "@/components/mst-periods/MstToolbar.jsx";

const STAFF = "Đặng Thu Hà";

function renderToolbar(filters, extra = {}) {
  const onFilterChange = vi.fn();
  render(
    <MstToolbar
      query=""
      onQueryChange={() => {}}
      filters={{ staff: "", team: "", origin: "", changed: "", ...filters }}
      onFilterChange={onFilterChange}
      staffOptions={["Hà bé", "Hòa"]}
      teamOptions={["Team 1"]}
      pageSize={25}
      onPageSizeChange={() => {}}
      canEdit={false}
      {...extra}
    />,
  );
  return { onFilterChange };
}

describe("MstToolbar: thẻ lọc nhân viên", () => {
  afterEach(() => cleanup());

  it("không lọc nhân viên thì không có thẻ", () => {
    renderToolbar({});
    expect(screen.queryByTestId("mst-staff-filter-chip")).toBeNull();
  });

  it("đang lọc nhân viên: thẻ hiện tên, bấm X gọi onFilterChange({ staff: '' })", async () => {
    const user = userEvent.setup();
    const { onFilterChange } = renderToolbar({ staff: STAFF });

    const chip = screen.getByTestId("mst-staff-filter-chip");
    expect(chip.textContent).toContain(STAFF);

    await user.click(screen.getByRole("button", { name: "Xóa lọc nhân viên " + STAFF }));
    expect(onFilterChange).toHaveBeenCalledWith({ staff: "" });
  });

  it("tên đang lọc không có trong danh sách (tên chính, MST lưu tên gọi khác): ô chọn vẫn hiện đúng tên", async () => {
    const user = userEvent.setup();
    renderToolbar({ staff: STAFF });

    await user.click(screen.getByRole("button", { name: /Bộ lọc \(1\)/ }));
    const select = document.getElementById("mst-filter-staff");
    expect(select).not.toBeNull();
    expect(select.value).toBe(STAFF);
  });
});
