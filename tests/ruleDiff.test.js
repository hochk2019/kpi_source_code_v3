import { describe, expect, it } from "vitest";

import { diffRuleSets } from "@/components/rules-editor/model/ruleDiff.js";

// Bộ quy tắc tối thiểu theo shape thật của packages/domain/src/defaultRules.js.
function baseRule() {
  return {
    id: "rule-v2",
    name: "Rule v2",
    description: "Ghi chú gốc",
    applyFrom: "",
    groups: {
      group1: {
        key: "group1",
        title: "Nhóm 1",
        codes: ["E11", "A11"],
        base: 1,
        perItem: 0.1,
        tiers: [],
      },
      group2: {
        key: "group2",
        title: "Nhóm 2",
        codes: ["G13"],
        base: 0.2,
        perItem: 0.15,
        tiers: [{ from: 11, to: 20, add: 0.5 }],
      },
    },
    license: {
      defaultPoints: 0.3,
      codePoints: [
        { code: "ZB02", points: 0.4 },
        { code: "ZB03", points: 0.2 },
      ],
      exclude: {
        codes: ["ZN02", "HDGC"],
        agencies: [{ agency: "G&B", codes: ["ZB02", "ZB03"] }],
      },
    },
    bonuses: { co: { enabled: true, points: 0.3, perLine: 0.05 } },
  };
}

function change(fn) {
  const rule = baseRule();
  fn(rule);
  return rule;
}

