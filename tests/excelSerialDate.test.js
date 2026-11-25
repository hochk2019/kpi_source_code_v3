import { describe, expect, it } from "vitest";

import { toISO as mstImportToISO } from "@/components/mst-assignment/model/importSheet.js";
import { excelSerialToIsoDate } from "../packages/domain/src/excelSerialDate.js";
import { formatDisplayDate } from "../packages/domain/src/format.js";
import { EXCEL_SERIAL_DATE_CASES } from "./helpers/excelSerialDateCases.js";

describe("excelSerialToIsoDate (hệ ngày 1900 của Excel, không phụ thuộc múi giờ)", () => {
  it.each(EXCEL_SERIAL_DATE_CASES)("%s → %s", (input, expected) => {
    expect(excelSerialToIsoDate(input)).toBe(expected);
  });

  it("bỏ qua giá trị không phải số serial", () => {
    for (const input of ["", " ", "05/07/2026", "2026-07-05", "46208.", "-5", null, undefined, Number.NaN, Infinity, true]) {
      expect(excelSerialToIsoDate(input)).toBe("");
    }
  });

  it("khớp cách Gán MST (`toISO`) quy đổi ô số trong khoảng hợp lệ", () => {
    for (const [input, expected] of EXCEL_SERIAL_DATE_CASES) {
      if (typeof input === "number" && expected) expect(mstImportToISO(input)).toBe(expected);
    }
  });

  it("hiển thị ngày đã quy đổi dạng dd/mm/yyyy", () => {
    expect(formatDisplayDate(excelSerialToIsoDate(46208))).toBe("05/07/2026");
    expect(formatDisplayDate("2026-07-05")).toBe("05/07/2026");
  });
});
