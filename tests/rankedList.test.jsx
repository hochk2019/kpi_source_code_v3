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
    // C5 motion: fill giữ width 100% và tỷ lệ nằm ở transform scaleX.
    expect(bars[0].style.transform).toBe("scaleX(0.25)");
    expect(bars[1].style.transform).toBe("scaleX(1)");
    expect(bars[2].style.transform).toBe("scaleX(0.5)");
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

describe("LeadingStaffPanel — report-page-upgrade C2 (design 6.2)", () => {
  const props = { staffList, metric: "kpi", onMetricChange: vi.fn(), onCountChange: vi.fn(), onSelectStaff: vi.fn() };

  it("select 'Số nhân viên hiển thị' có đúng năm lựa chọn", () => {
    render(<LeadingStaffPanel {...props} count="auto" />);
    const select = screen.getByRole("combobox", { name: "Số nhân viên hiển thị" });
    expect(Array.from(select.options).map((option) => [option.value, option.textContent])).toEqual([
      ["auto", "Tự động"],
      ["5", "5 người"],
      ["10", "10 người"],
      ["20", "20 người"],
      ["all", "Tất cả"],
    ]);
    expect(select.value).toBe("auto");
  });

  it("chọn Tự động gọi onCountChange('auto'); chọn 10 gọi với số 10", () => {
    const onCountChange = vi.fn();
    render(<LeadingStaffPanel {...props} count={5} onCountChange={onCountChange} />);
    const select = screen.getByRole("combobox", { name: "Số nhân viên hiển thị" });
    fireEvent.change(select, { target: { value: "auto" } });
    expect(onCountChange).toHaveBeenLastCalledWith("auto");
    fireEvent.change(select, { target: { value: "10" } });
    expect(onCountChange).toHaveBeenLastCalledWith(10);
  });

  it("chế độ Tự động: danh sách gọn, dòng nào cũng cao 32px (h-8) và tối đa 30 dòng", () => {
    const many = Array.from({ length: 40 }, (_, index) => ({
      key: `s${index}`, name: `NV ${index}`, teamLabel: "T", stats: { kpi: 100 - index, decls: index }, companies: [],
    }));
    render(<LeadingStaffPanel {...props} staffList={many} count="auto" />);
    expect(screen.getAllByTestId("ranked-row-name")).toHaveLength(30);
    expect(screen.getByTestId("leading-staff-list").getAttribute("data-mode")).toBe("auto");
    for (const row of screen.getAllByRole("listitem")) {
      expect(row.className).toContain("h-8");
    }
  });

  it("số cố định: danh sách cuộn trong ô, không bó hẹp 32px", () => {
    render(<LeadingStaffPanel {...props} count={10} />);
    const list = screen.getByTestId("leading-staff-list");
    expect(list.getAttribute("data-mode")).toBe("fixed");
    expect(list.className).toContain("overflow-y-auto");
  });

  it("đường dẫn dưới danh sách nêu tổng số nhân viên và gọi onViewAll", () => {
    const onViewAll = vi.fn();
    render(<LeadingStaffPanel {...props} count="auto" onViewAll={onViewAll} />);
    fireEvent.click(screen.getByRole("button", { name: "Xem tất cả 3 nhân viên" }));
    expect(onViewAll).toHaveBeenCalledTimes(1);
  });

  it("mỗi dòng có mũi tên lên/xuống hạng khi xếp theo điểm KPI và có dữ liệu kỳ trước", () => {
    render(
      <LeadingStaffPanel
        {...props}
        count={5}
        previousStaff={[{ key: "a", rank: 3 }, { key: "b", rank: 2 }, { key: "c", rank: 1 }]}
      />,
    );
    expect(screen.getByLabelText("Lên 2 hạng")).toBeTruthy();
    expect(screen.getByLabelText("Giữ hạng")).toBeTruthy();
    expect(screen.getByLabelText("Xuống 2 hạng")).toBeTruthy();
  });

  it("xếp theo tờ khai thì không hiện mũi tên hạng", () => {
    render(<LeadingStaffPanel {...props} metric="decls" count={5} previousStaff={[{ key: "b", rank: 3, decls: 9 }]} />);
    expect(screen.queryByLabelText(/^(Lên|Xuống|Giữ)/)).toBeNull();
  });

  it("xếp theo tờ khai hiện số tờ tăng giảm so với kỳ trước", () => {
    render(
      <LeadingStaffPanel
        {...props}
        metric="decls"
        count={5}
        previousStaff={[
          { key: "a", decls: 3 },
          { key: "b", decls: 2 },
          { key: "c", decls: 12 },
        ]}
      />,
    );
    expect(screen.getByLabelText("Tăng 2 tờ")).toBeTruthy();
    expect(screen.getByLabelText("Không đổi số tờ")).toBeTruthy();
    expect(screen.getByLabelText("Giảm 3 tờ")).toBeTruthy();
    expect(screen.getByText("Tờ khai kỳ trước: 3")).toBeTruthy();
  });
});

