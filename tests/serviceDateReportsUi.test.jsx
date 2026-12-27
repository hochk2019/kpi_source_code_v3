import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { ReportAdjustmentsView } from "@/components/reporting/ReportAdjustmentsView.jsx";
import { StaffDetailDialog } from "@/components/reporting/StaffDetailDialog.jsx";

const slip = {
  id: "s1", status: "approved", category: "support_dynamic", label: "Hỗ trợ thông quan",
  serviceDate: "2026-12-20", month: "2026-12", createdAt: "2026-12-22T05:30:00Z",
  customerName: "Đại lý A", customerTaxCode: "0123456789",
  companyName: "Công ty B", staffName: "An", teamName: "Tổ A", totalPoints: 7, quantity: 1,
};
afterEach(cleanup);
it("chi tiết cộng trừ hiện ngày dịch vụ và bên thuê, không lấy ngày tạo", () => {
  render(<ReportAdjustmentsView
    adjustmentsReport={{ list: [slip] }}
    reportRange={{ from: "2026-12-14", to: "2026-12-20" }}
    staffList={[]}
  />);
  expect(screen.getByText("20/12/2026")).toBeTruthy();
  expect(screen.getByText(/Đại lý A/)).toBeTruthy();
  expect(screen.queryByText("22/12/2026")).toBeNull();
});

it("phiếu điểm trong hộp chi tiết nhân viên tách bên thuê khỏi doanh nghiệp trên tờ", () => {
  const staff = {
    key: "an", name: "An", stats: { decls: 0, kpi: 7 }, adjustmentMetrics: { totalPoints: 7, entryCount: 1 },
    rows: [{ date: slip.serviceDate, isAdjustment: true, kpi: 7, adjustment: slip }],
  };
  render(<StaffDetailDialog staff={staff} />);
  fireEvent.click(screen.getByRole("tab", { name: /Phiếu điểm/ }));
  expect(screen.getByText("20/12/2026")).toBeTruthy();
  expect(screen.getByText(/Đại lý A/)).toBeTruthy();
});

it("lọc riêng theo bên thuê hoặc doanh nghiệp được phục vụ trong phạm vi kỳ", () => {
  render(<ReportAdjustmentsView
    adjustmentsReport={{ list: [
      { ...slip, beneficiaryName: "Nhà máy Giáp", beneficiaryTaxCode: "0123456780" },
      { ...slip, id: "s2", beneficiaryName: "Xưởng Ất", beneficiaryTaxCode: "0123456781" },
      { ...slip, id: "s3", serviceDate: "2026-12-23", beneficiaryName: "Nhà máy Giáp", beneficiaryTaxCode: "0123456780" },
    ] }}
    reportRange={{ from: "2026-12-14", to: "2026-12-20" }}
  />);
  fireEvent.change(screen.getByRole("searchbox", { name: "Lọc theo bên thuê" }), { target: { value: "dai ly a" } });
  const table = within(screen.getByRole("table", { name: "Phiếu dịch vụ đã lọc" }));
  expect(table.getAllByRole("row")).toHaveLength(3);
  fireEvent.change(screen.getByRole("searchbox", { name: "Lọc theo doanh nghiệp được phục vụ" }), { target: { value: "0123456780" } });
  expect(table.getAllByRole("row")).toHaveLength(2);
  expect(table.getByText("Nhà máy Giáp")).toBeTruthy();
  expect(table.queryByText("Xưởng Ất")).toBeNull();
});
