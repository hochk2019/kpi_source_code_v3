import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ReportAdjustmentsView } from "@/components/reporting/ReportAdjustmentsView.jsx";

// Tab Điểm cộng trừ ý tưởng B (spec adjustments-tab-redo).
const NOV = { from: "2026-11-01", to: "2026-11-30" };
const NOW = Date.parse("2026-11-20T09:00:00+07:00");

function createAdjustment(overrides = {}) {
  return {
    id: "adj-positive",
    category: "support_fixed",
    label: "Hỗ trợ · Thông quan luồng xanh",
    month: "2026-11",
    status: "approved",
    staffName: "Đào Lan",
    teamName: "Tổ 1",
    totalPoints: 7.25,
    quantity: 1,
    companyName: "",
    taxCode: "",
    note: "Hỗ trợ thông quan đêm",
    createdAt: "2026-11-05T03:30:00.000Z",
    ...overrides,
  };
}

const FIXTURE_LIST = [
  createAdjustment(),
  createAdjustment({
    id: "adj-staff-fault",
    category: "correction_staff",
    label: "Sửa tờ khai · Do lỗi nhân viên",
    fault: "staff",
    staffName: "Trần Bình",
    teamName: "Tổ 2",
    totalPoints: -3,
    quantity: 2,
    createdAt: "2026-11-03T03:30:00.000Z",
  }),
  createAdjustment({
    id: "adj-customer",
    category: "cancel_customer",
    label: "Huỷ tờ khai · Do lỗi khách hàng",
    fault: "customer",
    staffName: "Đào Lan",
    totalPoints: 1.5,
    taxCode: "0101234567",
    companyName: "Công ty Ánh Dương",
    createdAt: "2026-11-06T03:30:00.000Z",
  }),
  createAdjustment({ id: "adj-pending", staffName: "Lê Hoa", totalPoints: 1, status: "pending", createdAt: "2026-11-10T03:30:00.000Z" }),
  createAdjustment({ id: "adj-rejected", staffName: "Trần Bình", totalPoints: -1.5, status: "rejected", createdAt: "2026-11-02T03:30:00.000Z" }),
  createAdjustment({ id: "adj-october", month: "2026-10", staffName: "Đào Lan", totalPoints: 50 }),
];

const STAFF = [
  { key: "lan", name: "Đào Lan", teamLabel: "Tổ 1", stats: { decls: 100, kpi: 208.75 }, adjustmentMetrics: { totalPoints: 8.75 } },
  { key: "binh", name: "Trần Bình", teamLabel: "Tổ 2", stats: { decls: 50, kpi: 197 }, adjustmentMetrics: { totalPoints: -3 } },
  { key: "hoa", name: "Lê Hoa", teamLabel: "Tổ 1", stats: { decls: 30, kpi: 150 }, adjustmentMetrics: { totalPoints: 0 } },
];

function renderView({ items = FIXTURE_LIST, onNavigate = vi.fn(), reportRange = NOV, staffList = STAFF, onSelectStaff = vi.fn() } = {}) {
  render(
    <ReportAdjustmentsView
      adjustmentsReport={{ list: items }}
      reportRange={reportRange}
      staffList={staffList}
      summaryKpi={555.75}
      onNavigate={onNavigate}
      onSelectStaff={onSelectStaff}
      now={NOW}
    />,
  );
  return { onSelectStaff };
}

afterEach(() => cleanup());

