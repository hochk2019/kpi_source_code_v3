import { describe, expect, it } from "vitest";

import { computeLicenseSnapshot } from "../packages/domain/src/licenseSummary.js";
import {
  applyLicenseReconcileToRecord,
  licenseReconcileState,
  reconcileLicenseCodes,
  ruleStampOf,
} from "../packages/domain/src/licenseReconcile.js";

// Bộ quy tắc của bảng 3.1 trong design.md của spec kpi-reconcile-and-rules.
const RULES = {
  license: {
    exclude: {
      codes: ["AA01"],
      agencies: [{ agency: "HQ BAC NINH", codes: ["BB02"] }],
    },
  },
};

describe("ruleStampOf", () => {
  it("ghép id@updatedAt", () => {
    expect(ruleStampOf({ id: "r", updatedAt: "2026-12-01T00:00:00.000Z" })).toBe(
      "r@2026-12-01T00:00:00.000Z",
    );
  });

  it("trả rỗng khi không có id", () => {
    expect(ruleStampOf(null)).toBe("");
    expect(ruleStampOf({})).toBe("");
  });
});

describe("reconcileLicenseCodes: bảng 3.1", () => {
  const cases = [
    { n: 1, sourceCodes: [], agencyText: "", included: [], excluded: [], rules: RULES },
    { n: 2, sourceCodes: ["CC03"], agencyText: "", included: ["CC03"], excluded: [], rules: RULES },
    { n: 3, sourceCodes: ["AA01"], agencyText: "", included: [], excluded: ["AA01"], rules: RULES },
    { n: 4, sourceCodes: ["aa01", " AA01 ", "CC03"], agencyText: "", included: ["CC03"], excluded: ["AA01"], rules: RULES },
    { n: 5, sourceCodes: ["BB02", "CC03"], agencyText: "HQ Bac Ninh", included: ["CC03"], excluded: ["BB02"], rules: RULES },
    { n: 6, sourceCodes: ["BB02", "CC03"], agencyText: "HQ Ha Noi", included: ["BB02", "CC03"], excluded: [], rules: RULES },
    { n: 7, sourceCodes: ["BB02"], agencyText: "HQ Ha Noi, HQ Bac Ninh", included: [], excluded: ["BB02"], rules: RULES },
    { n: 8, sourceCodes: ["AA01", "BB02", "CC03"], agencyText: "HQ Bac Ninh", included: ["CC03"], excluded: ["AA01", "BB02"], rules: RULES },
    { n: 9, sourceCodes: ["CC03"], agencyText: "", included: ["CC03"], excluded: [], rules: null },
  ];
  for (const c of cases) {
    it(`dòng ${c.n}`, () => {
      const result = reconcileLicenseCodes({ sourceCodes: c.sourceCodes, agencyText: c.agencyText }, c.rules);
      expect(result.includedCodes).toEqual(c.included);
      expect(result.excludedCodes).toEqual(c.excluded);
    });
  }

  it("R1.2: khớp computeLicenseSnapshot với 50 tập con ngẫu nhiên (seed cố định)", () => {
    // mulberry32 — bộ sinh ngẫu nhiên xác định, không cần dependency.
    let seed = 42;
    const rand = () => {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const pool = ["AA01", "BB02", "CC03", "DD04"];
    for (let i = 0; i < 50; i += 1) {
      const subset = pool.filter(() => rand() < 0.5);
      const mine = reconcileLicenseCodes({ sourceCodes: subset, agencyText: "HQ Bac Ninh" }, RULES);
      const theirs = computeLicenseSnapshot({ licenseSourceCodes: subset, agency: "HQ Bac Ninh" }, RULES);
      expect(mine.excludedCodes).toEqual(theirs.excludedCodes);
    }
  });
});

describe("licenseReconcileState: bảng 3.3", () => {
  const base = { activeStamp: "r@2", activeApplyFrom: "2026-11-01" };
  const cases = [
    { sourceCount: 0, stamp: "", reviewed: false, declaredAt: "2026-11-10", expected: "none" },
    { sourceCount: 0, stamp: "r@2", reviewed: false, declaredAt: "2026-11-10", expected: "none" },
    { sourceCount: 2, stamp: "manual", reviewed: false, declaredAt: "2026-11-10", expected: "manual" },
    { sourceCount: 2, stamp: "r@2", reviewed: true, declaredAt: "2026-11-10", expected: "current" },
    { sourceCount: 2, stamp: "r@1", reviewed: true, declaredAt: "2026-11-10", expected: "frozen" },
    { sourceCount: 2, stamp: "r@1", reviewed: false, declaredAt: "2026-10-31", expected: "frozen" },
    { sourceCount: 2, stamp: "r@1", reviewed: false, declaredAt: "2026-11-01", expected: "stale" },
    { sourceCount: 2, stamp: "", reviewed: false, declaredAt: "2026-10-01", expected: "stale" },
    { sourceCount: 2, stamp: "", reviewed: true, declaredAt: "2026-11-10", expected: "stale" },
    { sourceCount: 2, stamp: "r@1", reviewed: false, declaredAt: "2026-10-31", activeApplyFrom: "", expected: "stale" },
    { sourceCount: 2, stamp: "r@2", reviewed: false, declaredAt: "2026-11-10", activeStamp: "", expected: "stale" },
  ];
  cases.forEach((c, index) => {
    it(`dòng ${index + 1}: ${c.expected}`, () => {
      const state = licenseReconcileState({
        sourceCount: c.sourceCount,
        stamp: c.stamp,
        activeStamp: c.activeStamp !== undefined ? c.activeStamp : base.activeStamp,
        reviewed: c.reviewed,
        declaredAt: c.declaredAt,
        activeApplyFrom: c.activeApplyFrom !== undefined ? c.activeApplyFrom : base.activeApplyFrom,
      });
      expect(state).toBe(c.expected);
    });
  });
});

describe("applyLicenseReconcileToRecord", () => {
  it("ghi đủ các biệt danh mà các store đọc", () => {
    const result = applyLicenseReconcileToRecord(
      { licenses: 2 },
      { sourceCodes: ["A", "B"], includedCodes: ["B"], excludedCodes: ["A"] },
    );
    expect(result.licenses).toBe(1);
    expect(result.license_count).toBe(1);
    expect(result.so_luong_gp).toBe(1);
    expect(result.licenseManualCount).toBeUndefined();
    expect(result.licenseReconciled).toBe(true);
    expect(result.licenseCodes).toEqual(["B"]);
    expect(result.licenseExcludedCodes).toEqual(["A"]);
    expect(result.licenseSourceCodes).toEqual(["A", "B"]);
  });

  it("không có mã gốc: trả nguyên bản ghi", () => {
    const input = { licenses: 2, so_tk: "x" };
    const result = applyLicenseReconcileToRecord(input, { sourceCodes: [], includedCodes: [], excludedCodes: [] });
    expect(result).toEqual(input);
  });
});
