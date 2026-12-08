import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RankedList } from "@/components/reporting/overview/RankedList.jsx";
import { LeadingStaffPanel } from "@/components/reporting/overview/LeadingStaffPanel.jsx";
import { TeamKpiPanel } from "@/components/reporting/overview/TeamKpiPanel.jsx";

afterEach(cleanup);

const rows = [
  { key: "a", name: "An", secondary: "Team X", value: 10, valueText: "10,0", raw: { id: "a" } },
  { key: "b", name: "Bình", secondary: "Team Y", value: 40, valueText: "40,0", raw: { id: "b" } },
  { key: "c", name: "Chi", secondary: "Team X", value: 20, valueText: "20,0", raw: { id: "c" } },
];

describe("RankedList", () => {
  it("render rank number, tên, secondary text và value theo thứ tự truyền vào", () => {
    render(<RankedList rows={rows} />);
    expect(screen.getByText("An")).toBeTruthy();
    expect(screen.getByText("Bình")).toBeTruthy();
    expect(screen.getByText("40,0")).toBeTruthy();
    expect(screen.getAllByText("Team X")).toHaveLength(2);
    // rank 1..3 theo thứ tự input
    expect(screen.getByText("1")).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
  });

  it("bar tỷ lệ theo giá trị cao nhất (max = 100%)", () => {
    const { container } = render(<RankedList rows={rows} />);
    const bars = container.querySelectorAll("[data-testid='ranked-bar-fill']");
    expect(bars).toHaveLength(3);
    expect(bars[0].style.width).toBe("25%");
    expect(bars[1].style.width).toBe("100%");
    expect(bars[2].style.width).toBe("50%");
  });

  it("row là button khi có onSelect và click gọi onSelect với row đó", () => {
    const onSelect = vi.fn();
    render(<RankedList rows={rows} onSelect={onSelect} />);
    fireEvent.click(screen.getByText("Bình").closest("button"));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0][0].key).toBe("b");
  });

  it("không có onSelect thì row không phải button", () => {
    render(<RankedList rows={rows} />);
    expect(screen.getByText("An").closest("button")).toBeNull();
  });

  it("tooltip render prop hiển thị nội dung chi tiết của từng row", () => {
    render(
      <RankedList
        rows={rows}
        renderTooltip={(row) => ({ title: row.name, lines: [{ key: "v", text: `giá trị ${row.value}` }] })}
      />,
    );
    expect(screen.getByText("giá trị 40")).toBeTruthy();
  });

  it("empty state khi không có row", () => {
    render(<RankedList rows={[]} emptyMessage="Chưa có dữ liệu" />);
    expect(screen.getByText("Chưa có dữ liệu")).toBeTruthy();
  });
});

const staffList = [
  { key: "a", name: "An", teamLabel: "Team X", stats: { kpi: 10, decls: 5 }, companies: [{}] },
  { key: "b", name: "Bình", teamLabel: "Team Y", stats: { kpi: 30, decls: 2 }, companies: [{}, {}] },
  { key: "c", name: "Chi", teamLabel: "Team X", stats: { kpi: 30, decls: 9 }, companies: [] },
];

