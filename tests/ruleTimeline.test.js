import { describe, expect, it } from "vitest";

import {
  applyPlannedEntry,
  isYmd,
  normalizeRuleTimeline,
  planSupersede,
  resolveRuleEntry,
  resolveRuleForDate,
  ruleTimelineKey,
  timelinePeriods,
  vietnamYmd,
} from "../packages/domain/src/ruleTimeline.js";

// Bảng của design mục 3 (spec kpi-date-effective-scoring). Các mốc dựng tay, id là chuỗi.
const entry = (id, effectiveFrom, savedAt = "2026-12-04T10:00:00.000Z") => ({
  id,
  effectiveFrom,
  ruleSetId: "rule-v2",
  ruleVersion: Number(id),
  ruleName: "Rule v2",
  action: effectiveFrom === null ? "baseline" : "save",
  actor: "admin",
  savedAt,
  rules: { id: "rule-v2", version: Number(id) },
});

const B = entry("1", null);
const E2 = entry("5", "2026-12-10");
const E3 = entry("9", "2027-01-01");
const T = [B, E2, E3];

describe("isYmd", () => {
  it("nhận ngày thật dạng yyyy-mm-dd, từ chối ngày không tồn tại và dạng khác", () => {
    expect(isYmd("2026-12-10")).toBe(true);
    expect(isYmd("2024-02-29")).toBe(true);
    expect(isYmd("2026-02-30")).toBe(false);
    expect(isYmd("2026-13-01")).toBe(false);
    expect(isYmd("10/12/2026")).toBe(false);
    expect(isYmd("")).toBe(false);
    expect(isYmd(null)).toBe(false);
  });
});

describe("vietnamYmd", () => {
  it("17:30 UTC đã sang ngày hôm sau ở Việt Nam", () => {
    expect(vietnamYmd(new Date("2026-12-04T17:30:00Z"))).toBe("2026-12-05");
  });
  it("16:59:59 UTC vẫn là ngày hôm đó ở Việt Nam", () => {
    expect(vietnamYmd(new Date("2026-12-04T16:59:59Z"))).toBe("2026-12-04");
  });
});

describe("resolveRuleEntry", () => {
  it.each([
    ["2026-09-04", B],
    ["2026-12-09", B],
    ["2026-12-10", E2],
    ["2026-12-31", E2],
    ["2027-01-01", E3],
    ["2030-05-05", E3],
  ])("ngày %s dùng mốc đúng", (ymd, expected) => {
    expect(resolveRuleEntry(T, ymd)).toBe(expected);
  });

  it("ngày rỗng hoặc không hợp lệ: không có mốc", () => {
    expect(resolveRuleEntry(T, "")).toBeNull();
    expect(resolveRuleEntry(T, "2026-13-01")).toBeNull();
  });

  it("lịch rỗng: không có mốc", () => {
    expect(resolveRuleEntry([], "2026-12-10")).toBeNull();
  });

  it("không có mốc gốc và ngày trước mọi mốc: dùng mốc sớm nhất", () => {
    expect(resolveRuleEntry([E2], "2026-12-01")).toBe(E2);
  });

  it("chỉ có mốc gốc: mọi ngày dùng mốc gốc", () => {
    expect(resolveRuleEntry([B], "2027-06-01")).toBe(B);
  });
});

describe("resolveRuleForDate", () => {
  it("trả quy tắc của mốc, không có mốc thì trả quy tắc dự phòng", () => {
    const fallback = { id: "fallback" };
    expect(resolveRuleForDate(T, "2026-12-15", fallback)).toBe(E2.rules);
    expect(resolveRuleForDate([], "2026-12-15", fallback)).toBe(fallback);
    expect(resolveRuleForDate(T, "", fallback)).toBe(fallback);
  });
});

describe("planSupersede", () => {
  it.each([
    ["2026-12-20", ["9"]],
    ["2026-12-10", ["5", "9"]],
    ["2026-11-01", ["5", "9"]],
    ["2027-02-01", []],
  ])("lưu từ ngày %s thay các mốc %j", (from, expected) => {
    expect(planSupersede(T, from)).toEqual(expected);
  });
});

describe("normalizeRuleTimeline", () => {
  it("sắp theo ngày bắt đầu, mốc gốc trước", () => {
    expect(normalizeRuleTimeline([E3, B, E2])).toEqual([B, E2, E3]);
  });

  it("hai mốc cùng ngày: giữ mốc lưu sau", () => {
    const earlier = entry("5", "2026-12-10", "2026-12-04T10:00:00.000Z");
    const later = entry("6", "2026-12-10", "2026-12-04T11:00:00.000Z");
    expect(normalizeRuleTimeline([later, earlier])).toEqual([later]);
  });

  it("mốc thiếu quy tắc hoặc ngày sai dạng bị bỏ", () => {
    const noRules = { ...entry("7", "2026-12-12"), rules: undefined };
    const badDate = entry("8", "10/12/2026");
    expect(normalizeRuleTimeline([B, noRules, badDate])).toEqual([B]);
  });

  it("đầu vào không phải mảng: lịch rỗng", () => {
    expect(normalizeRuleTimeline(null)).toEqual([]);
  });

  it("không sửa mảng đầu vào", () => {
    const input = [E3, B, E2];
    normalizeRuleTimeline(input);
    expect(input).toEqual([E3, B, E2]);
  });
});

describe("applyPlannedEntry", () => {
  it("bỏ các mốc bị thay và thêm mốc mới (xem trước phía trình duyệt)", () => {
    const planned = entry("draft", "2026-12-01");
    expect(applyPlannedEntry(T, planned)).toEqual([B, planned]);
  });
});

describe("ruleTimelineKey", () => {
  it("nối id theo thứ tự lịch; lịch rỗng là chuỗi rỗng", () => {
    expect(ruleTimelineKey(T)).toBe("1,5,9");
    expect(ruleTimelineKey([])).toBe("");
  });
});

describe("timelinePeriods", () => {
  it("mỗi mốc kéo dài tới ngày trước mốc kế tiếp; mốc cuối không có ngày kết thúc", () => {
    expect(timelinePeriods(T)).toEqual([
      { from: null, to: "2026-12-09", entry: B },
      { from: "2026-12-10", to: "2026-12-31", entry: E2 },
      { from: "2027-01-01", to: null, entry: E3 },
    ]);
  });
});
