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

function renderView({
  items = FIXTURE_LIST,
  onNavigate = vi.fn(),
  reportRange = null,
  staffList = [],
  teamList = [],
  summaryKpi = 0,
  previousAdjustments = null,
  onErrByChange,
  onSelectStaff,
} = {}) {
  function Harness() {
    const [query, setQuery] = React.useState("");
    const [status, setStatus] = React.useState("all");
    const [team, setTeam] = React.useState("all");
    const [sort, setSort] = React.useState(DEFAULT_ADJUSTMENTS_SORT);
    const [errBy, setErrBy] = React.useState("staff");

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
        staffList={staffList}
        teamList={teamList}
        summaryKpi={summaryKpi}
        previousAdjustments={previousAdjustments}
        errBy={errBy}
        onErrByChange={onErrByChange || setErrBy}
        onSelectStaff={onSelectStaff}
      />
    );
  }

  return render(<Harness />);
}

const listTable = () => screen.getByRole("table", { name: "Bảng điểm cộng trừ" });

// Ô trong dải số thống kê (StatStrip là <dl>, mỗi ô một <div> chứa nhãn + giá trị).
const stripCell = (label) => {
  const cell = screen.getByText(label).closest("div");
  if (!cell) throw new Error(`Không thấy ô dải số: ${label}`);
  return within(cell);
};

// Panel theo tiêu đề (h3) — dùng để scope truy vấn khi cùng chuỗi xuất hiện ở nhiều khối.
const panel = (title) => {
  const section = screen.getByText(title).closest("section");
  if (!section) throw new Error(`Không thấy panel: ${title}`);
  return within(section);
};

afterEach(cleanup);