const teamList = [
  { key: "team x", name: "Team X", stats: { kpi: 40, decls: 14 }, members: [{}, {}] },
  { key: "team y", name: "Team Y", stats: { kpi: 30, decls: 2 }, members: [{}] },
];

describe("TeamKpiPanel — chế độ Xếp hạng", () => {
  it("xếp team theo KPI giảm dần", () => {
    render(<TeamKpiPanel teamList={teamList} onSelectTeam={vi.fn()} viewMode="rank" />);
    const names = screen.getAllByTestId("ranked-row-name").map((el) => el.textContent);
    expect(names).toEqual(["Team X", "Team Y"]);
  });

  it("tooltip có điểm KPI, tỷ trọng, tờ khai, số nhân viên", () => {
    render(<TeamKpiPanel teamList={teamList} onSelectTeam={vi.fn()} viewMode="rank" />);
    expect(screen.getByText(/57,1%/)).toBeTruthy();
    expect(screen.getByText(/2 nhân viên/)).toBeTruthy();
  });

  it("click row gọi onSelectTeam với team đó", () => {
    const onSelectTeam = vi.fn();
    render(<TeamKpiPanel teamList={teamList} onSelectTeam={onSelectTeam} viewMode="rank" />);
    fireEvent.click(screen.getAllByTestId("ranked-row-name").find((el) => el.textContent === "Team X").closest("button"));
    expect(onSelectTeam.mock.calls[0][0].key).toBe("team x");
  });
});

