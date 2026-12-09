import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ReportCompaniesView } from "@/components/reporting/ReportCompaniesView.jsx";

afterEach(cleanup);

function makeStaffRows() {
  return [
    {
      key: "staff-an",
      name: "Nguyễn Văn An",
      rows: [
        { so_tk: "TK1", mst: "0101234567", cong_ty: "Công ty An Phát", nhan_vien: "Nguyễn Văn An", kpi: 40 },
        { so_tk: "TK2", mst: "0101234567", cong_ty: "Công ty An Phát", nhan_vien: "Nguyễn Văn An", kpi: 25 },
        { so_tk: "TK3", mst: "0107654321", cong_ty: "Công ty Bình Minh", nhan_vien: "Nguyễn Văn An", kpi: 10 },
      ],
      companies: [],
    },
  ];
}

const INSIGHTS = {
  companies: [
    { mst: "0101234567", name: "Công ty An Phát", isNew: true },
    { mst: "0107654321", name: "Công ty Bình Minh", isNew: false },
  ],
};

function renderView(overrides = {}) {
  const props = {
    reportLoading: false,
    reportError: null,
    staff: makeStaffRows(),
    companyInsights: INSIGHTS,
    totalDecls: 100,
    query: "",
    newOnly: false,
    sort: { key: "kpi", direction: "desc" },
    page: 1,
    size: 50,
    onQueryChange: vi.fn(),
    onNewOnlyChange: vi.fn(),
    onSortChange: vi.fn(),
    onPageChange: vi.fn(),
    onSizeChange: vi.fn(),
    from: "2026-11-01",
    to: "2026-11-30",
    canExport: true,
    exporting: false,
    onExport: vi.fn(),
    canAct: true,
    ...overrides,
  };
  render(<ReportCompaniesView {...props} />);
  return props;
}

describe("ReportCompaniesView (design muc 10)", () => {
  it("strip 4 ô: số doanh nghiệp, mới trong kỳ, 5 lớn nhất, chưa gán nhân viên", () => {
    renderView();
    expect(screen.getByText("Doanh nghiệp có tờ khai")).toBeTruthy();
    expect(screen.getByText("Mới trong kỳ")).toBeTruthy();
    expect(screen.getByText("5 doanh nghiệp lớn nhất")).toBeTruthy();
    expect(screen.getByText("Chưa gán nhân viên")).toBeTruthy();
    expect(screen.getByText("trong kỳ")).toBeTruthy();
    expect(screen.getByText("lần đầu có tờ khai")).toBeTruthy();
    expect(screen.getByText("số tờ khai của kỳ")).toBeTruthy();
    // 2 doanh nghiệp; 1 mới; top5 = 3/100 = 3,0%; cả hai đều có nhân viên -> 0
    expect(screen.getByText("3,0%")).toBeTruthy();
  });

  it("toolbar có ô tìm theo tên hoặc MST, checkbox chỉ doanh nghiệp mới và nút xuất", () => {
    const props = renderView();
    const search = screen.getByPlaceholderText("Tìm tên doanh nghiệp hoặc MST…");
    fireEvent.change(search, { target: { value: "an phat" } });
    expect(props.onQueryChange).toHaveBeenCalledWith("an phat");

    const checkbox = screen.getByRole("checkbox", { name: /Chỉ doanh nghiệp mới/ });
    fireEvent.click(checkbox);
    expect(props.onNewOnlyChange).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByRole("button", { name: "Xuất Excel" }));
    expect(props.onExport).toHaveBeenCalled();
  });

  it("bảng có badge mới, MST monospace và hai hành động cho người đăng nhập", () => {
    renderView();
    expect(screen.getByText("mới")).toBeTruthy();
    const mstCell = screen.getByText("0101234567");
    expect(mstCell.className).toContain("mono");
    const declLink = screen.getAllByRole("link", { name: "Xem tờ khai" })[0];
    expect(declLink.getAttribute("href")).toContain("0101234567");
    expect(screen.getAllByRole("link", { name: "Mở Gán MST" }).length).toBeGreaterThan(0);
  });

  it("khách không thấy hành động Mở Gán MST", () => {
    renderView({ canAct: false });
    expect(screen.queryByRole("link", { name: "Mở Gán MST" })).toBeNull();
    expect(screen.getAllByRole("link", { name: "Xem tờ khai" }).length).toBeGreaterThan(0);
  });

  it("checkbox newOnly chỉ giữ doanh nghiệp mới", () => {
    renderView({ newOnly: true });
    expect(screen.getByText("Công ty An Phát")).toBeTruthy();
    expect(screen.queryByText("Công ty Bình Minh")).toBeNull();
  });

  it("footer hiển thị khoảng dòng và điều khiển phân trang", () => {
    renderView();
    expect(screen.getByText(/Hiển thị 1 đến 2 trên 2 doanh nghiệp/)).toBeTruthy();
    expect(screen.getByLabelText("Số dòng mỗi trang")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Trang trước/ })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: /Trang sau/ })).toHaveProperty("disabled", true);
    expect(screen.getByText(/Trang 1 \/ 1/)).toBeTruthy();
  });

  it("đổi số dòng mỗi trang gọi onSizeChange", () => {
    const props = renderView();
    fireEvent.change(screen.getByLabelText("Số dòng mỗi trang"), { target: { value: "25" } });
    expect(props.onSizeChange).toHaveBeenCalledWith(25);
  });

  it("không có dòng nào thì hiện thông báo khớp bộ lọc", () => {
    renderView({ staff: [], totalDecls: 0 });
    expect(screen.getByText("Không có doanh nghiệp nào khớp bộ lọc")).toBeTruthy();
  });

  it("phân trang cắt đúng số dòng của trang", () => {
    const staff = makeStaffRows();
    const rows = [];
    for (let i = 0; i < 60; i += 1) {
      rows.push({ so_tk: `TKX${i}`, mst: `99${String(i).padStart(8, "0")}`, cong_ty: `Công ty Số ${i}`, nhan_vien: "Nguyễn Văn An", kpi: 1 });
    }
    staff[0].rows = rows;
    renderView({ staff, size: 50, page: 2 });
    expect(screen.getByText(/Hiển thị 51 đến 60 trên 60 doanh nghiệp/)).toBeTruthy();
    expect(screen.getByText(/Trang 2 \/ 2/)).toBeTruthy();
  });

  it("sắp xếp theo cột khi bấm tiêu đề", () => {
    const props = renderView();
    fireEvent.click(screen.getByRole("button", { name: /Doanh nghiệp/ }));
    expect(props.onSortChange).toHaveBeenCalledWith({ key: "cong_ty", direction: "asc" });
  });
});
