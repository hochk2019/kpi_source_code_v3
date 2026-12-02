import { describe, expect, it } from "vitest";

import { filterOptions, foldText } from "@/components/rules-editor/model/optionSearch.js";

const CODES = [
  { value: "ZB02", count: 3 },
  { value: "ZN02", count: 2 },
  { value: "HDGC", count: 1 },
];

const AGENCY = [
  {
    value: "G&B",
    label: "G&B",
    hint: "Công ty Giao nhận G&B",
    keywords: ["Công ty Giao nhận G&B", "0101234567"],
  },
];

describe("foldText", () => {
  it("bỏ dấu tiếng Việt và hạ chữ hoa", () => {
    expect(foldText("Đại Lý Hải Quan")).toBe("dai ly hai quan");
  });
});

describe("filterOptions", () => {
  it("khớp tiền tố không phân biệt hoa thường", () => {
    expect(filterOptions(CODES, "zb").map((item) => item.value)).toEqual(["ZB02"]);
  });

  it("query rỗng trả về toàn bộ đúng thứ tự", () => {
    expect(filterOptions(CODES, "").map((item) => item.value)).toEqual(["ZB02", "ZN02", "HDGC"]);
  });

  it("tìm đại lý theo tên đầy đủ bỏ dấu", () => {
    expect(filterOptions(AGENCY, "giao nhan").map((item) => item.value)).toEqual(["G&B"]);
  });

  it("tìm đại lý theo mã số thuế", () => {
    expect(filterOptions(AGENCY, "0101").map((item) => item.value)).toEqual(["G&B"]);
  });

  it("không khớp gì thì rỗng", () => {
    expect(filterOptions(CODES, "xyz")).toEqual([]);
  });
});