import { describe, expect, it } from "vitest";

import { findRuleWarnings } from "@/components/rules-editor/model/ruleWarnings.js";

function baseRule() {
  return {
    groups: {
      group1: { key: "group1", title: "Nhóm 1", codes: ["E11", "A11"] },
      group2: { key: "group2", title: "Nhóm 2", codes: ["G13"] },
    },
    license: {
      defaultPoints: 0.3,
      codePoints: [{ code: "ZB02", points: 0.4 }],
      exclude: {
        codes: ["ZN02"],
        agencies: [{ agency: "G&B", codes: ["ZB02"] }],
      },
    },
  };
}

describe("findRuleWarnings", () => {
  it("mã nằm ở hai nhóm: cảnh báo code_in_two_groups với tên cả hai nhóm", () => {
    const rule = baseRule();
    rule.groups.group2.codes = ["G13", "A11"];
    const warnings = findRuleWarnings(rule, new Map());
    expect(warnings).toEqual([
      { kind: "code_in_two_groups", message: "Mã loại hình A11 nằm ở cả Nhóm 1 và Nhóm 2." },
    ]);
  });

  it("mã có trong tờ khai nhưng chưa thuộc nhóm nào: cảnh báo code_without_group kèm số tờ", () => {
    const counts = new Map([
      ["A11", 20],
      ["G13", 14],
    ]);
    // G13 thuộc Nhóm 2 nên không cảnh báo; thêm mã lạ X99 không ở nhóm nào.
    counts.set("X99", 14);
    const warnings = findRuleWarnings(baseRule(), counts);
    expect(warnings).toEqual([
      { kind: "code_without_group", message: "Mã loại hình X99 có trong 14 tờ khai nhưng chưa thuộc nhóm nào (0 điểm)." },
    ]);
  });

  it("mã giấy phép vừa bị loại trừ vừa có điểm riêng: cảnh báo excluded_and_scored", () => {
    const rule = baseRule();
    rule.license.exclude.codes = ["ZN02", "ZB02"];
    const warnings = findRuleWarnings(rule, new Map());
    expect(warnings).toEqual([
      {
        kind: "excluded_and_scored",
        message: "Mã giấy phép ZB02 vừa bị loại trừ vừa có điểm riêng; mã này sẽ không được tính điểm.",
      },
    ]);
  });

  it("đại lý chưa có mã loại trừ nào: cảnh báo agency_without_codes", () => {
    const rule = baseRule();
    rule.license.exclude.agencies = [{ agency: "HQ BAC NINH", codes: [] }];
    const warnings = findRuleWarnings(rule, new Map());
    expect(warnings).toEqual([
      { kind: "agency_without_codes", message: "Đại lý HQ BAC NINH chưa có mã giấy phép loại trừ nào." },
    ]);
  });

  it("đại lý không khớp đại lý nào trong hệ thống: cảnh báo agency_unknown (R8.4)", () => {
    const rule = baseRule();
    // baseRule có G&B (có mã); hệ thống chỉ biết JNB.
    const warnings = findRuleWarnings(rule, new Map(), new Set(["JNB"]));
    expect(warnings).toEqual([
      {
        kind: "agency_unknown",
        message: "Đại lý G&B chưa khớp đại lý nào trong hệ thống. Kiểm tra lại tên ở Gán MST và Đại lý.",
      },
    ]);
  });

  it("không truyền danh sách đại lý hệ thống: không có cảnh báo agency_unknown (tương thích D1)", () => {
    const rule = baseRule();
    const warnings = findRuleWarnings(rule, new Map());
    expect(warnings.some((warning) => warning.kind === "agency_unknown")).toBe(false);
  });

  it("bộ quy tắc hợp lệ: không có cảnh báo nào", () => {
    const counts = new Map([
      ["A11", 20],
      ["G13", 14],
    ]);
    expect(findRuleWarnings(baseRule(), counts)).toEqual([]);
  });

  it("nhóm có bậc nhưng Mỗi mục hàng khác 0: cảnh báo tiers_ignored", () => {
    const rule = baseRule();
    rule.groups.group1.perItem = 0.2;
    rule.groups.group1.tiers = [{ from: 1, to: 5, add: 0.5 }];
    const warnings = findRuleWarnings(rule, new Map());
    expect(warnings).toEqual([
      {
        kind: "tiers_ignored",
        message: 'Nhóm 1 có bậc cộng điểm nhưng "Mỗi mục hàng" khác 0 — bậc sẽ bị bỏ qua.',
      },
    ]);
  });

  it("nhóm có bậc và Mỗi mục hàng bằng 0: không cảnh báo tiers_ignored", () => {
    const rule = baseRule();
    rule.groups.group1.perItem = 0;
    rule.groups.group1.tiers = [{ from: 1, to: 5, add: 0.5 }];
    const warnings = findRuleWarnings(rule, new Map());
    expect(warnings.some((warning) => warning.kind === "tiers_ignored")).toBe(false);
  });
});
