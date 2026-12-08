import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ReportTeamsView } from "@/components/reporting/ReportTeamsView.jsx";

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }) => <div>{children}</div>,
  LineChart: ({ children }) => <div>{children}</div>,
  ComposedChart: ({ children }) => <div>{children}</div>,
  Bar: () => null,
  CartesianGrid: () => null,
  Line: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
}));

function makeTeam(overrides = {}) {
  return {
    key: "team-1",
    name: "Tổ 1",
    stats: { decls: 100, kpi: 500, licenses: 4, items: 120, co: 2, coLines: 3, import: 60, export: 40 },
    adjustmentMetrics: { totalPoints: 20, entryCount: 2, positive: 1, negative: 1, neutral: 0 },
    adjustmentTotals: [],
    members: [
      { key: "m1", name: "An", stats: { decls: 60, kpi: 300 }, adjustmentMetrics: { totalPoints: 0 } },
      { key: "m2", name: "Bình", stats: { decls: 40, kpi: 200 }, adjustmentMetrics: { totalPoints: 20 } },
    ],
    rows: [{ date: "2026-11-03", kpi: 10, so_tk: "TK1" }],
    companies: [],
    licenseSummary: "",
    ...overrides,
  };
}

function renderView(propOverrides = {}) {
  const props = {
    reportLoading: false,
    reportError: "",
    teams: [makeTeam(), makeTeam({ key: "team-2", name: "Tổ 2", stats: { decls: 50, kpi: 300, import: 0, export: 0 }, adjustmentMetrics: { totalPoints: 0 }, members: [] })],
    previousTeams: [{ key: "team-1", kpi: 400 }],
    companyGroups: [],
    from: "2026-11-01",
    to: "2026-11-30",
    sort: { key: "kpi", direction: "desc" },
    onSortChange: vi.fn(),
    displayMode: "table",
    onDisplayModeChange: vi.fn(),
    expandedTeamKey: null,
    onExpandTeam: vi.fn(),
    onSelectMember: vi.fn(),
    canExport: true,
    exporting: false,
    onExportAll: vi.fn(),
    onExportDetail: vi.fn(),
    columnVisibility: {},
    onToggleColumnVisibility: vi.fn(),
    detailPageSize: 20,
    detailPageSizeMode: "preset",
    detailPageSizeCustomInput: "",
    onDetailPageSizeChange: vi.fn(),
    onDetailPageSizeCustomInputChange: vi.fn(),
    formatInt: (v) => String(v),
    formatDecimal: (v) => String(v),
    ...propOverrides,
  };
  return { ...render(<ReportTeamsView {...props} />), props };
}

