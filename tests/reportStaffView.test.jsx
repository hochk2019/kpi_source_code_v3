import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ReportStaffView } from "@/components/reporting/ReportStaffView.jsx";
import { fetchReportingDetailRows } from "../packages/api-client/src/reportingClient.js";

vi.unmock("@/components/ui/dialog.tsx");

vi.mock("../packages/api-client/src/reportingClient.js", () => ({
  fetchReportingDetailRows: vi.fn(),
}));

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
  const staff = overrides.staff || [makeStaffAn(), makeStaffBinh()];
  return {
    reportLoading: false,
    reportError: "",
    staff,
    staffByKey: new Map(staff.map((item) => [item.key, item])),
    teams: [
      { key: "team x", name: "Team X" },
      { key: "team y", name: "Team Y" },
    ],
    query: "",
    team: "all",
    show: "all",
    sort: { key: "kpi", direction: "desc" },
    onQueryChange: vi.fn(),
    onTeamChange: vi.fn(),
    onShowChange: vi.fn(),
    onSortChange: vi.fn(),
    onSelectStaff: vi.fn(),
    onNavigateStaff: vi.fn(),
    rankMoves: null,
    from: "2026-11-01",
    to: "2026-11-30",
    canExport: true,
    exporting: false,
    onExportStaffDetail: vi.fn(),
    onExportStaffAll: vi.fn(),
    columnVisibility: {},
    onToggleColumnVisibility: vi.fn(),
    detailPageSize: 20,
    detailPageSizeMode: "preset",
    detailPageSizeCustomInput: "",
    onDetailPageSizeChange: vi.fn(),
    onDetailPageSizeCustomInputChange: vi.fn(),
    formatInt: (value) => String(value),
    formatDecimal: (value) => String(value),
    ...overrides,
  };
}

function StatefulReportStaffView(props) {
  const [selectedStaffKey, setSelectedStaffKey] = React.useState(props.selectedStaffKey ?? null);
  const handleSelectStaff = (nextKey) => {
    const normalized = typeof nextKey === "string" && nextKey.trim() && nextKey !== "all"
      ? nextKey.trim()
      : null;
    setSelectedStaffKey(normalized);
    props.onSelectStaff?.(nextKey);
  };
  return (
    <ReportStaffView
      {...props}
      selectedStaffKey={selectedStaffKey}
      onSelectStaff={handleSelectStaff}
    />
  );
}

function renderView(overrides = {}) {
  const props = baseProps(overrides);
  return { ...render(<StatefulReportStaffView {...props} />), props };
}

function headerTexts(table) {
  return within(table)
    .getAllByRole("columnheader")
    .map((th) => th.textContent.replace(/[↑↓\s]+/g, " ").trim());
}

function staffTableRow(name) {
  const table = screen.getByRole("table", { name: "Bảng nhân viên", hidden: true });
  return within(table).getByText(name).closest("tr");
}

function getStaffDetailDialog() {
  return screen.getByRole("dialog", { name: /Chi tiết nhân viên:/ });
}

function queryStaffDetailDialog() {
  return screen.queryByRole("dialog", { name: /Chi tiết nhân viên:/ });
}