describe("ReportAdjustmentsView — ý tưởng B", () => {
  it("dải 4 số chỉ tính phiếu trong kỳ; phiếu tháng 10 không vào", () => {
    renderView();
    const strip = screen.getAllByRole("definition").map((node) => node.textContent);
    expect(strip).toContain("+8,75");
    expect(strip).toContain("−3");
    expect(strip).toContain("+5,75");
    expect(screen.getByText("2 phiếu đã duyệt")).toBeTruthy();
    expect(screen.getByText("1,0% tổng điểm KPI của kỳ")).toBeTruthy();
    expect(screen.queryByText(/\+58,75/)).toBeNull();
  });

  it("nhận định trong kỳ: loại phiếu, lỗi nhân viên, doanh nghiệp, phiếu chờ", () => {
    renderView();
    const box = screen.getByRole("region", { name: "Nhận định trong kỳ" });
    expect(within(box).getByText(/Thông quan luồng xanh mang lại nhiều điểm cộng nhất/)).toBeTruthy();
    expect(within(box).getByText(/Lỗi nhân viên làm 2 tờ khai/)).toBeTruthy();
    expect(within(box).getByText(/Công ty Ánh Dương/)).toBeTruthy();
    expect(within(box).getByText(/1 phiếu chờ duyệt, phiếu lâu nhất đã chờ 9 ngày/)).toBeTruthy();
    const companyLink = within(box).getByRole("link", { name: "Xem tờ khai" });
    expect(companyLink.getAttribute("href")).toContain("q=0101234567");
    expect(within(box).getByRole("link", { name: "Duyệt phiếu" }).getAttribute("href")).toContain("status=pending");
  });

  it("người tỉ lệ lỗi cao nhất có nút Xem nhân viên chọn đúng người", () => {
    renderView();
    const box = screen.getByRole("region", { name: "Nhận định trong kỳ" });
    expect(within(box).getByText(/Trần Bình có tỉ lệ lỗi cao nhất/)).toBeTruthy();
    fireEvent.click(within(box).getByRole("button", { name: "Xem nhân viên" }));
    expect(screen.getByRole("heading", { level: 3, name: /Trần Bình/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Trần Bình/, pressed: true })).toBeTruthy();
  });

  it("danh sách nhân viên sắp theo điểm ròng; mặc định chọn người đầu", () => {
    renderView();
    const list = screen.getByRole("group", { name: "Nhân viên" });
    const names = within(list).getAllByRole("button").map((button) => button.textContent);
    expect(names[0]).toContain("Đào Lan");
    expect(names[names.length - 1]).toContain("Trần Bình");
    expect(screen.getByRole("heading", { level: 3, name: /Đào Lan/ })).toBeTruthy();
  });

  it("chi tiết người: loại phiếu, phiếu gần nhất dd/mm/yyyy, nút Xem phiếu điểm", () => {
    const { onSelectStaff } = renderView();
    fireEvent.click(within(screen.getByRole("group", { name: "Nhân viên" })).getByRole("button", { name: /Trần Bình/ }));
    const table = screen.getByRole("table", { name: "Phiếu gần nhất của Trần Bình" });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(rows[1].textContent).toContain("03/11/2026");
    expect(rows[1].textContent).toContain("Sửa tờ khai · Do lỗi nhân viên");
    expect(rows[2].textContent).toContain("Từ chối");
    expect(screen.getByText("4,0")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Xem phiếu điểm" }));
    expect(onSelectStaff).toHaveBeenCalledWith("binh");
  });

  it("link Mở trang Điểm cộng trừ mang month khi kỳ nằm trọn trong một tháng", () => {
    renderView();
    expect(screen.getByRole("link", { name: "Mở trang Điểm cộng trừ" }).getAttribute("href")).toBe("?tab=adjustments&month=2026-11");
  });

  it("link không mang month khi kỳ trải qua hai tháng", () => {
    renderView({ reportRange: { from: "2026-10-15", to: "2026-11-30" } });
    expect(screen.getByRole("link", { name: "Mở trang Điểm cộng trừ" }).getAttribute("href")).toBe("?tab=adjustments");
  });

  it("không có onNavigate thì ẩn link mở trang chuyên dụng", () => {
    renderView({ onNavigate: null });
    expect(screen.queryByRole("link", { name: "Mở trang Điểm cộng trừ" })).toBeNull();
  });

  it("không có phiếu trong kỳ thì hiện trạng thái trống kèm link", () => {
    renderView({ items: [createAdjustment({ month: "2026-10" })] });
    expect(screen.getByText("Chưa có phiếu nào trong kỳ")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Mở trang Điểm cộng trừ" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Nhân viên" })).toBeNull();
  });

  it("không còn bảng phiếu dài và bộ lọc cũ", () => {
    renderView();
    expect(screen.queryByRole("table", { name: "Bảng điểm cộng trừ" })).toBeNull();
    expect(screen.queryByRole("searchbox")).toBeNull();
  });
});
