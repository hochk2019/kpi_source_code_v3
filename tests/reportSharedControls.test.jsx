import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SegmentedControl } from "@/components/reporting/shared/SegmentedControl.jsx";
import { ReportTooltip, ReportTooltipBox } from "@/components/reporting/shared/ReportTooltip.jsx";
import { ReportViewTabs } from "@/components/reporting/ReportViewTabs.jsx";

afterEach(cleanup);

describe("SegmentedControl (design mục 4)", () => {
  const options = [
    { value: "kpi", label: "Điểm KPI" },
    { value: "decls", label: "Tờ khai" },
  ];

  it("là một nhóm có tên, nút đang chọn có aria-pressed", () => {
    render(<SegmentedControl label="Chỉ số" options={options} value="kpi" onChange={() => {}} />);
    const group = screen.getByRole("group", { name: "Chỉ số" });
    expect(group).toBeTruthy();
    expect(screen.getByRole("button", { name: "Điểm KPI" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Tờ khai" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("bấm một nút gọi onChange với giá trị của nó", async () => {
    const onChange = vi.fn();
    render(<SegmentedControl label="Chỉ số" options={options} value="kpi" onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Tờ khai" }));
    expect(onChange).toHaveBeenCalledWith("decls");
  });

  it("nút đang chọn không dùng màu nhấn hay chữ đảo", () => {
    render(<SegmentedControl label="Chỉ số" options={options} value="kpi" onChange={() => {}} />);
    const className = screen.getByRole("button", { name: "Điểm KPI" }).className;
    expect(className).not.toContain("--ds-text-inverse");
    expect(className).not.toContain("--ds-accent)]");
    expect(className).toContain("--ds-surface-muted");
    expect(className).toContain("--ds-text-primary");
  });

  // cng-2nc6: ở 390px nhóm 4 nút lọc nhanh của tab Nhân viên rộng hơn màn hình làm cả trang cuộn ngang.
  it("không rộng quá khung chứa: nút xuống dòng khi màn hình hẹp", () => {
    render(<SegmentedControl label="Chỉ số" options={options} value="kpi" onChange={() => {}} />);
    const className = screen.getByRole("group", { name: "Chỉ số" }).className;
    expect(className).toContain("max-w-full");
    expect(className).toContain("flex-wrap");
  });
});

describe("ReportTooltipBox (design mục 4)", () => {
  it("dùng ba token đúng nghĩa, không đảo và không có lớp dark:", () => {
    const { container } = render(
      <ReportTooltipBox title="Tháng 11/2026" lines={[{ key: "a", text: "Tờ khai: 369" }]} />,
    );
    const html = container.innerHTML;
    expect(html).toContain("--ds-surface-raised");
    expect(html).toContain("--ds-text-primary");
    expect(html).toContain("--ds-text-secondary");
    expect(html).not.toContain("dark:");
    expect(html).not.toContain("--ds-surface-base");
    expect(screen.getByText("Tờ khai: 369")).toBeTruthy();
  });

  it("ReportTooltip chỉ hiện khi active và có payload", () => {
    const buildContent = (row) => ({ title: row.t, lines: [] });
    const { container, rerender } = render(<ReportTooltip active={false} payload={[]} buildContent={buildContent} />);
    expect(container.innerHTML).toBe("");
    rerender(<ReportTooltip active payload={[{ payload: { t: "Tiêu đề" } }]} buildContent={buildContent} />);
    expect(screen.getByText("Tiêu đề")).toBeTruthy();
  });
});

describe("ReportViewTabs (R1.1)", () => {
  it("tab đang chọn dùng chữ --ds-nav-active-text, không dùng --ds-text-inverse", () => {
    render(<ReportViewTabs activeView="overview" onChange={() => {}} />);
    const selected = screen.getByRole("tab", { name: "Tổng quan" });
    expect(selected.className).toContain("data-[state=active]:text-[color:var(--ds-nav-active-text)]");
    expect(selected.className).not.toContain("--ds-text-inverse");
  });
});
