import { describe, expect, it } from "vitest";

import {
  PERIOD_PRESETS,
  activePreset,
  canShiftNext,
  describePeriod,
  presetPatch,
  shiftPeriod,
  validateCustomRange,
} from "../src/components/declarations/model/period.js";

const TODAY = new Date(2026, 11, 7); // 07/12/2026
const url = (patch) => ({ range: "month", month: "", from: "", to: "", ...patch });

describe("bộ chọn kỳ trang Tờ khai — model/period.js", () => {
  it("danh sách lọc nhanh dùng chung từ vựng với Báo cáo KPI, không có mục Tùy chỉnh", () => {
    expect(PERIOD_PRESETS.map((p) => p.label)).toEqual([
      "Tuần này", "Tuần trước", "Tháng này", "Tháng trước", "Quý này", "Quý trước", "Năm nay", "Năm trước", "Tất cả",
    ]);
  });

  describe("describePeriod", () => {
    it.each([
      [url({}), "month", "Tháng 12/2026"],
      [url({ month: "2026-11" }), "month", "Tháng 11/2026"],
      [url({ range: "custom", from: "2026-11-01", to: "2026-11-30" }), "month", "Tháng 11/2026"],
      [url({ range: "custom", from: "2026-10-01", to: "2026-12-31" }), "quarter", "Quý 4/2026"],
      [url({ range: "custom", from: "2026-01-01", to: "2026-03-31" }), "quarter", "Quý 1/2026"],
      [url({ range: "custom", from: "2025-01-01", to: "2025-12-31" }), "year", "Năm 2025"],
      [url({ range: "custom", from: "2026-11-03", to: "2026-11-20" }), "custom", "03/11/2026 – 20/11/2026"],
      [url({ range: "all" }), "all", "Mọi thời gian"],
    ])("%o → %s %s", (state, unit, label) => {
      expect(describePeriod(state, TODAY)).toEqual({ unit, label });
    });
  });

  describe("presetPatch", () => {
    it.each([
      ["this_month", { range: "month", month: "", from: "", to: "" }],
      ["last_month", { range: "month", month: "2026-11", from: "", to: "" }],
      ["this_quarter", { range: "custom", month: "", from: "2026-10-01", to: "2026-12-31" }],
      ["last_quarter", { range: "custom", month: "", from: "2026-07-01", to: "2026-09-30" }],
      ["this_year", { range: "custom", month: "", from: "2026-01-01", to: "2026-12-31" }],
      ["last_year", { range: "custom", month: "", from: "2025-01-01", to: "2025-12-31" }],
      ["this_week", { range: "custom", month: "", from: "2026-12-07", to: "2026-12-13" }],
      ["all_time", { range: "all", month: "", from: "", to: "" }],
    ])("%s", (option, patch) => {
      expect(presetPatch(option, TODAY)).toEqual(patch);
    });
  });

  describe("activePreset", () => {
    it.each([
      [url({}), "this_month"],
      [url({ month: "2026-12" }), "this_month"],
      [url({ month: "2026-11" }), "last_month"],
      [url({ range: "custom", from: "2026-10-01", to: "2026-12-31" }), "this_quarter"],
      [url({ range: "custom", from: "2025-01-01", to: "2025-12-31" }), "last_year"],
      [url({ range: "all" }), "all_time"],
      [url({ range: "custom", from: "2026-11-03", to: "2026-11-20" }), ""],
      [url({ month: "2026-05" }), ""],
    ])("%o → %s", (state, option) => {
      expect(activePreset(state, TODAY)).toBe(option);
    });
  });

  describe("shiftPeriod — mũi tên trái/phải đi theo đơn vị đang xem", () => {
    it.each([
      [url({ month: "2026-11" }), 1, { range: "month", month: "2026-12", from: "", to: "" }],
      [url({}), -1, { range: "month", month: "2026-11", from: "", to: "" }],
      [url({ month: "2026-01" }), -1, { range: "month", month: "2025-12", from: "", to: "" }],
      [url({ range: "custom", from: "2026-10-01", to: "2026-12-31" }), -1, { range: "custom", month: "", from: "2026-07-01", to: "2026-09-30" }],
      [url({ range: "custom", from: "2026-01-01", to: "2026-03-31" }), -1, { range: "custom", month: "", from: "2025-10-01", to: "2025-12-31" }],
      [url({ range: "custom", from: "2025-01-01", to: "2025-12-31" }), 1, { range: "custom", month: "", from: "2026-01-01", to: "2026-12-31" }],
    ])("%o %d", (state, delta, patch) => {
      expect(shiftPeriod(state, delta, TODAY)).toEqual(patch);
    });

    it("khoảng ngày tự chọn và Mọi thời gian không có mũi tên", () => {
      expect(shiftPeriod(url({ range: "custom", from: "2026-11-03", to: "2026-11-20" }), 1, TODAY)).toBeNull();
      expect(shiftPeriod(url({ range: "all" }), -1, TODAY)).toBeNull();
    });
  });

  describe("canShiftNext — không đi tới kỳ chưa bắt đầu", () => {
    it.each([
      [url({}), false],
      [url({ month: "2026-11" }), true],
      [url({ range: "custom", from: "2026-10-01", to: "2026-12-31" }), false],
      [url({ range: "custom", from: "2026-07-01", to: "2026-09-30" }), true],
      [url({ range: "custom", from: "2026-01-01", to: "2026-12-31" }), false],
      [url({ range: "custom", from: "2025-01-01", to: "2025-12-31" }), true],
      [url({ range: "all" }), false],
    ])("%o → %s", (state, expected) => {
      expect(canShiftNext(state, TODAY)).toBe(expected);
    });
  });

  describe("validateCustomRange — cùng câu báo lỗi với máy chủ (design 3.2)", () => {
    it.each([
      ["", "2026-11-01", "Khoảng ngày không hợp lệ."],
      ["2026-11-01", "", "Khoảng ngày không hợp lệ."],
      ["2026-11-10", "2026-11-01", "Ngày kết thúc phải sau hoặc bằng ngày bắt đầu."],
      ["2025-01-01", "2026-12-01", "Khoảng ngày tối đa 366 ngày."],
      ["2024-01-01", "2024-12-31", ""],
      ["2026-11-10", "2026-11-10", ""],
    ])("%s → %s", (from, to, message) => {
      expect(validateCustomRange(from, to)).toBe(message);
    });
  });
});
