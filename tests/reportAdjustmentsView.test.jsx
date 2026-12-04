import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DEFAULT_ADJUSTMENTS_SORT,
} from "@/components/reporting/adjustmentsViewModel.js";
import { ReportAdjustmentsView } from "@/components/reporting/ReportAdjustmentsView.jsx";

function formatInt(value) {
  return String(Number(value || 0));
}

function formatDecimal(value) {
  return Number(value || 0).toFixed(2);
}

function createAdjustment(overrides = {}) {
  return {
    id: "adj-positive",
    category: "support_misc",
    categoryLabel: "Hỗ trợ khách hàng",
    month: "2026-11",
    status: "approved",
    staffName: "Đào Lan",
    teamName: "Tổ 1",
    totalPoints: 2.5,
    quantity: 1,
    companyName: "Công ty Ánh Dương",
    taxCode: "0101234567",
    note: "Hỗ trợ thông quan đêm",
    createdAt: "2026-11-05T10:30:00.000Z",
    updatedAt: "2026-11-05T11:00:00.000Z",
    approvedBy: "tp.minh",
    ...overrides,
  };
}

const FIXTURE_LIST = [
  createAdjustment(),
  createAdjustment({
    id: "adj-negative",
    staffName: "Trần Bình",
    teamName: "Tổ 2",
    totalPoints: -1.25,
    note: "",
    createdAt: "2026-11-03T10:30:00.000Z",
    approvedBy: "tp.hoa",
    companyName: "Công ty Bình Minh",
  }),
  createAdjustment({
    id: "adj-pending",
    staffName: "Lê Hoa",
    teamName: "Tổ 1",
    totalPoints: 4,
    note: "Chờ xác nhận phí",
    createdAt: "2026-11-02T10:30:00.000Z",
    approvedBy: "",
    status: "pending",
  }),
  createAdjustment({
    id: "adj-rejected",
    staffName: "Phạm An",
    teamName: "Tổ 3",
    totalPoints: -3,
    note: "Sai chứng từ",
    createdAt: "2026-11-01T10:30:00.000Z",
    approvedBy: "",
    rejectedBy: "tp.hoa",
    status: "rejected",
  }),
];

function renderView({ items = FIXTURE_LIST, onNavigate = vi.fn(), reportRange = null } = {}) {
  function Harness() {
    const [query, setQuery] = React.useState("");
    const [status, setStatus] = React.useState("all");
    const [team, setTeam] = React.useState("all");
    const [sort, setSort] = React.useState(DEFAULT_ADJUSTMENTS_SORT);

    return (
      <ReportAdjustmentsView
        adjustmentsReport={{ list: items }}
        query={query}
        status={status}
        team={team}
        sort={sort}
        onQueryChange={setQuery}
        onStatusChange={setStatus}
        onTeamChange={setTeam}
        onSortChange={setSort}
        onNavigate={onNavigate}
        reportRange={reportRange}
        formatInt={formatInt}
        formatDecimal={formatDecimal}
      />
    );
  }

  return render(<Harness />);
}

afterEach(cleanup);

