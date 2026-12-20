// tests/hqViewModel.test.js — spec hq-office-stats D6, design muc 5 + bang test 7.
// Nhan dien pseudo-office cho footnote R6 (dai so + nhan dinh moi: tests/hqOverviewModel.test.js).
import { describe, expect, it } from "vitest";

import {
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
