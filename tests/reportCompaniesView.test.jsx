import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ReportCompaniesView } from "@/components/reporting/ReportCompaniesView.jsx";

afterEach(cleanup);

// spec company-view-redo L1 (mockup hướng B).
const row = (so_tk, mst, cong_ty, extra = {}) => ({ so_tk, mst, cong_ty, date: "2026-12-05", loai_hinh: "A12", ma_hq: "18A3", isExport: false, kpi: 2, num_items: 1, licenses: 0, hasCO: false, ...extra });
function makeStaff() {
  return [
    { key: "an", name: "Nguyễn Văn An", rows: [
      row("TK1", "0101234567", "Công ty An Phát", { kpi: 40, nhan_vien: "Nguyễn Văn An" }),
      row("TK2", "0101234567", "Công ty An Phát", { kpi: 25, nhan_vien: "Nguyễn Văn An", isExport: true, loai_hinh: "B11", date: "2026-12-07" }),
      row("TK3", "0107654321", "Công ty Bình Minh", { kpi: 10, nhan_vien: "Nguyễn Văn An" }),
    ] },
    { key: "__unassigned_staff__", name: "Chưa gán", rows: [row("TK4", "0109999999", "Công ty Mới Toanh", { nhan_vien: "Chưa gán" })] },
  ];
}
const INSIGHTS = {
  companies: [
    { mst: "0101234567", name: "Công ty An Phát", decls: 2, isNew: false, prevSame: 8, prevFull: 10, lastBefore: "2026-11-30", status: "", channels: { xanh: 1, vang: 0, do: 1, chua: 0 }, agency: "JNB", monthly: [{ key: "2026-11", decls: 10 }, { key: "2026-12", decls: 2 }] },
    { mst: "0107654321", name: "Công ty Bình Minh", decls: 1, isNew: false, prevSame: 0, prevFull: 0, lastBefore: "2026-06-01", status: "back", channels: { xanh: 1, vang: 0, do: 0, chua: 0 }, agency: "", monthly: [] },
    { mst: "0109999999", name: "Công ty Mới Toanh", decls: 1, isNew: true, prevSame: 0, prevFull: 0, lastBefore: "", status: "new", channels: { xanh: 0, vang: 0, do: 0, chua: 1 }, agency: "", monthly: [] },
  ],
  previousOnly: [{ mst: "0700801485", name: "Công ty KOMOS", prevFull: 71, prevSame: 50, lastDate: "2026-11-30", agency: "JNB" }],
};

function renderView(overrides = {}) {
  const props = {
    reportLoading: false,
    reportError: null,
    staff: makeStaff(),
    companyInsights: INSIGHTS,
    comparison: { from: "2026-11-01", to: "2026-11-21", sameDays: true },
    officeNames: { "18A3": "HQ Bắc Ninh" },
    query: "",
    newOnly: false,
    onQueryChange: vi.fn(),
    onNewOnlyChange: vi.fn(),
    from: "2026-12-01",
    to: "2026-12-31",
    canExport: true,
    exporting: false,
    onExport: vi.fn(),
    canAct: true,
    ...overrides,
  };
  render(<ReportCompaniesView {...props} />);
  return props;
}

const list = () => screen.getByRole("group", { name: "Danh sách doanh nghiệp" });
const listNames = () => within(list()).getAllByRole("button").map((button) => button.querySelector("span")?.textContent);

