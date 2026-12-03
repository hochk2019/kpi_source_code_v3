import { describe, expect, it } from "vitest";

import { buildTimelineRows } from "@/components/rules-editor/model/ruleTimelineRows.js";

// Bang test cua task C4 (.kiro/specs/kpi-date-effective-scoring/tasks.md):
// timelinePeriods(T) -> hang hien thi moi nhat truoc: "Từ 01/01/2027 · nay",
// "Từ 10/12/2026 đến 31/12/2026", "Từ đầu đến 09/12/2026"; lich rong -> khong co muc.
function entry(id, effectiveFrom, extra = {}) {
  return {
    id,
    effectiveFrom,
    ruleSetId: "rule-v2",
    ruleVersion: 10,
    ruleName: "Bộ mặc định",
    action: "save",
    actor: "lan",
    savedAt: "2026-12-20T09:30:00.000Z",
    rules: {},
    ...extra,
  };
}

describe("buildTimelineRows — model hien thi cua muc Lich ap dung (design 6.5)", () => {
  it("lich rong tra ve mang rong (muc bi an)", () => {
    expect(buildTimelineRows([])).toEqual([]);
    expect(buildTimelineRows(null)).toEqual([]);
    expect(buildTimelineRows(undefined)).toEqual([]);
  });

  it("moi nhat xep truoc, nhan khoang dung bang test cua spec", () => {
    const timeline = [
      entry("1", null, { ruleVersion: 10 }),
      entry("5", "2026-12-10", { ruleVersion: 11 }),
      entry("9", "2027-01-01", { ruleVersion: 12 }),
    ];
    const rows = buildTimelineRows(timeline);
    expect(rows.map((row) => row.periodLabel)).toEqual([
      "Từ 01/01/2027 · nay",
      "Từ 10/12/2026 đến 31/12/2026",
      "Từ đầu đến 09/12/2026",
    ]);
  });

  it("moi hang mang ten bo, phien ban, nguoi luu va thoi diem luu cua dung moc", () => {
    const timeline = [
      entry("1", null, { ruleVersion: 10, ruleName: "Bộ gốc", actor: "lan" }),
      entry("5", "2026-12-10", { ruleVersion: 11, ruleName: "Bộ gốc", actor: "minh", savedAt: "2026-12-19T02:00:00.000Z" }),
    ];
    const rows = buildTimelineRows(timeline);
    expect(rows).toHaveLength(2);
    expect(rows[0].id).toBe("5");
    expect(rows[0].ruleLabel).toBe("Bộ gốc · phiên bản 11");
    expect(rows[0].actor).toBe("minh");
    expect(rows[0].savedAt).toBe("2026-12-19T02:00:00.000Z");
    expect(rows[1].id).toBe("1");
    expect(rows[1].ruleLabel).toBe("Bộ gốc · phiên bản 10");
  });

  it("chi co moc goc: khoang mo la Tu dau · nay", () => {
    const rows = buildTimelineRows([entry("1", null)]);
    expect(rows).toHaveLength(1);
    expect(rows[0].periodLabel).toBe("Từ đầu · nay");
  });

  it("khong co moc goc: moc som nhat van hien tu ngay bat dau cua no", () => {
    const rows = buildTimelineRows([entry("5", "2026-12-10")]);
    expect(rows).toHaveLength(1);
    expect(rows[0].periodLabel).toBe("Từ 10/12/2026 · nay");
  });
});
