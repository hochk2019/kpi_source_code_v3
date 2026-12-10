import { readFileSync } from "node:fs";
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { StaffDetailDialog } from "@/components/reporting/StaffDetailDialog.jsx";

vi.mock("recharts", async (importOriginal) => {
  const actual = await importOriginal();
  const flatten = (children) =>
    React.Children.toArray(children).flatMap((child) =>
      React.isValidElement(child) && child.type === React.Fragment ? flatten(child.props.children) : [child],
    );
  const Mock = ({ children }) => <div>{flatten(children)}</div>;
  return {
    ...actual,
    ResponsiveContainer: Mock,
    ComposedChart: Mock,
    BarChart: Mock,
    LineChart: Mock,
    Bar: () => null,
    Line: () => null,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    ReferenceLine: () => null,
    Cell: () => null,
  };
});

const formatInt = (value) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(Number(value) || 0);
const formatDecimal = (value) =>
  new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(value) || 0);

function makeStaff(overrides = {}) {
  return {
    key: "nv1",
    name: "Nguyễn Văn A",
    teamLabel: "Tổ 1",
    teamNames: ["Tổ 1"],
    stats: { decls: 46, import: 25, export: 21, items: 368, kpi: 101.2, licenses: 2, co: 3, coLines: 17 },
    licensedDecls: 1,
    licenseSummary: "GPLH",
    adjustmentMetrics: { totalPoints: 3, entryCount: 1, positive: 1, negative: 0, neutral: 0 },
    adjustmentTotals: [],
    daily: [{ date: "2026-11-02", decls: 5, kpi: 10 }],
    rows: [
      {
        so_tk: "TK001",
        date: "2026-11-03",
        displayDate: "03/11/2026",
        nhan_vien: "Nguyễn Văn A",
        loai_hinh: "Nhập",
        isExport: false,
        num_items: 8,
        licenses: 1,
        hasCO: true,
        coLineCount: 5,
        licenseSummary: "GPLH",
        kpi: 2.2,
        mst: "0300000001",
        cong_ty: "Công ty X",
      },
      {
        so_tk: "",
        date: "2026-11-15",
        isAdjustment: true,
        kpi: 3,
        adjustment: { label: "Khen thưởng", quantity: 2, references: ["Ghi chú thử"] },
      },
    ],
    companies: [{ cong_ty: "Công ty X", mst: "0300000001", decls: 46, items: 368, kpi: 98.2 }],
    ...overrides,
  };
}

function renderDialog(props = {}) {
  return render(
    <StaffDetailDialog
      staff={makeStaff()}
      rank={3}
      move={2}
      rankedTotal={22}
      comparison={{
        teamName: "Tổ 1",
        person: { decls: 46, kpi: 98.2, perDecl: 2.13 },
        mean: { decls: 40, kpi: 98.8, perDecl: 2.1 },
      }}
      navigation={{ onPrev: vi.fn(), onNext: vi.fn() }}
      declarationsHref="/declarations?staff=nv1"
      formatInt={formatInt}
      formatDecimal={formatDecimal}
      {...props}
    />,
  );
}

afterEach(() => cleanup());

describe("StaffDetailDialog (design muc 9)", () => {
  it("header co ten, to, hang va dong tac len/xuong hang", () => {
    renderDialog();
    expect(screen.getByRole("heading", { name: "Nguyễn Văn A" })).toBeTruthy();
    expect(screen.getByText(/Hạng 3 trên 22 nhân viên/)).toBeTruthy();
    expect(screen.getByText(/lên 2 hạng/)).toBeTruthy();
  });

  it("nut Nguoi truoc/Nguoi sau goi dieu huong", () => {
    const onPrev = vi.fn();
    const onNext = vi.fn();
    renderDialog({ navigation: { onPrev, onNext } });
    fireEvent.click(screen.getByRole("button", { name: /Người trước/ }));
    fireEvent.click(screen.getByRole("button", { name: /Người sau/ }));
    expect(onPrev).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("an nut dieu huong khi chi co mot nguoi (navigation null)", () => {
    renderDialog({ navigation: null });
    expect(screen.queryByRole("button", { name: /Người trước/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Người sau/ })).toBeNull();
  });

  it("strip co bay nhan cua muc 8", () => {
    renderDialog();
    for (const label of ["Tờ khai", "Điểm KPI", "Điểm cộng trừ", "Tổng điểm", "Mục hàng", "Giấy phép", "C/O"]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
  });

  it("khoi so sanh trung binh to hien khi co comparison", () => {
    renderDialog();
    expect(screen.getByText(/So với trung bình Tổ 1/)).toBeTruthy();
    expect(screen.getByText(/Điểm mỗi tờ khai/)).toBeTruthy();
  });

  it("an khoi so sanh khi comparison null", () => {
    renderDialog({ comparison: null });
    expect(screen.queryByText(/So với trung bình/)).toBeNull();
  });

  it("nguoi count-only: khong hang, khong dong tac, noi ro chi dem so to", () => {
    renderDialog({ staff: makeStaff({ countOnly: true }), rank: null, move: null, comparison: null });
    expect(screen.queryByText(/Hạng \d+ trên/)).toBeNull();
    expect(screen.getAllByText(/Chỉ đếm số tờ, không tính điểm/).length).toBeGreaterThan(0);
  });

  it("ba tab trong voi so luong va nut Cot hien thi", () => {
    renderDialog();
    expect(screen.getByRole("tab", { name: /Doanh nghiệp \(1\)/ })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Tờ khai \(1\)/ })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Phiếu điểm \(1\)/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Cột hiển thị/ })).toBeTruthy();
  });

  it("mac dinh tab Doanh nghiep; tab Phieu diem co dong adjustment va link trang Diem cong tru", () => {
    renderDialog();
    expect(screen.getByText("Công ty X")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: /Phiếu điểm \(1\)/ }));
    expect(screen.getByText("Khen thưởng")).toBeTruthy();
    expect(screen.getByText(/Mở trang Điểm cộng trừ/)).toBeTruthy();
  });

  it("tab To khai co bang chi tiet voi dau cot tieng Viet", () => {
    renderDialog();
    fireEvent.click(screen.getByRole("tab", { name: /Tờ khai \(1\)/ }));
    expect(screen.getByText("TK001")).toBeTruthy();
    expect(screen.getByText("Số tờ khai")).toBeTruthy();
    expect(screen.getByText("Công ty")).toBeTruthy();
  });

  it("link Xem n to khai tro dung href", () => {
    renderDialog();
    const link = screen.getByRole("link", { name: /Xem 46 tờ khai/ });
    expect(link.getAttribute("href")).toBe("/declarations?staff=nv1");
  });

  it("chi co mot cach dong: khong co nut Dong chu (nut X cua shell la du)", () => {
    renderDialog();
    expect(screen.queryByRole("button", { name: "Đóng" })).toBeNull();
  });

  it("ma nguon dialog khong dung mau cung (cong design)", () => {
    const source = readFileSync("src/components/reporting/StaffDetailDialog.jsx", "utf8");
    expect(source).not.toMatch(/(bg|text|border)-(gray|white|slate)-/);
  });
});
