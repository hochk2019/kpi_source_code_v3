import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import DeclTable from "@/components/declarations/DeclTable.jsx";

// Test bảng tờ khai (design 7.3): semantic table, sort aria-sort, cột ẩn theo width qua
// CSS class, dd/mm/yyyy, C/O count hoặc "—", checkbox không mở panel, skeleton khi tải.

const makeView = (overrides = {}) => ({
  key: "309247361200_HCM",
  number: "309247361200",
  numberFull: "309247361200000001",
  branch: "HCM",
  date: "2026-12-04",
  dateLabel: "04/12/2026",
  mst: "2601016417",
  company: "CÔNG TY TNHH SJG VINA",
  typeCode: "E42",
  isExport: true,
  itemCount: 50,
  licenseCount: 1,
  coCount: 0,
  coLabel: "—",
  staff: "Đỗ Thị Lan",
  staffLabel: "Đỗ Thị Lan",
  team: "Tổ 3",
  agency: "",
  agencyLabel: "—",
  reviewed: true,
  late: false,
  duplicate: false,
  deleted: false,
  badges: ["reviewed"],
  points: 12.5,
  raw: {},
  ...overrides,
});

const baseProps = () => ({
  rows: [makeView()],
  loading: false,
  error: null,
  onReload: vi.fn(),
  total: 1,
  page: 1,
  pageSize: 50,
  sort: "date_desc",
  onSortChange: vi.fn(),
  canSelect: true,
  selection: new Set(),
  onToggleRow: vi.fn(),
  onToggleAll: vi.fn(),
  onOpenDecl: vi.fn(),
  emptyKind: null,
  monthLabelText: "12/2026",
  onJumpPrevMonth: vi.fn(),
  canOpenImport: true,
  onOpenImport: vi.fn(),
  onClearFilters: vi.fn(),
});

beforeEach(() => {
  cleanup();
});
afterEach(() => {
  cleanup();
});

