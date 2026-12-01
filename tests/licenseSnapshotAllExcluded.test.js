import { describe, expect, it } from "vitest";

import { computeLicenseSnapshot } from "../packages/domain/src/licenseSummary.js";
import { buildReportData } from "../packages/domain/src/reportingLegacyMath.js";

// Hồi quy F3 (spec kpi-reconcile-and-rules): tờ khai có MỌI mã giấy phép bị quy tắc loại trừ
// nhưng chưa từng đối chiếu thì báo cáo vẫn đếm số giấy phép theo con số gốc đã lưu.
const RULES = {
  id: "r",
  name: "r",
  groups: { g1: { key: "g1", title: "G1", codes: ["A11"], base: 1, perItem: 0, tiers: [] } },
  license: { defaultPoints: 0.5, codePoints: [], exclude: { codes: ["AA01"], agencies: [] } },
  bonuses: { co: { enabled: false, points: 0, perLine: 0 } },
};
const BASE = { date: "2026-11-10", loai_hinh: "A11", num_items: 1, nhan_vien: "NV A", team: "To 1", mst: "0999000021" };

describe("computeLicenseSnapshot: số giấy phép sau loại trừ", () => {
  it("mọi mã bị loại trừ, chưa đối chiếu: 0 giấy phép (không lấy lại con số gốc đã lưu)", () => {
    const row = { licenses: 1, licenseSourceCodes: ["AA01"], licenseCodes: ["AA01"], licenseExcludedCodes: [] };
    const snapshot = computeLicenseSnapshot(row, RULES);
    expect(snapshot.excludedCodes).toEqual(["AA01"]);
    expect(snapshot.includedCodes).toEqual([]);
    expect(snapshot.includedCount).toBe(0);
  });

  it("chỉ một phần mã bị loại trừ: đếm số mã còn lại", () => {
    const row = { licenses: 2, licenseSourceCodes: ["AA01", "BB02"], licenseCodes: ["AA01", "BB02"] };
    expect(computeLicenseSnapshot(row, RULES).includedCount).toBe(1);
  });

  it("không có mã nào, chỉ có con số nhập tay: giữ con số đó", () => {
    expect(computeLicenseSnapshot({ licenses: 3 }, RULES).includedCount).toBe(3);
  });

  it("có số giấy phép sửa tay (licenseManualCount): con số sửa tay thắng", () => {
    const row = { licenseManualCount: 5, licenseSourceCodes: ["AA01"], licenseCodes: ["AA01"] };
    expect(computeLicenseSnapshot(row, RULES).includedCount).toBe(5);
  });
});

describe("buildReportData: tờ khai có mọi mã giấy phép bị loại trừ", () => {
  const report = (row) =>
    buildReportData([{ ...BASE, ...row }], { roster: [], rules: RULES, from: "2026-11-01", to: "2026-11-30" });

  it("chưa đối chiếu: báo cáo ghi 0 giấy phép, điểm KPI chỉ gồm điểm cơ bản", () => {
    const data = report({
      so_tk: "999000000011",
      licenses: 1,
      licenseSourceCodes: ["AA01"],
      licenseCodes: ["AA01"],
      licenseExcludedCodes: [],
    });
    expect(data.rows[0].licenses).toBe(0);
    expect(data.summary.licenses).toBe(0);
    expect(data.rows[0].kpi).toBe(1);
  });

  it("đã đối chiếu: cùng kết quả với tờ chưa đối chiếu", () => {
    const data = report({
      so_tk: "999000000013",
      licenses: 0,
      licenseSourceCodes: ["AA01"],
      licenseCodes: [],
      licenseExcludedCodes: ["AA01"],
    });
    expect(data.rows[0].licenses).toBe(0);
    expect(data.rows[0].kpi).toBe(1);
  });
});
