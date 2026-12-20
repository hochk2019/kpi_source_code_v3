import { readFileSync } from "node:fs";
import React from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { StaffDetailDialog } from "@/components/reporting/StaffDetailDialog.jsx";

vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal();
  const Mock = ({ children }) => <div>{children}</div>;
  return {
    ...actual,
    ResponsiveContainer: Mock,
    ComposedChart: Mock,
    Bar: () => null,
    Line: () => null,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
  };
});

// spec staff-hq-tab design mục 4 (ý tưởng C).
function declRow(soTk, maHq, loaiHinh, isExport, kpi) {
  return { so_tk: soTk, date: "2026-12-03", ma_hq: maHq, loai_hinh: loaiHinh, isExport, kpi, mst: "0300000001", cong_ty: "Công ty X" };
}

function makeStaff(overrides = {}) {
  return {
    key: "le thi mai",
    name: "Lê Thị Mai",
    teamLabel: "Tổ 2",
    stats: { decls: 4, import: 3, export: 1, kpi: 7.5 },
    adjustmentMetrics: { totalPoints: 0 },
    daily: [],
    companies: [],
    rows: [
      declRow("1", "18A3", "E31", false, 2),
      declRow("2", "18A3", "E31", false, 1.5),
      declRow("3", "18A3", "B11", true, 1),
      declRow("4", "18B1", "E11", false, 3),
      { isAdjustment: true, kpi: 1, adjustment: { label: "Khen thưởng" } },
    ],
    ...overrides,
  };
}

const OFFICES = [
  { maHq: "18A3", displayName: "HQ Bắc Ninh", decls: 6 },
  { maHq: "18B1", displayName: "HQ Thái Nguyên", decls: 10 },
];

function renderDialog(props = {}) {
  return render(
    <StaffDetailDialog staff={makeStaff()} offices={OFFICES} from="2026-12-01" to="2026-12-31" {...props} />,
  );
}

function openHqTab() {
  fireEvent.click(screen.getByRole("tab", { name: /Hải quan \(2\)/ }));
}

afterEach(() => cleanup());

describe("Tab Hải quan trong chi tiết nhân viên", () => {
  it("tab đứng sau Phiếu điểm, đếm số chi cục", () => {
    renderDialog();
    const labels = screen.getAllByRole("tab").map((tab) => tab.textContent);
    expect(labels.slice(-2)).toEqual(["Phiếu điểm (1)", "Hải quan (2)"]);
  });

  it("dải số và ghi chú đầu mối", () => {
    renderDialog();
    openHqTab();
    expect(screen.getByText("Chi cục chính")).toBeTruthy();
    expect(screen.getByText("Đầu mối của công ty")).toBeTruthy();
    expect(screen.getByText("75% số tờ của nhân viên")).toBeTruthy();
    expect(screen.getByText("Nhiều nhất E31 (2 tờ)")).toBeTruthy();
    expect(screen.getByText("Đầu mối của công ty tại HQ Bắc Ninh (3/6 tờ).")).toBeTruthy();
  });

  it("mặc định chọn chi cục đầu; chi tiết có nhập/xuất, KPI, phần công ty, loại hình có tên, liên kết lọc sẵn", () => {
    renderDialog();
    openHqTab();
    const list = screen.getByRole("group", { name: "Chi cục" });
    const first = within(list).getByRole("button", { name: /HQ Bắc Ninh/ });
    expect(first.getAttribute("aria-pressed")).toBe("true");
    const detail = screen.getByRole("region", { name: "HQ Bắc Ninh" });
    expect(within(detail).getByText("2 nhập · 1 xuất")).toBeTruthy();
    expect(within(detail).getByText("1,50 điểm mỗi tờ")).toBeTruthy();
    expect(within(detail).getByText("3/6 tờ tại chi cục")).toBeTruthy();
    expect(within(detail).getByText("Nhập nguyên liệu sản xuất xuất khẩu")).toBeTruthy();
    const link = within(detail).getByRole("link", { name: "Xem 3 tờ khai tại HQ Bắc Ninh" });
    const params = new URLSearchParams(link.getAttribute("href"));
    expect(params.get("hq")).toBe("18A3");
    expect(params.get("staff")).toBe("Lê Thị Mai");
    expect(params.get("from")).toBe("2026-12-01");
    expect(params.get("to")).toBe("2026-12-31");
  });

  it("bấm chi cục khác thì đổi phần chi tiết", () => {
    renderDialog();
    openHqTab();
    fireEvent.click(within(screen.getByRole("group", { name: "Chi cục" })).getByRole("button", { name: /HQ Thái Nguyên/ }));
    const detail = screen.getByRole("region", { name: "HQ Thái Nguyên" });
    expect(within(detail).getByText("1/10 tờ tại chi cục")).toBeTruthy();
    expect(within(detail).getByText("Nhập nguyên liệu của DN chế xuất")).toBeTruthy();
  });

  it("nhân viên chỉ đếm số tờ: ô Điểm KPI hiện gạch ngang", () => {
    renderDialog({ staff: makeStaff({ countOnly: true }) });
    openHqTab();
    const detail = screen.getByRole("region", { name: "HQ Bắc Ninh" });
    expect(within(detail).queryByText(/điểm mỗi tờ/)).toBeNull();
  });

  it("không có tờ khai thì báo trống", () => {
    renderDialog({ staff: makeStaff({ rows: [] }) });
    fireEvent.click(screen.getByRole("tab", { name: /Hải quan \(0\)/ }));
    expect(screen.getByText("Chưa có tờ khai nào trong giai đoạn được chọn.")).toBeTruthy();
  });

  it("dòng đang tải thì dùng trạng thái chung", () => {
    renderDialog({ detailRows: { status: "loading" } });
    fireEvent.click(screen.getByRole("tab", { name: /Hải quan/ }));
    expect(screen.getByText("Đang tải…")).toBeTruthy();
  });

  it("mã nguồn tab không dùng màu cứng hay transition-all", () => {
    const source = readFileSync("src/components/reporting/hq/StaffHqTab.jsx", "utf8");
    expect(source).not.toMatch(/(bg|text|border)-(gray|white|slate|sky|blue|amber|red|green)-/);
    expect(source).not.toMatch(/transition-all/);
  });
});