describe("ReportStaffView", () => {
  afterEach(() => {
    cleanup();
  });

  it("toolbar có search gợi ý, dropdown Tổ đội và segmented lọc nhanh theo trạng thái", () => {
    renderView();
    expect(screen.getByPlaceholderText(/Gõ hoặc chọn tên nhân viên/)).toBeInTheDocument();
    expect(screen.getByLabelText("Lọc theo tổ đội")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tất cả" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Trên trung bình tổ" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Dưới trung bình tổ" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Chưa có tờ khai" })).toBeInTheDocument();
  });

  it("toolbar có nút xuất Excel toàn bộ nhân viên và gọi handler legacy", () => {
    const { props } = renderView();
    fireEvent.click(screen.getByRole("button", { name: "Xuất Excel" }));
    expect(props.onExportStaffAll).toHaveBeenCalledTimes(1);
  });

  it("bảng nhân viên có đủ 10 cột đúng thứ tự theo design mục 9", () => {
    renderView();
    const table = screen.getByRole("table", { name: "Bảng nhân viên" });
    expect(headerTexts(table)).toEqual([
      "Hạng",
      "Nhân viên",
      "Tổ đội",
      "Tờ khai",
      "Mục hàng",
      "Điểm KPI",
      "Cộng trừ",
      "Tổng điểm",
      "Doanh nghiệp",
      "So với trung bình tổ",
    ]);
  });

  it("cột Tờ khai hiện số tờ tăng giảm so với kỳ trước", () => {
    renderView({
      previousStaff: [
        { key: "staff-an", decls: 7 },
        { key: "staff-binh", decls: 5 },
      ],
    });
    const rowAn = staffTableRow("Nguyễn Văn An");
    expect(within(rowAn).getByText("10")).toBeInTheDocument();
    expect(within(rowAn).getByLabelText("Tăng 3 tờ")).toBeInTheDocument();
    const rowBinh = staffTableRow("Trần Thị Bình");
    expect(within(rowBinh).getByLabelText("Không đổi số tờ")).toBeInTheDocument();
  });

  it("không có kỳ trước thì cột Tờ khai không hiện mũi tên số tờ", () => {
    renderView();
    expect(screen.queryByLabelText(/^(Tăng|Giảm) .+ tờ$|^Không đổi số tờ$/)).toBeNull();
  });

  it("nhóm chưa gán không hiện mũi tên số tờ", () => {
    renderView({
      staff: [
        makeStaffAn(),
        {
          key: "__unassigned_staff__",
          name: "Chưa gán",
          teamLabel: "Chưa gán tổ đội",
          stats: { decls: 4, items: 4, kpi: 0 },
          rows: [],
          companies: [],
        },
      ],
      previousStaff: [{ key: "staff-an", decls: 7 }],
    });
    const row = staffTableRow("Chưa gán");
    expect(within(row).queryByLabelText(/^(Tăng|Giảm) .+ tờ$|^Không đổi số tờ$/)).toBeNull();
    expect(within(staffTableRow("Nguyễn Văn An")).getByLabelText("Tăng 3 tờ")).toBeInTheDocument();
  });

  it("cột Hạng hiển thị số hạng theo thứ tự server và chuyển động từ rankMoves", () => {
    renderView({ rankMoves: new Map([["staff-an", 2], ["staff-binh", -1]]) });
    const rowAn = staffTableRow("Nguyễn Văn An");
    expect(within(rowAn).getByText("1")).toBeInTheDocument();
    expect(within(rowAn).getByLabelText("Lên 2 hạng")).toBeInTheDocument();
    const rowBinh = staffTableRow("Trần Thị Bình");
    expect(within(rowBinh).getByText("2")).toBeInTheDocument();
    expect(within(rowBinh).getByLabelText("Xuống 1 hạng")).toBeInTheDocument();
  });

  it("cột So với trung bình tổ hiển thị phần trăm chênh khi tổ có từ 2 người xếp hạng", () => {
    const staff = [
      makeStaffAn(),
      makeStaffBinh({ teamLabel: "Team X", teamNames: ["Team X"] }),
    ];
    renderView({ staff });
    // KPI thuan cua An = 100 - 20 cong tru = 80; trung binh to X = (80 + 50) / 2 = 65.
    expect(within(staffTableRow("Nguyễn Văn An")).getByText("+23,1%")).toBeInTheDocument();
    expect(within(staffTableRow("Trần Thị Bình")).getByText("−23,1%")).toBeInTheDocument();
  });

  it("tổ một người thì cột So với trung bình tổ hiển thị gạch ngang", () => {
    renderView();
    expect(within(staffTableRow("Nguyễn Văn An")).getByText("—")).toBeInTheDocument();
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
    fireEvent.change(screen.getByPlaceholderText(/Gõ hoặc chọn tên nhân viên/), { target: { value: "0101" } });
    expect(props.onQueryChange).toHaveBeenCalledWith("0101");
  });

  it("đổi dropdown tổ đội gọi onTeamChange", () => {
    const { props } = renderView();
    fireEvent.change(screen.getByLabelText("Lọc theo tổ đội"), { target: { value: "team y" } });
    expect(props.onTeamChange).toHaveBeenCalledWith("team y");
  });

  it("bấm segmented Trên trung bình tổ gọi onShowChange", () => {
    const { props } = renderView();
    fireEvent.click(screen.getByRole("button", { name: "Trên trung bình tổ" }));
    expect(props.onShowChange).toHaveBeenCalledWith("above");
  });

  it("show=idle chỉ giữ nhân viên chưa có tờ khai", () => {
    const staff = [
      makeStaffAn(),
      makeStaffBinh({ key: "staff-zero", name: "Lê Văn Chưa", stats: { decls: 0, items: 0, kpi: 0, import: 0, export: 0 }, rows: [] }),
    ];
    renderView({ staff, show: "idle" });
    expect(screen.queryByText("Nguyễn Văn An")).not.toBeInTheDocument();
    expect(screen.getByText("Lê Văn Chưa")).toBeInTheDocument();
  });

  it("show=above/below lọc theo mức so với trung bình tổ", () => {
    const staff = [
      makeStaffAn(),
      makeStaffBinh({ teamLabel: "Team X", teamNames: ["Team X"] }),
    ];
    renderView({ staff, show: "above" });
    expect(screen.getByText("Nguyễn Văn An")).toBeInTheDocument();
    expect(screen.queryByText("Trần Thị Bình")).not.toBeInTheDocument();
    cleanup();
    renderView({ staff, show: "below" });
    expect(screen.queryByText("Nguyễn Văn An")).not.toBeInTheDocument();
    expect(screen.getByText("Trần Thị Bình")).toBeInTheDocument();
  });

  it("gợi ý search hiện nhân viên khớp; chọn gợi ý mở dialog và xoá ô search", () => {
    const { props } = renderView({ query: "Bình" });
    const input = screen.getByPlaceholderText(/Gõ hoặc chọn tên nhân viên/);
    fireEvent.focus(input);
    const option = screen.getByRole("option", { name: /Trần Thị Bình/ });
    fireEvent.mouseDown(option);
    expect(props.onSelectStaff).toHaveBeenCalledWith("staff-binh");
    expect(props.onQueryChange).toHaveBeenCalledWith("");
    expect(getStaffDetailDialog()).toBeInTheDocument();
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

  it("click dòng nhân viên mở modal chi tiết đúng người, giữ bảng chính trong DOM và đánh dấu aria-current", () => {
    const { props } = renderView();
    fireEvent.click(staffTableRow("Nguyễn Văn An"));

    expect(props.onSelectStaff).toHaveBeenCalledWith("staff-an");
    const dialog = screen.getByRole("dialog", { name: /Chi tiết nhân viên: Nguyễn Văn An/ });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveClass("max-w-5xl");
    expect(dialog.className).toContain("max-sm:max-w-[calc(100%-2rem)]");
    expect(dialog).toHaveClass("sm:max-w-5xl");
    expect(within(dialog).getByRole("heading", { name: "Nguyễn Văn An" })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Bảng nhân viên", hidden: true })).toBeInTheDocument();
    expect(staffTableRow("Nguyễn Văn An")).toHaveAttribute("aria-current", "true");
  });

  it("click lại dòng đang chọn đóng modal", async () => {
    const { props } = renderView();
    fireEvent.click(staffTableRow("Nguyễn Văn An"));
    expect(getStaffDetailDialog()).toBeInTheDocument();

    fireEvent.click(staffTableRow("Nguyễn Văn An"));
    await waitFor(() => expect(queryStaffDetailDialog()).not.toBeInTheDocument());
    expect(props.onSelectStaff).toHaveBeenLastCalledWith("all");
  });

  it("ESC đóng modal", async () => {
    const { props } = renderView();
    fireEvent.click(staffTableRow("Nguyễn Văn An"));
    const dialog = getStaffDetailDialog();

    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(queryStaffDetailDialog()).not.toBeInTheDocument());
    expect(props.onSelectStaff).toHaveBeenLastCalledWith("all");
  });

  it("click backdrop đóng modal", async () => {
    const { props } = renderView();
    fireEvent.click(staffTableRow("Nguyễn Văn An"));
    expect(getStaffDetailDialog()).toBeInTheDocument();

    const overlay = document.querySelector('[data-slot="dialog-overlay"]');
    expect(overlay).not.toBeNull();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    fireEvent.pointerDown(overlay);
    await waitFor(() => expect(queryStaffDetailDialog()).not.toBeInTheDocument());
    expect(props.onSelectStaff).toHaveBeenLastCalledWith("all");
  });

  it("đóng modal trả focus về dòng nhân viên đã mở", async () => {
    renderView();
    const row = staffTableRow("Nguyễn Văn An");
    row.focus();
    fireEvent.click(row);
    const dialog = getStaffDetailDialog();

    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(queryStaffDetailDialog()).not.toBeInTheDocument());
    await waitFor(() => expect(row).toHaveFocus());
  });

  it("Enter và Space trên dòng nhân viên cũng mở/đóng modal", async () => {
    const { props } = renderView();
    fireEvent.keyDown(staffTableRow("Nguyễn Văn An"), { key: "Enter" });
    expect(getStaffDetailDialog()).toBeInTheDocument();
    expect(props.onSelectStaff).toHaveBeenLastCalledWith("staff-an");

    fireEvent.keyDown(staffTableRow("Nguyễn Văn An"), { key: " " });
    await waitFor(() => expect(queryStaffDetailDialog()).not.toBeInTheDocument());
    expect(props.onSelectStaff).toHaveBeenLastCalledWith("all");
  });

  it("filter làm nhân viên đang chọn bị loại khỏi kết quả thì modal đóng", async () => {
    const { props, rerender } = renderView();
    fireEvent.click(staffTableRow("Nguyễn Văn An"));
    expect(getStaffDetailDialog()).toBeInTheDocument();

    rerender(<StatefulReportStaffView {...props} query="Trần Thị Bình" />);
    await waitFor(() => expect(queryStaffDetailDialog()).not.toBeInTheDocument());
    expect(props.onSelectStaff).toHaveBeenLastCalledWith("all");
  });

  it("đổi search/sort nhưng nhân viên vẫn còn trong kết quả thì modal không đóng", () => {
    const { props, rerender } = renderView();
    fireEvent.click(staffTableRow("Nguyễn Văn An"));
    expect(getStaffDetailDialog()).toBeInTheDocument();

    rerender(
      <StatefulReportStaffView
        {...props}
        query="0107654321"
        sort={{ key: "name", direction: "asc" }}
      />,
    );
    expect(getStaffDetailDialog()).toBeInTheDocument();
    expect(props.onSelectStaff).not.toHaveBeenCalledWith("all");
    expect(staffTableRow("Nguyễn Văn An")).toHaveAttribute("aria-current", "true");
  });

  it("modal giữ checkbox Cột báo cáo, nút xuất và bảng công ty", () => {
    const staffWithCompanies = [
      makeStaffAn({
        companies: [
          {
            cong_ty: "Công ty An Phát",
            mst: "0101234567",
            loai_hinh: "E31",
            modes: "Xuất",
            decls: 2,
            kpi: 60,
            items: 6,
            licenses: 0,
            co: 0,
            coLines: 0,
            licenseSummary: "",
          },
        ],
      }),
      makeStaffBinh(),
    ];
    renderView({ staff: staffWithCompanies });
    fireEvent.click(staffTableRow("Nguyễn Văn An"));
    const dialog = getStaffDetailDialog();

    expect(within(dialog).getByRole("button", { name: /Cột hiển thị/ })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Xuất Excel" })).toBeInTheDocument();
    expect(within(dialog).getByRole("tab", { name: /Doanh nghiệp \(1\)/ })).toBeInTheDocument();
    expect(within(dialog).getByText("Công ty An Phát")).toBeInTheDocument();
  });

  it("dialog wire export va phan trang chi tiet tu view", () => {
    const { props } = renderView();
    fireEvent.click(staffTableRow("Nguyễn Văn An"));
    const dialog = getStaffDetailDialog();

    fireEvent.click(within(dialog).getByRole("button", { name: "Xuất Excel" }));
    expect(props.onExportStaffDetail).toHaveBeenCalledWith(props.staffByKey.get("staff-an"));

    fireEvent.click(within(dialog).getByRole("tab", { name: /Tờ khai \(\d+\)/ }));
    const detailPageSizeSelect = within(dialog).getByLabelText("Số tờ khai chi tiết mỗi trang", { selector: "select" });
    expect(detailPageSizeSelect).toHaveValue("20");
    fireEvent.change(detailPageSizeSelect, { target: { value: "50" } });
    expect(props.onDetailPageSizeChange).toHaveBeenCalled();
  });

  it("dieu huong Nguoi truoc/sau trong dialog goi onNavigateStaff voi key ke tiep, quay vong o dau danh sach", () => {
    const { props } = renderView();
    fireEvent.click(staffTableRow("Nguyễn Văn An"));
    const dialog = getStaffDetailDialog();

    // Sort mac dinh kpi desc: An dau danh sach — Nguoi sau la Binh, Nguoi truoc quay vong cung la Binh.
    fireEvent.click(within(dialog).getByRole("button", { name: /Người sau/ }));
    expect(props.onNavigateStaff).toHaveBeenCalledWith("staff-binh");
    fireEvent.click(within(dialog).getByRole("button", { name: /Người trước/ }));
    expect(props.onNavigateStaff).toHaveBeenCalledWith("staff-binh");
  });

  it("selectedStaffKey truyền sẵn tự mở modal cho click-through nếu người đó có trong kết quả", () => {
    renderView({ selectedStaffKey: "staff-an", query: "Nguyễn Văn An" });
    const dialog = getStaffDetailDialog();
    expect(within(dialog).getByRole("heading", { name: "Nguyễn Văn An" })).toBeInTheDocument();
    expect(staffTableRow("Nguyễn Văn An")).toHaveAttribute("aria-current", "true");
  });

  it("link có staff= mở khi báo cáo chưa tải xong: không gỡ người đã chọn, dữ liệu về thì dialog bật (cng-z8u4)", () => {
    const onSelectStaff = vi.fn();
    const props = baseProps({ staff: [], staffByKey: new Map(), selectedStaffKey: "staff-an", onSelectStaff });
    const { rerender } = render(<StatefulReportStaffView {...props} />);
    expect(onSelectStaff).not.toHaveBeenCalled();
    expect(queryStaffDetailDialog()).not.toBeInTheDocument();

    rerender(<StatefulReportStaffView {...baseProps({ selectedStaffKey: "staff-an", onSelectStaff })} />);
    const dialog = getStaffDetailDialog();
    expect(within(dialog).getByRole("heading", { name: "Nguyễn Văn An" })).toBeInTheDocument();
    expect(onSelectStaff).not.toHaveBeenCalled();
  });

  it("modal lấy object chi tiết từ staffByKey theo đúng key thay vì object row trong list", () => {
    const listStaff = makeStaffAn();
    const lookupStaff = { ...makeStaffAn(), name: "Nguyễn Văn An từ lookup" };
    renderView({
      staff: [listStaff],
      staffByKey: new Map([["staff-an", lookupStaff]]),
    });

    fireEvent.click(staffTableRow("Nguyễn Văn An"));
    const dialog = getStaffDetailDialog();
    expect(within(dialog).getByRole("heading", { name: "Nguyễn Văn An từ lookup" })).toBeInTheDocument();
  });

  it("empty state khi chưa có dữ liệu vẫn giữ toolbar và chỉ thay vùng bảng", () => {
    renderView({ staff: [] });
    expect(screen.getByPlaceholderText(/Gõ hoặc chọn tên nhân viên/)).toBeInTheDocument();
    expect(screen.getByText(/Chưa có dữ liệu nhân viên/)).toBeInTheDocument();
    expect(screen.queryByRole("table", { name: "Bảng nhân viên" })).not.toBeInTheDocument();
  });

  it("empty state khi filter không khớp vẫn giữ toolbar", () => {
    renderView({ query: "khong-ton-tai" });
    expect(screen.getByPlaceholderText(/Gõ hoặc chọn tên nhân viên/)).toBeInTheDocument();
    expect(screen.getByText(/Không có nhân viên nào khớp/)).toBeInTheDocument();
  });

  it("loading và error states", () => {
    renderView({ reportLoading: true });
    expect(screen.getByText(/Đang tải dữ liệu báo cáo/)).toBeInTheDocument();
    cleanup();
    renderView({ reportError: "Lỗi tải báo cáo" });
    expect(screen.getByText("Lỗi tải báo cáo")).toBeInTheDocument();
  });

  it("view read-only: chỉ có xuất báo cáo, không có hành động chỉnh sửa", () => {
    renderView();
    expect(screen.getByRole("button", { name: "Xuất Excel" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Chỉnh sửa/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Duyệt/ })).not.toBeInTheDocument();
  });
});

