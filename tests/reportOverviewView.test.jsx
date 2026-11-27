import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ReportOverviewView } from "@/components/reporting/ReportOverviewView.jsx";

// Test tích hợp composition của view Tổng quan (spec ui-refresh-2026 task 2.4):
// dữ liệu theo shape read model thật (staff.list/teams.list) chảy đúng vào
// hai bảng xếp hạng, và click dòng gọi đúng callback điều hướng.

afterEach(cleanup);

vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => <div style={{ width: 800, height: 300 }}>{children}</div>,
  };
});

function buildReport() {
  return {
    summary: { decls: 12, kpi: 70, companies: 4, co: 3 },
    adjustments: { approved: 0, pending: 0, points: 0 },
    trend: { series: [], comparison: null },
    staff: {
      list: [
        {
          key: "staff-an",
          name: "An",
          teamLabel: "Team X",
          stats: { kpi: 10, decls: 5 },
          rows: [{ mst: "0101" }, { mst: "0102" }],
        },
        {
          key: "staff-binh",
          name: "Bình",
          teamLabel: "Team Y",
          stats: { kpi: 30, decls: 2 },
          rows: [{ mst: "0101" }],
        },
      ],
      byKey: new Map(),
    },
    teams: {
      list: [
        { key: "team-x", name: "Team X", stats: { kpi: 40, decls: 9 }, members: [{ name: "An" }] },
        { key: "team-y", name: "Team Y", stats: { kpi: 30, decls: 2 }, members: [{ name: "Bình" }, { name: "Chi" }] },
      ],
      byKey: new Map(),
    },
  };
}

describe("ReportOverviewView — task 2.4 composition", () => {
  it("render bảng nhân viên theo KPI mặc định: Bình trước An, và bảng tổ đội", () => {
    render(<ReportOverviewView report={buildReport()} from="2026-01-01" to="2026-12-31" />);
    const names = screen.getAllByTestId("ranked-row-name").map((el) => el.textContent);
    expect(names.indexOf("Bình")).toBeLessThan(names.indexOf("An"));
    expect(names).toContain("Team X");
    expect(names).toContain("Team Y");
  });

  it("click dòng nhân viên gọi onSelectStaff với staff object (key điều hướng)", () => {
    const onSelectStaff = vi.fn();
    render(
      <ReportOverviewView report={buildReport()} from="2026-01-01" to="2026-12-31" onSelectStaff={onSelectStaff} />,
    );
    fireEvent.click(screen.getAllByTestId("ranked-row-name").find((el) => el.textContent === "Bình").closest("button"));
    expect(onSelectStaff).toHaveBeenCalledTimes(1);
    expect(onSelectStaff.mock.calls[0][0].key).toBe("staff-binh");
  });

  it("click dòng tổ đội gọi onSelectTeam với team object", () => {
    const onSelectTeam = vi.fn();
    render(
      <ReportOverviewView report={buildReport()} from="2026-01-01" to="2026-12-31" onSelectTeam={onSelectTeam} />,
    );
    fireEvent.click(screen.getAllByTestId("ranked-row-name").find((el) => el.textContent === "Team X").closest("button"));
    expect(onSelectTeam).toHaveBeenCalledTimes(1);
    expect(onSelectTeam.mock.calls[0][0].key).toBe("team-x");
  });

  it("toggle metric và đổi số dòng gọi callback preferences tương ứng", () => {
    const onTopStaffMetricChange = vi.fn();
    const onTopStaffVisibleCountChange = vi.fn();
    render(
      <ReportOverviewView
        report={buildReport()}
        from="2026-01-01"
        to="2026-12-31"
        topStaffMetric="kpi"
        onTopStaffMetricChange={onTopStaffMetricChange}
        topStaffVisibleCount={5}
        onTopStaffVisibleCountChange={onTopStaffVisibleCountChange}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Tờ khai" }));
    expect(onTopStaffMetricChange).toHaveBeenCalledWith("decls");
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "all" } });
    expect(onTopStaffVisibleCountChange).toHaveBeenCalledWith("all");
  });

  it("tooltip nhân viên suy ra số doanh nghiệp từ rows (mst distinct)", () => {
    render(<ReportOverviewView report={buildReport()} from="2026-01-01" to="2026-12-31" />);
    // An có 2 mst khác nhau trong rows
    expect(screen.getByText("2 doanh nghiệp")).toBeTruthy();
    // Bình có 1 mst
    expect(screen.getByText("1 doanh nghiệp")).toBeTruthy();
  });
});
