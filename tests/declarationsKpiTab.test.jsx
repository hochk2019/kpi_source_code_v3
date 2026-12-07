import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

afterEach(cleanup);

import DeclKpiTab from "../src/components/declarations/DeclKpiTab.jsx";
import { DEFAULT_RULES } from "../packages/domain/src/reportingKpiComputation.js";

// Test cho tab "Điểm KPI" trong panel chi tiết (task C5, design 7.4 bullet 3 + 7.5).
// Fixture rules: DEFAULT_RULES cua C1 — group3 (A11): base 0.2, perItem 0.2; giay phep mac dinh
// 0.3/ma; them truong name de kiem tra cau "Theo bo quy tac". Fixture row dung shape canonical
// cua detail payload (customs_type_code/item_count) — component phai tu map sang shape computeKPI.

const RULES = { ...DEFAULT_RULES, name: "Quy tắc thử" };

const makeRow = (overrides = {}) => ({
  key: "309247361200_HCM",
  so_tk: "309247361200",
  so_tk_full: "309247361200/HCM",
  customs_type_code: "A11",
  item_count: 25,
  license_count: 0,
  co_line_count: 0,
  ...overrides,
});

const SLIP = {
  id: "abc123",
  month: "2026-11",
  staffName: "Lê Thị Hồng Hạnh",
  label: "Sửa tờ khai (do lỗi khách hàng)",
  points: 1.5,
  status: "approved",
};

describe("C5/DeclKpiTab", () => {
  it("cac dong explainKPI + tong 1 chu so thap phan kieu Viet + ten bo quy tac", () => {
    // A11 group3: base 0.2 + 25 x 0.2 = 5.2
    const { container } = render(<DeclKpiTab row={makeRow()} slips={[]} isGuest={false} rules={RULES} />);
    expect(screen.getByText("Điểm gốc nhóm Nhóm 3")).toBeTruthy();
    expect(screen.getByText("Mục hàng")).toBeTruthy();
    // Tong 5.2 hien kieu Viet Nam "5,2" trong tieu de.
    expect(container.textContent).toContain("5,2");
    expect(screen.getByText("Theo bộ quy tắc: Quy tắc thử")).toBeTruthy();
  });

  it("dong co giay phep hien phan licenses cua explainKPI", () => {
    // Them 1 ma giay phep ZB01 (mac dinh 0.3): tong 5.2 + 0.3 = 5.5
    const { container } = render(
      <DeclKpiTab row={makeRow({ licenseCodes: ["ZB01"], license_count: 1 })} slips={[]} isGuest={false} rules={RULES} />,
    );
    expect(screen.getByText("Giấy phép")).toBeTruthy();
    expect(container.textContent).toContain("5,5");
  });

  it("row khong thuoc nhom nao -> cau 7.8 voi ma loai hinh", () => {
    render(<DeclKpiTab row={makeRow({ customs_type_code: "ZZZ" })} slips={[]} isGuest={false} rules={RULES} />);
    expect(
      screen.getByText("Tờ khai này chưa được tính điểm vì loại hình ZZZ không thuộc nhóm nào."),
    ).toBeTruthy();
  });

  it("phieu diem: thang, nhan, nguoi, diem co dau, trang thai; link mang month va slip", () => {
    render(<DeclKpiTab row={makeRow()} slips={[SLIP]} isGuest={false} rules={RULES} />);
    expect(screen.getByText("Phiếu điểm liên quan")).toBeTruthy();
    const item = screen.getByText(/Sửa tờ khai \(do lỗi khách hàng\)/);
    expect(item.textContent).toContain("Lê Thị Hồng Hạnh");
    expect(item.textContent).toContain("11/2026");
    const line = item.closest("a") ?? item.parentElement;
    expect(line.textContent).toContain("+1,5");
    expect(line.textContent).toContain("Đã duyệt");
    const anchor = item.closest("a");
    expect(anchor, "dong phieu diem phai la mot lien ket").toBeTruthy();
    const href = anchor.getAttribute("href");
    expect(href).toContain("tab=adjustments");
    expect(href).toContain("month=2026-11");
    expect(href).toContain("slip=abc123");
  });

  it("khong co phieu -> cau rong cua 7.8", () => {
    render(<DeclKpiTab row={makeRow()} slips={[]} isGuest={false} rules={RULES} />);
    expect(screen.getByText("Chưa có phiếu điểm nào gắn với tờ khai này.")).toBeTruthy();
  });

  it("nut Them phieu diem tro toi adjustments voi ref la so to khai day du", () => {
    render(<DeclKpiTab row={makeRow()} slips={[]} isGuest={false} rules={RULES} />);
    const add = screen.getByText("Thêm phiếu điểm").closest("a");
    expect(add, "nut Them phieu diem phai la lien ket").toBeTruthy();
    const href = add.getAttribute("href");
    expect(href).toContain("tab=adjustments");
    expect(href).toContain("new=1");
    expect(href).toContain(`ref=${encodeURIComponent("309247361200/HCM")}`);
  });

  it("khach -> van xem diem nhung khong thay nut Them phieu diem", () => {
    render(<DeclKpiTab row={makeRow()} slips={[]} isGuest rules={RULES} />);
    expect(screen.getByText("Điểm gốc nhóm Nhóm 3")).toBeTruthy();
    expect(screen.queryByText("Thêm phiếu điểm")).toBeNull();
  });
});
