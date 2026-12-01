import { describe, expect, it } from "vitest";

import { computeLicenseSnapshot } from "../packages/domain/src/licenseSummary.js";
import { computeKPI as computeKpiDomain } from "../packages/domain/src/reportingKpiComputation.js";
import { computeKPI as computeKpiRulesJs } from "../src/lib/rules.js";
import { buildReportData } from "../packages/domain/src/reportingLegacyMath.js";

// Bang 3.4 cua design.md spec kpi-reconcile-and-rules: dong da dong dau (licenseReconciled === true)
// duoc tin - licenseCodes da chi giu ma con lai, khong ap loai tru cua quy tac lan nua.
// Quy tac cua bang: defaultPoints 1, exclude.codes ['AA01'], khong nhom (diem chi gom diem giay phep).
const RULES = {
  groups: {},
  license: { defaultPoints: 1, codePoints: [], exclude: { codes: ["AA01"], agencies: [] } },
  bonuses: { co: { enabled: false, points: 0, perLine: 0 } },
};

const rows = {
  1: { licenses: 1, licenseSourceCodes: ["AA01"], licenseCodes: ["AA01"], licenseExcludedCodes: [] },
  2: { licenses: 2, licenseSourceCodes: ["AA01", "BB02"], licenseCodes: ["AA01", "BB02"] },
  3: { licenses: 3 },
  4: { licenses: 0, licenseSourceCodes: ["AA01"], licenseCodes: [], licenseExcludedCodes: ["AA01"], licenseReconciled: true },
  5: { licenses: 1, licenseSourceCodes: ["AA01"], licenseCodes: ["AA01"], licenseExcludedCodes: [], licenseReconciled: true },
  6: { licenses: 0, licenseSourceCodes: ["CC03"], licenseCodes: [], licenseExcludedCodes: ["CC03"], licenseReconciled: true },
  7: { licenseManualCount: 5, licenseSourceCodes: ["AA01"] },
};

const expected = {
  1: { snapshot: 0, kpi: 0 },
  2: { snapshot: 1, kpi: 1 },
  3: { snapshot: 3, kpi: 3 },
  4: { snapshot: 0, kpi: 0 },
  5: { snapshot: 1, kpi: 1 },
  6: { snapshot: 0, kpi: 0 },
  7: { snapshot: 5, kpi: 5 },
};

describe("bang 3.4: computeLicenseSnapshot includedCount", () => {
  for (const n of [1, 2, 3, 4, 5, 6, 7]) {
    it(`dong ${n}: includedCount = ${expected[n].snapshot}`, () => {
      expect(computeLicenseSnapshot(rows[n], RULES).includedCount).toBe(expected[n].snapshot);
    });
  }
});

describe("bang 3.4: computeKPI cua reportingKpiComputation.js", () => {
  for (const n of [1, 2, 3, 4, 5, 6, 7]) {
    it(`dong ${n}: kpi = ${expected[n].kpi}`, () => {
      expect(computeKpiDomain(rows[n], RULES)).toBe(expected[n].kpi);
    });
  }
});

describe("bang 3.4: computeKPI cua src/lib/rules.js", () => {
  for (const n of [1, 2, 3, 4, 5, 6, 7]) {
    it(`dong ${n}: kpi = ${expected[n].kpi}`, () => {
      expect(computeKpiRulesJs(rows[n], RULES)).toBe(expected[n].kpi);
    });
  }
});

// Duong bao cao that (design 3.4, doan cuoi): dong 5 va 6 mang licenseReconciled: true.
const REPORT_RULES = {
  id: "r",
  name: "r",
  groups: { g1: { key: "g1", title: "G1", codes: ["A11"], base: 1, perItem: 0, tiers: [] } },
  license: { defaultPoints: 1, codePoints: [], exclude: { codes: ["AA01"], agencies: [] } },
  bonuses: { co: { enabled: false, points: 0, perLine: 0 } },
};
const BASE = { date: "2026-11-10", loai_hinh: "A11", num_items: 1, nhan_vien: "NV A", team: "To 1", mst: "0999000021" };

describe("buildReportData: dong da dong dau duoc tin", () => {
  const report = (row) =>
    buildReportData([{ ...BASE, ...row }], { roster: [], rules: REPORT_RULES, from: "2026-11-01", to: "2026-11-30" });

  it("dong 5 (da dong dau, quy tac cu chua loai AA01): 1 giay phep, kpi = base + 1", () => {
    const data = report({ so_tk: "999000000021", ...rows[5] });
    expect(data.rows[0].licenses).toBe(1);
    expect(data.rows[0].kpi).toBe(2);
  });

  it("dong 6 (da dong dau, quy tac cu loai CC03): 0 giay phep, kpi chi gom base", () => {
    const data = report({ so_tk: "999000000022", ...rows[6] });
    expect(data.rows[0].licenses).toBe(0);
    expect(data.rows[0].kpi).toBe(1);
  });
});
