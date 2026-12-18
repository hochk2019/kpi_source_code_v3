import { describe, expect, it } from "vitest";

import { coLineCount, deriveCOStatus } from "../packages/domain/src/co.js";

// perf-read-speedup B1: normalizeKey ghi nhớ theo chuỗi tên cột; đầu ra phải như cũ dù gọi lặp,
// dù thứ tự gọi khác nhau, và cả sau khi bộ nhớ đệm đầy rồi bị xoá.
describe("co.js normalizeKey memo (perf-read-speedup B1)", () => {
  const VARIANTS = [
    [{ "Số dòng C/O": "3" }, 3],
    [{ "SO_DONG_CO": 4 }, 4],
    [{ " số dòng áp C/O ": "5 dòng" }, 5],
    [{ "Dòng hàng áp CO": 2 }, 2],
    [{ "co_lines": [1, 2] }, 3],
    [{ "Số dòng": 9 }, 0],
  ];

  it("cùng đầu vào gọi hai lần cho kết quả giống hệt", () => {
    for (const [row, expected] of VARIANTS) {
      expect(coLineCount(row)).toBe(expected);
      expect(coLineCount(row)).toBe(expected);
    }
  });

  it("không phụ thuộc thứ tự gọi", () => {
    const forward = VARIANTS.map(([row]) => coLineCount(row));
    const backward = [...VARIANTS].reverse().map(([row]) => coLineCount(row)).reverse();
    expect(backward).toEqual(forward);
  });

  it("sau hơn 2000 tên cột khác nhau (bộ đệm bị xoá) vẫn chuẩn hoá đúng", () => {
    for (let index = 0; index < 2100; index += 1) {
      expect(coLineCount({ [`Cột lạ ${index}`]: 1 })).toBe(0);
    }
    for (const [row, expected] of VARIANTS) {
      expect(coLineCount(row)).toBe(expected);
    }
  });

  it("deriveCOStatus đọc số dòng qua cùng đường chuẩn hoá", () => {
    const first = deriveCOStatus({ "Số dòng C/O": "2" });
    const second = deriveCOStatus({ "Số dòng C/O": "2" });
    expect(second).toEqual(first);
  });
});
