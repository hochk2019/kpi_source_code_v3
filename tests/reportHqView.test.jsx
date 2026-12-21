// tests/reportHqView.test.jsx — spec hq-view-upgrade design muc 3 (y tuong B Lan chon 20/12/2026).
// Giu cac ca tai/loi/trong/chu thich cua spec hq-office-stats; khong co cot loi/diem tru (D2).
import { readFileSync } from "node:fs";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ReportHqView } from "@/components/reporting/hq/ReportHqView.jsx";

afterEach(cleanup);

function office(maHq, displayName, decls, extra = {}) {
  return {
    maHq,
    displayName,
    decls,
    share: 0,
    loaiHinh: [],
    topStaff: null,
    staff: [],
    imports: decls,
    exports: 0,
    kpi: 0,
    unassigned: 0,
    companyCount: 0,
    topCompanies: [],
    timeline: [],
    prevDecls: 0,
    ...extra,
  };
}

function fixtureOffices() {
  return [
    office("18A3", "HQ Bắc Ninh", 100, {
      prevDecls: 80,
      imports: 60,
      exports: 40,
      kpi: 210.5,
      unassigned: 5,
      loaiHinh: [{ code: "B11", decls: 60 }, { code: "E31", decls: 40 }],
      staff: [{ staffKey: "mai", staffName: "Mai", decls: 90 }, { staffKey: "lan", staffName: "Lan", decls: 5 }],
      companyCount: 2,
      topCompanies: [{ mst: "0100000001", name: "CÔNG TY A", decls: 70 }, { mst: "0100000002", name: "CÔNG TY B", decls: 30 }],
      timeline: [{ key: "2026-12-01", decls: 60 }, { key: "2026-12-03", decls: 40 }],
    }),
    office("18ID", "HQ Tiên Sơn", 40, {
      prevDecls: 60,
      loaiHinh: [{ code: "E42", decls: 40 }],
      staff: [{ staffKey: "lan", staffName: "Lan", decls: 20 }, { staffKey: "thang", staffName: "Thắng", decls: 20 }],
      companyCount: 1,
    }),
    office("18BE", "HQ Yên Phong", 18, { unassigned: 18, loaiHinh: [{ code: "A12", decls: 18 }] }),
    office("", "Chưa rõ chi cục", 2, { loaiHinh: [{ code: "B11", decls: 2 }], staff: [{ staffKey: "mai", staffName: "Mai", decls: 2 }] }),
  ];
}

function renderView(overrides = {}) {
  const props = {
    reportLoading: false,
    reportError: null,
    offices: fixtureOffices(),
    previousOnly: [{ maHq: "01M9", displayName: "HQ Hòa Lạc", decls: 3 }],
    timelineUnit: "day",
    from: "2026-12-01",
    to: "2026-12-03",
    onSelectStaff: vi.fn(),
    onRetry: vi.fn(),
    ...overrides,
  };
  render(<ReportHqView {...props} />);
  return props;
}

const list = () => screen.getByRole("group", { name: "Chi cục" });

