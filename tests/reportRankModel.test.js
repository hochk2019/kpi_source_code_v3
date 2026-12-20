import { describe, expect, it } from "vitest";

import { buildDeclsDeltas, buildRankMoves } from "../src/components/reporting/overview/rankModel.js";

const person = (key, extra = {}) => ({ key, name: key, ...extra });

describe("buildRankMoves — design 6.2", () => {
  it("dòng 1: a lên 2 hạng, b giữ hạng, c xuống 2 hạng", () => {
    const moves = buildRankMoves(
      [person("a"), person("b"), person("c")],
      [{ key: "a", rank: 3 }, { key: "b", rank: 2 }, { key: "c", rank: 1 }],
    );
    expect(moves.get("a")).toBe(2);
    expect(moves.get("b")).toBe(0);
    expect(moves.get("c")).toBe(-2);
  });

  it("dòng 2: người không có ở kỳ trước là null, người có thì tính", () => {
    const moves = buildRankMoves([person("a"), person("b")], [{ key: "b", rank: 1 }]);
    expect(moves.get("a")).toBeNull();
    expect(moves.get("b")).toBe(-1);
  });

  it("dòng 3: người chỉ đếm số tờ không tính vào hạng và không có dòng riêng", () => {
    const moves = buildRankMoves(
      [person("a"), person("m", { countOnly: true }), person("b")],
      [{ key: "a", rank: 1 }, { key: "b", rank: 2 }],
    );
    expect(moves.get("a")).toBe(0);
    expect(moves.get("b")).toBe(0);
    expect(moves.has("m")).toBe(false);
  });

  it("dòng 4: kỳ trước không phải mảng thì mọi người là null", () => {
    expect(buildRankMoves([person("a")], null).get("a")).toBeNull();
    expect(buildRankMoves([person("a")], undefined).get("a")).toBeNull();
  });

  it("nhóm chưa gán nhân viên không tính vào hạng", () => {
    const moves = buildRankMoves(
      [person("__unassigned_staff__"), person("a"), person("b")],
      [{ key: "a", rank: 1 }, { key: "b", rank: 2 }],
    );
    expect(moves.get("a")).toBe(0);
    expect(moves.get("b")).toBe(0);
    expect(moves.has("__unassigned_staff__")).toBe(false);
  });

  it("danh sách rỗng hoặc không phải mảng thì Map rỗng", () => {
    expect(buildRankMoves([], [{ key: "a", rank: 1 }]).size).toBe(0);
    expect(buildRankMoves(null, null).size).toBe(0);
  });
});

describe("buildDeclsDeltas — số tờ so với kỳ trước", () => {
  it("tính tờ khai kỳ này trừ kỳ trước", () => {
    const deltas = buildDeclsDeltas(
      [
        person("a", { stats: { decls: 5 } }),
        person("b", { stats: { decls: 2 } }),
        person("c", { stats: { decls: 9 } }),
      ],
      [
        { key: "a", decls: 3 },
        { key: "b", decls: 2 },
        { key: "c", decls: 12 },
      ],
    );
    expect(deltas.get("a")).toBe(2);
    expect(deltas.get("b")).toBe(0);
    expect(deltas.get("c")).toBe(-3);
  });

  it("người mới trong kỳ tính như kỳ trước 0 tờ", () => {
    const deltas = buildDeclsDeltas(
      [person("a", { stats: { decls: 4 } })],
      [{ key: "b", decls: 1 }],
    );
    expect(deltas.get("a")).toBe(4);
  });

  it("kỳ trước không phải mảng thì mọi người là null", () => {
    expect(buildDeclsDeltas([person("a", { stats: { decls: 4 } })], null).get("a")).toBeNull();
  });

  it("nhóm chưa gán không có số kỳ trước nên là null", () => {
    const deltas = buildDeclsDeltas(
      [person("__unassigned_staff__", { stats: { decls: 10 } }), person("a", { stats: { decls: 4 } })],
      [{ key: "a", decls: 1 }],
    );
    expect(deltas.get("__unassigned_staff__")).toBeNull();
    expect(deltas.get("a")).toBe(3);
  });
});
