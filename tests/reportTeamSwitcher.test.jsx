import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TeamSwitcher } from "@/components/reporting/TeamSwitcher.jsx";

afterEach(cleanup);

const TEAMS = [
  { key: "t3", name: "Tổ 3", stats: { decls: 139 } },
  { key: "t1", name: "Tổ 1", stats: { decls: 120 } },
  { key: "t2", name: "Tổ 2", stats: { decls: 90 } },
];

function renderSwitcher(props = {}) {
  return render(
    <TeamSwitcher
      teams={TEAMS}
      selectedKey="t3"
      onSelectTeam={vi.fn()}
      onClose={vi.fn()}
      from="2026-11-01"
      to="2026-11-30"
      canExport
      exporting={false}
      onExportTeam={vi.fn()}
      {...props}
    />,
  );
}

describe("TeamSwitcher (design mục 8, task D1)", () => {
  it("không có tổ được chọn: không render gì", () => {
    const { container } = renderSwitcher({ selectedKey: null });
    expect(container.innerHTML).toBe("");
  });

  it("hiện nhãn 'Chi tiết tổ' và nút các tổ theo thứ tự bảng", () => {
    renderSwitcher();
    expect(screen.getByText("Chi tiết tổ")).toBeTruthy();
    const group = screen.getByRole("group", { name: "Chọn tổ" });
    const buttons = group.querySelectorAll("button");
    expect(buttons.length).toBe(3);
    expect(buttons[0].textContent).toBe("Tổ 3");
    expect(buttons[1].textContent).toBe("Tổ 1");
    expect(buttons[2].textContent).toBe("Tổ 2");
  });

  it("bấm tên tổ khác gọi onSelectTeam với key tổ đó", () => {
    const onSelectTeam = vi.fn();
    renderSwitcher({ onSelectTeam });
    fireEvent.click(screen.getByRole("button", { name: "Tổ 2" }));
    expect(onSelectTeam).toHaveBeenCalledWith("t2");
  });

  it("'Tổ sau' ở tổ cuối danh sách quay vòng về tổ đầu; 'Tổ trước' ở tổ đầu về tổ cuối", () => {
    const onSelectTeam = vi.fn();
    renderSwitcher({ selectedKey: "t2", onSelectTeam });
    fireEvent.click(screen.getByRole("button", { name: /Tổ sau/ }));
    expect(onSelectTeam).toHaveBeenCalledWith("t3");

    onSelectTeam.mockClear();
    cleanup();
    renderSwitcher({ selectedKey: "t3", onSelectTeam });
    fireEvent.click(screen.getByRole("button", { name: /Tổ trước/ }));
    expect(onSelectTeam).toHaveBeenCalledWith("t2");
  });

  it("'Tổ sau' từ tổ đầu sang tổ kế tiếp theo thứ tự bảng", () => {
    const onSelectTeam = vi.fn();
    renderSwitcher({ selectedKey: "t3", onSelectTeam });
    fireEvent.click(screen.getByRole("button", { name: /Tổ sau/ }));
    expect(onSelectTeam).toHaveBeenCalledWith("t1");
  });

  it("trên 8 tổ: dùng <select> thay SegmentedControl", () => {
    const many = Array.from({ length: 9 }, (_, i) => ({
      key: `k${i}`,
      name: `Tổ ${i + 1}`,
      stats: { decls: 10 },
    }));
    renderSwitcher({ teams: many, selectedKey: "k0" });
    expect(screen.getByRole("combobox", { name: "Chọn tổ" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Chọn tổ" })).toBeNull();
  });

  it("select đổi giá trị gọi onSelectTeam", () => {
    const many = Array.from({ length: 9 }, (_, i) => ({
      key: `k${i}`,
      name: `Tổ ${i + 1}`,
      stats: { decls: 10 },
    }));
    const onSelectTeam = vi.fn();
    renderSwitcher({ teams: many, selectedKey: "k0", onSelectTeam });
    fireEvent.change(screen.getByRole("combobox", { name: "Chọn tổ" }), { target: { value: "k5" } });
    expect(onSelectTeam).toHaveBeenCalledWith("k5");
  });

  it("liên kết 'Xem n tờ khai của tổ' trỏ sang trang Tờ khai lọc theo tổ và kỳ", () => {
    renderSwitcher({ selectedKey: "t3" });
    const link = screen.getByRole("link", { name: "Xem 139 tờ khai của tổ" });
    const href = link.getAttribute("href");
    expect(href).toContain("tab=import");
    const params = new URLSearchParams(href.slice(1));
    expect(params.get("team")).toBe("Tổ 3");
    expect(params.get("from")).toBe("2026-11-01");
    expect(params.get("to")).toBe("2026-11-30");
  });

  it("'Đóng chi tiết' gọi onClose; 'Xuất Excel tổ này' gọi onExportTeam", () => {
    const onClose = vi.fn();
    const onExportTeam = vi.fn();
    renderSwitcher({ onClose, onExportTeam });
    fireEvent.click(screen.getByRole("button", { name: "Đóng chi tiết" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: /Xuất Excel tổ này/ }));
    expect(onExportTeam).toHaveBeenCalledTimes(1);
  });

  it("thanh dính: class sticky, nền surface-base, không màu cứng", () => {
    const { container } = renderSwitcher();
    const bar = container.firstChild;
    expect(String(bar.className)).toContain("sticky");
    expect(String(bar.className)).toContain("--ds-surface-base");
    expect(String(bar.className)).not.toMatch(/#[0-9a-fA-F]{3,6}/);
  });
});
