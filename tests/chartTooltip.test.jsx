import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ChartTooltip, ChartTooltipBox } from "@/components/reporting/overview/ChartTooltip.jsx";

describe("ChartTooltipBox", () => {
  afterEach(cleanup);

  it("hiển thị tiêu đề đậm và từng dòng nội dung", () => {
    render(
      <ChartTooltipBox
        title="Tháng 11/2026"
        lines={[
          { key: "value", text: "1.284,5 điểm KPI" },
          { key: "prevYear", text: "Cùng kỳ năm trước: 1.170,0" },
        ]}
      />,
    );

    expect(screen.getByText("Tháng 11/2026").tagName).toBe("B");
    expect(screen.getByText("1.284,5 điểm KPI")).toBeTruthy();
    expect(screen.getByText("Cùng kỳ năm trước: 1.170,0")).toBeTruthy();
  });

  it("dùng token bề mặt tối, chữ 13px, radius 8px và shadow lg", () => {
    const { container } = render(<ChartTooltipBox title="t" lines={[{ key: "a", text: "x" }]} />);
    const box = container.firstChild;
    const className = typeof box.className === "string" ? box.className : "";
    expect(className).toContain("--ds-text-primary");
    expect(className).toContain("text-[13px]");
    expect(className).toContain("rounded-[8px]");
    expect(className).toContain("--ds-shadow-lg");
  });
});

describe("ChartTooltip (adapter Recharts)", () => {
  afterEach(cleanup);

  it("không render gì khi inactive hoặc payload rỗng", () => {
    const { container } = render(
      <ChartTooltip active={false} payload={[]} buildContent={() => ({ title: "t", lines: [] })} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("render nội dung từ buildContent khi active", () => {
    render(
      <ChartTooltip
        active
        payload={[{ payload: { period: "11/2026" } }]}
        buildContent={(row) => ({ title: `Tháng ${row.period}`, lines: [{ key: "v", text: "1.284,5 điểm KPI" }] })}
      />,
    );
    expect(screen.getByText("Tháng 11/2026")).toBeTruthy();
    expect(screen.getByText("1.284,5 điểm KPI")).toBeTruthy();
  });
});
