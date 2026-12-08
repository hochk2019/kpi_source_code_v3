import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ReportTooltip, ReportTooltipBox } from "@/components/reporting/shared/ReportTooltip.jsx";

// Test của ChartTooltip cũ, chuyển sang ReportTooltip (spec report-page-upgrade B1):
// cùng hành vi, nhưng nền/viền/chữ dùng token đúng nghĩa thay vì đảo token.
describe("ReportTooltipBox", () => {
  afterEach(cleanup);

  it("hiển thị tiêu đề đậm và từng dòng nội dung", () => {
    render(
      <ReportTooltipBox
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

  it("dùng token bề mặt nâng, chữ 13px, radius 8px và shadow lg", () => {
    const { container } = render(<ReportTooltipBox title="t" lines={[{ key: "a", text: "x" }]} />);
    const className = typeof container.firstChild.className === "string" ? container.firstChild.className : "";
    expect(className).toContain("--ds-surface-raised");
    expect(className).toContain("text-[13px]");
    expect(className).toContain("rounded-[8px]");
    expect(className).toContain("--ds-shadow-lg");
  });
});

describe("ReportTooltip (adapter Recharts)", () => {
  afterEach(cleanup);

  it("không render gì khi inactive hoặc payload rỗng", () => {
    const { container } = render(
      <ReportTooltip active={false} payload={[]} buildContent={() => ({ title: "t", lines: [] })} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("render nội dung từ buildContent khi active", () => {
    render(
      <ReportTooltip
        active
        payload={[{ payload: { period: "11/2026" } }]}
        buildContent={(row) => ({ title: `Tháng ${row.period}`, lines: [{ key: "v", text: "1.284,5 điểm KPI" }] })}
      />,
    );
    expect(screen.getByText("Tháng 11/2026")).toBeTruthy();
    expect(screen.getByText("1.284,5 điểm KPI")).toBeTruthy();
  });
});
