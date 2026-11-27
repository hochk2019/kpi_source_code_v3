import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ReportStaffView } from "@/components/reporting/ReportStaffView.jsx";

const COMPANY_INSIGHTS = {
  companies: [
    { mst: "0101234567", name: "Công ty An Phát", decls: 3, kpi: 65, isNew: true },
    { mst: "0107654321", name: "Công ty Bình Minh", decls: 1, kpi: 10, isNew: false },
  ],
};

function declaration(so_tk, mst, cong_ty, nhan_vien, team, kpi, num_items = 1) {
  return { so_tk, mst, cong_ty, nhan_vien, team, kpi, num_items, date: "2026-11-05" };
}

function makeStaffAn(overrides = {}) {
  return {
    key: "staff-an",
    name: "Nguyễn Văn An",
    teamLabel: "Team X",
    teamNames: ["Team X"],
    stats: { decls: 10, items: 25, kpi: 100, import: 6, export: 4 },
    adjustmentMetrics: { totalPoints: 20, entryCount: 2 },
    rows: [
      declaration("TK1", "0101234567", "Công ty An Phát", "Nguyễn Văn An", "Team X", 40, 4),
      declaration("TK2", "0101234567", "Công ty An Phát", "Nguyễn Văn An", "Team X", 20, 2),
      declaration("TK3", "0107654321", "Công ty Bình Minh", "Nguyễn Văn An", "Team X", 10, 1),
    ],
    companies: [],
    ...overrides,
  };
}

function makeStaffBinh(overrides = {}) {
  return {
    key: "staff-binh",
    name: "Trần Thị Bình",
    teamLabel: "Team Y",
    teamNames: ["Team Y"],
    stats: { decls: 5, items: 9, kpi: 50, import: 2, export: 3 },
    adjustmentMetrics: { totalPoints: 0, entryCount: 0 },
    rows: [
      declaration("TK4", "0101234567", "Công ty An Phát", "Trần Thị Bình", "Team Y", 5, 1),
    ],
    companies: [],
    ...overrides,
  };
}

function baseProps(overrides = {}) {
  return {
    reportLoading: false,
    reportError: "",
    staff: [makeStaffAn(), makeStaffBinh()],
    teams: [
      { key: "team x", name: "Team X" },
      { key: "team y", name: "Team Y" },
    ],
    companyInsights: COMPANY_INSIGHTS,
    query: "",
    team: "all",
    by: "staff",
    sort: { key: "kpi", direction: "desc" },
    onQueryChange: vi.fn(),
    onTeamChange: vi.fn(),
    onByChange: vi.fn(),
    onSortChange: vi.fn(),
    formatInt: (value) => String(value),
    formatDecimal: (value) => String(value),
    ...overrides,
  };
}

function renderView(overrides = {}) {
  const props = baseProps(overrides);
  return { ...render(<ReportStaffView {...props} />), props };
}

function headerTexts(table) {
  return within(table)
    .getAllByRole("columnheader")
    .map((th) => th.textContent.replace(/[↑↓\s]+/g, " ").trim());
}

