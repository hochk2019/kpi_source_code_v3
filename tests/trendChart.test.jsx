import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TrendChart } from "@/components/reporting/overview/TrendChart.jsx";

const SERIES = [
  { key: "2026-06", period: "06/2026", decls: 0, kpi: 0, declsPrev: null, kpiPrev: null, teams: [] },
  { key: "2026-07", period: "07/2026", decls: 0, kpi: 0, declsPrev: null, kpiPrev: null, teams: [] },
  { key: "2026-08", period: "08/2026", decls: 0, kpi: 0, declsPrev: null, kpiPrev: null, teams: [] },
  {
    key: "2026-09", period: "09/2026", decls: 28, kpi: 30, declsPrev: 20, kpiPrev: 25,
    teams: [{ key: "t1", name: "Tổ 1", kpi: 30, decls: 28 }],
  },
  { key: "2026-10", period: "10/2026", decls: 0, kpi: 0, declsPrev: null, kpiPrev: null, teams: [] },
  {
    key: "2026-11", period: "11/2026", decls: 369, kpi: 787, declsPrev: 331, kpiPrev: 702,
    teams: [
      { key: "t3", name: "Tổ 3", kpi: 296.4, decls: 139 },
      { key: "t1", name: "Tổ 1", kpi: 214, decls: 98 },
    ],
  },
];

function collectConsoleMessages(spy) {
  return spy.mock.calls.flat().map((value) => String(value)).join("\n");
}

describe("TrendChart (design 6.2)", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("chọn 6 tháng / 12 tháng: tiêu đề và nhãn đổi theo số tháng, bấm thì báo lên (Lan yêu cầu 12 tháng)", () => {
    const onMonthsChange = vi.fn();
    render(<TrendChart data={SERIES} months={12} onMonthsChange={onMonthsChange} />);
    expect(screen.getByRole("heading", { name: "Xu hướng 12 tháng" })).toBeTruthy();
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "Số tờ khai và điểm KPI 12 tháng gần đây, có điểm KPI cùng kỳ năm trước",
    );
    const twelve = screen.getByRole("button", { name: "12 tháng" });
    expect(twelve.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "6 tháng" }));
    expect(onMonthsChange).toHaveBeenCalledWith(6);
  });

  it("tiêu đề, chú thích nêu sáu tháng và không đổi theo kỳ", () => {
    render(<TrendChart data={SERIES} />);
    expect(screen.getByRole("heading", { name: "Xu hướng 6 tháng" })).toBeTruthy();
    expect(screen.getByText("06/2026 đến 11/2026, không đổi theo kỳ đang chọn")).toBeTruthy();
  });

  it("hai chế độ, mặc định 'Tờ khai và điểm KPI'", () => {
    render(<TrendChart data={SERIES} />);
    const all = screen.getByRole("button", { name: "Tờ khai và điểm KPI" });
    const team = screen.getByRole("button", { name: "Theo tổ" });
    expect(all.getAttribute("aria-pressed")).toBe("true");
    expect(team.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(team);
    expect(team.getAttribute("aria-pressed")).toBe("true");
  });

  it("chế độ mặc định có aria-label đúng câu của design và ba chữ chú giải", () => {
    render(<TrendChart data={SERIES} />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "Số tờ khai và điểm KPI 6 tháng gần đây, có điểm KPI cùng kỳ năm trước",
    );
    expect(screen.getByText("Tờ khai (cột, trục trái)")).toBeTruthy();
    expect(screen.getByText("Điểm KPI (đường, trục phải)")).toBeTruthy();
    expect(screen.getByText("Điểm KPI cùng kỳ năm trước")).toBeTruthy();
  });

  it("bảng chế độ mặc định: sáu tháng với năm cột và dấu gạch khi thiếu số năm trước", () => {
    render(<TrendChart data={SERIES} />);
    fireEvent.click(screen.getByRole("button", { name: /xem dạng bảng/i }));
    const table = screen.getByRole("table");
    for (const head of ["Tháng", "Tờ khai", "Điểm KPI", "Tờ khai năm trước", "Điểm KPI năm trước"]) {
      expect(within(table).getByRole("columnheader", { name: head })).toBeTruthy();
    }
    expect(within(table).getAllByRole("row")).toHaveLength(7);
    const november = within(table).getByText("11/2026").closest("tr");
    expect(within(november).getByText("369")).toBeTruthy();
    expect(within(november).getByText("787,0")).toBeTruthy();
    expect(within(november).getByText("331")).toBeTruthy();
    expect(within(november).getByText("702,0")).toBeTruthy();
    const june = within(table).getByText("06/2026").closest("tr");
    expect(within(june).getAllByText("—")).toHaveLength(2);
    expect(screen.queryByRole("img")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /xem biểu đồ/i }));
    expect(screen.getByRole("img")).toBeTruthy();
  });

  it("bảng chế độ Theo tổ: mỗi tổ có cột tờ khai và cột điểm KPI", () => {
    render(<TrendChart data={SERIES} />);
    fireEvent.click(screen.getByRole("button", { name: "Theo tổ" }));
    fireEvent.click(screen.getByRole("button", { name: /xem dạng bảng/i }));
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Tháng",
      "Tổ 3 · Tờ khai",
      "Tổ 3 · Điểm KPI",
      "Tổ 1 · Tờ khai",
      "Tổ 1 · Điểm KPI",
    ]);
    const november = within(table).getByText("11/2026").closest("tr");
    expect(within(november).getByText("139")).toBeTruthy();
    expect(within(november).getByText("296,4")).toBeTruthy();
    expect(within(november).getByText("98")).toBeTruthy();
    expect(within(november).getByText("214,0")).toBeTruthy();
  });

  it("chế độ Theo tổ: mỗi tổ một biểu đồ cột tờ khai và đường điểm KPI", () => {
    render(<TrendChart data={SERIES} months={6} />);
    fireEvent.click(screen.getByRole("button", { name: "Theo tổ" }));
    expect(screen.getByRole("img", { name: "Tổ 3: số tờ khai và điểm KPI trong 6 tháng gần đây" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Tổ 1: số tờ khai và điểm KPI trong 6 tháng gần đây" })).toBeTruthy();
    expect(screen.getByText("Tổ 3")).toBeTruthy();
    expect(screen.getByText("Tổ 1")).toBeTruthy();
    expect(screen.getByText("Tờ khai (cột, trục trái)")).toBeTruthy();
    expect(screen.getByText("Điểm KPI (đường, trục phải)")).toBeTruthy();
  });

  it("series rỗng thì hiện trạng thái trống, không có nút bảng", () => {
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