describe("LeadingStaffPanel", () => {
  const baseProps = {
    staffList,
    metric: "kpi",
    onMetricChange: vi.fn(),
    count: 5,
    onCountChange: vi.fn(),
    onSelectStaff: vi.fn(),
  };

  it("mặc định xếp theo KPI: Bình trước Chi trước An", () => {
    render(<LeadingStaffPanel {...baseProps} />);
    const names = screen.getAllByTestId("ranked-row-name").map((el) => el.textContent);
    expect(names).toEqual(["Bình", "Chi", "An"]);
  });

  it("đổi metric sang tờ khai thì thứ tự theo decls: Chi, An, Bình", () => {
    render(<LeadingStaffPanel {...baseProps} metric="decls" />);
    const names = screen.getAllByTestId("ranked-row-name").map((el) => el.textContent);
    expect(names).toEqual(["Chi", "An", "Bình"]);
  });

  it("count giới hạn số dòng hiển thị", () => {
    render(<LeadingStaffPanel {...baseProps} count={2} />);
    expect(screen.getAllByTestId("ranked-row-name")).toHaveLength(2);
  });

  it("count 'all' hiển thị tất cả", () => {
    render(<LeadingStaffPanel {...baseProps} count="all" />);
    expect(screen.getAllByTestId("ranked-row-name")).toHaveLength(3);
  });

  it("có control toggle KPI/Tờ khai và select số lượng", () => {
    render(<LeadingStaffPanel {...baseProps} />);
    expect(screen.getByRole("button", { name: "Điểm KPI" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tờ khai" })).toBeTruthy();
    const select = screen.getByRole("combobox");
    expect(select).toBeTruthy();
  });

  it("click toggle gọi onMetricChange, đổi select gọi onCountChange", () => {
    const onMetricChange = vi.fn();
    const onCountChange = vi.fn();
    render(<LeadingStaffPanel {...baseProps} onMetricChange={onMetricChange} onCountChange={onCountChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Tờ khai" }));
    expect(onMetricChange).toHaveBeenCalledWith("decls");
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "20" } });
    expect(onCountChange).toHaveBeenCalledWith(20);
  });

  it("click row gọi onSelectStaff với staff đó", () => {
    const onSelectStaff = vi.fn();
    render(<LeadingStaffPanel {...baseProps} onSelectStaff={onSelectStaff} />);
    fireEvent.click(screen.getAllByTestId("ranked-row-name").find((el) => el.textContent === "Bình").closest("button"));
    expect(onSelectStaff).toHaveBeenCalledTimes(1);
    expect(onSelectStaff.mock.calls[0][0].key).toBe("b");
  });

  it("tooltip row có team, tờ khai, điểm KPI, số doanh nghiệp", () => {
    render(<LeadingStaffPanel {...baseProps} />);
    expect(screen.getAllByText(/Team Y/).length).toBeGreaterThan(0);
    expect(screen.getByText(/2 doanh nghiệp/)).toBeTruthy();
  });
});

const teamList = [
  { key: "team x", name: "Team X", stats: { kpi: 40, decls: 14 }, members: [{}, {}] },
  { key: "team y", name: "Team Y", stats: { kpi: 30, decls: 2 }, members: [{}] },
];

describe("TeamKpiPanel", () => {
  it("xếp team theo KPI giảm dần", () => {
    render(<TeamKpiPanel teamList={teamList} onSelectTeam={vi.fn()} />);
    const names = screen.getAllByTestId("ranked-row-name").map((el) => el.textContent);
    expect(names).toEqual(["Team X", "Team Y"]);
  });

  it("tooltip có điểm KPI, tỷ trọng, tờ khai, số nhân viên", () => {
    render(<TeamKpiPanel teamList={teamList} onSelectTeam={vi.fn()} />);
    expect(screen.getByText(/57,1%/)).toBeTruthy();
    expect(screen.getByText(/2 nhân viên/)).toBeTruthy();
  });

  it("click row gọi onSelectTeam với team đó", () => {
    const onSelectTeam = vi.fn();
    render(<TeamKpiPanel teamList={teamList} onSelectTeam={onSelectTeam} />);
    fireEvent.click(screen.getAllByTestId("ranked-row-name").find((el) => el.textContent === "Team X").closest("button"));
    expect(onSelectTeam.mock.calls[0][0].key).toBe("team x");
  });

  it("mặc định viewMode rank: không có donut, có ranked rows", () => {
    render(<TeamKpiPanel teamList={teamList} onSelectTeam={vi.fn()} />);
    expect(screen.queryByTestId("team-share-donut")).toBeNull();
    expect(screen.getAllByTestId("ranked-row-name").length).toBe(2);
  });

  it("bấm nút Tỷ trọng gọi onViewModeChange với share", () => {
    const onViewModeChange = vi.fn();
    render(<TeamKpiPanel teamList={teamList} onSelectTeam={vi.fn()} viewMode="rank" onViewModeChange={onViewModeChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Tỷ trọng" }));
    expect(onViewModeChange).toHaveBeenCalledWith("share");
  });

  it("viewMode share: hiển thị donut + legend với tỷ trọng, không có ranked rows", () => {
    render(<TeamKpiPanel teamList={teamList} onSelectTeam={vi.fn()} viewMode="share" />);
    expect(screen.getByTestId("team-share-donut")).toBeTruthy();
    expect(screen.queryAllByTestId("ranked-row-name").length).toBe(0);
    const legendNames = screen.getAllByTestId("team-share-legend-name").map((el) => el.textContent);
    expect(legendNames).toEqual(["Team X", "Team Y"]);
    expect(screen.getByText("57,1%")).toBeTruthy();
    expect(screen.getByText("42,9%")).toBeTruthy();
  });

  it("viewMode share: click legend row gọi onSelectTeam với team đó", () => {
    const onSelectTeam = vi.fn();
    render(<TeamKpiPanel teamList={teamList} onSelectTeam={onSelectTeam} viewMode="share" />);
    fireEvent.click(screen.getAllByTestId("team-share-legend-name").find((el) => el.textContent === "Team Y").closest("button"));
    expect(onSelectTeam.mock.calls[0][0].key).toBe("team y");
  });

  it("viewMode share: tổng KPI = 0 hiển thị trạng thái trống", () => {
    const zeroTeams = [
      { key: "team x", name: "Team X", stats: { kpi: 0, decls: 3 }, members: [] },
    ];
    render(<TeamKpiPanel teamList={zeroTeams} onSelectTeam={vi.fn()} viewMode="share" />);
    expect(screen.queryByTestId("team-share-donut")).toBeNull();
    expect(screen.getByText(/Chưa có điểm KPI/)).toBeTruthy();
  });
});

describe("TeamKpiPanel với countOnly (spec team-roster-manager-dates 4.2)", () => {
  const teamListWithManager = [
    { key: "team x", name: "Team X", stats: { kpi: 40, decls: 14 }, members: [{}, {}] },
    { key: "team ql", name: "Ban quản lý", countOnly: true, stats: { kpi: 999, decls: 30 }, members: [{}] },
    { key: "team y", name: "Team Y", stats: { kpi: 30, decls: 2 }, members: [{}] },
  ];

  it("tổ countOnly không được xếp hạng", () => {
    render(<TeamKpiPanel teamList={teamListWithManager} onSelectTeam={vi.fn()} />);
    const names = screen.getAllByTestId("ranked-row-name").map((el) => el.textContent);
    expect(names).toEqual(["Team X", "Team Y"]);
  });

  it("tổng điểm và donut không tính tổ countOnly", () => {
    render(<TeamKpiPanel teamList={teamListWithManager} onSelectTeam={vi.fn()} viewMode="share" />);
    const legendNames = screen.getAllByTestId("team-share-legend-name").map((el) => el.textContent);
    expect(legendNames).not.toContain("Ban quản lý");
    // Tổng điểm ở giữa donut: 40 + 30 = 70 (không gồm 999 của tổ quản lý)
    expect(screen.getByText("70,0")).toBeTruthy();
  });
});