describe("ReportStaffView — hồi quy 2026-12-09 (Lan báo trên dữ liệu thật)", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("ô lọc tổ đội chỉ có một mục Chưa gán tổ đội khi read model có cả bucket lẫn nhân viên chưa gán", () => {
    const unassigned = makeStaffAn({
      key: "staff-c",
      name: "Nguyễn Văn C",
      teamLabel: "Chưa gán tổ đội",
      teamNames: [],
    });
    renderView({
      staff: [makeStaffBinh(), unassigned],
      teams: [
        { key: "team y", name: "Team Y" },
        { key: "__unassigned_team__", name: "Chưa gán tổ đội" },
      ],
    });
    const select = screen.getByLabelText("Lọc theo tổ đội", { selector: "select" });
    const labels = within(select).getAllByRole("option").map((option) => option.textContent);
    expect(labels.filter((label) => label === "Chưa gán tổ đội")).toHaveLength(1);
  });

  it("dialog tải lười dòng tờ khai khi staff chưa nạp rows (rowsLoaded=false sau E1)", async () => {
    fetchReportingDetailRows.mockResolvedValue([
      declaration("TK9", "0101234567", "Công ty An Phát", "Nguyễn Văn An", "Team X", 15, 1),
      declaration("TK10", "0101234567", "Công ty An Phát", "Nguyễn Văn An", "Team X", 15, 1),
    ]);
    const lazyStaff = { ...makeStaffAn(), rows: [], rowsLoaded: false };
    renderView({ staff: [lazyStaff] });

    fireEvent.click(staffTableRow("Nguyễn Văn An"));
    const dialog = getStaffDetailDialog();

    expect(fetchReportingDetailRows).toHaveBeenCalledWith(
      expect.objectContaining({ scope: "staff", key: "staff-an" }),
    );
    await waitFor(() => expect(within(dialog).getByRole("tab", { name: /Tờ khai \(2\)/ })).toBeInTheDocument());

    fireEvent.click(within(dialog).getByRole("tab", { name: /Tờ khai \(2\)/ }));
    expect(within(dialog).getByText("TK9")).toBeInTheDocument();
    expect(within(dialog).getByText("TK10")).toBeInTheDocument();
  });

  it("staff đã có sẵn rows trong payload thì không gọi API tải lười", () => {
    renderView();
    fireEvent.click(staffTableRow("Nguyễn Văn An"));
    expect(getStaffDetailDialog()).toBeInTheDocument();
    expect(fetchReportingDetailRows).not.toHaveBeenCalled();
  });

  // cng-kf1r: dòng chi tiết phải chấm theo ĐÚNG quy tắc người dùng đang chọn,
  // không phải rule ACTIVE mặc định của server.
  it("truyền ruleId đang chọn vào lời gọi tải lười dòng tờ khai", async () => {
    fetchReportingDetailRows.mockResolvedValue([]);
    const lazyStaff = { ...makeStaffAn(), rows: [], rowsLoaded: false };
    renderView({ staff: [lazyStaff], ruleId: "rule-old-2025" });

    fireEvent.click(staffTableRow("Nguyễn Văn An"));
    await waitFor(() => expect(fetchReportingDetailRows).toHaveBeenCalled());
    expect(fetchReportingDetailRows).toHaveBeenCalledWith(
      expect.objectContaining({ ruleId: "rule-old-2025" }),
    );
  });
});