describe("ReportStaffView", () => {
  afterEach(() => {
    cleanup();
  });

  it("toolbar có search, dropdown Tổ đội và segmented Theo nhân viên/Theo doanh nghiệp", () => {
    renderView();
    expect(screen.getByPlaceholderText(/Tìm nhân viên, MST, công ty/)).toBeInTheDocument();
    expect(screen.getByLabelText("Lọc theo tổ đội")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Theo nhân viên" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Theo doanh nghiệp" })).toBeInTheDocument();
  });

  it("bảng nhân viên có đủ 8 cột đúng thứ tự theo design 4.3", () => {
    renderView();
    const table = screen.getByRole("table", { name: "Bảng nhân viên" });
    expect(headerTexts(table)).toEqual([
      "Nhân viên",
      "Tổ đội",
      "Tờ khai",
      "Mục hàng",
      "Điểm KPI",
      "Cộng trừ",
      "Tổng điểm",
      "Doanh nghiệp",
    ]);
  });

  it("row nhân viên tách KPI/cộng trừ/tổng và hiển thị số doanh nghiệp distinct", () => {
    renderView();
    const row = screen.getByText("Nguyễn Văn An").closest("tr");
    expect(within(row).getByText("10")).toBeInTheDocument();
    expect(within(row).getByText("25")).toBeInTheDocument();
    expect(within(row).getByText("80")).toBeInTheDocument();
    expect(within(row).getByText("20")).toBeInTheDocument();
    expect(within(row).getByText("100")).toBeInTheDocument();
    expect(within(row).getByText("2")).toBeInTheDocument();
  });

  it("footer tổng cộng tờ khai, mục hàng, KPI, cộng trừ và tổng điểm trên toàn bộ rows", () => {
    renderView();
    const footerRow = screen.getByText("Tổng").closest("tr");
    expect(within(footerRow).getByText("15")).toBeInTheDocument();
    expect(within(footerRow).getByText("34")).toBeInTheDocument();
    expect(within(footerRow).getByText("130")).toBeInTheDocument();
    expect(within(footerRow).getByText("20")).toBeInTheDocument();
    expect(within(footerRow).getByText("150")).toBeInTheDocument();
  });

  it("aria-sort phản ánh sort hiện tại; click header số gọi onSortChange desc", () => {
    const { props } = renderView();
    const table = screen.getByRole("table", { name: "Bảng nhân viên" });
    const kpiHeader = within(table).getByRole("columnheader", { name: /Điểm KPI/ });
    expect(kpiHeader).toHaveAttribute("aria-sort", "descending");
    const totalHeader = within(table).getByRole("columnheader", { name: /Tổng điểm/ });
    expect(totalHeader).toHaveAttribute("aria-sort", "none");
    fireEvent.click(within(totalHeader).getByRole("button"));
    expect(props.onSortChange).toHaveBeenCalledWith({ key: "total", direction: "desc" });
  });

  it("click lại cột đang sort thì đảo chiều; click cột văn bản lần đầu thì asc", () => {
    const { props } = renderView();
    const table = screen.getByRole("table", { name: "Bảng nhân viên" });
    fireEvent.click(within(within(table).getByRole("columnheader", { name: /Điểm KPI/ })).getByRole("button"));
    expect(props.onSortChange).toHaveBeenCalledWith({ key: "kpi", direction: "asc" });
    fireEvent.click(within(within(table).getByRole("columnheader", { name: /Nhân viên/ })).getByRole("button"));
    expect(props.onSortChange).toHaveBeenCalledWith({ key: "name", direction: "asc" });
  });

  it("sort=name:asc xếp tên theo locale thông qua sortRows", () => {
    renderView({ sort: { key: "name", direction: "asc" } });
    const table = screen.getByRole("table", { name: "Bảng nhân viên" });
    const bodyRows = within(table).getAllByRole("row").slice(1);
    expect(within(bodyRows[0]).getByText("Nguyễn Văn An")).toBeInTheDocument();
    expect(within(bodyRows[1]).getByText("Trần Thị Bình")).toBeInTheDocument();
  });

  it("typing trong search gọi onQueryChange", () => {
    const { props } = renderView();
    fireEvent.change(screen.getByPlaceholderText(/Tìm nhân viên, MST, công ty/), { target: { value: "0101" } });
    expect(props.onQueryChange).toHaveBeenCalledWith("0101");
  });

  it("đổi dropdown tổ đội gọi onTeamChange", () => {
    const { props } = renderView();
    fireEvent.change(screen.getByLabelText("Lọc theo tổ đội"), { target: { value: "team y" } });
    expect(props.onTeamChange).toHaveBeenCalledWith("team y");
  });

  it("bấm segmented Theo doanh nghiệp gọi onByChange", () => {
    const { props } = renderView();
    fireEvent.click(screen.getByRole("button", { name: "Theo doanh nghiệp" }));
    expect(props.onByChange).toHaveBeenCalledWith("company");
  });

  it("query theo MST lọc đúng staff có công ty đó ở chế độ nhân viên", () => {
    renderView({ query: "0107654321" });
    expect(screen.getByText("Nguyễn Văn An")).toBeInTheDocument();
    expect(screen.queryByText("Trần Thị Bình")).not.toBeInTheDocument();
  });

  it("team filter lọc đúng nhân viên thuộc tổ", () => {
    renderView({ team: "team y" });
    expect(screen.queryByText("Nguyễn Văn An")).not.toBeInTheDocument();
    expect(screen.getByText("Trần Thị Bình")).toBeInTheDocument();
  });

  it("bảng doanh nghiệp có đủ 6 cột, gom nhân viên phụ trách và badge Mới", () => {
    renderView({ by: "company" });
    const table = screen.getByRole("table", { name: "Bảng doanh nghiệp" });
    expect(headerTexts(table)).toEqual(["Doanh nghiệp", "MST", "Nhân viên phụ trách", "Tờ khai", "Điểm KPI", "Mới"]);
    const row = within(table).getByText("Công ty An Phát").closest("tr");
    expect(within(row).getByText("0101234567")).toBeInTheDocument();
    expect(within(row).getByText("Nguyễn Văn An, Trần Thị Bình")).toBeInTheDocument();
    expect(within(row).getByText("3")).toBeInTheDocument();
    expect(within(row).getByText("65")).toBeInTheDocument();
    expect(within(row).getByText("Mới")).toBeInTheDocument();
  });

  it("query MST ở chế độ doanh nghiệp chỉ giữ đúng công ty đó, không lôi cả công ty khác của cùng nhân viên", () => {
    renderView({ by: "company", query: "0107654321" });
    expect(screen.getByText("Công ty Bình Minh")).toBeInTheDocument();
    expect(screen.queryByText("Công ty An Phát")).not.toBeInTheDocument();
  });

  it("thiếu companyInsights thì bỏ cột Mới", () => {
    renderView({ by: "company", companyInsights: null });
    expect(screen.queryByRole("columnheader", { name: "Mới" })).not.toBeInTheDocument();
  });

  it("click header bảng doanh nghiệp gọi sort đúng key", () => {
    const { props } = renderView({ by: "company", sort: { key: "kpi", direction: "desc" } });
    const table = screen.getByRole("table", { name: "Bảng doanh nghiệp" });
    fireEvent.click(within(within(table).getByRole("columnheader", { name: /Doanh nghiệp/ })).getByRole("button"));
    expect(props.onSortChange).toHaveBeenCalledWith({ key: "cong_ty", direction: "asc" });
  });

  it("phân trang khi có hơn 50 dòng; trang đầu 50 dòng và nút Sau mở phần còn lại", () => {
    const manyStaff = Array.from({ length: 55 }, (_, index) => {
      const number = String(index + 1).padStart(2, "0");
      return makeStaffAn({
        key: `staff-${number}`,
        name: `Nhân viên ${number}`,
        rows: [],
        companies: [],
        stats: { decls: 1, items: 1, kpi: 1, import: 1, export: 0 },
        adjustmentMetrics: { totalPoints: 0 },
      });
    });
    renderView({ staff: manyStaff });
    expect(screen.getByText("Nhân viên 01")).toBeInTheDocument();
    expect(screen.queryByText("Nhân viên 51")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sau" }));
    expect(screen.getByText("Nhân viên 51")).toBeInTheDocument();
    expect(screen.getByText(/51-55 \/ 55/)).toBeInTheDocument();
  });

  it("có control số dòng/trang dùng DETAIL_PAGE_SIZE_OPTIONS", () => {
    renderView();
    const select = screen.getByLabelText("Số dòng nhân viên mỗi trang", { selector: "select" });
    expect(select).toBeInTheDocument();
    expect(within(select).getByRole("option", { name: "50" })).toBeInTheDocument();
    expect(within(select).getByRole("option", { name: "100" })).toBeInTheDocument();
  });

  it("empty state khi chưa có dữ liệu vẫn giữ toolbar và chỉ thay vùng bảng", () => {
    renderView({ staff: [] });
    expect(screen.getByPlaceholderText(/Tìm nhân viên, MST, công ty/)).toBeInTheDocument();
    expect(screen.getByText(/Chưa có dữ liệu nhân viên/)).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "Bảng nhân viên" })).not.toBeInTheDocument();
  });

  it("empty state khi filter không khớp vẫn giữ toolbar", () => {
    renderView({ query: "khong-ton-tai" });
    expect(screen.getByPlaceholderText(/Tìm nhân viên, MST, công ty/)).toBeInTheDocument();
    expect(screen.getByText(/Không có nhân viên nào khớp/)).toBeInTheDocument();
  });

  it("loading và error states", () => {
    renderView({ reportLoading: true });
    expect(screen.getByText(/Đang tải dữ liệu báo cáo/)).toBeInTheDocument();
    cleanup();
    renderView({ reportError: "Lỗi tải báo cáo" });
    expect(screen.getByText("Lỗi tải báo cáo")).toBeInTheDocument();
  });

  it("view read-only: không có nút xuất hoặc hành động chỉnh sửa", () => {
    renderView();
    expect(screen.queryByRole("button", { name: /Xuất/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Chỉnh sửa/ })).not.toBeInTheDocument();
  });
});
