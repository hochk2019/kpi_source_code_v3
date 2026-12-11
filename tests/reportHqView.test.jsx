// tests/reportHqView.test.jsx — spec hq-office-stats D6, design muc 5 + mockup da duyet
// (tru cac chi so loi/100 to — quyet dinh D2 cua Lan).
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ReportHqView } from "@/components/reporting/hq/ReportHqView.jsx";

afterEach(cleanup);

// Fixture bang 7 cua design — da qua read model (xep decls desc, "" cuoi).
function fixtureOffices() {
  return [
    {
      maHq: "18A3",
      displayName: "HQ Bắc Ninh",
      decls: 3,
      share: 3 / 8,
      loaiHinh: [
        { code: "B11", decls: 2 },
        { code: "A11", decls: 1 },
      ],
      topStaff: { staffKey: "hoa", staffName: "Hòa", decls: 2 },
    },
    {
      maHq: "01PR",
      displayName: "HQ Hà Nội",
      decls: 2,
      share: 2 / 8,
      loaiHinh: [
        { code: "B11", decls: 1 },
        { code: "E31", decls: 1 },
      ],
      topStaff: { staffKey: "duc", staffName: "Đức", decls: 1 },
    },
    {
      maHq: "03DA",
      displayName: "03DA",
      decls: 1,
      share: 1 / 8,
      loaiHinh: [{ code: "A11", decls: 1 }],
      topStaff: { staffKey: "trang", staffName: "Trang", decls: 1 },
    },
    {
      maHq: "99ZZ",
      displayName: "99ZZ",
      decls: 1,
      share: 1 / 8,
      loaiHinh: [{ code: "B11", decls: 1 }],
      topStaff: null,
    },
    {
      maHq: "",
      displayName: "Chưa rõ chi cục",
      decls: 1,
      share: 1 / 8,
      loaiHinh: [{ code: "B11", decls: 1 }],
      topStaff: { staffKey: "hoa", staffName: "Hòa", decls: 1 },
    },
  ];
}

function renderView(overrides = {}) {
  const props = {
    reportLoading: false,
    reportError: null,
    offices: fixtureOffices(),
    from: "2026-11-01",
    to: "2026-11-30",
    onSelectStaff: vi.fn(),
    ...overrides,
  };
  render(<ReportHqView {...props} />);
  return props;
}

describe("ReportHqView — strip 3 chi so (design 5 muc 1, da bo ty le loi theo D2)", () => {
  it("hien tong to khai trong ky kem so chi cuc THAT (khong tinh pseudo)", () => {
    renderView();
    expect(screen.getByText("Tờ khai trong kỳ")).toBeTruthy();
    expect(screen.getByText("8")).toBeTruthy();
    expect(screen.getByText("tại 4 chi cục")).toBeTruthy();
  });

  it("chi cuc nhieu nhat: ten + so to + ty trong vi-VN 1 so le", () => {
    renderView();
    expect(screen.getByText("Chi cục nhiều nhất")).toBeTruthy();
    // ten chi cuc xuat hien ca o bang — query trong pham vi strip.
    const strip = screen.getByTestId("hq-strip");
    expect(within(strip).getByText("HQ Bắc Ninh")).toBeTruthy();
    expect(within(strip).getByText("3 tờ · 37,5%")).toBeTruthy();
  });

  it("chi cuc it nhat la hang cuoi xep hang — pseudo-office canh tranh binh thuong (trung thuc)", () => {
    renderView();
    expect(screen.getByText("Chi cục ít nhất")).toBeTruthy();
    // fixture: 3 chi cuc cung 1 to nhung pseudo "" dung cuoi thu tu -> la "it nhat".
    expect(screen.getByText("1 tờ · 12,5%")).toBeTruthy();
  });
});

