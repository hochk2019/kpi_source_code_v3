import { describe, expect, it } from "vitest";

import { buildDailyVolume, buildWeekdayVolume } from "../src/components/reporting/overview/volumeModel.js";

// Fixture V của design 6.4: 01/11/2026 (Chủ nhật) đến 08/11/2026, decls 0,10,12,14,16,18,4,0, kpi gấp đôi.
const V = ["01", "02", "03", "04", "05", "06", "07", "08"].map((day, index) => ({
  date: `2026-11-${day}`,
  decls: [0, 10, 12, 14, 16, 18, 4, 0][index],
  kpi: [0, 10, 12, 14, 16, 18, 4, 0][index] * 2,
}));

describe("buildDailyVolume — design 6.4", () => {
  it("dòng 1: tám cột, cuối tuần đúng ngày, thứ của 02 là 1, trung bình 14, đỉnh 18 ngày 06", () => {
    const result = buildDailyVolume(V, "decls");
    expect(result.bars).toHaveLength(8);
    expect(result.bars.map((bar) => [bar.date, bar.weekend])).toEqual([
      ["2026-11-01", true],
      ["2026-11-02", false],
      ["2026-11-03", false],
      ["2026-11-04", false],
      ["2026-11-05", false],
      ["2026-11-06", false],
      ["2026-11-07", true],
      ["2026-11-08", true],
    ]);
    expect(result.bars[1].weekday).toBe(1);
    expect(result.average).toBe(14);
    expect(result.peak).toEqual({ date: "2026-11-06", value: 18 });
    expect(result.truncated).toBe(false);
    expect(result.bars[1].decls).toBe(10);
    expect(result.bars[1].kpi).toBe(20);
  });

  it("dòng 2: theo điểm KPI, trung bình 28 và đỉnh 36", () => {
    const result = buildDailyVolume(V, "kpi");
    expect(result.average).toBe(28);
    expect(result.peak).toEqual({ date: "2026-11-06", value: 36 });
    expect(result.bars[1].value).toBe(20);
  });

  it("dòng 4: chuỗi rỗng thì không có cột, trung bình và đỉnh đều null", () => {
    expect(buildDailyVolume([], "decls")).toEqual({ bars: [], average: null, peak: null, truncated: false });
  });

  it("dòng 5: 100 ngày chỉ giữ 92 ngày cuối và báo truncated", () => {
    const many = Array.from({ length: 100 }, (_, index) => ({ date: `2026-01-${String((index % 28) + 1).padStart(2, "0")}`, decls: 1, kpi: 2 }));
    const result = buildDailyVolume(many, "decls");
    expect(result.bars).toHaveLength(92);
    expect(result.truncated).toBe(true);
    expect(result.bars[0].date).toBe(many[8].date);
  });

  it("dòng 6: hai ngày làm việc cùng giá trị thì đỉnh là ngày trước", () => {
    const result = buildDailyVolume(
      [
        { date: "2026-11-02", decls: 5, kpi: 0 },
        { date: "2026-11-03", decls: 5, kpi: 0 },
      ],
      "decls",
    );
    expect(result.peak).toEqual({ date: "2026-11-02", value: 5 });
  });

  it("dòng 7: ngày làm việc toàn 0 thì trung bình 0 và không có đỉnh", () => {
    const result = buildDailyVolume(
      [
        { date: "2026-11-02", decls: 0, kpi: 0 },
        { date: "2026-11-03", decls: 0, kpi: 0 },
      ],
      "decls",
    );
    expect(result.average).toBe(0);
    expect(result.peak).toBeNull();
  });

  it("cuối tuần không tính vào trung bình ngày làm việc", () => {
    const result = buildDailyVolume(
      [
        { date: "2026-11-07", decls: 100, kpi: 0 },
        { date: "2026-11-02", decls: 10, kpi: 0 },
      ],
      "decls",
    );
    expect(result.average).toBe(10);
    expect(result.peak).toEqual({ date: "2026-11-07", value: 100 });
  });
});

describe("buildWeekdayVolume — design 6.4 dòng 3", () => {
  it("bảy dòng Thứ Hai trước, đúng days/total/average", () => {
    const rows = buildWeekdayVolume(V, "decls");
    expect(rows).toHaveLength(7);
    expect(rows[0]).toEqual({ weekday: 1, days: 1, total: 10, average: 10 });
    expect(rows[4].average).toBe(18);
    expect(rows[5]).toEqual({ weekday: 6, days: 1, total: 4, average: 4 });
    expect(rows[6]).toEqual({ weekday: 7, days: 2, total: 0, average: 0 });
  });

  it("chuỗi rỗng vẫn trả bảy dòng 0", () => {
    const rows = buildWeekdayVolume([], "decls");
    expect(rows).toHaveLength(7);
    expect(rows.every((row) => row.days === 0 && row.total === 0 && row.average === 0)).toBe(true);
  });

  it("tổng và trung bình một chữ số thập phân; chỉ 92 ngày cuối khi quá dài", () => {
    const many = Array.from({ length: 100 }, () => ({ date: "2026-11-02", decls: 3.33, kpi: 0 }));
    const rows = buildWeekdayVolume(many, "decls");
    expect(rows[0].days).toBe(92);
    expect(rows[0].total).toBe(306.4);
    expect(rows[0].average).toBe(3.3);
  });
});