describe("ReportStaffView với countOnly (spec team-roster-manager-dates 4.2)", () => {
  afterEach(() => {
    cleanup();
  });

  it("bảng giữ dòng nhân viên countOnly nhưng ô điểm hiển thị gạch ngang có title", () => {
    const manager = makeStaffAn({ key: "staff-son", name: "Sơn", countOnly: true });
    renderView({ staff: [manager, makeStaffBinh()] });
    const row = screen.getAllByText("Sơn")[0].closest("tr");
    const dashes = Array.from(row.querySelectorAll("td")).filter((td) => td.textContent === "—");
    expect(dashes.length).toBeGreaterThanOrEqual(3);
    expect(dashes.some((td) => td.getAttribute("title") === "Quản lý: chỉ đếm số tờ")).toBe(true);
  });

  it("dòng countOnly vẫn hiển thị số tờ khai", () => {
    const manager = makeStaffAn({ key: "staff-son", name: "Sơn", countOnly: true });
    renderView({ staff: [manager] });
    const row = screen.getAllByText("Sơn")[0].closest("tr");
    expect(row.textContent).toContain("10");
  });

  it("dòng nhân viên thường vẫn hiển thị số điểm bình thường", () => {
    renderView({ staff: [makeStaffBinh()] });
    const row = screen.getAllByText("Trần Thị Bình")[0].closest("tr");
    expect(within(row).getByText("9")).toBeInTheDocument();
    expect(within(row).getByText("5")).toBeInTheDocument();
  });
});

