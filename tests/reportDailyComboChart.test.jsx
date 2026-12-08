import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { DailyComboChart } from "@/components/reporting/shared/DailyComboChart.jsx";

afterEach(cleanup);

// jsdom không có layout: recharts cần kích thước hợp lệ để vẽ.
beforeAllPolyfill();

function beforeAllPolyfill() {
  if (!HTMLElement.prototype.getBoundingClientRect._mocked) {
    const original = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function patched() {
      const rect = original.call(this);
      return { ...rect, width: rect.width || 600, height: rect.height || 210, right: rect.right || 600, bottom: rect.bottom || 210 };
    };
    HTMLElement.prototype.getBoundingClientRect._mocked = true;
  }
}

function makeDaily(days, startDate = "2026-11-01") {
  const rows = [];
  const start = Date.parse(`${startDate}T00:00:00Z`);
  for (let i = 0; i < days; i += 1) {
    rows.push({
      date: new Date(start + i * 86400000).toISOString().slice(0, 10),
      decls: i % 5,
      kpi: (i % 5) * 1.5,
    });
  }
  return rows;
}

const SAMPLE = [
  { date: "2026-11-01", decls: 3, kpi: 4.5 },
  { date: "2026-11-02", decls: 5, kpi: 7.25 },
  { date: "2026-11-03", decls: 0, kpi: 0 },
];

describe("DailyComboChart (design mục 4, task D1)", () => {
  it("cột là số tờ khai trục trái, đường là điểm KPI trục phải (một quy ước cả trang)", () => {
    const { container } = render(<DailyComboChart daily={SAMPLE} />);
    const bars = container.querySelectorAll(".recharts-bar");
    const lines = container.querySelectorAll(".recharts-line");
    expect(bars.length).toBe(1);
    expect(lines.length).toBe(1);
    // Hai trục Y: trái cho cột, phải cho đường.
    const yAxes = container.querySelectorAll(".recharts-yAxis");
    expect(yAxes.length).toBe(2);
  });

  it("role img với aria-label đúng nguyên văn", () => {
    render(<DailyComboChart daily={SAMPLE} />);
    expect(screen.getByRole("img", { name: "Số tờ khai và điểm KPI theo ngày trong kỳ" })).toBeTruthy();
  });

  it("chú giải dưới biểu đồ đúng nguyên văn hai dòng", () => {
    render(<DailyComboChart daily={SAMPLE} />);
    expect(screen.getByText("Tờ khai (cột, trục trái)")).toBeTruthy();
    expect(screen.getByText("Điểm KPI (đường, trục phải)")).toBeTruthy();
  });

  it("daily rỗng: hiện 'Chưa có tờ khai trong kỳ', không vẽ chart", () => {
    const { container } = render(<DailyComboChart daily={[]} />);
    expect(screen.getByText("Chưa có tờ khai trong kỳ")).toBeTruthy();
    expect(container.querySelector(".recharts-bar")).toBeNull();
  });

  it("daily toàn số 0: cũng hiện thông báo trống", () => {
    render(<DailyComboChart daily={[{ date: "2026-11-01", decls: 0, kpi: 0 }]} />);
    expect(screen.getByText("Chưa có tờ khai trong kỳ")).toBeTruthy();
  });

  it("kỳ trên 92 ngày: chỉ vẽ 92 ngày gần nhất và hiện ghi chú", () => {
    const daily = makeDaily(100);
    render(<DailyComboChart daily={daily} />);
    expect(screen.getByText("Hiển thị 92 ngày gần nhất của kỳ")).toBeTruthy();
  });

  it("kỳ 92 ngày trở xuống: không có ghi chú cắt", () => {
    render(<DailyComboChart daily={makeDaily(30)} />);
    expect(screen.queryByText("Hiển thị 92 ngày gần nhất của kỳ")).toBeNull();
  });

  it("không chứa màu cứng hex trong className", () => {
    const { container } = render(<DailyComboChart daily={SAMPLE} />);
    const wrapper = container.firstChild;
    expect(String(wrapper.className)).not.toMatch(/#[0-9a-fA-F]{3,6}/);
  });
});
