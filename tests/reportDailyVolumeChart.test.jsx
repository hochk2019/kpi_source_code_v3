import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { DailyVolumeChart } from "@/components/reporting/overview/DailyVolumeChart.jsx";

// Fixture V của design 6.4: 01/11/2026 (Chủ nhật) đến 08/11/2026, decls 0,10,12,14,16,18,4,0, kpi gấp đôi.
const V = ["01", "02", "03", "04", "05", "06", "07", "08"].map((day, index) => ({
  date: `2026-11-${day}`,
  decls: [0, 10, 12, 14, 16, 18, 4, 0][index],
  kpi: [0, 10, 12, 14, 16, 18, 4, 0][index] * 2,
}));

describe("DailyVolumeChart (design 6.4)", () => {
  afterEach(() => {
    cleanup();
  });

  it("tiêu đề và chú giải chế độ theo ngày: hai màu, đường trung bình và ngày cao nhất", () => {
    render(<DailyVolumeChart daily={V} />);
    expect(screen.getByRole("heading", { name: "Khối lượng theo ngày" })).toBeTruthy();
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe("Số tờ khai theo ngày trong kỳ");
    expect(screen.getByText("Ngày làm việc")).toBeTruthy();
    expect(screen.getByText("Cuối tuần")).toBeTruthy();
    expect(screen.getByText("Trung bình ngày làm việc")).toBeTruthy();
    expect(screen.getByText("Cao nhất: 06/11 với 18 tờ khai")).toBeTruthy();
  });

  it("đổi sang Điểm KPI: aria-label và dòng cao nhất đổi theo", () => {
    render(<DailyVolumeChart daily={V} />);
    fireEvent.click(screen.getByRole("button", { name: "Điểm KPI" }));
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe("Điểm KPI theo ngày trong kỳ");
    expect(screen.getByText("Cao nhất: 06/11 với 36,0 điểm KPI")).toBeTruthy();
  });

  it("chế độ Theo thứ: chú giải bên phải là thứ bận nhất", () => {
    render(<DailyVolumeChart daily={V} />);
    fireEvent.click(screen.getByRole("button", { name: "Theo thứ" }));
    expect(screen.getByText("Thứ Sáu bận nhất, trung bình 18,0 tờ khai mỗi ngày")).toBeTruthy();
    expect(screen.queryByText(/Cao nhất:/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Theo ngày" }));
    expect(screen.getByText("Cao nhất: 06/11 với 18 tờ khai")).toBeTruthy();
  });

  it("toàn ngày 0 thì không có dòng cao nhất và không có thứ bận nhất", () => {
    const zeros = [
      { date: "2026-11-02", decls: 0, kpi: 0 },
      { date: "2026-11-03", decls: 0, kpi: 0 },
    ];
    render(<DailyVolumeChart daily={zeros} />);
    expect(screen.queryByText(/Cao nhất:/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Theo thứ" }));
    expect(screen.queryByText(/bận nhất/)).toBeNull();
  });

  it("dạng bảng: chỉ ngày có số liệu, cột Ngày là deep link đúng ngày đó", () => {
    render(<DailyVolumeChart daily={V} />);
    fireEvent.click(screen.getByRole("button", { name: /xem dạng bảng/i }));
    const table = screen.getByRole("table");
    for (const head of ["Ngày", "Thứ", "Tờ khai", "Điểm KPI"]) {
      expect(within(table).getByRole("columnheader", { name: head })).toBeTruthy();
    }
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(7); // header + 6 ngày có số liệu (01 và 08 đều 0)
    const mondayRow = within(table).getByText("Thứ Hai").closest("tr");
    const link = within(mondayRow).getByRole("link", { name: "02/11/2026" });
    const href = link.getAttribute("href");
    expect(href).toContain("from=2026-11-02");
    expect(href).toContain("to=2026-11-02");
    expect(href).toContain("tab=import");
    expect(within(mondayRow).getByText("10")).toBeTruthy();
    expect(within(mondayRow).getByText("20,0")).toBeTruthy();
  });

  it("quá 92 ngày thì có ghi chú cắt bớt", () => {
    const many = Array.from({ length: 100 }, (_, index) => ({
      date: `2026-11-${String((index % 28) + 1).padStart(2, "0")}`,
      decls: 1,
      kpi: 2,
    }));
    render(<DailyVolumeChart daily={many} />);
    expect(screen.getByText("Hiển thị 92 ngày gần nhất của kỳ")).toBeTruthy();
  });

  it("dạng bảng vẫn hiện ngày chỉ có điểm dịch vụ âm", () => {
    render(<DailyVolumeChart daily={[{date:"2026-12-18", decls:0, kpi:-2}]} />);
    fireEvent.click(screen.getByRole("button",{name:/xem dạng bảng/i}));
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link",{name:"18/12/2026"})).toBeTruthy();
    expect(within(table).getByText("-2,0")).toBeTruthy();
  });

  it("không dữ liệu thì không có ghi chú cắt bớt", () => {
    render(<DailyVolumeChart daily={V} />);
    expect(screen.queryByText(/Hiển thị 92 ngày/)).toBeNull();
  });
});
