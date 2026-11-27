import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TrendChart } from "@/components/reporting/overview/TrendChart.jsx";

const SERIES = [
  { period: "09/2026", kpi: 1100, decls: 300, kpiPrev: 1000, declsPrev: 280 },
  { period: "10/2026", kpi: 1209.6, decls: 355, kpiPrev: 1050, declsPrev: 300 },
  { period: "11/2026", kpi: 1284.5, decls: 370, kpiPrev: 1170, declsPrev: 340 },
];

function collectConsoleMessages(spy) {
  return spy.mock.calls.flat().map((value) => String(value)).join("\n");
}

describe("TrendChart", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("có hai nút toggle metric với aria-pressed, mặc định Điểm KPI", () => {
    render(<TrendChart data={SERIES} />);

    const kpiButton = screen.getByRole("button", { name: "Điểm KPI" });
    const declButton = screen.getByRole("button", { name: "Tờ khai" });
    expect(kpiButton.getAttribute("aria-pressed")).toBe("true");
    expect(declButton.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(declButton);
    expect(kpiButton.getAttribute("aria-pressed")).toBe("false");
    expect(declButton.getAttribute("aria-pressed")).toBe("true");
  });

  it("chart có role img và aria-label mô tả", () => {
    render(<TrendChart data={SERIES} />);
    const chart = screen.getByRole("img");
    expect(chart.getAttribute("aria-label")).toMatch(/xu hướng/i);
    expect(chart.getAttribute("aria-label")).toMatch(/điểm kpi/i);
  });

  it("aria-label đổi theo metric đã chọn", () => {
    render(<TrendChart data={SERIES} />);
    fireEvent.click(screen.getByRole("button", { name: "Tờ khai" }));
    expect(screen.getByRole("img").getAttribute("aria-label")).toMatch(/tờ khai/i);
  });

  it("Xem dạng bảng: đổi sang table cùng số liệu, có cột cùng kỳ năm trước", () => {
    render(<TrendChart data={SERIES} />);

    fireEvent.click(screen.getByRole("button", { name: /xem dạng bảng/i }));

    const table = screen.getByRole("table");
    expect(within(table).getByText("Tháng")).toBeTruthy();
    expect(within(table).getByText("Cùng kỳ năm trước")).toBeTruthy();
    expect(within(table).getByText("11/2026")).toBeTruthy();
    // metric mặc định kpi: giá trị hiển thị theo vi-VN 1 số thập phân
    expect(within(table).getByText("1.284,5")).toBeTruthy();
    expect(within(table).getByText("1.170,0")).toBeTruthy();
    // chart không còn trong cây
    expect(screen.queryByRole("img")).toBeNull();

    // quay lại chart
    fireEvent.click(screen.getByRole("button", { name: /xem biểu đồ/i }));
    expect(screen.getByRole("img")).toBeTruthy();
  });

  it("bảng theo metric tờ khai khi đã toggle", () => {
    render(<TrendChart data={SERIES} />);
    fireEvent.click(screen.getByRole("button", { name: "Tờ khai" }));
    fireEvent.click(screen.getByRole("button", { name: /xem dạng bảng/i }));

    const table = screen.getByRole("table");
    expect(within(table).getByText("370")).toBeTruthy();
    expect(within(table).getByText("340")).toBeTruthy();
  });

  it("series rỗng → trạng thái trống, không nút bảng", () => {
    render(<TrendChart data={[]} />);
    expect(screen.getByText(/chưa có dữ liệu/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /xem dạng bảng/i })).toBeNull();
  });

  it("không cảnh báo zero-size của recharts trong jsdom", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    const consoleWarn = vi.spyOn(console, "warn").mockImplementation(() => {});

    render(<TrendChart data={SERIES} />);

    const noise = /width\(0\)|height\(0\)/i;
    expect(collectConsoleMessages(consoleError)).not.toMatch(noise);
    expect(collectConsoleMessages(consoleWarn)).not.toMatch(noise);
  });
});
