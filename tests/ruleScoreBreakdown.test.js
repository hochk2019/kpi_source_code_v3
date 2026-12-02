import { describe, expect, it } from "vitest";
import { breakdownScore } from "@/components/rules-editor/model/ruleScoreBreakdown.js";
import { computeKPI, DEFAULT_RULES } from "@/lib/rules.js";

// Fake computeKPI dung trong spec tasks.md D9
const fakeKpi = (row, rule) =>
  rule.base + (row.licenseCodes?.length || 0) * rule.lic + (row.has_co ? rule.co : 0);

const fakeRule = { base: 1, lic: 0.3, co: 0.5 };

describe("breakdownScore", () => {
  it("row 2 ma giay phep va C/O: tach dung 4 phan", () => {
    const row = { licenseCodes: ["ZB02", "ZB03"], has_co: true };
    const result = breakdownScore(row, fakeRule, fakeKpi);
    expect(result.total).toBeCloseTo(2.1, 5);
    expect(result.licenses).toBeCloseTo(0.6, 5);
    expect(result.co).toBeCloseTo(0.5, 5);
    expect(result.baseAndItems).toBeCloseTo(1, 5);
  });

  it("khong giay phep khong C/O: licenses=0, co=0, baseAndItems=total", () => {
    const row = {};
    const result = breakdownScore(row, fakeRule, fakeKpi);
    expect(result.licenses).toBe(0);
    expect(result.co).toBe(0);
    expect(result.baseAndItems).toBeCloseTo(result.total, 5);
  });

  it("bat ky row nao: 3 phan cong lai bang total (2 chu so thap phan)", () => {
    const rows = [
      { licenseCodes: ["A"], has_co: true },
      { licenseCodes: ["A", "B", "C"] },
      { has_co: true },
      {},
    ];
    for (const row of rows) {
      const r = breakdownScore(row, fakeRule, fakeKpi);
      const sum = Math.round((r.baseAndItems + r.licenses + r.co) * 100) / 100;
      expect(sum).toBeCloseTo(Math.round(r.total * 100) / 100, 5);
    }
  });

  it("row khong bi thay doi sau khi tinh (khong mutate input)", () => {
    const row = { licenseCodes: ["ZB02"], has_co: true, licenseManualCount: 2, co: "x" };
    const snapshot = JSON.stringify(row);
    breakdownScore(row, fakeRule, fakeKpi);
    expect(JSON.stringify(row)).toBe(snapshot);
  });

  it("computeKPI that + bo quy tac mac dinh: row 1 ma giay phep duoc tinh -> licenses bang dung diem ma do", () => {
    // ZB02 co diem rieng trong bo mac dinh (codePoints). Lay dung gia tri tu DEFAULT_RULES.
    const entry = (DEFAULT_RULES.license?.codePoints || []).find((e) => e.code === "ZB02");
    const expected = entry ? Number(entry.points) : Number(DEFAULT_RULES.license?.defaultPoints || 0);
    const row = { loaiHinh: "E11", num_items: 1, licenseCodes: ["ZB02"] };
    const result = breakdownScore(row, DEFAULT_RULES, computeKPI);
    expect(result.licenses).toBeCloseTo(expected, 5);
  });

  it("computeKPI that: manual_license_count cung bi loai bo khi tinh phan khong-giay-phep", () => {
    const row = { loaiHinh: "E11", num_items: 1, manual_license_count: 5 };
    const result = breakdownScore(row, DEFAULT_RULES, computeKPI);
    expect(result.licenses).toBeCloseTo(result.total - result.baseAndItems, 5);
    // manual count 5 phai dong gop vao licenses, khong de lai trong baseAndItems
    expect(result.baseAndItems).toBeLessThan(result.total);
    expect(result.licenses).toBeGreaterThan(0);
  });

  it("computeKPI that: truong co text 'co' bi loai bo khi tinh phan khong-C/O", () => {
    const row = { loaiHinh: "E11", num_items: 1, co: "co" };
    const result = breakdownScore(row, DEFAULT_RULES, computeKPI);
    expect(result.co).toBeGreaterThan(0);
    expect(result.baseAndItems + result.licenses).toBeCloseTo(Math.round((result.total - result.co) * 100) / 100, 1);
  });
});
