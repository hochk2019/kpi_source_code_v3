import { describe, expect, it } from "vitest";

import {
  toFileImportRow,
} from "@/components/dataImporter/dataImporterFileCommit.js";

describe("dataImporterFileCommit", () => {
  it("maps importer rows to the server pipeline shape", () => {
    expect(
      toFileImportRow({
        so_tk: "10712345678",
        so_tk_full: "107123456781",
        nhanh: "HN",
        date: "2025-03-01",
        raw_date: "45717",
        mst: "0101234567",
        cong_ty: "Công ty A",
        loai_hinh: "A11",
        muc_hang: 4,
        so_luong_gp: 1,
        licenseCodes: ["GP01"],
        licenseSourceCodes: ["GP01", "EX01"],
        licenseExcludedCodes: ["EX01"],
        dai_ly: "Agency A",
        nhan_vien: "Alice",
        team: "OPS",
        co: "Có",
        has_co: true,
        co_line_count: 2,
        co_codes: ["E31", ""],
        phan_luong: "Xanh",
      }),
    ).toEqual({
      so_tk: "107123456781",
      nhanh: "HN",
      date: "2025-03-01",
      raw_date: "45717",
      mst: "0101234567",
      cong_ty: "Công ty A",
      loai_hinh: "A11",
      num_items: 4,
      licenses: 1,
      license_codes: ["GP01", "EX01"],
      license_excluded_codes: ["EX01"],
      agency: "Agency A",
      nhan_vien: "Alice",
      team: "OPS",
      co_line_count: 2,
      has_co: true,
      co_codes: ["E31"],
      phan_luong: "Xanh",
    });
  });

  it("falls back to so_tk and visible license codes when source fields are missing", () => {
    expect(toFileImportRow({ so_tk: "12345", licenseCodes: ["GP02"] })).toMatchObject({
      so_tk: "12345",
      raw_date: "",
      license_codes: ["GP02"],
      license_excluded_codes: [],
      has_co: false,
    });
  });

  it("gửi cột Phân luồng (phan_luong) nguyên văn để máy chủ chuẩn hóa (spec ecus-import-overhaul §10.1)", () => {
    expect(toFileImportRow({ so_tk: "123", phan_luong: "Vàng" }).phan_luong).toBe("Vàng");
    expect(toFileImportRow({ so_tk: "123" }).phan_luong).toBe("");
  });
});