describe("ReportTeamsView", () => {
  afterEach(() => {
    cleanup();
  });

  it("toolbar có search và segmented Bảng/Biểu đồ", () => {
    renderView();
    expect(screen.getByPlaceholderText(/Tìm tổ đội/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bảng" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Biểu đồ" })).toBeInTheDocument();
  });

  it("bảng có đủ 8 cột đúng thứ tự theo design 4.2", () => {
    renderView();
    const headers = screen.getAllByRole("columnheader").map((th) => th.textContent.replace(/[↑↓\s]+/g, " ").trim());
    const expected = ["Tổ đội", "Nhân viên", "Tờ khai", "Điểm KPI", "Điểm cộng trừ", "Tổng điểm", "Tỷ trọng", "So với kỳ trước"];
    for (const label of expected) {
      expect(headers.some((text) => text.includes(label))).toBe(true);
    }
  });

  it("aria-sort phản ánh sort hiện tại; click header gọi onSortChange", () => {
    const { props } = renderView();
    const kpiHeader = screen.getByRole("columnheader", { name: /Điểm KPI/ });
    expect(kpiHeader).toHaveAttribute("aria-sort", "descending");
    const totalHeader = screen.getByRole("columnheader", { name: /Tổng điểm/ });
    expect(totalHeader).toHaveAttribute("aria-sort", "none");
    fireEvent.click(within(totalHeader).getByRole("button"));
    expect(props.onSortChange).toHaveBeenCalledWith({ key: "total", direction: "desc" });
  });

  it("click lại cột đang sort thì đảo chiều", () => {
    const { props } = renderView();
    const kpiHeader = screen.getByRole("columnheader", { name: /Điểm KPI/ });
    fireEvent.click(within(kpiHeader).getByRole("button"));
    expect(props.onSortChange).toHaveBeenCalledWith({ key: "kpi", direction: "asc" });
  });

  // Convention bảng dữ liệu (Excel/Finder/ag-grid): cột văn bản click đầu tiên
  // xếp A→Z (asc), cột số xếp lớn→nhỏ (desc) vì người dùng xem xếp hạng.
  it("click cột văn bản (Tổ đội) lần đầu thì asc", () => {
    const { props } = renderView();
    const nameHeader = screen.getByRole("columnheader", { name: /Tổ đội/ });
    fireEvent.click(within(nameHeader).getByRole("button"));
    expect(props.onSortChange).toHaveBeenCalledWith({ key: "name", direction: "asc" });
  });

  it("tách Điểm KPI chưa cộng trừ và Tổng điểm đã cộng trừ", () => {
    renderView();
    const row = screen.getAllByText("Tổ 1")[0].closest("tr");
    // KPI = 500 - 20 = 480, cộng trừ 20, tổng 500.
    expect(within(row).getByText("480")).toBeInTheDocument();
    expect(within(row).getByText("500")).toBeInTheDocument();
  });

  it("so với kỳ trước hiển thị phần trăm có dấu; thiếu baseline thì —", () => {
    renderView();
    const row1 = screen.getByText("Tổ 1").closest("tr");
    expect(within(row1).getByText("+25,0%")).toBeInTheDocument();
    const row2 = screen.getByText("Tổ 2").closest("tr");
    expect(within(row2).getByText("—")).toBeInTheDocument();
  });

  it("tỷ trọng hiển thị phần trăm", () => {
    renderView();
    const row1 = screen.getByText("Tổ 1").closest("tr");
    // Tổ 1: 500 / (500+300) = 62,5%.
    expect(within(row1).getByText(/62,5\s*%/)).toBeInTheDocument();
  });

  it("click row gọi onExpandTeam với key của tổ", () => {
    const { props } = renderView();
    fireEvent.click(screen.getByText("Tổ 1"));
    expect(props.onExpandTeam).toHaveBeenCalledWith("team-1");
  });

  it("chi tiết hiện bên dưới bảng (không còn mở rộng trong hàng): members table và strip", () => {
    renderView({ expandedTeamKey: "team-1" });
    // Không còn mini trend trong hàng; chi tiết là panel riêng bên dưới bảng.
    expect(screen.queryByTestId("mini-trend")).not.toBeInTheDocument();
    const memberHeader = screen.getAllByRole("columnheader").map((th) => th.textContent);
    expect(memberHeader.some((text) => text.includes("Cộng trừ"))).toBe(true);
    expect(screen.getByText("An")).toBeInTheDocument();
    expect(screen.queryByText("Bấm một tổ trong bảng để xem chi tiết ngay bên dưới.")).not.toBeInTheDocument();
  });

  it("chưa chọn tổ nào thì hiện hint đúng nguyên văn bên dưới bảng", () => {
    renderView({ expandedTeamKey: null });
    expect(screen.getByText("Bấm một tổ trong bảng để xem chi tiết ngay bên dưới.")).toBeInTheDocument();
  });

  it("dòng được chọn có aria-selected=true, các dòng khác false", () => {
    renderView({ expandedTeamKey: "team-1" });
    const selectedRow = screen.getAllByText("Tổ 1")[0].closest("tr");
    const otherRow = screen.getAllByText("Tổ 2")[0].closest("tr");
    expect(selectedRow).toHaveAttribute("aria-selected", "true");
    expect(otherRow).toHaveAttribute("aria-selected", "false");
    expect(selectedRow).not.toHaveAttribute("aria-expanded");
  });

  it("click member row gọi onSelectMember", () => {
    const { props } = renderView({ expandedTeamKey: "team-1" });
    fireEvent.click(screen.getByText("An"));
    expect(props.onSelectMember).toHaveBeenCalledWith(expect.objectContaining({ key: "m1" }));
  });

  it("detail có control số dòng/trang; đổi giá trị gọi onDetailPageSizeChange", () => {
    const { props } = renderView({ expandedTeamKey: "team-1" });
    fireEvent.click(screen.getByRole("button", { name: /tờ khai chi tiết/ }));
    const select = screen.getByLabelText("Số tờ khai chi tiết mỗi trang", { selector: "select" });
    expect(select).toBeInTheDocument();
    fireEvent.change(select, { target: { value: "50" } });
    expect(props.onDetailPageSizeChange).toHaveBeenCalled();
  });

  it("detail có checkbox ẩn/hiện cột; toggle gọi onToggleColumnVisibility", () => {
    const { props } = renderView({ expandedTeamKey: "team-1" });
    fireEvent.click(screen.getByRole("button", { name: /tờ khai chi tiết/ }));
    const checkbox = screen.getByRole("checkbox", { name: "Tờ khai C/O" });
    fireEvent.click(checkbox);
    expect(props.onToggleColumnVisibility).toHaveBeenCalledWith("co");
  });

  it("C9: detail hien 'Trưởng tổ: <ten>' khi teamLeads co, khong hien khi khong co", () => {
    renderView({ expandedTeamKey: "team-1", teamLeads: { "to 1": "Trần Văn Minh" } });
    expect(screen.getByText(/Trưởng tổ: Trần Văn Minh/)).toBeInTheDocument();
    cleanup();
    renderView({ expandedTeamKey: "team-2", teamLeads: { "to 1": "Trần Văn Minh" } });
    expect(screen.queryByText(/Trưởng tổ:/)).toBeNull();
  });

  it("search lọc tổ theo tên", () => {
    renderView();
    fireEvent.change(screen.getByPlaceholderText(/Tìm tổ đội/), { target: { value: "tổ 2" } });
    expect(screen.queryByText("Tổ 1")).not.toBeInTheDocument();
    expect(screen.getByText("Tổ 2")).toBeInTheDocument();
  });

  it("nút Xuất Excel toolbar gọi onExportAll", () => {
    const { props } = renderView();
    fireEvent.click(screen.getByRole("button", { name: /Xuất Excel/ }));
    expect(props.onExportAll).toHaveBeenCalled();
  });

  it("loading/error/empty states", () => {
    const { rerender } = renderView({ reportLoading: true });
    expect(screen.getByText(/Đang tải/)).toBeInTheDocument();
    rerender(
      <ReportTeamsView
        {...{
          ...renderViewProps(),
          reportLoading: false,
          reportError: "Lỗi tải",
        }}
      />,
    );
    expect(screen.getByText(/Lỗi tải/)).toBeInTheDocument();
  });

  it("mode Biểu đồ không render bảng chính", () => {
    renderView({ displayMode: "chart" });
    expect(screen.queryByRole("columnheader", { name: /Tổng điểm/ })).not.toBeInTheDocument();
  });
});

