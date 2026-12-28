import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import AgencyMultiSelect from "../src/components/mst-periods/dialogs/AgencyMultiSelect.jsx";

const items = [
  { id: "1", label: "ZZ-TEST Một", fullName: "Công ty TNHH ZZ-TEST Một Việt Nam", shortName: "", taxCode: "0999000021" },
  { id: "2", label: "ZZ-TEST-2", fullName: "Công ty Cổ phần ZZ-TEST Hai", shortName: "ZZ-TEST-2", taxCode: "0999000022" },
];

function renderSelect(props = {}) {
  const onChange = vi.fn();
  render(
    <div>
      <div id="agency-label">Đại lý</div>
      <AgencyMultiSelect
        value={[]}
        onChange={onChange}
        items={items}
        inputId="agency-input"
        labelledBy="agency-label"
        addHref="?tab=mst-hq&mstTab=hq&agency=new"
        {...props}
      />
    </div>,
  );
  return { onChange };
}

afterEach(cleanup);

describe("AgencyMultiSelect", () => {
  it("mở popover, hiện tên phụ và link thêm đại lý, chọn option", async () => {
    const user = userEvent.setup();
    const { onChange } = renderSelect();
    await user.click(screen.getByRole("combobox", { name: "Đại lý" }));
    expect(screen.getByText("Công ty TNHH ZZ-TEST Một Việt Nam · 0999000021")).toBeTruthy();
    const link = screen.getByRole("link", { name: /Thêm tên đại lý HQ trong Đối tác dịch vụ/ });
    expect(link.getAttribute("href")).toBe("?tab=mst-hq&mstTab=hq&agency=new");
    expect(link.getAttribute("target")).toBe("_blank");
    await user.click(screen.getByRole("option", { name: /ZZ-TEST Một/ }));
    expect(onChange).toHaveBeenCalledWith(["ZZ-TEST Một"]);
  });

  it("chip có aria-label Bỏ label và bấm chip toggle off", async () => {
    const user = userEvent.setup();
    const { onChange } = renderSelect({ value: ["ZZ-TEST-2", "ZZ-TEST Một"] });
    await user.click(screen.getByRole("button", { name: "Bỏ ZZ-TEST-2" }));
    expect(onChange).toHaveBeenCalledWith(["ZZ-TEST Một"]);
  });

  it("lọc theo tên/MST không dấu và option đã chọn vẫn toggle off", async () => {
    const user = userEvent.setup();
    const { onChange } = renderSelect({ value: ["ZZ-TEST-2"] });
    await user.click(screen.getByRole("combobox", { name: "Đại lý" }));
    await user.type(screen.getByPlaceholderText("Tìm đại lý"), "0999000022");
    expect(screen.queryByText("ZZ-TEST Một")).toBeNull();
    await user.click(screen.getByRole("option", { name: /ZZ-TEST-2/ }));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  it("hiện trạng thái loading/error và vẫn giữ link thêm đại lý", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<AgencyMultiSelect value={[]} onChange={vi.fn()} items={[]} loading inputId="a" addHref="/add" />);
    await user.click(screen.getByRole("combobox"));
    expect(screen.getByText("Đang tải danh mục đại lý…")).toBeTruthy();
    rerender(<AgencyMultiSelect value={[]} onChange={vi.fn()} items={[]} error={new Error("x")} inputId="a" addHref="/add" />);
    expect(screen.getByText("Không tải được danh mục đại lý.")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Thêm tên đại lý HQ trong Đối tác dịch vụ/ })).toBeTruthy();
  });
});