describe("ReportCompaniesView — hướng B", () => {
  it("dải 4 số dùng kỳ so sánh, mới/quay lại, kỳ này chưa có tờ, độ tập trung", () => {
    renderView();
    expect(screen.getByText("Doanh nghiệp có tờ khai")).toBeTruthy();
    expect(screen.getByText("cùng kỳ (01/11–21/11): 2 (+1)")).toBeTruthy();
    expect(screen.getByText("1 mới · 1 quay lại")).toBeTruthy();
    expect(screen.getByText("1 doanh nghiệp từng có từ 5 tờ trở lên")).toBeTruthy();
  });

  it("nhận định: giảm mạnh nhất có nút Xem chọn đúng doanh nghiệp; khách lớn kỳ này chưa có tờ mở danh sách", () => {
    renderView();
    expect(screen.getByText("Công ty An Phát giảm mạnh nhất: 8 → 2 tờ so với cùng kỳ.")).toBeTruthy();
    expect(screen.getByText(/Công ty KOMOS \(71 tờ\)/)).toBeTruthy();
    const lostItem = screen.getByText(/Công ty KOMOS \(71 tờ\)/).closest("li");
    fireEvent.click(within(lostItem).getByRole("button", { name: "Xem danh sách" }));
    expect(listNames()).toEqual(["Công ty KOMOS"]);
    expect(screen.getByText(/Kỳ trước có 71 tờ \(cùng kỳ 50 tờ\), lần cuối 30\/11\/2026; kỳ này chưa có tờ nào\./)).toBeTruthy();
  });

  it("danh sách xếp theo số tờ, chi tiết đầu tiên: so với cùng kỳ, điểm/tờ, nhập/xuất, nhân viên, luồng, loại hình, chi cục", () => {
    renderView();
    expect(listNames()).toEqual(["Công ty An Phát", "Công ty Bình Minh", "Công ty Mới Toanh"]);
    expect(screen.getByRole("heading", { name: "Công ty An Phát" })).toBeTruthy();
    expect(screen.getAllByText("-6 (-75%)").length).toBeGreaterThan(0);
    expect(screen.getByText(/so với 01\/11–21\/11/)).toBeTruthy();
    expect(screen.getByText("32,5 điểm/tờ (chung 19,3)")).toBeTruthy();
    expect(screen.getByText("1 / 1")).toBeTruthy();
    expect(screen.getByText("Xanh 1, Vàng 0, Đỏ 1")).toBeTruthy();
    expect(screen.getByText("HQ Bắc Ninh")).toBeTruthy();
    expect(screen.getByText(/A12/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem tờ khai" }).getAttribute("href")).toContain("q=0101234567");
    expect(screen.getByRole("link", { name: "Mở Gán MST" })).toBeTruthy();
  });

  it("lọc nhanh: Mới, quay lại; Chưa gán nhân viên; đổi lọc Mới báo URL", () => {
    const props = renderView();
    fireEvent.click(screen.getByRole("button", { name: "Mới, quay lại 2" }));
    expect(listNames()).toEqual(["Công ty Bình Minh", "Công ty Mới Toanh"]);
    expect(props.onNewOnlyChange).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole("button", { name: "Chưa gán nhân viên 1" }));
    expect(listNames()).toEqual(["Công ty Mới Toanh"]);
    expect(props.onNewOnlyChange).toHaveBeenLastCalledWith(false);
  });

  it("q là MST (từ Tổng quan): chọn luôn doanh nghiệp đó", () => {
    renderView({ query: "0107654321" });
    expect(screen.getByRole("heading", { name: "Công ty Bình Minh" })).toBeTruthy();
    expect(screen.getByText(/lần trước 01\/06\/2026/)).toBeTruthy();
  });

  it("Xuất Excel gửi tổng quan đang xem; không quyền xuất thì không có nút; không quyền gán thì không có Mở Gán MST", () => {
    const props = renderView();
    fireEvent.click(screen.getByRole("button", { name: "Xuất Excel" }));
    expect(props.onExport).toHaveBeenCalledWith(expect.objectContaining({ rows: expect.any(Array), lost: expect.any(Array) }));
    cleanup();
    renderView({ canExport: false, canAct: false });
    expect(screen.queryByRole("button", { name: "Xuất Excel" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Mở Gán MST" })).toBeNull();
  });

  it("chưa có số liệu so sánh (dữ liệu cũ): không có lọc Tăng/Giảm/Kỳ này chưa có tờ", () => {
    renderView({ companyInsights: { companies: [{ mst: "0109999999", isNew: true }] }, comparison: null });
    expect(screen.queryByRole("button", { name: /^Tăng/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Kỳ này chưa có tờ/ })).toBeNull();
    expect(screen.getByText("1 mới")).toBeTruthy();
  });

  it("đang tải / lỗi", () => {
    renderView({ reportLoading: true });
    expect(screen.getByText("Đang tải dữ liệu báo cáo…")).toBeTruthy();
    cleanup();
    renderView({ reportError: "x" });
    expect(screen.getByText("Không tải được dữ liệu báo cáo.")).toBeTruthy();
  });
});