function renderViewProps() {
  return {
    reportLoading: false,
    reportError: "",
    teams: [makeTeam()],
    previousTeams: [],
    companyGroups: [],
    from: "2026-11-01",
    to: "2026-11-30",
    sort: { key: "kpi", direction: "desc" },
    onSortChange: vi.fn(),
    displayMode: "table",
    onDisplayModeChange: vi.fn(),
    expandedTeamKey: null,
    onExpandTeam: vi.fn(),
    onSelectMember: vi.fn(),
    canExport: true,
    exporting: false,
    onExportAll: vi.fn(),
    onExportDetail: vi.fn(),
    columnVisibility: {},
    onToggleColumnVisibility: vi.fn(),
    detailPageSize: 20,
    detailPageSizeMode: "preset",
    detailPageSizeCustomInput: "",
    onDetailPageSizeChange: vi.fn(),
    onDetailPageSizeCustomInputChange: vi.fn(),
    formatInt: (v) => String(v),
    formatDecimal: (v) => String(v),
  };
}

describe("ReportTeamsView với countOnly (spec team-roster-manager-dates 4.2)", () => {
  it("bảng giữ dòng tổ countOnly nhưng ô điểm hiển thị gạch ngang có title", () => {
    const manager = makeTeam({
      key: "team-ql",
      name: "Ban quản lý",
      countOnly: true,
      stats: { decls: 12, kpi: 0, import: 0, export: 0 },
      adjustmentMetrics: { totalPoints: 0 },
      members: [],
    });
    renderView({ teams: [makeTeam(), manager] });
    const row = screen.getAllByText("Ban quản lý")[0].closest("tr");
    const dashes = Array.from(row.querySelectorAll("td")).filter((td) => td.textContent === "—");
    expect(dashes.length).toBeGreaterThanOrEqual(3);
    expect(dashes[0].getAttribute("title")).toBe("Quản lý: chỉ đếm số tờ");
  });

  it("dòng countOnly vẫn hiển thị số tờ khai và số nhân viên", () => {
    const manager = makeTeam({
      key: "team-ql",
      name: "Ban quản lý",
      countOnly: true,
      stats: { decls: 12, kpi: 0, import: 0, export: 0 },
      adjustmentMetrics: { totalPoints: 0 },
      members: [{ key: "m1", name: "Sơn", stats: { decls: 12, kpi: 0 }, adjustmentMetrics: { totalPoints: 0 } }],
    });
    renderView({ teams: [manager] });
    const row = screen.getAllByText("Ban quản lý")[0].closest("tr");
    expect(row.textContent).toContain("12");
  });

  it("dòng tổ thường vẫn hiển thị số điểm bình thường", () => {
    renderView({ teams: [makeTeam()] });
    const row = screen.getAllByText("Tổ 1")[0].closest("tr");
    const dashes = Array.from(row.querySelectorAll("td")).filter((td) => td.textContent === "—");
    expect(dashes.length).toBe(0);
  });
});