describe("diffRuleSets", () => {
  it("hai bộ giống hệt nhau cho kết quả rỗng", () => {
    expect(diffRuleSets(baseRule(), baseRule())).toEqual([]);
  });

  it("đổi tên: một dòng path name, label Tên", () => {
    const diff = diffRuleSets(baseRule(), change((r) => { r.name = "Rule v3"; }));
    expect(diff).toEqual([{ path: "name", label: "Tên", before: "Rule v2", after: "Rule v3" }]);
  });

  it("không đổi tên thì không có dòng name", () => {
    const diff = diffRuleSets(baseRule(), change((r) => { r.description = "Ghi chú mới"; }));
    expect(diff.find((d) => d.path === "name")).toBeUndefined();
  });

  it("đổi ghi chú: label Ghi chú", () => {
    const diff = diffRuleSets(baseRule(), change((r) => { r.description = "Ghi chú mới"; }));
    expect(diff).toEqual([
      { path: "description", label: "Ghi chú", before: "Ghi chú gốc", after: "Ghi chú mới" },
    ]);
  });

  it("đổi ngày áp dụng: hiển thị dd/mm/yyyy, ô trống là Ngay", () => {
    const diff = diffRuleSets(baseRule(), change((r) => { r.applyFrom = "2026-01-15"; }));
    expect(diff).toEqual([
      { path: "applyFrom", label: "Áp dụng từ ngày", before: "Ngay", after: "15/01/2026" },
    ]);
  });

  it("đổi mã loại hình của nhóm: sắp xếp và nối bằng dấu phẩy", () => {
    const diff = diffRuleSets(baseRule(), change((r) => { r.groups.group1.codes = ["A11", "E11", "B11"]; }));
    expect(diff).toEqual([
      { path: "groups.group1.codes", label: "Nhóm 1 · Mã loại hình", before: "A11, E11", after: "A11, B11, E11" },
    ]);
  });

  it("xếp lại thứ tự mã không tạo dòng nào", () => {
    const diff = diffRuleSets(baseRule(), change((r) => { r.groups.group1.codes = ["A11", "E11"]; }));
    expect(diff).toEqual([]);
  });

  it("đổi điểm cơ bản: số dùng dấu phẩy thập phân", () => {
    const diff = diffRuleSets(baseRule(), change((r) => { r.groups.group1.base = 1.5; }));
    expect(diff).toEqual([
      { path: "groups.group1.base", label: "Nhóm 1 · Điểm cơ bản", before: "1", after: "1,5" },
    ]);
  });

  it("đổi điểm mỗi mục hàng", () => {
    const diff = diffRuleSets(baseRule(), change((r) => { r.groups.group1.perItem = 0.2; }));
    expect(diff).toEqual([
      { path: "groups.group1.perItem", label: "Nhóm 1 · Điểm mỗi mục hàng", before: "0,1", after: "0,2" },
    ]);
  });

  it("đổi bậc: định dạng from–to: điểm nối bằng chấm phẩy", () => {
    const diff = diffRuleSets(
      baseRule(),
      change((r) => {
        r.groups.group2.tiers = [
          { from: 11, to: 20, add: 0.5 },
          { from: 21, to: 30, add: 1 },
        ];
      }),
    );
    expect(diff).toEqual([
      { path: "groups.group2.tiers", label: "Nhóm 2 · Bậc", before: "11–20: 0,5", after: "11–20: 0,5; 21–30: 1" },
    ]);
  });

  it("thêm một nhóm: các trường của nhóm có before rỗng", () => {
    const diff = diffRuleSets(
      baseRule(),
      change((r) => {
        r.groups.group3 = { key: "group3", title: "Nhóm 3", codes: ["H11"], base: 0.2, perItem: 0.2, tiers: [] };
      }),
    );
    const baseLine = diff.find((d) => d.path === "groups.group3.base");
    expect(baseLine).toEqual({ path: "groups.group3.base", label: "Nhóm 3 · Điểm cơ bản", before: "", after: "0,2" });
    expect(diff.find((d) => d.path === "groups.group3.codes").before).toBe("");
  });

  it("xóa một nhóm: các trường của nhóm có after rỗng", () => {
    const diff = diffRuleSets(baseRule(), change((r) => { delete r.groups.group2; }));
    const codesLine = diff.find((d) => d.path === "groups.group2.codes");
    expect(codesLine).toEqual({ path: "groups.group2.codes", label: "Nhóm 2 · Mã loại hình", before: "G13", after: "" });
  });

  it("đổi điểm mặc định giấy phép", () => {
    const diff = diffRuleSets(baseRule(), change((r) => { r.license.defaultPoints = 0.5; }));
    expect(diff).toEqual([
      { path: "license.defaultPoints", label: "Giấy phép · Điểm mặc định", before: "0,3", after: "0,5" },
    ]);
  });

  it("đổi mã loại trừ giấy phép: thứ tự không quan trọng", () => {
    const reordered = diffRuleSets(baseRule(), change((r) => { r.license.exclude.codes = ["HDGC", "ZN02"]; }));
    expect(reordered).toEqual([]);
    const changed = diffRuleSets(baseRule(), change((r) => { r.license.exclude.codes = ["ZN02"]; }));
    expect(changed).toEqual([
      { path: "license.exclude.codes", label: "Giấy phép · Mã loại trừ", before: "HDGC, ZN02", after: "ZN02" },
    ]);
  });

  it("đổi điểm theo mã giấy phép: định dạng MA=điểm", () => {
    const diff = diffRuleSets(
      baseRule(),
      change((r) => { r.license.codePoints = [{ code: "ZB02", points: 0.6 }]; }),
    );
    expect(diff).toEqual([
      { path: "license.codePoints", label: "Giấy phép · Điểm theo mã", before: "ZB02=0,4; ZB03=0,2", after: "ZB02=0,6" },
    ]);
  });

  it("đổi loại trừ theo đại lý: định dạng đại lý: mã", () => {
    const diff = diffRuleSets(
      baseRule(),
      change((r) => { r.license.exclude.agencies = [{ agency: "G&B", codes: ["ZB02"] }]; }),
    );
    expect(diff).toEqual([
      {
        path: "license.exclude.agencies",
        label: "Giấy phép · Loại trừ theo đại lý",
        before: "G&B: ZB02, ZB03",
        after: "G&B: ZB02",
      },
    ]);
  });

  it("tắt thưởng C/O: hiển thị Có/Không", () => {
    const diff = diffRuleSets(baseRule(), change((r) => { r.bonuses.co.enabled = false; }));
    expect(diff).toEqual([
      { path: "bonuses.co.enabled", label: "Thưởng C/O · Bật", before: "Có", after: "Không" },
    ]);
  });

  it("đổi điểm thưởng C/O mỗi tờ khai", () => {
    const diff = diffRuleSets(baseRule(), change((r) => { r.bonuses.co.points = 0.5; }));
    expect(diff).toEqual([
      { path: "bonuses.co.points", label: "Thưởng C/O · Mỗi tờ khai", before: "0,3", after: "0,5" },
    ]);
  });

  it("đổi điểm thưởng C/O mỗi dòng", () => {
    const diff = diffRuleSets(baseRule(), change((r) => { r.bonuses.co.perLine = 0.1; }));
    expect(diff).toEqual([
      { path: "bonuses.co.perLine", label: "Thưởng C/O · Mỗi dòng", before: "0,05", after: "0,1" },
    ]);
  });

  it("J5: đổi mức phân luồng đỏ 0 → 0.3", () => {
    const before = change((r) => {
      r.bonuses.channel = { enabled: true, label: "Cộng điểm theo phân luồng", xanh: 0, vang: 0, do: 0 };
    });
    const after = change((r) => {
      r.bonuses.channel = { enabled: true, label: "Cộng điểm theo phân luồng", xanh: 0, vang: 0, do: 0.3 };
    });
    expect(diffRuleSets(before, after)).toEqual([
      { path: "bonuses.channel.do", label: "Phân luồng · Luồng đỏ", before: "0", after: "0,3" },
    ]);
  });

  it("đổi bật, luồng xanh, luồng vàng của phân luồng", () => {
    const before = change((r) => {
      r.bonuses.channel = { enabled: true, xanh: 0, vang: 0.1, do: 0.3 };
    });
    const after = change((r) => {
      r.bonuses.channel = { enabled: false, xanh: 0.05, vang: 0.2, do: 0.3 };
    });
    expect(diffRuleSets(before, after)).toEqual([
      { path: "bonuses.channel.enabled", label: "Phân luồng · Bật", before: "Có", after: "Không" },
      { path: "bonuses.channel.xanh", label: "Phân luồng · Luồng xanh", before: "0", after: "0,05" },
      { path: "bonuses.channel.vang", label: "Phân luồng · Luồng vàng", before: "0,1", after: "0,2" },
    ]);
  });

  it("hồ sơ cũ không có channel so với bản đã sửa mức đỏ chỉ hiện 1 dòng thay đổi", () => {
    const after = change((r) => {
      r.bonuses.channel = { enabled: true, label: "Cộng điểm theo phân luồng", xanh: 0, vang: 0, do: 0.3 };
    });
    expect(diffRuleSets(baseRule(), after)).toEqual([
      { path: "bonuses.channel.do", label: "Phân luồng · Luồng đỏ", before: "0", after: "0,3" },
    ]);
  });
});
