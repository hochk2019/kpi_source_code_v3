import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";

import { normalizeWorkbookCellText } from "@/components/dataImporter/workbookCellText.js";

function roundTripCell(cell) {
  const sheet = XLSX.utils.aoa_to_sheet([["Ngày"]]);
  sheet.A2 = cell;
  sheet["!ref"] = "A1:A2";
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, "S");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  const read = XLSX.read(buf, { type: "buffer", cellNF: true });
  const readSheet = read.Sheets[read.SheetNames[0]];
  normalizeWorkbookCellText(readSheet, XLSX);
  const rows = XLSX.utils.sheet_to_json(readSheet, { raw: false, defval: "" });
  return { w: readSheet.A2.w, text: rows[0]["Ngày"] };
}

describe("normalizeWorkbookCellText", () => {
  it.each([
    [{ t: "n", v: 46208, z: "m/d/yy" }, "2026-07-05"],
    [{ t: "n", v: 46208, z: "dd/mm/yyyy" }, "2026-07-05"],
    [{ t: "n", v: 46208.354, z: "dd/mm/yyyy hh:mm" }, "2026-07-05"],
    [{ t: "n", v: 46218, z: "m/d/yy" }, "2026-07-15"],
    [{ t: "n", v: 105123456780 }, "105123456780"],
    [{ t: "n", v: 3 }, "3"],
    [{ t: "n", v: 1.5, z: "0.00" }, "1.50"],
    [{ t: "s", v: "05/07/2026" }, "05/07/2026"],
  ])("đọc ô %j thành %s", (cell, expected) => {
    const { w, text } = roundTripCell(cell);
    expect(w).toBe(expected);
    expect(text).toBe(expected);
  });

  it("không ném lỗi với sheet giả và xlsx không có SSF", () => {
    const sheet = { name: "mock" };
    expect(() => normalizeWorkbookCellText(sheet, {})).not.toThrow();
    expect(normalizeWorkbookCellText(sheet, {})).toEqual({ name: "mock" });
    expect(normalizeWorkbookCellText(null, {})).toBeNull();
  });
});
