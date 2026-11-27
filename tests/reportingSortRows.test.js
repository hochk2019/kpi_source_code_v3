import { describe, expect, it } from "vitest";

import { sortRows } from "@/components/reporting/sortRows.js";

// Bảng test theo spec ui-refresh-2026 task 2.7:
// numbers numeric, text localeCompare("vi"), stable, không mutate input.
describe("sortRows", () => {
  describe("cột số", () => {
    it("sắp xếp numeric, không phải theo thứ tự chuỗi", () => {
      const rows = [{ kpi: 2 }, { kpi: 10 }, { kpi: 1 }];
      const sorted = sortRows(rows, { key: "kpi", direction: "asc" });
      expect(sorted.map((row) => row.kpi)).toEqual([1, 2, 10]);
    });

    it("direction desc đảo chiều", () => {
      const rows = [{ kpi: 2 }, { kpi: 10 }, { kpi: 1 }];
      const sorted = sortRows(rows, { key: "kpi", direction: "desc" });
      expect(sorted.map((row) => row.kpi)).toEqual([10, 2, 1]);
    });

    it("xử lý số âm và số thập phân", () => {
      const rows = [{ v: 1.5 }, { v: -3 }, { v: 0 }];
      expect(sortRows(rows, { key: "v", direction: "asc" }).map((row) => row.v)).toEqual([-3, 0, 1.5]);
    });
  });

  describe("cột chữ", () => {
    it("dùng localeCompare('vi'): nguyên âm có dấu đứng sau không dấu, trước chữ cái tiếp theo", () => {
      const rows = [{ name: "Bình" }, { name: "Ăn" }, { name: "An" }];
      const sorted = sortRows(rows, { key: "name", direction: "asc" });
      expect(sorted.map((row) => row.name)).toEqual(["An", "Ăn", "Bình"]);
    });

    it("chữ đ đứng sau d trong bảng chữ cái tiếng Việt", () => {
      const rows = [{ name: "Đội" }, { name: "Dỡ" }, { name: "Dang" }];
      const sorted = sortRows(rows, { key: "name", direction: "asc" });
      expect(sorted.map((row) => row.name)).toEqual(["Dang", "Dỡ", "Đội"]);
    });

    it("desc đảo chiều chữ", () => {
      const rows = [{ name: "An" }, { name: "Bình" }];
      expect(sortRows(rows, { key: "name", direction: "desc" }).map((row) => row.name)).toEqual(["Bình", "An"]);
    });
  });

  describe("tính ổn định (stable)", () => {
    it("giá trị bằng nhau giữ nguyên thứ tự gốc", () => {
      const rows = [
        { kpi: 5, id: "a" },
        { kpi: 3, id: "b" },
        { kpi: 5, id: "c" },
        { kpi: 5, id: "d" },
        { kpi: 3, id: "e" },
      ];
      const sorted = sortRows(rows, { key: "kpi", direction: "desc" });
      expect(sorted.map((row) => row.id)).toEqual(["a", "c", "d", "b", "e"]);
    });
  });

  describe("giá trị thiếu", () => {
    it("null/undefined xuống cuối ở cả hai chiều", () => {
      const rows = [{ v: 2 }, { v: null }, { v: 1 }, {}];
      const asc = sortRows(rows, { key: "v", direction: "asc" });
      expect(asc.map((row) => row.v)).toEqual([1, 2, null, undefined]);
      const desc = sortRows(rows, { key: "v", direction: "desc" });
      expect(desc.map((row) => row.v)).toEqual([2, 1, null, undefined]);
    });

    it("null trong cột chữ cũng xuống cuối", () => {
      const rows = [{ name: "Bình" }, { name: null }, { name: "An" }];
      const sorted = sortRows(rows, { key: "name", direction: "asc" });
      expect(sorted.map((row) => row.name)).toEqual(["An", "Bình", null]);
    });
  });

  describe("tính thuần (pure)", () => {
    it("không mutate mảng đầu vào", () => {
      const rows = [{ kpi: 2 }, { kpi: 1 }];
      const snapshot = rows.map((row) => ({ ...row }));
      sortRows(rows, { key: "kpi", direction: "asc" });
      expect(rows).toEqual(snapshot);
    });

    it("trả mảng mới", () => {
      const rows = [{ kpi: 1 }];
      expect(sortRows(rows, { key: "kpi", direction: "asc" })).not.toBe(rows);
    });
  });

  describe("input phòng thủ", () => {
    it("mảng rỗng trả mảng rỗng, direction lạ mặc định asc", () => {
      expect(sortRows([], { key: "kpi", direction: "asc" })).toEqual([]);
      const rows = [{ kpi: 1 }, { kpi: 3 }];
      expect(sortRows(rows, { key: "kpi", direction: "sideways" }).map((row) => row.kpi)).toEqual([1, 3]);
    });
  });
});
