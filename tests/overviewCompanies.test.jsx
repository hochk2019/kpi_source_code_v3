import React from "react";
import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";

afterEach(cleanup);
import { TopCompaniesPanel } from "@/components/reporting/overview/TopCompaniesPanel.jsx";
import { DeclCompositionPanel } from "@/components/reporting/overview/DeclCompositionPanel.jsx";

function rowNames(container) {
  return [...container.querySelectorAll('[data-testid="ranked-row-name"]')].map((el) => el.textContent);
}

const COMPANIES = [
  { mst: "0101234567", name: "Công ty An Phát", decls: 42, isNew: false, kpi: 120.5 },
  { mst: "0107654321", name: "Công ty Bình Minh", decls: 30, isNew: true },
  { mst: "0301111222", name: "Công ty Cửu Long", decls: 12, isNew: true, kpi: 33 },
];

describe("TopCompaniesPanel", () => {
  it("hien thi xep hang theo so to khai voi badge 'moi' cho cong ty moi", () => {
    const { container } = render(<TopCompaniesPanel companies={COMPANIES} totalDecls={100} count={5} />);
    expect(screen.getByRole("heading", { name: /doanh nghiệp nhiều tờ khai nhất/i })).toBeTruthy();
    expect(rowNames(container).join("|")).toContain("Công ty An Phát");
    expect(screen.getByText("42")).toBeTruthy();
    const badges = screen.getAllByText(/^mới$/i);
    expect(badges).toHaveLength(2);
  });

  it("select so cong ty goi onCountChange", () => {
    const onCountChange = vi.fn();
    render(<TopCompaniesPanel companies={COMPANIES} totalDecls={100} count={5} onCountChange={onCountChange} />);
    fireEvent.change(screen.getByRole("combobox", { name: /số công ty hiển thị/i }), { target: { value: "20" } });
    expect(onCountChange).toHaveBeenCalledWith(20);
  });

  it("cat danh sach theo count", () => {
    const { container } = render(<TopCompaniesPanel companies={COMPANIES} totalDecls={100} count={2} />);
    const names = rowNames(container).join("|");
    expect(names).not.toContain("Công ty Cửu Long");
    expect(names).toContain("Công ty Bình Minh");
  });

  it("click mot dong goi onSelectCompany voi cong ty do", () => {
    const onSelectCompany = vi.fn();
    const { container } = render(<TopCompaniesPanel companies={COMPANIES} totalDecls={100} count={5} onSelectCompany={onSelectCompany} />);
    const target = [...container.querySelectorAll('[data-testid="ranked-row-name"]')]
      .find((el) => el.textContent.includes("Bình Minh"));
    fireEvent.click(target);
    expect(onSelectCompany).toHaveBeenCalledTimes(1);
    expect(onSelectCompany.mock.calls[0][0]).toMatchObject({ mst: "0107654321" });
  });

  it("tooltip co MST, ty trong ky va diem KPI khi co", () => {
    const { container } = render(<TopCompaniesPanel companies={COMPANIES} totalDecls={100} count={5} />);
    const text = container.textContent;
    expect(text).toContain("MST: 0101234567");
    expect(text).toContain("42,0%");
    expect(text).toContain("120,5");
  });

  it("khong co du lieu thi hien empty state", () => {
    render(<TopCompaniesPanel companies={[]} totalDecls={0} count={5} />);
    expect(screen.getByText(/chưa có doanh nghiệp trong kỳ/i)).toBeTruthy();
  });
});

describe("DeclCompositionPanel", () => {
  const LOAI_HINH = [
    { code: "E31", decls: 50 },
    { code: "B11", decls: 30 },
    { code: "E11", decls: 20 },
  ];

  it("hien thi thanh xep chong nhap/xuat voi so lieu", () => {
    render(<DeclCompositionPanel importCount={70} exportCount={30} loaiHinh={[]} />);
    expect(screen.getByRole("heading", { name: /cơ cấu tờ khai/i })).toBeTruthy();
    expect(screen.getByText(/^nhập$/i)).toBeTruthy();
    expect(screen.getByText(/^xuất$/i)).toBeTruthy();
    expect(screen.getByText("70")).toBeTruthy();
    expect(screen.getByText("30")).toBeTruthy();
  });

  it("thanh nhap/xuat co ty le dung", () => {
    const { container } = render(<DeclCompositionPanel importCount={70} exportCount={30} loaiHinh={LOAI_HINH} />);
    const importBar = container.querySelector('[data-testid="stack-import"]');
    const exportBar = container.querySelector('[data-testid="stack-export"]');
    expect(importBar.style.width).toBe("70%");
    expect(exportBar.style.width).toBe("30%");
  });

  it("khong hien hang loai hinh du co du lieu (Lan quyet dinh 2026-12-11: bo xep hang loai hinh, giu ty le nhap/xuat)", () => {
    const { container } = render(<DeclCompositionPanel importCount={70} exportCount={30} loaiHinh={LOAI_HINH} />);
    expect(container.querySelector('[aria-label="Loại hình dùng nhiều nhất"]')).toBeNull();
    expect(container.querySelector('[data-testid="loai-hinh-bar"]')).toBeNull();
    expect(screen.queryByText("E31")).toBeNull();
    expect(container.querySelector('[data-testid="stack-import"]')).toBeTruthy();
  });

  it("nhieu loai hinh cung khong hien hang nao", () => {
    const many = Array.from({ length: 7 }, (_, i) => ({ code: `X${i + 1}`, decls: 10 - i }));
    render(<DeclCompositionPanel importCount={70} exportCount={30} loaiHinh={many} />);
    expect(screen.queryByText("X1")).toBeNull();
    expect(screen.queryByText("X5")).toBeNull();
  });

  it("co offices nhung nhap/xuat bang 0 van hien muc chi cuc thay vi empty state", () => {
    const offices = [{ maHq: "18A3", displayName: "HQ Bắc Ninh", decls: 5, share: 1, loaiHinh: [{ code: "B11", decls: 5 }] }];
    render(<DeclCompositionPanel importCount={0} exportCount={0} loaiHinh={[]} offices={offices} />);
    expect(screen.queryByText(/chưa có tờ khai trong kỳ/i)).toBeNull();
    expect(screen.getByText("HQ Bắc Ninh")).toBeTruthy();
  });

  it("khong co du lieu thi hien empty state", () => {
    render(<DeclCompositionPanel importCount={0} exportCount={0} loaiHinh={[]} />);
    expect(screen.getByText(/chưa có tờ khai trong kỳ/i)).toBeTruthy();
  });

  it("nhap xuat bang 0 va khong co chi cuc thi empty state du co du lieu loai hinh", () => {
    render(<DeclCompositionPanel importCount={0} exportCount={0} loaiHinh={LOAI_HINH} />);
    expect(screen.getByText(/chưa có tờ khai trong kỳ/i)).toBeTruthy();
  });
});
