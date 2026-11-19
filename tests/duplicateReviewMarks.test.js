import { describe, expect, it, vi } from "vitest";

import { applyDuplicateReviewMarks, getDuplicateMarkKey, loadDuplicateReviewMarks } from "../src/lib/duplicateReviewMarks.js";
import { createDeclReadStore } from "../src/lib/declReadStore.js";

const getKey = (row) => row.k;

describe("applyDuplicateReviewMarks", () => {
  it("áp đúng 4 field cho hàng có dấu, giữ nguyên hàng khác, không mutate input", () => {
    const rows = [{ k: "a", x: 1 }, { k: "b", x: 2 }];
    const frozen = JSON.parse(JSON.stringify(rows));
    const marks = { a: { note: "chờ", actor: "lan", updatedAt: "2026-05-13T03:00:00.000Z" } };
    const out = applyDuplicateReviewMarks(rows, marks, getKey);
    expect(out[0]).toEqual({
      k: "a",
      x: 1,
      duplicate_review_pending: true,
      duplicate_review_note: "chờ",
      duplicate_review_actor: "lan",
      duplicate_review_updated_at: "2026-05-13T03:00:00.000Z",
    });
    expect(out[1]).toBe(rows[1]);
    expect(rows).toEqual(frozen);
  });

  it("marks rỗng hoặc không hợp lệ trả lại hàng", () => {
    const rows = [{ k: "a" }];
    expect(applyDuplicateReviewMarks(rows, {}, getKey)).toBe(rows);
    expect(applyDuplicateReviewMarks(rows, null, getKey)).toBe(rows);
    expect(applyDuplicateReviewMarks(null, {}, getKey)).toEqual([]);
  });
});

describe("loadDuplicateReviewMarks", () => {
  it("API lỗi → {} và console.warn", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await loadDuplicateReviewMarks(async () => { throw new Error("x"); })).toEqual({});
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("getDuplicateMarkKey (key canonical của server)", () => {
  it("suffix rỗng: so_tk_nhanh, không thành so_tk__nhanh", () => {
    expect(getDuplicateMarkKey({ so_tk: "105", so_tk_suffix: "", nhanh: "1" })).toBe("105_1");
    expect(getDuplicateMarkKey({ so_tk: " 105 ", nhanh: " 1 " })).toBe("105_1");
  });

  it("ưu tiên row.key; thiếu so_tk → rỗng", () => {
    expect(getDuplicateMarkKey({ key: "9_2", so_tk: "105", nhanh: "1" })).toBe("9_2");
    expect(getDuplicateMarkKey({ nhanh: "1" })).toBe("");
    expect(getDuplicateMarkKey(null)).toBe("");
  });
});

describe("declReadStore dùng key canonical mặc định", () => {
  it("dấu khớp hàng có suffix rỗng", async () => {
    const store = createDeclReadStore({
      getItem: () => "[]",
      normalizeDeclRows: () => [{ so_tk: "105", so_tk_suffix: "", nhanh: "1" }],
      readDuplicateMarks: async () => ({ "105_1": { note: "n", actor: "u", updatedAt: "t" } }),
    });
    const rows = await store.refreshDeclRowsFromServer();
    expect(rows[0].duplicate_review_pending).toBe(true);
  });
});

describe("declReadStore.refreshDeclRowsFromServer với dấu trùng", () => {
  const build = (readDuplicateMarks) =>
    createDeclReadStore({
      getItem: () => "[]",
      normalizeDeclRows: () => [{ k: "a" }],
      getDeclarationKey: getKey,
      readDuplicateMarks,
    });

  it("áp dấu sau applyAgencies; API lỗi vẫn trả hàng", async () => {
    const ok = await build(async () => ({ a: { note: "n", actor: "u", updatedAt: "t" } })).refreshDeclRowsFromServer();
    expect(ok[0].duplicate_review_pending).toBe(true);

    vi.spyOn(console, "warn").mockImplementation(() => {});
    const bad = await build(async () => { throw new Error("down"); }).refreshDeclRowsFromServer();
    expect(bad).toEqual([{ k: "a" }]);
    vi.restoreAllMocks();
  });
});