describe("ReportHqView — bang xep hang (design 5 muc 2)", () => {
  it("header dung 6 cot cua mockup tru cot loi", () => {
    renderView();
    for (const label of ["#", "Cơ quan hải quan", "Tờ khai", "Tỷ trọng", "Cơ cấu loại hình", "Nhân viên khai nhiều nhất"]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
  });

  it("khong co cot loi/100 to hay diem tru nao (quyet dinh D2)", () => {
    renderView();
    expect(screen.queryByText(/Lỗi\/100/)).toBeNull();
    expect(screen.queryByText(/Điểm KPI bị trừ/)).toBeNull();
  });

  it("hang chi cuc: ma mono + ten, so to, ty trong vi-VN, xep decls giam dan voi pseudo cuoi", () => {
    renderView();
    expect(screen.getByText("18A3")).toBeTruthy();
    expect(screen.getByText("01PR")).toBeTruthy();
    expect(screen.getByText("37,5%")).toBeTruthy();
    expect(screen.getByText("25,0%")).toBeTruthy();
    // thu tu hang: 18A3 truoc 01PR truoc pseudo-office "Chua ro chi cuc".
    const rows = screen.getAllByRole("row");
    const body = rows.map((row) => row.textContent);
    const i18a3 = body.findIndex((text) => text.includes("18A3"));
    const i01pr = body.findIndex((text) => text.includes("01PR"));
    const iPseudo = body.findIndex((text) => text.includes("Chưa rõ chi cục"));
    expect(i18a3).toBeGreaterThan(-1);
    expect(i18a3).toBeLessThan(i01pr);
    expect(i01pr).toBeLessThan(iPseudo);
  });

  it("liet ke TAT CA chi cuc — khong co hang gop 'Chi cuc khac' nhu panel tong quan", () => {
    renderView();
    expect(screen.queryByText(/Chi cục khác/)).toBeNull();
    // 5 hang du lieu (4 chi cuc that + pseudo) + 1 hang header.
    expect(screen.getAllByRole("row").length).toBe(6);
  });

  it("mini track co segment mau theo ty le loai hinh cua chi cuc do", () => {
    renderView();
    const track = document.querySelector('[data-testid="hq-mini-track-18A3"]');
    expect(track).toBeTruthy();
    const segments = track.querySelectorAll("[data-segment]");
    expect(segments.length).toBe(2);
    // B11 2/3 ~ 66,7% la segment dau cua 18A3.
    expect(segments[0].style.width).toBeTruthy();
    const width = parseFloat(segments[0].style.width);
    expect(width).toBeGreaterThan(60);
    expect(width).toBeLessThan(70);
  });

  it("nhan vien khai nhieu nhat la nut bam kem so to; chi cuc khong ai phu trach hien —", () => {
    renderView();
    const staffButtons = screen.getAllByRole("button", { name: /Hòa|Đức|Trang/ });
    expect(staffButtons.length).toBeGreaterThan(0);
    expect(screen.getByText("(2)")).toBeTruthy();
    // 99ZZ khong co topStaff -> gach ngang muted.
    const row99 = screen.getAllByRole("row").find((row) => row.textContent.includes("99ZZ"));
    expect(row99.textContent).toContain("—");
  });
});

describe("ReportHqView — footnote R6 va trang thai", () => {
  it("footnote hien khi ky co pseudo-office (to khai chua co ma chi cuc)", () => {
    renderView();
    expect(screen.getByText(/Thống kê cơ quan hải quan chỉ tính tờ khai lưu từ khi tính năng ra mắt/)).toBeTruthy();
  });

  it("footnote AN khi moi to khai deu co ma chi cuc", () => {
    renderView({ offices: fixtureOffices().filter((office) => office.maHq !== "") });
    expect(screen.queryByText(/Thống kê cơ quan hải quan chỉ tính/)).toBeNull();
  });

  it("ky rong: hien 'Chua co to khai trong ky' thay bang", () => {
    renderView({ offices: [] });
    expect(screen.getByText("Chưa có tờ khai trong kỳ")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("loading: skeleton khop layout cuoi (strip + bang), khong render bang that", () => {
    renderView({ reportLoading: true });
    expect(screen.getByTestId("hq-skeleton")).toBeTruthy();
    expect(screen.getByTestId("hq-skeleton-strip")).toBeTruthy();
    expect(screen.getByTestId("hq-skeleton-table")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("error: hien thong bao loi kem nut thu lai (design 5 muc 4)", () => {
    render(<ReportHqView
      reportLoading={false}
      reportError="Không tải được dữ liệu báo cáo."
      offices={fixtureOffices()}
      from="2026-11-01"
      to="2026-11-30"
      onSelectStaff={vi.fn()}
      onRetry={vi.fn()}
    />);
    expect(screen.getByText("Không tải được dữ liệu báo cáo.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Thử lại/ })).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("error: bam nut thu lai goi onRetry", () => {
    const onRetry = vi.fn();
    render(<ReportHqView
      reportLoading={false}
      reportError="Không tải được dữ liệu báo cáo."
      offices={fixtureOffices()}
      from="2026-11-01"
      to="2026-11-30"
      onSelectStaff={vi.fn()}
      onRetry={onRetry}
    />);
    fireEvent.click(screen.getByRole("button", { name: /Thử lại/ }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("ReportHqView — expansion chi tiet loai hinh + deep links (design 5 muc 3)", () => {
  it("mac dinh khong hang nao mo", () => {
    renderView();
    expect(document.querySelector('[data-testid^="hq-expansion-"]')).toBeNull();
  });

  it("click hang 18A3 -> expansion hien chi tiet tung loai hinh voi so to va ty trong vi-VN", () => {
    renderView();
    fireEvent.click(screen.getByText("18A3").closest("tr"));
    const expansion = document.querySelector('[data-testid="hq-expansion-18A3"]');
    expect(expansion).toBeTruthy();
    expect(expansion.textContent).toContain("B11");
    expect(expansion.textContent).toContain("2 tờ khai");
    expect(expansion.textContent).toContain("66,7%");
    expect(expansion.textContent).toContain("A11");
  });

  it("deep link 'Xem N to khai tai <ten> trong ky' tro toi trang to khai voi hq + ky bao cao", () => {
    renderView();
    fireEvent.click(screen.getByText("18A3").closest("tr"));
    const link = screen.getByRole("link", { name: /Xem 3 tờ khai tại HQ Bắc Ninh trong kỳ/ });
    const href = link.getAttribute("href");
    expect(href).toContain("tab=import");
    expect(href).toContain("hq=18A3");
    expect(href).toContain("from=2026-11-01");
    expect(href).toContain("to=2026-11-30");
    expect(href).toContain("range=custom");
  });

  it("pseudo-office: deep link dung hq=__none__ — dich den cua bo loc D7 cho to chua co chi cuc", () => {
    renderView();
    const pseudoCell = screen.getAllByText("Chưa rõ chi cục").find((el) => el.closest("tr"));
    fireEvent.click(pseudoCell.closest("tr"));
    const link = screen.getByRole("link", { name: /Xem 1 tờ khai tại Chưa rõ chi cục trong kỳ/ });
    expect(link.getAttribute("href")).toContain("hq=__none__");
  });

  it("chevron xoay 90 do bang transform khi mo, tro lai khi dong", () => {
    renderView();
    const chevron = () => document.querySelector('[data-testid="hq-chevron-18A3"]');
    expect(chevron()).toBeTruthy();
    // Chevron la SVG cua lucide: className la SVGAnimatedString — doc qua getAttribute.
    expect(chevron().getAttribute("class")).not.toContain("rotate-90");
    fireEvent.click(screen.getByText("18A3").closest("tr"));
    expect(chevron().getAttribute("class")).toContain("rotate-90");
  });

  it("nhan Enter khi focus hang -> mo rong (keyboard-only)", () => {
    renderView();
    const row = screen.getByText("18A3").closest("tr");
    fireEvent.keyDown(row, { key: "Enter" });
    expect(document.querySelector('[data-testid="hq-expansion-18A3"]')).toBeTruthy();
  });

  it("click lan hai -> thu lai", () => {
    renderView();
    const row = screen.getByText("18A3").closest("tr");
    fireEvent.click(row);
    expect(document.querySelector('[data-testid="hq-expansion-18A3"]')).toBeTruthy();
    fireEvent.click(row);
    expect(document.querySelector('[data-testid="hq-expansion-18A3"]')).toBeNull();
  });

  it("hang co aria-expanded phan anh trang thai mo/dong", () => {
    renderView();
    const row = screen.getByText("18A3").closest("tr");
    expect(row.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(row);
    expect(row.getAttribute("aria-expanded")).toBe("true");
  });

  it("mo nhieu hang cung luc duoc — khong phai accordion loai tru", () => {
    renderView();
    fireEvent.click(screen.getByText("18A3").closest("tr"));
    fireEvent.click(screen.getByText("01PR").closest("tr"));
    expect(document.querySelector('[data-testid="hq-expansion-18A3"]')).toBeTruthy();
    expect(document.querySelector('[data-testid="hq-expansion-01PR"]')).toBeTruthy();
  });

  it("bam ten nhan vien kich hoat onSelectStaff chu KHONG bat expansion", () => {
    const props = renderView();
    fireEvent.click(screen.getAllByRole("button", { name: "Hòa" })[0]);
    expect(props.onSelectStaff).toHaveBeenCalledWith({ key: "hoa", name: "Hòa" });
    expect(document.querySelector('[data-testid^="hq-expansion-"]')).toBeNull();
  });
});
