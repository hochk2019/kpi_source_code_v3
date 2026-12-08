import { describe, expect, it } from "vitest";
import {
  buildDailySeries,
  countDeclarationRows,
  countLicensedDecls,
} from "../packages/domain/src/reportDaily.js";

const D = [
  { so_tk: "a", date: "2026-11-01", kpi: 0.4, licenses: 0 },
  { so_tk: "b", date: "2026-11-01", kpi: 1.2, licenses: 2 },
  { so_tk: "c", date: "2026-11-03", kpi: 2, licenses: "3" },
  { so_tk: "d", date: "2026-11-03", kpi: 5, licenses: 1, isAdjustment: true },
  { so_tk: "e", date: "2026-10-31", kpi: 1, licenses: 0 },
  { so_tk: "f", date: "", kpi: 1, licenses: 1 },
];

describe("buildDailySeries", () => {
  it("dòng 1: một mục mỗi ngày, có cả ngày trống, bỏ phiếu điểm và dòng ngoài kỳ", () => {
    expect(buildDailySeries(D, { from: "2026-11-01", to: "2026-11-03" })).toEqual([
      { date: "2026-11-01", decls: 2, kpi: 1.6 },
      { date: "2026-11-02", decls: 0, kpi: 0 },
      { date: "2026-11-03", decls: 1, kpi: 2 },
    ]);
  });

  it("dòng 2: to < from trả []", () => {
    expect(buildDailySeries(D, { from: "2026-11-03", to: "2026-11-01" })).toEqual([]);
  });

  it("dòng 3: kỳ quá 366 ngày trả []", () => {
    expect(buildDailySeries(D, { from: "2025-01-01", to: "2026-12-31" })).toEqual([]);
  });

  it("dòng 4: rows không phải mảng vẫn ra đủ ngày với 0", () => {
    expect(buildDailySeries(null, { from: "2026-11-01", to: "2026-11-02" })).toEqual([
      { date: "2026-11-01", decls: 0, kpi: 0 },
      { date: "2026-11-02", decls: 0, kpi: 0 },
    ]);
  });
});

describe("countLicensedDecls / countDeclarationRows", () => {
  it("dòng 5: đếm tờ khai có giấy phép (bỏ phiếu điểm, bỏ dòng không có ngày)", () => {
    expect(countLicensedDecls(D)).toBe(2);
  });

  it("dòng 6: đếm dòng tờ khai, bỏ phiếu điểm", () => {
    expect(countDeclarationRows(D)).toBe(5);
  });
});
