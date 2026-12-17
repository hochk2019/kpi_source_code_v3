import React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

afterEach(cleanup);

import DeclKpiTab from "../src/components/declarations/DeclKpiTab.jsx";
import { DEFAULT_RULES } from "../packages/domain/src/reportingKpiComputation.js";
import { TEAM_KEY } from "@/lib/store.js";
import { resetStorageClientForTests, updateCachedItem } from "@/lib/storageClient.js";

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

  // spec unknown-type-codes R5: ma chua phan loai van hien cac phan co diem (giay phep, C/O)
  // va tong, kem dong "Cho phan loai" — thay cho cau "chua duoc tinh diem" cu.
  it("row khong thuoc nhom nao -> dong Cho phan loai + phan giay phep van hien voi tong", () => {
    // ZZZ khong thuoc nhom: base/items 0; 1 giay phep ZB01 mac dinh 0.3 -> tong 0,3.
    const { container } = render(
      <DeclKpiTab row={makeRow({ customs_type_code: "ZZZ", licenseCodes: ["ZB01"], license_count: 1 })} slips={[]} isGuest={false} rules={RULES} />,
    );
    expect(
      screen.getByText("Chờ phân loại: loại hình ZZZ chưa có trong quy tắc KPI nên phần điểm loại hình đang là 0."),
    ).toBeTruthy();
    expect(screen.getByText("Giấy phép")).toBeTruthy();
    expect(container.textContent).toContain("0,3");
    // Phan loai hinh (goc nhom/muc hang) khong hien vi dang la 0.
    expect(screen.queryByText("Mục hàng")).toBeNull();
    expect(screen.queryByText(/Điểm gốc nhóm/)).toBeNull();
    // Cau cu khong con.
    expect(screen.queryByText(/chưa được tính điểm vì loại hình/)).toBeNull();
  });

  it("row khong thuoc nhom nao va khong giay phep -> tong 0, van hien dong Cho phan loai", () => {
    const { container } = render(
      <DeclKpiTab row={makeRow({ customs_type_code: "E54" })} slips={[]} isGuest={false} rules={RULES} />,
    );
    expect(
      screen.getByText("Chờ phân loại: loại hình E54 chưa có trong quy tắc KPI nên phần điểm loại hình đang là 0."),
    ).toBeTruthy();
    expect(container.textContent).toContain("0,0");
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

  it("K4: tờ luồng đỏ với quy tắc channel do 0.3 hiện dòng Phân luồng Đỏ và cộng vào tổng", () => {
    const channelRules = {
      ...RULES,
      bonuses: {
        ...RULES.bonuses,
        channel: { enabled: true, label: "Cộng điểm theo phân luồng", xanh: 0, vang: 0.1, do: 0.3 },
      },
    };
    const { container } = render(
      <DeclKpiTab row={makeRow({ customs_channel: "do" })} slips={[]} isGuest={false} rules={channelRules} />,
    );
    expect(screen.getByText("Phân luồng Đỏ")).toBeTruthy();
    expect(container.textContent).toContain("0,3");
    expect(container.textContent).toContain("5,5");
  });

  it("K9: phiếu có declarationPoints > 0 hiện dòng Điểm của tờ khai bị trừ: −0,8; null không hiện", () => {
    const cancelSlip = {
      id: "slip-cancel",
      month: "2026-11",
      staffName: "Đỗ Thị Lan",
      label: "Huỷ tờ khai (do lỗi nhân viên)",
      points: -2.3,
      declarationPoints: 0.8,
      status: "approved",
    };
    const normalSlip = {
      ...SLIP,
      id: "slip-normal",
      declarationPoints: null,
    };
    render(<DeclKpiTab row={makeRow()} slips={[cancelSlip, normalSlip]} isGuest={false} rules={RULES} />);
    expect(screen.getByText("Điểm của tờ khai bị trừ: −0,8")).toBeTruthy();
    expect(screen.getAllByText(/Điểm của tờ khai bị trừ/)).toHaveLength(1);
  });
});


describe("DeclKpiTab — tờ khai của quản lý chỉ đếm số tờ (design 4.3)", () => {
  // Roster: Đỗ Thị Lan ở Tổ 3 tới hết 03/12/2026, sang Ban quản lý (kind management) từ 04/12/2026.
  const ROSTER = {
    version: 1,
    teams: [
      { id: "team-ban-quan-ly", name: "Ban quản lý", kind: "management", members: [{ id: "lan", name: "Đỗ Thị Lan" }] },
      { id: "team-t3", name: "Tổ 3", members: [] },
    ],
    memberships: [
      { memberId: "lan", teamId: "team-t3", from: null, to: "2026-12-03" },
      { memberId: "lan", teamId: "team-ban-quan-ly", from: "2026-12-04", to: null },
    ],
  };

  afterEach(() => {
    resetStorageClientForTests();
  });

  it("tờ khai đúng ngày quản lý: câu thông báo + tổng 0", () => {
    resetStorageClientForTests();
    updateCachedItem(TEAM_KEY, ROSTER);
    const { container } = render(
      <DeclKpiTab
        row={makeRow({ staff_name_snapshot: "Đỗ Thị Lan", date: "2026-12-04", declared_at: "2026-12-04" })}
        slips={[]}
        isGuest={false}
        rules={RULES}
      />,
    );
    expect(screen.getByText("Tờ khai do quản lý làm: chỉ đếm số tờ, không tính điểm KPI.")).toBeTruthy();
    expect(container.textContent).toContain("0,0");
    expect(container.textContent).not.toContain("5,2");
  });

  it("tờ khai trước khi lên quản lý: không có câu thông báo, tổng tính thường", () => {
    resetStorageClientForTests();
    updateCachedItem(TEAM_KEY, ROSTER);
    const { container } = render(
      <DeclKpiTab
        row={makeRow({ staff_name_snapshot: "Đỗ Thị Lan", date: "2026-12-03", declared_at: "2026-12-03" })}
        slips={[]}
        isGuest={false}
        rules={RULES}
      />,
    );
    expect(screen.queryByText("Tờ khai do quản lý làm: chỉ đếm số tờ, không tính điểm KPI.")).toBeNull();
    expect(container.textContent).toContain("5,2");
  });
});