describe("ReportStaffView — trạng thái tải/lỗi rows lazy trong dialog (cng-zba1)", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    fetchReportingDetailRows.mockReset();
  });

  it("đang tải rows lazy: tab Tờ khai hiện 'Đang tải…' thay vì bảng trống", async () => {
    fetchReportingDetailRows.mockReturnValue(new Promise(() => {}));
    const lazyStaff = { ...makeStaffAn(), key: "staff-lazy-load", rows: [], rowsLoaded: false };
    renderView({ staff: [lazyStaff] });

    fireEvent.click(staffTableRow("Nguyễn Văn An"));
    const dialog = getStaffDetailDialog();
    fireEvent.click(within(dialog).getByRole("tab", { name: /Tờ khai/ }));

    expect(await within(dialog).findByText("Đang tải…")).toBeInTheDocument();
  });

  it("lỗi tải rows lazy: tab Tờ khai hiện thông báo và nút Thử lại gọi lại API", async () => {
    fetchReportingDetailRows.mockRejectedValue(new Error("network"));
    const lazyStaff = { ...makeStaffAn(), key: "staff-lazy-error", rows: [], rowsLoaded: false };
    renderView({ staff: [lazyStaff] });

    fireEvent.click(staffTableRow("Nguyễn Văn An"));
    const dialog = getStaffDetailDialog();
    fireEvent.click(within(dialog).getByRole("tab", { name: /Tờ khai/ }));

    expect(await within(dialog).findByText(/Không tải được tờ khai/)).toBeInTheDocument();

    fetchReportingDetailRows.mockReset();
    fetchReportingDetailRows.mockReturnValue(new Promise(() => {}));
    fireEvent.click(within(dialog).getByRole("button", { name: "Thử lại" }));
    expect(fetchReportingDetailRows).toHaveBeenCalledWith(
      expect.objectContaining({ scope: "staff", key: "staff-lazy-error" }),
    );
  });

  it("rows đã tải sẵn trong view model: vẫn hiện bảng như trước, không có trạng thái tải", async () => {
    fetchReportingDetailRows.mockReturnValue(new Promise(() => {}));
    renderView({ staff: [makeStaffAn({ key: "staff-eager" })] });

    fireEvent.click(staffTableRow("Nguyễn Văn An"));
    const dialog = getStaffDetailDialog();
    fireEvent.click(within(dialog).getByRole("tab", { name: /Tờ khai/ }));

    expect(within(dialog).queryByText("Đang tải…")).not.toBeInTheDocument();
    expect(within(dialog).getByText("TK1")).toBeInTheDocument();
  });
});
