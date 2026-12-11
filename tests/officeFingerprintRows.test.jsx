import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  assignLoaiHinhColors,
  buildOfficeSegments,
} from "@/components/reporting/overview/officeFingerprint.js";
import { DeclCompositionPanel } from "@/components/reporting/overview/DeclCompositionPanel.jsx";

// spec hq-office-stats D5 (design muc 4 + bang test 7): hang "dau van tay" chi cuc
// trong khoi Co cau to khai. Fixture khop bang 7 cua design.

afterEach(cleanup);

// Read-model fixture dung bang 7 design: da qua aggregation D4.
function fixtureOffices() {
  return [
    { maHq: "18A3", displayName: "HQ Bắc Ninh", decls: 3, loaiHinh: [{ code: "B11", decls: 2 }, { code: "A11", decls: 1 }] },
    { maHq: "01PR", displayName: "HQ Hà Nội", decls: 2, loaiHinh: [{ code: "B11", decls: 1 }, { code: "E31", decls: 1 }] },
    { maHq: "03DA", displayName: "03DA", decls: 1, loaiHinh: [{ code: "A11", decls: 1 }] },
    { maHq: "99ZZ", displayName: "99ZZ", decls: 1, loaiHinh: [{ code: "B11", decls: 1 }] },
    { maHq: "", displayName: "Chưa rõ chi cục", decls: 1, loaiHinh: [{ code: "B11", decls: 1 }] },
  ];
}

describe("assignLoaiHinhColors", () => {
  it("loai hinh co tong lon nhat nhan mau dau tien, tiep theo lan luot (bang 7)", () => {
    const colors = assignLoaiHinhColors(fixtureOffices());
    // Tong tren moi chi cuc: B11 = 2+1+1+1 = 5, A11 = 1+1 = 2, E31 = 1.
    expect(colors.B11).toBe(1);
    expect(colors.A11).toBe(2);
    expect(colors.E31).toBe(3);
  });

  it("hoa bang nhau thi xep theo ma tang dan de on dinh", () => {
    const offices = [
      { maHq: "X", decls: 2, loaiHinh: [{ code: "E31", decls: 1 }, { code: "A11", decls: 1 }] },
    ];
    const colors = assignLoaiHinhColors(offices);
    expect(colors.A11).toBe(1);
    expect(colors.E31).toBe(2);
  });

  it("tuan hoan mau: loai hinh thu 6 quay lai mau 1", () => {
    const offices = [
      {
        maHq: "X",
        decls: 21,
        loaiHinh: [
          { code: "C1", decls: 6 },
          { code: "C2", decls: 5 },
          { code: "C3", decls: 4 },
          { code: "C4", decls: 3 },
          { code: "C5", decls: 2 },
          { code: "C6", decls: 1 },
        ],
      },
    ];
    const colors = assignLoaiHinhColors(offices);
    expect(colors.C1).toBe(1);
    expect(colors.C5).toBe(5);
    expect(colors.C6).toBe(1);
  });
});

describe("buildOfficeSegments", () => {
  it("segment nho hon 1.5% gom vao doan 'khac' cuoi thanh, mau chart-5", () => {
    const loaiHinh = [
      { code: "B11", decls: 97 },
      { code: "E31", decls: 2 },
      { code: "A11", decls: 1 },
    ];
    const colors = { B11: 1, E31: 2, A11: 3 };
    const segments = buildOfficeSegments(loaiHinh, 100, colors);
    // A11 = 1% (< 1.5%) phai gom vao doan khac cuoi; E31 2% giu nguyen.
    expect(segments).toHaveLength(3);
    expect(segments[0].code).toBe("B11");
    expect(segments[0].widthPct).toBeCloseTo(97, 5);
    expect(segments[1].code).toBe("E31");
    const khac = segments[2];
    expect(khac.code).toBeNull();
    expect(khac.decls).toBe(1);
    expect(khac.widthPct).toBeCloseTo(1, 5);
    expect(khac.colorIndex).toBe(5);
  });

  it("khong co segment nho thi khong co doan khac", () => {
    const loaiHinh = [
      { code: "B11", decls: 60 },
      { code: "A11", decls: 40 },
    ];
    const segments = buildOfficeSegments(loaiHinh, 100, { B11: 1, A11: 2 });
    expect(segments).toHaveLength(2);
    expect(segments.every((seg) => seg.code !== null)).toBe(true);
  });
});