describe("DeclTable — khung và ô", () => {
  it("render semantic table trong scroll container riêng, ngày dd/mm/yyyy, số tờ khai tabular có title đầy đủ", () => {
    const { container } = render(<DeclTable {...baseProps()} />);
    const table = container.querySelector("table");
    expect(table).toBeTruthy();
    expect(table.closest("[data-testid='decl-table-scroll']")).toBeTruthy();
    expect(screen.getByText("04/12/2026")).toBeTruthy();
    const numberCell = screen.getByTitle("309247361200000001");
    expect(numberCell.className).toContain("tabular-nums");
    // Công ty có title, MST dưới tên
    expect(screen.getByTitle("CÔNG TY TNHH SJG VINA")).toBeTruthy();
    expect(screen.getByText("2601016417")).toBeTruthy();
    // Đại lý rỗng hiện gạch
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("C/O hiện số dòng hoặc gạch; giấy phép hiện số", () => {
    const rows = [
      makeView({ key: "a", coCount: 11, coLabel: "11", licenseCount: 2 }),
      makeView({ key: "b", coCount: 0, coLabel: "—", licenseCount: 0 }),
    ];
    render(<DeclTable {...baseProps()} rows={rows} />);
    expect(screen.getByText("11")).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
  });

  it("nhân viên có tổ dưới tên; trạng thái là badge", () => {
    render(<DeclTable {...baseProps()} />);
    expect(screen.getByText("Đỗ Thị Lan")).toBeTruthy();
    expect(screen.getByText("Tổ 3")).toBeTruthy();
    expect(screen.getByText("Đã rà soát")).toBeTruthy();
  });

  it("điểm format một chữ số thập phân kiểu Việt Nam", () => {
    render(<DeclTable {...baseProps()} rows={[makeView({ points: 12.5 })]} />);
    expect(screen.getByText("12,5")).toBeTruthy();
  });

  it("K1: cột Luồng sau Loại hình hiện chấm màu token + chữ Xanh/Vàng/Đỏ, rỗng hiện gạch", () => {
    const rows = [
      makeView({ key: "x", customs_channel: "xanh" }),
      makeView({ key: "v", customs_channel: "vang" }),
      makeView({ key: "d", customs_channel: "do" }),
      makeView({ key: "e", customs_channel: "" }),
    ];
    const { container } = render(<DeclTable {...baseProps()} rows={rows} />);
    const headers = screen.getAllByRole("columnheader").map((th) => th.textContent.trim());
    const typeIdx = headers.indexOf("Loại hình");
    expect(typeIdx).toBeGreaterThan(-1);
    expect(headers[typeIdx + 1]).toBe("Luồng");

    const channelHeader = screen.getByRole("columnheader", { name: "Luồng" });
    expect(channelHeader.className).toContain("hidden");
    expect(channelHeader.className).toContain("md:table-cell");

    const cols = [...container.querySelectorAll("colgroup col")];
    const channelCol = cols[typeIdx + 1];
    expect(channelCol.className).toContain("w-20");
    expect(channelCol.className).toContain("hidden");
    expect(channelCol.className).toContain("md:table-column");

    const vangLabel = screen.getByText("Vàng");
    expect(vangLabel.parentElement.className).toContain("text-ds-text-primary");
    const vangDot = vangLabel.previousElementSibling;
    expect(vangDot.className).toContain("size-2");
    expect(vangDot.className).toContain("bg-ds-warning");

    expect(screen.getByText("Xanh").previousElementSibling.className).toContain("bg-ds-success");
    expect(screen.getByText("Đỏ").previousElementSibling.className).toContain("bg-ds-destructive");

    const emptyRow = container.querySelector("tr[data-decl-key='e']");
    const emptyChannelCell = emptyRow.querySelectorAll("td")[typeIdx + 1];
    expect(emptyChannelCell.textContent).toBe("—");
  });
});

describe("DeclTable — sort", () => {
  it("cột Ngày đang sort date_desc có aria-sort descending trên th", () => {
    render(<DeclTable {...baseProps()} sort="date_desc" />);
    const th = screen.getByRole("columnheader", { name: /Ngày/ });
    expect(th.getAttribute("aria-sort")).toBe("descending");
  });

  it("bấm nút sort cột đang active đảo chiều; cột khác nhận chiều mặc định", () => {
    const onSortChange = vi.fn();
    render(<DeclTable {...baseProps()} sort="date_desc" onSortChange={onSortChange} />);
    fireEvent.click(screen.getByRole("button", { name: /Ngày/ }));
    expect(onSortChange).toHaveBeenCalledWith("date_asc");
    fireEvent.click(screen.getByRole("button", { name: /Công ty/ }));
    expect(onSortChange).toHaveBeenCalledWith("company_asc");
  });

  it("cột không sort được thì không có nút sort", () => {
    render(<DeclTable {...baseProps()} />);
    expect(screen.queryByRole("button", { name: /Trạng thái/ })).toBeNull();
  });
});

describe("DeclTable — ẩn cột theo width qua CSS class (design 7.3)", () => {
  it("Đại lý hidden xl:table-cell; Mục hàng/Giấy phép/C/O hidden lg:table-cell; Công ty/Loại hình hidden md:table-cell", () => {
    render(<DeclTable {...baseProps()} />);
    const agency = screen.getByRole("columnheader", { name: /Đại lý/ });
    expect(agency.className).toContain("hidden");
    expect(agency.className).toContain("xl:table-cell");
    for (const name of [/Mục hàng/, /Giấy phép/, /C\/O/]) {
      const th = screen.getByRole("columnheader", { name });
      expect(th.className).toContain("hidden");
      expect(th.className).toContain("lg:table-cell");
    }
    for (const name of [/Công ty/, /Loại hình/]) {
      const th = screen.getByRole("columnheader", { name });
      expect(th.className).toContain("hidden");
      expect(th.className).toContain("md:table-cell");
    }
  });

  it("tên công ty dưới số tờ khai chỉ hiện narrow (md:hidden)", () => {
    const { container } = render(<DeclTable {...baseProps()} />);
    const narrow = container.querySelector("[data-testid='decl-narrow-company']");
    expect(narrow).toBeTruthy();
    expect(narrow.className).toContain("md:hidden");
  });
});

describe("DeclTable — tương tác hàng", () => {
  it("click hàng mở panel; click checkbox KHÔNG mở panel", () => {
    const onOpenDecl = vi.fn();
    render(<DeclTable {...baseProps()} onOpenDecl={onOpenDecl} />);
    fireEvent.click(screen.getByLabelText(/Chọn tờ/));
    expect(onOpenDecl).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("04/12/2026"));
    expect(onOpenDecl).toHaveBeenCalledTimes(1);
  });

  it("guest (canSelect false) không có cột checkbox nào", () => {
    render(<DeclTable {...baseProps()} canSelect={false} />);
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("người có quyền thấy checkbox đầu trang và từng hàng", () => {
    render(<DeclTable {...baseProps()} />);
    expect(screen.getAllByRole("checkbox").length).toBe(2);
  });
});

describe("DeclTable — trạng thái tải và rỗng", () => {
  it("loading không có rows: 10 hàng skeleton 40px, không câu empty", () => {
    const { container } = render(<DeclTable {...baseProps()} rows={[]} loading={true} />);
    const skeletons = container.querySelectorAll("[data-testid='decl-skeleton-row']");
    expect(skeletons.length).toBe(10);
    expect(skeletons[0].className).toContain("h-10");
    expect(screen.queryByText(/chưa có tờ khai/)).toBeNull();
    expect(screen.queryByText(/khớp bộ lọc/)).toBeNull();
  });

  it("emptyKind month: câu tháng chưa có tờ khai với nút Xem tháng trước và Nhập dữ liệu", () => {
    const onJumpPrevMonth = vi.fn();
    const onOpenImport = vi.fn();
    render(
      <DeclTable {...baseProps()} rows={[]} emptyKind="month" onJumpPrevMonth={onJumpPrevMonth} onOpenImport={onOpenImport} />,
    );
    expect(screen.getByText(/Tháng 12\/2026 chưa có tờ khai/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Xem tháng trước" }));
    expect(onJumpPrevMonth).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Nhập dữ liệu" }));
    expect(onOpenImport).toHaveBeenCalled();
  });

  it("kỳ là quý: câu theo nhãn kỳ và nút Xem quý trước", () => {
    const onJumpPrevMonth = vi.fn();
    render(
      <DeclTable
        {...baseProps()}
        rows={[]}
        emptyKind="month"
        emptyText="Quý 4/2026 chưa có tờ khai."
        jumpLabel="Xem quý trước"
        onJumpPrevMonth={onJumpPrevMonth}
      />,
    );
    expect(screen.getByText("Quý 4/2026 chưa có tờ khai.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Xem quý trước" }));
    expect(onJumpPrevMonth).toHaveBeenCalled();
  });

  it("khoảng ngày tự chọn / mọi thời gian: không có nút lùi kỳ", () => {
    render(<DeclTable {...baseProps()} rows={[]} emptyKind="month" emptyText="Mọi thời gian chưa có tờ khai." jumpLabel={null} />);
    expect(screen.getByText("Mọi thời gian chưa có tờ khai.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Xem .* trước$/ })).toBeNull();
  });

  it("emptyKind month không có quyền import: không nút Nhập dữ liệu", () => {
    render(<DeclTable {...baseProps()} rows={[]} emptyKind="month" canOpenImport={false} />);
    expect(screen.queryByRole("button", { name: "Nhập dữ liệu" })).toBeNull();
    expect(screen.getByRole("button", { name: "Xem tháng trước" })).toBeTruthy();
  });

  it("emptyKind filtered: câu không khớp bộ lọc với nút Xoá bộ lọc", () => {
    const onClearFilters = vi.fn();
    render(<DeclTable {...baseProps()} rows={[]} emptyKind="filtered" onClearFilters={onClearFilters} />);
    expect(screen.getByText(/khớp bộ lọc/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Xoá bộ lọc" }));
    expect(onClearFilters).toHaveBeenCalled();
  });

  it("lỗi tải: câu loadError và nút Tải lại", () => {
    const onReload = vi.fn();
    render(<DeclTable {...baseProps()} rows={[]} error={new Error("fetch failed")} onReload={onReload} />);
    expect(screen.getByText(/Không tải được danh sách tờ khai/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tải lại" }));
    expect(onReload).toHaveBeenCalled();
  });
});

describe("DeclTable — footer", () => {
  it("hiện khoảng dòng, size và số trang", () => {
    render(<DeclTable {...baseProps()} total={2761} page={1} pageSize={50} rows={[makeView()]} />);
    expect(screen.getByText(/trong/)).toBeTruthy();
    expect(screen.getByText(/Trang 1\//)).toBeTruthy();
  });
});
