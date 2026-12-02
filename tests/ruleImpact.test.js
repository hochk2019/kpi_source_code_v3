import { describe, expect, it } from "vitest";

import { summarizeRuleImpact } from "@/components/rules-editor/model/ruleImpact.js";

// computeKPI giả theo đúng hướng dẫn của design 7.3: (row, rule) => row.base * rule.factor.
const fakeComputeKPI = (row, rule) => row.base * rule.factor;

const SAVED = { factor: 1 };
const DRAFT = { factor: 2 };

describe("summarizeRuleImpact", () => {
  it("hai nhân viên: gộp theo người, xếp theo độ lệch giảm dần", () => {
    const rows = [
      { nhan_vien: "An", team: "T1", base: 2 },
      { nhan_vien: "Bình", team: "T1", base: 5 },
      { nhan_vien: "An", team: "T1", base: 1 },
    ];
    const out = summarizeRuleImpact(rows, SAVED, DRAFT, fakeComputeKPI);
    // An: before 3, after 6, diff 3. Bình: before 5, after 10, diff 5.
    expect(out.byStaff).toEqual([
      { name: "Bình", team: "T1", count: 1, before: 5, after: 10, diff: 5 },
      { name: "An", team: "T1", count: 2, before: 3, after: 6, diff: 3 },
    ]);
    expect(out.totalBefore).toBe(8);
    expect(out.totalAfter).toBe(16);
  });

  it("dòng chưa gán nhân viên: tên Chưa gán, team gạch ngang", () => {
    const rows = [{ nhan_vien: "", team: "", base: 4 }];
    const out = summarizeRuleImpact(rows, SAVED, DRAFT, fakeComputeKPI);
    expect(out.byStaff).toEqual([
      { name: "Chưa gán", team: "—", count: 1, before: 4, after: 8, diff: 4 },
    ]);
  });

  it("gộp theo tổ trong byTeam", () => {
    const rows = [
      { nhan_vien: "An", team: "T1", base: 2 },
      { nhan_vien: "Bình", team: "T2", base: 5 },
      { nhan_vien: "Chi", team: "T1", base: 3 },
    ];
    const out = summarizeRuleImpact(rows, SAVED, DRAFT, fakeComputeKPI);
    // T1: before 5, after 10, diff 5, count 2. T2: before 5, after 10, diff 5, count 1.
    expect(out.byTeam).toEqual([
      { team: "T1", count: 2, before: 5, after: 10, diff: 5 },
      { team: "T2", count: 1, before: 5, after: 10, diff: 5 },
    ]);
  });

  it("hai bộ quy tắc như nhau: mọi diff bằng 0", () => {
    const rows = [
      { nhan_vien: "An", team: "T1", base: 2.5 },
      { nhan_vien: "Bình", team: "T2", base: 1.5 },
    ];
    const out = summarizeRuleImpact(rows, SAVED, SAVED, fakeComputeKPI);
    expect(out.byStaff.every((s) => s.diff === 0)).toBe(true);
    expect(out.totalBefore).toBe(out.totalAfter);
  });

  it("không có dòng nào: danh sách rỗng, tổng bằng 0", () => {
    const out = summarizeRuleImpact([], SAVED, DRAFT, fakeComputeKPI);
    expect(out).toEqual({ totalBefore: 0, totalAfter: 0, byStaff: [], byTeam: [] });
  });

  it("làm tròn một chữ số thập phân ở cuối, không cộng dồn sai số", () => {
    // 0.1 * 3 = 0.30000000000000004 với float; làm tròn cuối phải ra 0.3.
    const rows = [
      { nhan_vien: "An", team: "T1", base: 0.1 },
      { nhan_vien: "An", team: "T1", base: 0.1 },
      { nhan_vien: "An", team: "T1", base: 0.1 },
    ];
    const out = summarizeRuleImpact(rows, SAVED, { factor: 1 }, fakeComputeKPI);
    expect(out.byStaff[0].before).toBe(0.3);
    expect(out.totalBefore).toBe(0.3);
  });

  it("cùng độ lệch thì xếp theo tên tiếng Việt", () => {
    const rows = [
      { nhan_vien: "Đức", team: "T1", base: 1 },
      { nhan_vien: "An", team: "T1", base: 1 },
    ];
    const out = summarizeRuleImpact(rows, SAVED, DRAFT, fakeComputeKPI);
    expect(out.byStaff.map((s) => s.name)).toEqual(["An", "Đức"]);
  });
});
