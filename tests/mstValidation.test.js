import { describe, expect, it } from "vitest";

import {
  MST_SAVE_CONFIRM,
  NO_TAX_CODE_LABEL,
  NO_TAX_CODE_MST,
  buildMstSaveConfirmMessage,
  classifyMst,
  collectMstWarnings,
  formatMstImportWarnings,
  getMstDisplayLabel,
} from "@/lib/mstValidation.js";

describe("classifyMst", () => {
  it.each([
    ["2400817632", "2400817632", "mst10", false],
    ["0700798384", "0700798384", "mst10", false],
    ["700798384", "0700798384", "mst10", true],
    [700798384, "0700798384", "mst10", true],
    [" 0105 817 335 ", "0105817335", "mst10", false],
    ["0105817335001", "0105817335001", "branch13", false],
    ["0105817335-001", "0105817335001", "branch13", false],
    ["017188000897", "017188000897", "mst12", false],
    ["0171 8800 0897", "017188000897", "mst12", false],
    ["9999999999998", "9999999999998", "no_tax_code", false],
    ["9999999999-998", "9999999999998", "no_tax_code", false],
    ["01012345678", "01012345678", "invalid", false],
    ["105817335001", "105817335001", "mst12", false],
    ["12345678", "12345678", "invalid", false],
    ["01012345AB", "01012345", "invalid", false],
    ["MST 0101234567", "0101234567", "invalid", false],
    ["", "", "empty", false],
    [null, "", "empty", false],
    [undefined, "", "empty", false],
    ["abc", "", "empty", false],
    ["-", "", "empty", false],
  ])("classifyMst(%j) → %s / %s / %s", (raw, normalized, kind, leadingZeroLost) => {
    expect(classifyMst(raw)).toEqual({ normalized, kind, leadingZeroLost });
  });
});

describe("getMstDisplayLabel", () => {
  it("trả nhãn 'Không có MST' cho 9999999999998", () => {
    expect(NO_TAX_CODE_MST).toBe("9999999999998");
    expect(getMstDisplayLabel("9999999999998")).toBe(NO_TAX_CODE_LABEL);
    expect(NO_TAX_CODE_LABEL).toBe("Không có MST");
  });

  it("trả chuỗi rỗng cho MST khác và giá trị rỗng", () => {
    expect(getMstDisplayLabel("0101234567")).toBe("");
    expect(getMstDisplayLabel("")).toBe("");
    expect(getMstDisplayLabel(null)).toBe("");
    expect(getMstDisplayLabel(undefined)).toBe("");
  });
});

const SAMPLE_ENTRIES = [
  { where: "Dòng 2", raw: "0101234567" },
  { where: "Dòng 3", raw: "700798384" },
  { where: "Dòng 4", raw: "123" },
  { where: "Dòng 5", raw: "" },
];

describe("collectMstWarnings", () => {
  it("chỉ giữ MST nghi sai và MST 9 chữ số đã thêm số 0", () => {
    const warnings = collectMstWarnings(SAMPLE_ENTRIES);
    expect(warnings).toHaveLength(2);
    expect(warnings[0]).toMatchObject({ where: "Dòng 3", raw: "700798384", leadingZeroLost: true, normalized: "0700798384" });
    expect(warnings[1]).toMatchObject({ where: "Dòng 4", raw: "123", kind: "invalid" });
  });

  it("không ném lỗi với null/undefined", () => {
    expect(collectMstWarnings(null)).toEqual([]);
    expect(collectMstWarnings(undefined)).toEqual([]);
    expect(collectMstWarnings([null, undefined])).toEqual([]);
  });
});

describe("formatMstImportWarnings", () => {
  it("ghi lý do theo từng dòng", () => {
    expect(formatMstImportWarnings(collectMstWarnings(SAMPLE_ENTRIES))).toBe(
      "Dòng 3: 700798384 → 0700798384 (đã thêm số 0 đầu); Dòng 4: 123 (nghi sai định dạng)",
    );
  });

  it("chỉ liệt kê 10 dòng đầu và đếm số dòng còn lại", () => {
    const entries = Array.from({ length: 12 }, (_, index) => ({ where: `Dòng ${index + 2}`, raw: "123" }));
    const text = formatMstImportWarnings(collectMstWarnings(entries));
    expect(text.endsWith("; và 2 dòng khác")).toBe(true);
    expect(text).toContain("Dòng 11: 123");
    expect(text).not.toContain("Dòng 12: 123");
  });

  it("không ném lỗi với null/undefined", () => {
    expect(formatMstImportWarnings(null)).toBe("");
    expect(formatMstImportWarnings(undefined)).toBe("");
  });
});

describe("buildMstSaveConfirmMessage", () => {
  it("trả chuỗi rỗng khi MST hợp lệ", () => {
    expect(buildMstSaveConfirmMessage([{ where: "Cty A", raw: "0101234567" }])).toBe("");
    expect(buildMstSaveConfirmMessage(null)).toBe("");
    expect(buildMstSaveConfirmMessage(undefined)).toBe("");
  });

  it("liệt kê MST nghi sai và nhắc nút Vẫn lưu", () => {
    const message = buildMstSaveConfirmMessage([{ where: "Cty B", raw: "123" }]);
    expect(message.startsWith("Có 1 MST nghi sai định dạng: Cty B: 123.")).toBe(true);
    expect(message).toContain('"Vẫn lưu"');
  });

  it("dùng tiêu đề và nút xác nhận cố định", () => {
    expect(MST_SAVE_CONFIRM).toEqual({ title: "MST nghi sai định dạng", confirmLabel: "Vẫn lưu" });
  });
});