describe("TeamKpiPanel — ba chế độ (design 6.2)", () => {
  it("mặc định mở ở Tỷ trọng: hai vòng tròn, không có danh sách xếp hạng", () => {
    render(<TeamKpiPanel teamList={teamList} onSelectTeam={vi.fn()} />);
    expect(screen.getByTestId("team-share-donut-kpi")).toBeTruthy();
    expect(screen.getByTestId("team-share-donut-decls")).toBeTruthy();
    expect(screen.queryAllByTestId("ranked-row-name")).toHaveLength(0);
  });

  it("ba nút theo đúng thứ tự và chữ, không còn Xu hướng", () => {
    render(<TeamKpiPanel teamList={teamList} />);
    const group = screen.getByRole("group", { name: "Kiểu hiển thị" });
    expect(Array.from(group.querySelectorAll("button")).map((button) => button.textContent)).toEqual([
      "Tỷ trọng",
      "Xếp hạng",
      "So kỳ trước",
    ]);
    expect(screen.queryByRole("button", { name: "Xu hướng" })).toBeNull();
  });

  it("bấm từng nút gọi onViewModeChange với đúng chế độ", () => {
    const onViewModeChange = vi.fn();
    render(<TeamKpiPanel teamList={teamList} viewMode="share" onViewModeChange={onViewModeChange} />);
    for (const [label, mode] of [["Xếp hạng", "rank"], ["So kỳ trước", "prev"]]) {
      fireEvent.click(screen.getByRole("button", { name: label }));
      expect(onViewModeChange).toHaveBeenLastCalledWith(mode);
    }
  });

  it("Tỷ trọng: tâm vòng ghi tổng điểm 70,0 và tổng tờ khai 16, bảng chú giải đủ năm cột", () => {
    render(<TeamKpiPanel teamList={teamList} onSelectTeam={vi.fn()} viewMode="share" />);
    expect(screen.getByText("70,0")).toBeTruthy();
    expect(screen.getByText("16")).toBeTruthy();
    expect(screen.getByText("Tổng điểm")).toBeTruthy();
    expect(screen.getByText("Tổng tờ khai")).toBeTruthy();
    const heads = screen.getAllByRole("columnheader").map((cell) => cell.textContent);
    expect(heads).toEqual(["Tổ đội", "Điểm KPI", "Tỷ trọng", "Tờ khai", "Tỷ trọng"]);
    const legendNames = screen.getAllByTestId("team-share-legend-name").map((el) => el.textContent);
    expect(legendNames).toEqual(["Team X", "Team Y"]);
    expect(screen.getByText("57,1%")).toBeTruthy();
    expect(screen.getByText("42,9%")).toBeTruthy();
    expect(screen.getByText("87,5%")).toBeTruthy();
    expect(screen.getByText("12,5%")).toBeTruthy();
  });

  it("Tỷ trọng: bấm dòng chú giải gọi onSelectTeam với team đó", () => {
    const onSelectTeam = vi.fn();
    render(<TeamKpiPanel teamList={teamList} onSelectTeam={onSelectTeam} viewMode="share" />);
    fireEvent.click(screen.getAllByTestId("team-share-legend-name").find((el) => el.textContent === "Team Y").closest("button"));
    expect(onSelectTeam.mock.calls[0][0].key).toBe("team y");
  });

  it("Tỷ trọng: tổng điểm và tổng tờ khai bằng 0 thì hiện trạng thái trống", () => {
    const zero = [{ key: "team x", name: "Team X", stats: { kpi: 0, decls: 0 }, members: [] }];
    render(<TeamKpiPanel teamList={zero} viewMode="share" />);
    expect(screen.queryByTestId("team-share-donut-kpi")).toBeNull();
    expect(screen.getByText(/Chưa có điểm KPI/)).toBeTruthy();
  });

  it("rê chuột vào dòng chú giải: tổ đó đậm đủ ở cả hai vòng, tổ khác còn 0,3", () => {
    render(<TeamKpiPanel teamList={teamList} viewMode="share" />);
    fireEvent.mouseEnter(screen.getByTestId("team-share-row-team x"));
    expect(screen.getByTestId("donut-kpi-seg-team x").style.opacity).toBe("1");
    expect(screen.getByTestId("donut-decls-seg-team x").style.opacity).toBe("1");
    expect(screen.getByTestId("donut-kpi-seg-team y").style.opacity).toBe("0.3");
    expect(screen.getByTestId("donut-decls-seg-team y").style.opacity).toBe("0.3");
    fireEvent.mouseLeave(screen.getByTestId("team-share-row-team x"));
    expect(screen.getByTestId("donut-kpi-seg-team y").style.opacity).toBe("1");
  });

  it("rê chuột vào một đoạn vòng hiện tooltip có tổ, chỉ số và tỷ trọng", () => {
    render(<TeamKpiPanel teamList={teamList} viewMode="share" />);
    fireEvent.mouseEnter(screen.getByTestId("donut-decls-seg-team y"));
    expect(screen.getByText("Tờ khai: 2")).toBeTruthy();
    expect(screen.getAllByText("Tỷ trọng: 12,5%").length).toBeGreaterThan(0);
  });

  it("chế độ Xu hướng đã lưu thì mở lại Tỷ trọng, không vẽ biểu đồ tổ", () => {
    render(<TeamKpiPanel teamList={teamList} viewMode="trend" />);
    expect(screen.getByTestId("team-share-donut-kpi")).toBeTruthy();
    expect(screen.queryByRole("img", { name: /số tờ khai và điểm KPI/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Xu hướng" })).toBeNull();
  });

  it("So kỳ trước: có biểu đồ với chú giải Kỳ này, Kỳ trước; thiếu kỳ trước thì có chữ báo", () => {
    const previousTeams = [{ key: "team x", name: "Team X", kpi: 30, decls: 10 }];
    const { rerender } = render(<TeamKpiPanel teamList={teamList} previousTeams={previousTeams} viewMode="prev" />);
    expect(screen.getByRole("img", { name: /kỳ này so với kỳ trước/ })).toBeTruthy();
    expect(screen.getByText("Kỳ này")).toBeTruthy();
    expect(screen.getByText("Kỳ trước")).toBeTruthy();
    rerender(<TeamKpiPanel teamList={teamList} previousTeams={null} viewMode="prev" />);
    expect(screen.getByText("Chưa có số liệu kỳ trước")).toBeTruthy();
  });
});

describe("TeamKpiPanel với countOnly (spec team-roster-manager-dates 4.2, report-page-upgrade D10)", () => {
  const teamListWithManager = [
    { key: "team x", name: "Team X", stats: { kpi: 40, decls: 14 }, members: [{}, {}] },
    { key: "team ql", name: "Ban quản lý", countOnly: true, stats: { kpi: 999, decls: 30 }, members: [{}] },
    { key: "team y", name: "Team Y", stats: { kpi: 30, decls: 2 }, members: [{}] },
  ];

  it("Xếp hạng không có tổ countOnly, dưới khối có một dòng nêu tên và số tờ", () => {
    render(<TeamKpiPanel teamList={teamListWithManager} onSelectTeam={vi.fn()} viewMode="rank" />);
    const names = screen.getAllByTestId("ranked-row-name").map((el) => el.textContent);
    expect(names).toEqual(["Team X", "Team Y"]);
    expect(screen.getByText("Ban quản lý: 30 tờ khai, chỉ đếm số tờ, không tính điểm.")).toBeTruthy();
  });

  it("Tỷ trọng: tổng điểm không tính tổ countOnly nhưng tổng tờ khai có (khớp dải số), kèm nhãn Quản lý", () => {
    render(<TeamKpiPanel teamList={teamListWithManager} onSelectTeam={vi.fn()} viewMode="share" />);
    expect(screen.getByText("70,0")).toBeTruthy();
    expect(screen.getByText("46")).toBeTruthy();
    const legendNames = screen.getAllByTestId("team-share-legend-name").map((el) => el.textContent);
    expect(legendNames).toContain("Ban quản lý");
    expect(screen.getByText("Quản lý")).toBeTruthy();
    expect(screen.queryByTestId("donut-kpi-seg-team ql")).toBeNull();
    expect(screen.getByTestId("donut-decls-seg-team ql")).toBeTruthy();
    expect(screen.queryByText("Ban quản lý: 30 tờ khai, chỉ đếm số tờ, không tính điểm.")).toBeNull();
  });
});
