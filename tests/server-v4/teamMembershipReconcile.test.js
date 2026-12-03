import { describe, expect, it } from "vitest";

import { planMembershipReconcile } from "../../server-v4/src/modules/teams/teamMembershipReconcile.ts";

// Bảng của design mục 4.5 (spec team-roster-upgrade).
// members: nhân viên đang làm sau khi ghi; periods: các khoảng thuộc tổ hiện có trong DB.

const TODAY = "2026-12-05";

const member = (rowId, teamRowId) => ({ rowId, teamRowId });
const period = (id, memberRowId, teamRowId, from, to) => ({ id, memberRowId, teamRowId, from, to });

describe("planMembershipReconcile — bảng của design mục 4.5", () => {
  it("không có khoảng nào → chèn { from: null }", () => {
    const out = planMembershipReconcile([member("m1", "t1")], [], TODAY);
    expect(out).toEqual({
      close: [],
      remove: [],
      insert: [{ memberRowId: "m1", teamRowId: "t1", from: null }],
    });
  });

  it("có khoảng nhưng không khoảng nào mở (người đã nghỉ quay lại danh sách) → chèn { from: today }", () => {
    const periods = [period("p1", "m1", "t1", null, "2026-09-30")];
    const out = planMembershipReconcile([member("m1", "t1")], periods, TODAY);
    expect(out).toEqual({
      close: [],
      remove: [],
      insert: [{ memberRowId: "m1", teamRowId: "t1", from: TODAY }],
    });
  });

  it("đang mở ở đúng tổ → không làm gì", () => {
    const periods = [period("p1", "m1", "t1", null, null)];
    const out = planMembershipReconcile([member("m1", "t1")], periods, TODAY);
    expect(out).toEqual({ close: [], remove: [], insert: [] });
  });

  it("đang mở ở tổ khác, from null → đóng ở dayBefore(today), chèn { from: today }", () => {
    const periods = [period("p1", "m1", "t9", null, null)];
    const out = planMembershipReconcile([member("m1", "t1")], periods, TODAY);
    expect(out).toEqual({
      close: [{ id: "p1", to: "2026-12-04" }],
      remove: [],
      insert: [{ memberRowId: "m1", teamRowId: "t1", from: TODAY }],
    });
  });

  it("đang mở ở tổ khác, from < today → đóng ở dayBefore(today), chèn { from: today }", () => {
    const periods = [period("p1", "m1", "t9", "2026-11-01", null)];
    const out = planMembershipReconcile([member("m1", "t1")], periods, TODAY);
    expect(out).toEqual({
      close: [{ id: "p1", to: "2026-12-04" }],
      remove: [],
      insert: [{ memberRowId: "m1", teamRowId: "t1", from: TODAY }],
    });
  });

  it("đang mở ở tổ khác, from === today → xóa khoảng mở, chèn { from: today }", () => {
    const periods = [period("p1", "m1", "t9", TODAY, null)];
    const out = planMembershipReconcile([member("m1", "t1")], periods, TODAY);
    expect(out).toEqual({
      close: [],
      remove: ["p1"],
      insert: [{ memberRowId: "m1", teamRowId: "t1", from: TODAY }],
    });
  });

  it("đang mở ở tổ khác, from > today → xóa khoảng mở, chèn { from: today }", () => {
    const periods = [period("p1", "m1", "t9", "2026-12-20", null)];
    const out = planMembershipReconcile([member("m1", "t1")], periods, TODAY);
    expect(out).toEqual({
      close: [],
      remove: ["p1"],
      insert: [{ memberRowId: "m1", teamRowId: "t1", from: TODAY }],
    });
  });

  it("khoảng của người không nằm trong danh sách thì để nguyên", () => {
    const periods = [
      period("p1", "m-khac", "t9", null, null),
      period("p2", "m1", "t1", null, null),
    ];
    const out = planMembershipReconcile([member("m1", "t1")], periods, TODAY);
    expect(out).toEqual({ close: [], remove: [], insert: [] });
  });

  it("nhiều người một lúc: mỗi người đúng luật của mình", () => {
    const periods = [
      period("p1", "m1", "t1", null, null),
      period("p2", "m2", "t9", "2026-10-01", null),
    ];
    const out = planMembershipReconcile(
      [member("m1", "t1"), member("m2", "t2"), member("m3", "t1")],
      periods,
      TODAY,
    );
    expect(out).toEqual({
      close: [{ id: "p2", to: "2026-12-04" }],
      remove: [],
      insert: [
        { memberRowId: "m2", teamRowId: "t2", from: TODAY },
        { memberRowId: "m3", teamRowId: "t1", from: null },
      ],
    });
  });

  it("không sửa mảng đầu vào", () => {
    const members = Object.freeze([member("m1", "t1")]);
    const periods = Object.freeze([period("p1", "m1", "t9", null, null)]);
    expect(() => planMembershipReconcile(members, periods, TODAY)).not.toThrow();
  });
});