describe("DeclCompositionPanel — muc co quan hai quan", () => {
  it("an hoan toan khi khong co offices: panel hien y nhu cu", () => {
    const { container } = render(<DeclCompositionPanel importCount={70} exportCount={30} loaiHinh={[]} />);
    expect(container.textContent).not.toContain("Cơ quan hải quan trong kỳ");
  });

  it("offices rong cung an hoan toan", () => {
    const { container } = render(<DeclCompositionPanel importCount={70} exportCount={30} loaiHinh={[]} offices={[]} />);
    expect(container.textContent).not.toContain("Cơ quan hải quan trong kỳ");
  });

  it("co offices thi hien muc moi voi legend va cac hang chi cuc (bang 7)", () => {
    render(<DeclCompositionPanel importCount={70} exportCount={30} loaiHinh={[]} offices={fixtureOffices()} />);
    expect(screen.getByText("Cơ quan hải quan")).toBeTruthy();
    expect(screen.getByText("18A3")).toBeTruthy();
    expect(screen.getByText("HQ Bắc Ninh")).toBeTruthy();
    expect(screen.getByText("Chưa rõ chi cục")).toBeTruthy();
  });

  it("chu trong ky o tieu de muc chi cuc la caption nho mo nhu cac panel khac", () => {
    render(<DeclCompositionPanel importCount={70} exportCount={30} loaiHinh={[]} offices={fixtureOffices()} />);
    const title = screen.getByText("Cơ quan hải quan");
    const caption = title.parentElement.querySelector("small");
    expect(caption).toBeTruthy();
    expect(caption.textContent).toBe("trong kỳ");
    expect(caption.className).toContain("text-xs");
  });

  it("hang chi cuc la list item focus duoc bang ban phim nhu hang loai hinh", () => {
    const { container } = render(<DeclCompositionPanel importCount={70} exportCount={30} loaiHinh={[]} offices={fixtureOffices()} />);
    const list = container.querySelector('[aria-label="Cơ quan hải quan trong kỳ"]');
    expect(list).toBeTruthy();
    const items = list.querySelectorAll('li[tabindex="0"]');
    expect(items.length).toBe(5);
  });

  it("tooltip hang chi cuc co tieu de ma + ten + tong va cac dong loai hinh", () => {
    const { container } = render(<DeclCompositionPanel importCount={70} exportCount={30} loaiHinh={[]} offices={fixtureOffices()} />);
    expect(container.textContent).toContain("18A3 · HQ Bắc Ninh — 3 tờ khai");
  });

  it("moi chi cuc hien thanh mot hang rieng, khong con hang gop 'Chi cuc khac' (quyet dinh cua Lan: gian tu do)", () => {
    const offices = fixtureOffices().concat([
      { maHq: "18BC", displayName: "HQ Bắc Giang", decls: 4, loaiHinh: [{ code: "B11", decls: 4 }] },
      { maHq: "28NJ", displayName: "HQ Hà Nam", decls: 2, loaiHinh: [{ code: "E31", decls: 2 }] },
    ]);
    const sorted = [...offices].sort((a, b) => b.decls - a.decls);
    const { container } = render(<DeclCompositionPanel importCount={70} exportCount={30} loaiHinh={[]} offices={sorted} />);
    expect(container.textContent).not.toContain("Chi cục khác");
    const list = container.querySelector('[aria-label="Cơ quan hải quan trong kỳ"]');
    expect(list.querySelectorAll("li").length).toBe(7);
    expect(screen.getByText("HQ Hà Nam")).toBeTruthy();
  });

  it("qua 30 chi cuc chi hien 30 hang dau (tran render hang tram hang voi du lieu ban)", () => {
    const offices = [];
    for (let i = 1; i <= 35; i += 1) {
      offices.push({ maHq: `M${String(i).padStart(2, "0")}`, displayName: `Chi cục ${i}`, decls: 40 - i, loaiHinh: [{ code: "B11", decls: 40 - i }] });
    }
    const { container } = render(<DeclCompositionPanel importCount={70} exportCount={30} loaiHinh={[]} offices={offices} />);
    const list = container.querySelector('[aria-label="Cơ quan hải quan trong kỳ"]');
    expect(list.querySelectorAll("li").length).toBe(30);
    expect(screen.getByText("Chi cục 30")).toBeTruthy();
    expect(container.textContent).not.toContain("Chi cục 31");
  });

  it("hang chi cuc la nut full-width de co che wrap-clip khong bao gio cat nua dong", () => {
    // Co che giong "Nhan vien dan dau" (design 6.2): dong cao co dinh, dong nao khong vua
    // tran sang cot phu bi overflow an. w-full + flex-none tren li la dieu kien bat buoc.
    const { container } = render(<DeclCompositionPanel importCount={70} exportCount={30} loaiHinh={[]} offices={fixtureOffices()} />);
    const list = container.querySelector('[aria-label="Cơ quan hải quan trong kỳ"]');
    expect(list.className).toContain("flex-wrap");
    expect(list.className).toContain("overflow-hidden");
    const item = list.querySelector("li");
    expect(item.className).toContain("w-full");
    expect(item.className).toContain("flex-none");
  });

  it("footer 'Xem tat ca N chi cuc' goi onViewAll khi bam", () => {
    const onViewAll = vi.fn();
    render(<DeclCompositionPanel importCount={70} exportCount={30} loaiHinh={[]} offices={fixtureOffices()} onViewAll={onViewAll} />);
    const link = screen.getByRole("button", { name: "Xem tất cả 5 chi cục" });
    link.click();
    expect(onViewAll).toHaveBeenCalledTimes(1);
  });

  it("khong co onViewAll thi khong hien footer", () => {
    const { container } = render(<DeclCompositionPanel importCount={70} exportCount={30} loaiHinh={[]} offices={fixtureOffices()} />);
    expect(container.textContent).not.toContain("Xem tất cả");
  });

  it("pseudo-office van hien day du khi di cung nhieu chi cuc khac", () => {
    const offices = [
      { maHq: "18A3", displayName: "HQ Bắc Ninh", decls: 5, loaiHinh: [{ code: "B11", decls: 5 }] },
      { maHq: "01PR", displayName: "HQ Hà Nội", decls: 4, loaiHinh: [{ code: "B11", decls: 4 }] },
      { maHq: "", displayName: "Chưa rõ chi cục", decls: 3, loaiHinh: [{ code: "B11", decls: 3 }] },
      { maHq: "20DD", displayName: "HQ Hải Phòng", decls: 2, loaiHinh: [{ code: "A11", decls: 2 }] },
    ];
    const errors = [];
    const original = console.error;
    console.error = (...args) => errors.push(args.join(" "));
    try {
      render(<DeclCompositionPanel importCount={70} exportCount={30} loaiHinh={[]} offices={offices} />);
    } finally {
      console.error = original;
    }
    expect(errors.filter((msg) => msg.includes("duplicate key") || msg.includes("same key"))).toEqual([]);
    expect(screen.getByText("Chưa rõ chi cục")).toBeTruthy();
    expect(screen.getByText("HQ Hải Phòng")).toBeTruthy();
  });

  it("cot thanh dau van tay co be rong toi thieu de khong bao gio bien mat o khung hep (loi 1024px = 0px)", () => {
    // Loi thuc te do duoc tren trinh duyet: viewport 1024 panel rong 239px, grid
    // 16px + minmax(72px,180px) + 1fr + auto — 1fr co ve DUNG 0px, thanh mau bien mat.
    // Cot thanh phai co min-width trong grid template (minmax voi san toi thieu),
    // de ten chi cuc la phan co lai (da co truncate + overflow-hidden) thay vi thanh mau.
    const { container } = render(<DeclCompositionPanel importCount={70} exportCount={30} loaiHinh={[]} offices={fixtureOffices()} />);
    const list = container.querySelector('[aria-label="Cơ quan hải quan trong kỳ"]');
    const item = list.querySelector("li");
    const gridCols = item.className.match(/grid-cols-\[(.+?)\]/)?.[1] ?? "";
    const tracks = gridCols.split("_");
    // Track thu 3 (sau so thu tu + ten) la track thanh mau — phai la minmax co san toi thieu.
    expect(tracks.length).toBe(4);
    expect(tracks[2]).toMatch(/^minmax\(\d+px,1fr\)$/);
  });
});