describe("ReportAdjustmentsView", () => {
  it("hiển thị strip 4 chỉ số và bảng 7 cột read-only theo dd/mm/yyyy", () => {
    renderView();

    expect(screen.getByTestId("adjustments-strip-total-positive")).toHaveTextContent("+2.50");
    expect(screen.getByTestId("adjustments-strip-total-negative")).toHaveTextContent("−1.25");
    expect(screen.getByTestId("adjustments-strip-approved-count")).toHaveTextContent("2");
    expect(screen.getByTestId("adjustments-strip-pending-count")).toHaveTextContent("1");

    const table = screen.getByRole("table", { name: "Bảng điểm cộng trừ" });
    for (const label of ["Ngày", "Nhân viên", "Tổ đội", "Lý do", "Điểm", "Trạng thái", "Người duyệt"]) {
      expect(within(table).getByRole("columnheader", { name: new RegExp(label) })).toBeTruthy();
    }

    expect(within(table).getByText("05/11/2026")).toBeTruthy();
    expect(within(table).getByText("Đào Lan")).toBeTruthy();
    expect(within(table).getByText("Hỗ trợ thông quan đêm")).toBeTruthy();
    expect(within(table).getByText("+2.50")).toBeTruthy();
    expect(within(table).getByText("−1.25")).toBeTruthy();
    expect(within(table).getByText("tp.minh")).toBeTruthy();
    expect(within(table).queryByRole("button", { name: /^Duyệt$/ })).toBeNull();
    expect(within(table).queryByRole("button", { name: /^Xoá$/ })).toBeNull();
  });

  it("search không dấu và select trạng thái/tổ đội lọc rows trong bảng", () => {
    renderView();

    const search = screen.getByPlaceholderText("Tìm nhân viên, lý do, công ty…");
    fireEvent.change(search, { target: { value: "dao" } });
    expect(screen.getByText("Đào Lan")).toBeTruthy();
    expect(screen.queryByText("Trần Bình")).toBeNull();
    expect(screen.queryByText("Lê Hoa")).toBeNull();

    fireEvent.change(search, { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Lọc theo trạng thái"), { target: { value: "pending" } });
    expect(screen.queryByText("Đào Lan")).toBeNull();
    expect(screen.getByText("Lê Hoa")).toBeTruthy();
    expect(screen.queryByText("Trần Bình")).toBeNull();

    fireEvent.change(screen.getByLabelText("Lọc theo trạng thái"), { target: { value: "all" } });
    fireEvent.change(screen.getByLabelText("Lọc theo tổ đội"), { target: { value: "Tổ 2" } });
    expect(screen.getByText("Trần Bình")).toBeTruthy();
    expect(screen.queryByText("Đào Lan")).toBeNull();
    expect(screen.queryByText("Lê Hoa")).toBeNull();
  });

  it("click header sort đổi chiều, aria-sort đúng và cột số first-click desc", () => {
    renderView();
    const table = screen.getByRole("table", { name: "Bảng điểm cộng trừ" });

    const dateHeader = within(table).getByRole("columnheader", { name: /Ngày/ });
    expect(dateHeader).toHaveAttribute("aria-sort", "descending");
    fireEvent.click(within(dateHeader).getByRole("button", { name: /Ngày/ }));
    expect(dateHeader).toHaveAttribute("aria-sort", "ascending");

    let bodyRows = within(table).getAllByRole("row").slice(1);
    expect(within(bodyRows[0]).getByText("01/11/2026")).toBeTruthy();
    expect(within(bodyRows[0]).getByText("Phạm An")).toBeTruthy();

    const pointsHeader = within(table).getByRole("columnheader", { name: /Điểm/ });
    expect(pointsHeader).toHaveAttribute("aria-sort", "none");
    fireEvent.click(within(pointsHeader).getByRole("button", { name: /Điểm/ }));
    expect(pointsHeader).toHaveAttribute("aria-sort", "descending");
    expect(dateHeader).toHaveAttribute("aria-sort", "none");

    bodyRows = within(table).getAllByRole("row").slice(1);
    expect(within(bodyRows[0]).getByText("Lê Hoa")).toBeTruthy();
    expect(within(bodyRows[0]).getByText("+4.00")).toBeTruthy();

    fireEvent.click(within(pointsHeader).getByRole("button", { name: /Điểm/ }));
    expect(pointsHeader).toHaveAttribute("aria-sort", "ascending");
    bodyRows = within(table).getAllByRole("row").slice(1);
    expect(within(bodyRows[0]).getByText("Phạm An")).toBeTruthy();
    expect(within(bodyRows[0]).getByText("−3.00")).toBeTruthy();
  });

  it("link Mở trang Điểm cộng trừ mang month khi kỳ báo cáo nằm trọn trong một tháng (design 5.10)", () => {
    renderView({ reportRange: { from: "2026-11-01", to: "2026-11-30" } });

    expect(screen.getByRole("link", { name: /Mở trang Điểm cộng trừ/ }))
      .toHaveAttribute("href", "?tab=adjustments&month=2026-11");
  });

  it("link mang month khi kỳ tuỳ chỉnh nằm trong một tháng (không cần tròn tháng)", () => {
    renderView({ reportRange: { from: "2026-11-05", to: "2026-11-20" } });

    expect(screen.getByRole("link", { name: /Mở trang Điểm cộng trừ/ }))
      .toHaveAttribute("href", "?tab=adjustments&month=2026-11");
  });

  it("link không mang month khi kỳ báo cáo trải qua hai tháng", () => {
    renderView({ reportRange: { from: "2026-11-15", to: "2026-12-15" } });

    expect(screen.getByRole("link", { name: /Mở trang Điểm cộng trừ/ }))
      .toHaveAttribute("href", "?tab=adjustments");
  });

  it("link không mang month khi thiếu kỳ báo cáo", () => {
    renderView();

    expect(screen.getByRole("link", { name: /Mở trang Điểm cộng trừ/ }))
      .toHaveAttribute("href", "?tab=adjustments");
  });

  it("link không mang month khi ngày kỳ báo cáo không đúng dạng ISO", () => {
    renderView({ reportRange: { from: "05/11/2026", to: "20/11/2026" } });

    expect(screen.getByRole("link", { name: /Mở trang Điểm cộng trừ/ }))
      .toHaveAttribute("href", "?tab=adjustments");
  });

  it("không có onNavigate thì ẩn link mở trang chuyên dụng", () => {
    renderView({ onNavigate: null });

    expect(screen.queryByRole("link", { name: /Mở trang Điểm cộng trừ/ })).toBeNull();
  });

  it("empty state vẫn giữ toolbar và hiện dòng không có điểm cộng trừ", () => {
    renderView({ items: [] });

    expect(screen.getByPlaceholderText("Tìm nhân viên, lý do, công ty…")).toBeTruthy();
    expect(screen.getByLabelText("Lọc theo trạng thái")).toBeTruthy();
    expect(screen.getByLabelText("Lọc theo tổ đội")).toBeTruthy();
    const table = screen.getByRole("table", { name: "Bảng điểm cộng trừ" });
    expect(within(table).getByText("Không có điểm cộng trừ nào")).toBeTruthy();
  });

  it("giữ nền theo token và bề rộng tối thiểu để bảng scroll ngang trên mobile", () => {
    renderView({ items: [] });

    const strip = screen.getByTestId("adjustments-strip-total-positive").parentElement;
    expect(strip).toHaveClass("divide-y");
    expect(strip).toHaveClass("sm:divide-y-0");
    expect(strip).toHaveClass("sm:divide-x");

    const table = screen.getByRole("table", { name: "Bảng điểm cộng trừ" });
    expect(table).toHaveClass("min-w-[720px]");
    expect(table.parentElement).toHaveClass("overflow-x-auto");
    expect(table.parentElement).toHaveClass("bg-[color:var(--ds-surface-card)]");

    const emptyCell = within(table).getByText("Không có điểm cộng trừ nào");
    expect(emptyCell).toHaveClass("text-left");
    expect(emptyCell).toHaveClass("sm:text-center");
  });

  it("phân trang 50 dòng khi có hơn 50 phiếu", () => {
    const items = Array.from({ length: 55 }, (_, index) => createAdjustment({
      id: `adj-page-${index + 1}`,
      staffName: `Nhân viên ${String(index + 1).padStart(2, "0")}`,
      createdAt: "2026-11-05T10:30:00.000Z",
    }));
    renderView({ items });

    expect(screen.getByText("1-50 / 55")).toBeTruthy();
    expect(screen.getByText("Nhân viên 50")).toBeTruthy();
    expect(screen.queryByText("Nhân viên 51")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Sau" }));
    expect(screen.getByText("51-55 / 55")).toBeTruthy();
    expect(screen.getByText("Nhân viên 51")).toBeTruthy();
    expect(screen.getByText("Nhân viên 55")).toBeTruthy();
    expect(screen.getByText("Trang 2 / 2")).toBeTruthy();
  });
});
