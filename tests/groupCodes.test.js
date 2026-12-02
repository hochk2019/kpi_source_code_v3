import { describe, expect, it } from "vitest";

import { assignGroupCodes, movedCodesMessage } from "@/components/rules-editor/model/groupCodes.js";

const GROUPS = {
  group1: { key: "group1", title: "Nhóm 1", codes: ["E11", "E15"] },
  group2: { key: "group2", title: "Nhóm 2", codes: ["B13", "E13"] },
  group3: { key: "group3", title: "Nhóm 3", codes: ["H11", "A11", "G12"] },
};

describe("assignGroupCodes", () => {
  it("thêm G12 vào Nhóm 2 thì G12 rời Nhóm 3 và được ghi lại là đã chuyển", () => {
    const { groups, moved } = assignGroupCodes(GROUPS, "group2", ["B13", "E13", "G12"]);
    expect(groups.group2.codes).toEqual(["B13", "E13", "G12"]);
    expect(groups.group3.codes).toEqual(["H11", "A11"]);
    expect(groups.group1).toBe(GROUPS.group1);
    expect(moved).toEqual([{ code: "G12", fromKey: "group3", fromTitle: "Nhóm 3" }]);
  });

  it("mã đã trùng từ trước (nhập file) không bị chuyển khi sửa nhóm vì mã khác", () => {
    const dup = { ...GROUPS, group2: { ...GROUPS.group2, codes: ["B13", "H11"] } };
    const { groups, moved } = assignGroupCodes(dup, "group2", ["B13", "H11", "Y99"]);
    expect(groups.group3.codes).toEqual(["H11", "A11", "G12"]);
    expect(groups.group2.codes).toEqual(["B13", "H11", "Y99"]);
    expect(moved).toEqual([]);
  });

  it("bỏ một mã khỏi Nhóm 2 không đụng nhóm khác", () => {
    const { groups, moved } = assignGroupCodes(GROUPS, "group2", ["B13"]);
    expect(groups.group2.codes).toEqual(["B13"]);
    expect(groups.group3).toBe(GROUPS.group3);
    expect(moved).toEqual([]);
  });

  it("không có tiêu đề thì dùng khóa nhóm", () => {
    const noTitle = { a: { key: "a", codes: ["X1"] }, b: { key: "b", codes: [] } };
    expect(assignGroupCodes(noTitle, "b", ["X1"]).moved).toEqual([{ code: "X1", fromKey: "a", fromTitle: "a" }]);
  });
});

describe("movedCodesMessage", () => {
  it("một mã", () => {
    expect(movedCodesMessage([{ code: "G12", fromKey: "group3", fromTitle: "Nhóm 3" }], "Nhóm 2"))
      .toBe("Đã chuyển G12 từ Nhóm 3 sang Nhóm 2.");
  });

  it("hai mã cùng nhóm nguồn", () => {
    const moved = [
      { code: "G12", fromKey: "group3", fromTitle: "Nhóm 3" },
      { code: "H11", fromKey: "group3", fromTitle: "Nhóm 3" },
    ];
    expect(movedCodesMessage(moved, "Nhóm 2")).toBe("Đã chuyển G12, H11 từ Nhóm 3 sang Nhóm 2.");
  });

  it("hai nhóm nguồn thì mỗi nhóm một câu", () => {
    const moved = [
      { code: "G12", fromKey: "group3", fromTitle: "Nhóm 3" },
      { code: "E11", fromKey: "group1", fromTitle: "Nhóm 1" },
    ];
    expect(movedCodesMessage(moved, "Nhóm 2"))
      .toBe("Đã chuyển G12 từ Nhóm 3 sang Nhóm 2. Đã chuyển E11 từ Nhóm 1 sang Nhóm 2.");
  });

  it("không chuyển gì thì rỗng", () => {
    expect(movedCodesMessage([], "Nhóm 2")).toBe("");
  });
});