describe("ReportAdjustmentsView", () => {
  it("hiển thị dải số thống kê và bảng 7 cột read-only theo dd/mm/yyyy", () => {
    renderView();

    // Dải số mới (spec report-adjustments-stats): chỉ phiếu đã duyệt tính điểm (+2.50 cộng, −1.25 trừ).
    expect(stripCell("Điểm cộng").getByText("+2.50")).toBeTruthy();
    expect(stripCell("Điểm trừ").getByText("−1.25")).toBeTruthy();
    expect(stripCell("Điểm ròng")).toBeTruthy();
    expect(stripCell("Phiếu đã duyệt")).toBeTruthy();
    expect(stripCell("Tỉ lệ từ chối")).toBeTruthy();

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
    const table = listTable();

    const search = screen.getByPlaceholderText("Tìm nhân viên, lý do, công ty…");
    fireEvent.change(search, { target: { value: "dao" } });
    expect(within(table).getByText("Đào Lan")).toBeTruthy();
    expect(within(table).queryByText("Trần Bình")).toBeNull();
    expect(within(table).queryByText("Lê Hoa")).toBeNull();

    fireEvent.change(search, { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Lọc theo trạng thái"), { target: { value: "pending" } });
    expect(within(table).queryByText("Đào Lan")).toBeNull();
    expect(within(table).getByText("Lê Hoa")).toBeTruthy();
    expect(within(table).queryByText("Trần Bình")).toBeNull();

    fireEvent.change(screen.getByLabelText("Lọc theo trạng thái"), { target: { value: "all" } });
    fireEvent.change(screen.getByLabelText("Lọc theo tổ đội"), { target: { value: "Tổ 2" } });
    expect(within(table).getByText("Trần Bình")).toBeTruthy();
    expect(within(table).queryByText("Đào Lan")).toBeNull();
    expect(within(table).queryByText("Lê Hoa")).toBeNull();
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
    const table = listTable();

    expect(screen.getByText("1-50 / 55")).toBeTruthy();
    expect(within(table).getByText("Nhân viên 50")).toBeTruthy();
    expect(within(table).queryByText("Nhân viên 51")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Sau" }));
    expect(screen.getByText("51-55 / 55")).toBeTruthy();
    expect(within(table).getByText("Nhân viên 51")).toBeTruthy();
    expect(within(table).getByText("Nhân viên 55")).toBeTruthy();
    expect(screen.getByText("Trang 2 / 2")).toBeTruthy();
  });
});

describe("ReportAdjustmentsView — thống kê (spec report-adjustments-stats)", () => {
  const ranged = { from: "2026-11-01", to: "2026-11-30" };

  it("chỉ phiếu trong kỳ và đã duyệt tính vào dải số; phiếu ngoài kỳ bị loại", () => {
    const items = [
      createAdjustment({ id: "in", totalPoints: 3 }),
      createAdjustment({ id: "out", month: "2026-10", totalPoints: 9, staffName: "Người Khác" }),
    ];
    renderView({ items, reportRange: ranged, summaryKpi: 100 });

    // +3.00 xuất hiện trong dải số; +9.00 của phiếu tháng 10 không được cộng vào đâu cả.
    expect(stripCell("Điểm cộng").getByText("+3.00")).toBeTruthy();
    expect(stripCell("Điểm cộng").queryByText("+9.00")).toBeNull();
    expect(stripCell("Điểm cộng").queryByText("+12.00")).toBeNull();
    // Ma trận cũng chỉ có người trong kỳ (danh sách phiếu bên dưới vẫn liệt kê cả phiếu tháng 10).
    expect(panel("Nhân viên × nhóm phiếu").queryByText("Người Khác")).toBeNull();
  });

  it("phiếu chờ duyệt và từ chối không tính điểm nhưng vẫn đếm ở dải số", () => {
    renderView({ reportRange: ranged });
    // FIXTURE: approved +2.5/−1.25, pending +4, rejected −3 → net 1.25; 1 chờ, 1 từ chối, tỉ lệ từ chối 33,3%.
    expect(stripCell("Điểm ròng").getByText("+1.25")).toBeTruthy();
    expect(stripCell("Phiếu đã duyệt").getByText(/1 chờ duyệt · 1 từ chối/)).toBeTruthy();
    expect(stripCell("Tỉ lệ từ chối").getByText("33,3%")).toBeTruthy();
  });

  it("delta so với kỳ trước hiện khi có previousAdjustments", () => {
    renderView({
      reportRange: ranged,
      previousAdjustments: { positive: 1, negative: 0.25, net: 0.75, approvedCount: 1, pendingCount: 0, rejectedCount: 0 },
    });
    // positive 2.5 − 1 = +1.5 so với kỳ trước.
    expect(screen.getByText("+1.50 so với kỳ trước")).toBeTruthy();
  });

  it("bảng lỗi trên 100 tờ khai đổi chế độ nhân viên/tổ đội qua onErrByChange", () => {
    const staffList = [
      { key: "dao-lan", name: "Đào Lan", stats: { decls: 40, kpi: 100 }, adjustmentMetrics: { totalPoints: 2.5 } },
    ];
    const teamList = [{ key: "t1", name: "Tổ 1", stats: { decls: 100, kpi: 200 } }];
    const items = [
      createAdjustment({ id: "err", category: "correction_staff", quantity: 2, totalPoints: -1.5, staffName: "Đào Lan", teamName: "Tổ 1" }),
    ];
    renderView({ items, reportRange: ranged, staffList, teamList });

    // Mặc định theo nhân viên: 2 lỗi / 40 tờ khai = 5,0 (kiểm tra đúng dòng của Đào Lan).
    const errorPanel = panel("Lỗi trên 100 tờ khai");
    const staffRow = errorPanel.getByText("Đào Lan").closest("tr");
    expect(within(staffRow).getByText("5,0")).toBeTruthy();

    // Nút "Tổ đội" của SegmentedControl trong panel (trùng tên với nút sort cột Tổ đội của bảng danh sách).
    fireEvent.click(errorPanel.getByRole("button", { name: "Tổ đội" }));
    // Theo tổ: 2 lỗi / 100 tờ khai = 2,0.
    const teamRow = errorPanel.getByText("Tổ 1").closest("tr");
    expect(within(teamRow).getByText("2,0")).toBeTruthy();
  });

  it("click tên nhân viên trong bảng lỗi gọi onSelectStaff với key", () => {
    const onSelectStaff = vi.fn();
    const staffList = [
      { key: "dao-lan", name: "Đào Lan", stats: { decls: 40, kpi: 100 }, adjustmentMetrics: { totalPoints: 0 } },
    ];
    const items = [
      createAdjustment({ id: "err", category: "correction_staff", quantity: 1, staffName: "Đào Lan" }),
    ];
    renderView({ items, reportRange: ranged, staffList, onSelectStaff });

    const errorSection = screen.getByText("Lỗi trên 100 tờ khai").closest("section");
    fireEvent.click(within(errorSection).getByRole("button", { name: "Đào Lan" }));
    expect(onSelectStaff).toHaveBeenCalledWith("dao-lan");
  });

  it("khối doanh nghiệp lỗi khách link tới danh sách tờ khai trong kỳ", () => {
    const items = [
      createAdjustment({
        id: "cust",
        category: "cancel_customer",
        quantity: 2,
        totalPoints: 3,
        taxCode: "0101234567",
        companyName: "Công ty Ánh Dương",
      }),
    ];
    renderView({ items, reportRange: ranged });

    const link = screen.getByRole("link", { name: "Công ty Ánh Dương" });
    expect(link.getAttribute("href")).toContain("q=0101234567");
    expect(link.getAttribute("href")).toContain("from=2026-11-01");
  });

  it("khối đổi hạng hiện người bị ảnh hưởng và mũi tên đúng chiều", () => {
    const staffList = [
      { key: "a", name: "Nguyễn An", stats: { decls: 40, kpi: 120 }, adjustmentMetrics: { totalPoints: 10 } },
      { key: "b", name: "Trần Bích", stats: { decls: 40, kpi: 115 }, adjustmentMetrics: { totalPoints: 0 } },
    ];
    renderView({ items: [], reportRange: ranged, staffList });

    expect(screen.getByText("Điểm cộng trừ đổi hạng")).toBeTruthy();
    expect(screen.getByText("hạng 2 → 1")).toBeTruthy();
    expect(screen.getByText("hạng 1 → 2")).toBeTruthy();
  });
});
