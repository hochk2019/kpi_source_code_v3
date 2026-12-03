import { describe, expect, it } from "vitest";

import { buildReportData } from "../packages/domain/src/reportingLegacyMath.js";

// Spec kpi-date-effective-scoring task B1: moi dong to khai tinh diem theo bo quy tac
// co hieu luc o ngay cua dong do (bang test trong tasks.md, vi du muc 7 design).

function rulesWithLicense(points, extra = {}) {
  return {
    id: "r",
    name: "r",
    groups: {},
    license: { defaultPoints: 0, codePoints: [{ code: "ZZT1", points }], exclude: { codes: [], agencies: [] } },
    bonuses: { co: { enabled: false, points: 0, perLine: 0 } },
    ...extra,
  };
}

const RULES_V10 = rulesWithLicense(0.4);
const RULES_V11 = rulesWithLicense(0.5);
const RULES_V12 = rulesWithLicense(0.6);

function row(soTk, date) {
  return {
    so_tk: soTk,
    date,
    loai_hinh: "XX99",
    num_items: 1,
    licenses: 1,
    licenseSourceCodes: ["ZZT1"],
    licenseCodes: ["ZZT1"],
    nhan_vien: "NV A",
    team: "To 1",
    mst: "0999000021",
  };
}

const ROW_A = row("999000000101", "2026-11-20");
const ROW_B = row("999000000102", "2026-12-15");

function entry(id, effectiveFrom, rules) {
  return {
    id,
    effectiveFrom,
    ruleSetId: rules.id,
    ruleVersion: 1,
    ruleName: rules.name,
    action: "save",
    actor: "tester",
    savedAt: "2026-12-20T00:00:00.000Z",
    rules,
  };
}

const BASELINE_V10 = entry("1", null, RULES_V10);
const FROM_1210_V11 = entry("2", "2026-12-10", RULES_V11);
const FROM_1201_V12 = entry("3", "2026-12-01", RULES_V12);

function kpiBySoTk(data) {
  const map = new Map();
  for (const item of data.rows) map.set(item.so_tk, item.kpi);
  return map;
}

describe("buildReportData voi ruleTimeline (B1)", () => {
  it("khong co timeline: moi dong tinh theo bo quy tac hien hanh, ruleMode single", () => {
    const data = buildReportData([ROW_A, ROW_B], { roster: [], rules: RULES_V10 });
    const kpi = kpiBySoTk(data);
    expect(kpi.get(ROW_A.so_tk)).toBe(0.4);
    expect(kpi.get(ROW_B.so_tk)).toBe(0.4);
    expect(data.ruleMode).toBe("single");
    expect(data.rulePeriodsInRange).toBe(0);
  });

  it("baseline 0.4 + moc tu 2026-12-10 la 0.5: A truoc moc giu 0.4, B sau moc huong 0.5", () => {
    const data = buildReportData([ROW_A, ROW_B], {
      roster: [],
      rules: RULES_V11,
      ruleTimeline: [BASELINE_V10, FROM_1210_V11],
    });
    const kpi = kpiBySoTk(data);
    expect(kpi.get(ROW_A.so_tk)).toBe(0.4);
    expect(kpi.get(ROW_B.so_tk)).toBe(0.5);
    expect(data.ruleMode).toBe("timeline");
    expect(data.rulePeriodsInRange).toBe(2);
  });

  it("gioi han ky bao cao 2026-12-11..31: A bi loc ra, B giu 0.5, chi 1 khoang hieu luc cham vao ky", () => {
    const data = buildReportData([ROW_A, ROW_B], {
      roster: [],
      rules: RULES_V11,
      ruleTimeline: [BASELINE_V10, FROM_1210_V11],
      from: "2026-12-11",
      to: "2026-12-31",
    });
    const kpi = kpiBySoTk(data);
    expect(kpi.has(ROW_A.so_tk)).toBe(false);
    expect(kpi.get(ROW_B.so_tk)).toBe(0.5);
    expect(data.ruleMode).toBe("timeline");
    expect(data.rulePeriodsInRange).toBe(1);
  });

  it("baseline 0.4 + moc tu 2026-12-01 la 0.6: B huong 0.6, A van 0.4", () => {
    const data = buildReportData([ROW_A, ROW_B], {
      roster: [],
      rules: RULES_V12,
      ruleTimeline: [BASELINE_V10, FROM_1201_V12],
    });
    const kpi = kpiBySoTk(data);
    expect(kpi.get(ROW_A.so_tk)).toBe(0.4);
    expect(kpi.get(ROW_B.so_tk)).toBe(0.6);
    expect(data.ruleMode).toBe("timeline");
    expect(data.rulePeriodsInRange).toBe(2);
  });

  it("2000 dong voi 2 moc: khong cham hon dang ke so voi khong timeline (bang cau hinh giay phep lon)", () => {
    const manyCodes = [];
    for (let index = 0; index < 2000; index += 1) {
      manyCodes.push({ code: "C" + String(index).padStart(4, "0"), points: 0.1 });
    }
    const bigLicense = { defaultPoints: 0, codePoints: [{ code: "ZZT1", points: 0.4 }, ...manyCodes], exclude: { codes: [], agencies: [] } };
    const bigRules = { ...RULES_V10, license: bigLicense };
    const bigBaseline = entry("1", null, bigRules);
    const bigFrom = entry("2", "2026-12-10", bigRules);

    const rows = [];
    for (let index = 0; index < 2000; index += 1) {
      rows.push(row("999000" + String(100000 + index), index % 2 === 0 ? "2026-11-20" : "2026-12-15"));
    }

    const run = (options) => {
      const started = performance.now();
      buildReportData(rows, { roster: [], rules: bigRules, ...options });
      return performance.now() - started;
    };

    const absentMs = run({});
    const timelineMs = run({ ruleTimeline: [bigBaseline, bigFrom] });
    expect(timelineMs).toBeLessThan(absentMs * 1.5 + 50);
  });
});
