// tests/hqViewModel.test.js — spec hq-office-stats D6, design muc 5 + bang test 7.
// Helper thuan cua tab "Theo hai quan": strip 3 chi so, hang bang xep hang kem segment
// dau van tay (dung chung phep gan mau cua D5), va nhan dien pseudo-office cho footnote R6.
import { describe, expect, it } from "vitest";

import {
  buildHqStrip,
  buildHqRows,
  hasPseudoOffice,
  HQ_UNKNOWN_NAME,
} from "@/components/reporting/hq/hqViewModel.js";

// Fixture bang 7 cua design: 8 to khai tren 4 chi cuc that + 1 pseudo (ma rong).
// Thu tu da la thu tu read model tra ve (decls desc, hoa thi ma tang dan, "" cuoi).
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

describe("buildHqStrip (design 5 muc 1)", () => {
  it("tong to khai ky = tong moi chi cuc (ke ca pseudo), so chi cuc KHONG tinh pseudo", () => {
    const strip = buildHqStrip(fixtureOffices());
    expect(strip.totalDecls).toBe(8);
    expect(strip.officeCount).toBe(4);
  });

  it("chi cuc nhieu nhat la hang dau, chi cuc it nhat la hang cuoi — pseudo canh tranh binh thuong", () => {
    const strip = buildHqStrip(fixtureOffices());
    expect(strip.busiest).toMatchObject({ displayName: "HQ Bắc Ninh", decls: 3 });
    expect(strip.busiest.share).toBeCloseTo(3 / 8, 5);
    // pseudo-office (1 to) dung cuoi thu tu -> chinh la "it nhat", trung thuc theo design.
    expect(strip.leastBusy).toMatchObject({ displayName: "Chưa rõ chi cục", decls: 1 });
  });

  it("ky rong: khong chi cuc nao thi moi chi so ve 0/null, khong crash", () => {
    const strip = buildHqStrip([]);
    expect(strip.totalDecls).toBe(0);
    expect(strip.officeCount).toBe(0);
    expect(strip.busiest).toBeNull();
    expect(strip.leastBusy).toBeNull();
  });

  it("null/undefined input an toan nhu mang rong", () => {
    expect(buildHqStrip(null).totalDecls).toBe(0);
    expect(buildHqStrip(undefined).officeCount).toBe(0);
  });

  it("ky chi co pseudo-office (du lieu cu): officeCount 0 nhung busiest van la Chua ro chi cuc", () => {
    const strip = buildHqStrip([
      { maHq: "", displayName: "Chưa rõ chi cục", decls: 50, share: 1, loaiHinh: [], topStaff: null },
    ]);
    expect(strip.totalDecls).toBe(50);
    expect(strip.officeCount).toBe(0);
    expect(strip.busiest).toMatchObject({ displayName: "Chưa rõ chi cục", decls: 50 });
    expect(strip.leastBusy).toMatchObject({ displayName: "Chưa rõ chi cục", decls: 50 });
  });
});

describe("buildHqRows (design 5 muc 2)", () => {
  it("giu nguyen thu tu read model, moi hang co maHq/displayName/decls/share/topStaff", () => {
    const rows = buildHqRows(fixtureOffices());
    expect(rows.map((row) => row.maHq)).toEqual(["18A3", "01PR", "03DA", "99ZZ", ""]);
    expect(rows[0]).toMatchObject({ displayName: "HQ Bắc Ninh", decls: 3 });
    expect(rows[0].topStaff).toMatchObject({ staffKey: "hoa", staffName: "Hòa", decls: 2 });
    expect(rows[3].topStaff).toBeNull();
  });

  it("sharePct la phan tram 0..100 de format vi-VN", () => {
    const rows = buildHqRows(fixtureOffices());
    expect(rows[0].sharePct).toBeCloseTo(37.5, 5);
    expect(rows[1].sharePct).toBeCloseTo(25, 5);
  });

  it("segment dau van tay dung phep gan mau chung cua D5: B11 nhieu nhat toan ky nen mau chart-1 o moi hang", () => {
    const rows = buildHqRows(fixtureOffices());
    const first = rows[0];
    expect(first.segments.length).toBe(2);
    // 18A3: B11 2/3 = 66,7% mau chart-1; A11 1/3 = 33,3% mau chart-2.
    expect(first.segments[0]).toMatchObject({ code: "B11", colorIndex: 1 });
    expect(first.segments[0].widthPct).toBeCloseTo((2 / 3) * 100, 3);
    expect(first.segments[1]).toMatchObject({ code: "A11", colorIndex: 2 });
    // 01PR: B11 cung phai mau chart-1 (nhat quan xuyen cac hang), E31 mau chart-3
    // (tong toan ky: B11=5, A11=2, E31=1 -> thu tu mau B11, A11, E31).
    const second = rows[1];
    expect(second.segments[0]).toMatchObject({ code: "B11", colorIndex: 1 });
    expect(second.segments[1]).toMatchObject({ code: "E31", colorIndex: 3 });
  });

  it("input rong/null tra mang rong", () => {
    expect(buildHqRows([])).toEqual([]);
    expect(buildHqRows(null)).toEqual([]);
  });
});

describe("hasPseudoOffice — footnote R6 chi hien khi co pseudo-office", () => {
  it("co hang ma rong -> true", () => {
    expect(hasPseudoOffice(fixtureOffices())).toBe(true);
  });

  it("ky sach (moi to deu co ma) -> false", () => {
    expect(hasPseudoOffice(fixtureOffices().filter((office) => office.maHq !== ""))).toBe(false);
  });

  it("input rong/null -> false", () => {
    expect(hasPseudoOffice([])).toBe(false);
    expect(hasPseudoOffice(null)).toBe(false);
  });
});

describe("HQ_UNKNOWN_NAME", () => {
  it("la chuoi tieng Viet dung chuan R2", () => {
    expect(HQ_UNKNOWN_NAME).toBe("Chưa rõ chi cục");
  });
});