describe("ReportHqView — y tuong B", () => {
  it("dai 4 so: tong to, so cung ky, 3 chi cuc lon nhat, chua gan", () => {
    renderView();
    expect(screen.getByText("Tờ khai trong kỳ")).toBeTruthy();
    expect(screen.getByText("160")).toBeTruthy();
    expect(screen.getByText("tại 3 chi cục")).toBeTruthy();
    // prevTotal = 80 + 60 + 3 (chi cuc chi co ky truoc) = 143 → 160: tang 12%; ky truoc cua 01–03/12 la 28/11–30/11
    expect(screen.getByText("So với kỳ trước (28/11–30/11)")).toBeTruthy();
    expect(screen.getByText("▲ 12%")).toBeTruthy();
    expect(screen.getByText("143 → 160 tờ")).toBeTruthy();
    expect(screen.getByText("Bắc Ninh, Tiên Sơn, Yên Phong")).toBeTruthy();
    expect(screen.getByText("tờ khai ở 2 chi cục")).toBeTruthy();
  });

  it("co ky so sanh tu may chu (spec company-view-redo T1): ghi dung nhan cung ky", () => {
    renderView({ comparison: { from: "2026-11-01", to: "2026-11-03", sameDays: true } });
    expect(screen.getByText("So với cùng kỳ (01/11–03/11)")).toBeTruthy();
    expect(screen.queryByText("So với kỳ trước (28/11–30/11)")).toBeNull();
  });

  it("khung nhan dinh: tang/giam, phu thuoc, chua gan, chi cuc bien mat", () => {
    renderView();
    const box = screen.getByRole("region", { name: "Nhận định trong kỳ" });
    expect(within(box).getByText("HQ Bắc Ninh tăng 25% so với kỳ trước (80 → 100 tờ).")).toBeTruthy();
    expect(within(box).getByText("HQ Tiên Sơn giảm 33% so với kỳ trước (60 → 40 tờ).")).toBeTruthy();
    expect(within(box).getByText(/1 chi cục phụ thuộc một người/)).toBeTruthy();
    expect(within(box).getByText("Chưa ai được gán ở HQ Yên Phong (18 tờ) — các tờ này chưa tính KPI cho nhân viên nào.")).toBeTruthy();
    expect(within(box).getByText("Có 1 chi cục có tờ khai kỳ trước nhưng kỳ này chưa có: HQ Hòa Lạc.")).toBeTruthy();
  });

  it("nut Xem chi cuc trong nhan dinh chon dung chi cuc", () => {
    renderView();
    const box = screen.getByRole("region", { name: "Nhận định trong kỳ" });
    fireEvent.click(within(box).getAllByRole("button", { name: "Xem chi cục" })[1]);
    expect(screen.getByRole("region", { name: /HQ Tiên Sơn/ })).toBeTruthy();
  });

  it("lien ket to chua gan loc san chi cuc + flags=noStaff + ky", () => {
    renderView();
    const link = screen.getAllByRole("link", { name: "Xem tờ khai chưa gán" })[0];
    const params = new URLSearchParams(link.getAttribute("href"));
    expect(params.get("hq")).toBe("18BE");
    expect(params.get("flags")).toBe("noStaff");
    expect(params.get("from")).toBe("2026-12-01");
  });

  it("danh sach trai: mac dinh chon chi cuc nhieu to nhat, co nhan phu thuoc va so cung ky", () => {
    renderView();
    const first = within(list()).getByRole("button", { name: /HQ Bắc Ninh/ });
    expect(first.getAttribute("aria-pressed")).toBe("true");
    expect(within(first).getByText("· phụ thuộc 1 người")).toBeTruthy();
    expect(within(first).getByText("▲ 25%")).toBeTruthy();
    expect(within(list()).getByRole("button", { name: /HQ Yên Phong/ }).textContent).toContain("mới");
  });

  it("chi tiet chi cuc: 5 o, bieu do theo ngay day du ky, 3 cot co ten loai hinh", () => {
    renderView();
    const detail = screen.getByRole("region", { name: /HQ Bắc Ninh/ });
    expect(within(detail).getByText("60 / 40")).toBeTruthy();
    expect(within(detail).getByText("210,5")).toBeTruthy();
    expect(within(detail).getByText("kỳ trước 80")).toBeTruthy();
    expect(within(detail).getByText("5 tờ chưa gán")).toBeTruthy();
    expect(within(detail).getByText("Tờ khai theo ngày")).toBeTruthy();
    expect(within(detail).getByTitle("02/12: 0 tờ")).toBeTruthy();
    expect(within(detail).getByText("Loại hình (2)")).toBeTruthy();
    expect(within(detail).getByTitle("E31 · Nhập nguyên liệu sản xuất xuất khẩu")).toBeTruthy();
    expect(within(detail).getByText("Nhân viên (2 + chưa gán)")).toBeTruthy();
    expect(within(detail).getByText("Chưa gán nhân viên")).toBeTruthy();
    expect(within(detail).getByText("Doanh nghiệp nhiều tờ nhất (2)")).toBeTruthy();
    expect(within(detail).getByText("CÔNG TY A")).toBeTruthy();
  });

  it("bam chi cuc khac doi phan chi tiet", () => {
    renderView();
    fireEvent.click(within(list()).getByRole("button", { name: /HQ Tiên Sơn/ }));
    const detail = screen.getByRole("region", { name: /HQ Tiên Sơn/ });
    expect(within(detail).getByText("Đã gán hết")).toBeTruthy();
    expect(within(detail).getByTitle("E42 · Xuất sản phẩm của DN chế xuất")).toBeTruthy();
  });

  it("bam ten nhan vien goi onSelectStaff", () => {
    const props = renderView();
    const detail = screen.getByRole("region", { name: /HQ Bắc Ninh/ });
    fireEvent.click(within(detail).getByRole("button", { name: "Mai" }));
    expect(props.onSelectStaff).toHaveBeenCalledWith({ key: "mai", name: "Mai" });
  });

  it("lien ket Xem N to khai tai chi cuc; chi cuc chua ro dung hq=__none__", () => {
    renderView();
    let link = screen.getByRole("link", { name: "Xem 100 tờ khai tại HQ Bắc Ninh" });
    let params = new URLSearchParams(link.getAttribute("href"));
    expect(params.get("hq")).toBe("18A3");
    expect(params.get("to")).toBe("2026-12-03");
    fireEvent.click(within(list()).getByRole("button", { name: /Chưa rõ chi cục/ }));
    link = screen.getByRole("link", { name: "Xem 2 tờ khai tại Chưa rõ chi cục" });
    params = new URLSearchParams(link.getAttribute("href"));
    expect(params.get("hq")).toBe("__none__");
  });

  it("ky dai: bieu do theo thang", () => {
    renderView({
      timelineUnit: "month",
      from: "2026-01-01",
      to: "2026-12-31",
      offices: [office("18A3", "HQ Bắc Ninh", 5, { timeline: [{ key: "2026-03", decls: 5 }] })],
      previousOnly: [],
    });
    expect(screen.getByText("Tờ khai theo tháng")).toBeTruthy();
    expect(screen.getByText("So với kỳ trước (01/01/2025–31/12/2025)")).toBeTruthy();
    expect(screen.getByTitle("03/2026: 5 tờ")).toBeTruthy();
    expect(screen.getByTitle("12/2026: 0 tờ")).toBeTruthy();
  });

  it("khong co cot loi hay diem tru (D2)", () => {
    renderView();
    expect(screen.queryByText(/Lỗi\/100/)).toBeNull();
    expect(screen.queryByText(/Điểm trừ/)).toBeNull();
  });

  it("chu thich hien khi co chi cuc chua ro, an khi khong co", () => {
    renderView();
    expect(screen.getByText(/tờ khai cũ chưa có dữ liệu chi cục/)).toBeTruthy();
    cleanup();
    renderView({ offices: fixtureOffices().filter((item) => item.maHq !== "") });
    expect(screen.queryByText(/tờ khai cũ chưa có dữ liệu chi cục/)).toBeNull();
  });

  it("ky rong: hien 'Chua co to khai trong ky'", () => {
    renderView({ offices: [], previousOnly: [] });
    expect(screen.getByText("Chưa có tờ khai trong kỳ")).toBeTruthy();
  });

  it("loading: skeleton, khong render danh sach that", () => {
    renderView({ reportLoading: true });
    expect(screen.getByTestId("hq-skeleton")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Chi cục" })).toBeNull();
  });

  it("error: thong bao loi kem nut Thu lai goi onRetry", () => {
    const props = renderView({ reportError: "Không tải được báo cáo" });
    expect(screen.getByText("Không tải được báo cáo")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(props.onRetry).toHaveBeenCalledTimes(1);
  });

  it("ma nguon khong dung mau cung, transition-all hay outline-none", () => {
    const source = readFileSync("src/components/reporting/hq/ReportHqView.jsx", "utf8");
    expect(source).not.toMatch(/(bg|text|border)-(gray|white|slate|sky|blue|amber|red|green)-/);
    expect(source).not.toMatch(/transition-all|outline-none/);
  });
});
