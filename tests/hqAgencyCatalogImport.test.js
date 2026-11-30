import { describe, expect, it } from "vitest";
import { classifyAgencyImportRows, extractAgencyImportRows, summarizeAgencyImport } from "../src/components/hq-agency-catalog/model/agencyImport.js";

const catalog = [
  {
    id: "existing-fcl",
    taxCode: "0100000001",
    fullName: "Công ty TNHH FC Logistics Việt Nam",
    shortName: "FCL",
    label: "FCL",
    usageCount: 1,
  },
  {
    id: "existing-gb",
    taxCode: "",
    fullName: "Công ty G&B",
    shortName: "G&B",
    label: "G&B",
    usageCount: 0,
  },
];

describe("agency import model", () => {
  it("đọc alias tiếng Việt, giữ số dòng Excel và bỏ dòng trống", () => {
    const rows = extractAgencyImportRows([
      { __rowNum__: 1, "Mã số thuế": " 010-000 0099 ", "Tên công ty": "  Công ty   TNHH ABC  ", "Viết tắt": " ABC " },
      { __rowNum__: 2, "Mã số thuế": "", "Tên công ty": "", "Viết tắt": "" },
    ]);
    expect(rows).toEqual([
      { line: 2, taxCode: "0100000099", fullName: "Công ty TNHH ABC", shortName: "ABC" },
    ]);
  });

  it("dòng mới không có tên viết tắt là mới và suy ra label từ tên đầy đủ", () => {
    const [row] = classifyAgencyImportRows([
      { line: 2, taxCode: "0100000002", fullName: "Công ty TNHH ABC Việt Nam", shortName: "" },
    ], catalog);
    expect(row).toMatchObject({ status: "create", label: "ABC" });
  });

  it("trùng MST với tên thay đổi là cập nhật", () => {
    const [row] = classifyAgencyImportRows([
      { line: 2, taxCode: "0100000001", fullName: "Công ty TNHH FC Logistics mới", shortName: "FCL" },
    ], catalog);
    expect(row).toMatchObject({ status: "update", matched: expect.objectContaining({ id: "existing-fcl" }) });
  });

  it("trùng MST và cả ba trường giống nhau sau trim là không đổi", () => {
    const [row] = classifyAgencyImportRows([
      { line: 2, taxCode: "0100000001", fullName: "Công ty TNHH FC Logistics Việt Nam", shortName: "FCL" },
    ], catalog);
    expect(row).toMatchObject({ status: "unchanged", matched: expect.objectContaining({ id: "existing-fcl" }) });
  });

  it("đổi tên viết tắt của đại lý đang gán là lỗi khóa label", () => {
    const [row] = classifyAgencyImportRows([
      { line: 2, taxCode: "0100000001", fullName: "Công ty TNHH FC Logistics Việt Nam", shortName: "FC" },
    ], catalog);
    expect(row).toMatchObject({
      status: "error",
      error: "Đại lý đang gán cho 1 MST nên không đổi được tên trên tờ khai.",
    });
  });

  it.each([
    [{ line: 2, taxCode: "", fullName: "Công ty G&B", shortName: "G&B" }],
    [{ line: 2, taxCode: "12", fullName: "X", shortName: "" }],
  ])("MST rỗng hoặc sai độ dài là lỗi MST", (input) => {
    const [row] = classifyAgencyImportRows([input], catalog);
    expect(row).toMatchObject({ status: "error", error: "MST đại lý phải có 10 hoặc 13 chữ số." });
  });

  it("thiếu tên đại lý là lỗi bắt buộc", () => {
    const [row] = classifyAgencyImportRows([
      { line: 2, taxCode: "0100000003", fullName: "", shortName: "" },
    ], catalog);
    expect(row).toMatchObject({ status: "error", error: "Nhập tên đại lý." });
  });

  it("hai dòng trong cùng file cho cùng label thì dòng sau là lỗi trùng label", () => {
    const rows = classifyAgencyImportRows([
      { line: 2, taxCode: "0100000003", fullName: "Công ty TNHH ZZ-TEST Một Việt Nam", shortName: "" },
      { line: 3, taxCode: "0100000003", fullName: "Công ty TNHH ZZ-TEST Một Việt Nam", shortName: "" },
    ], []);
    expect(rows[0].status).toBe("create");
    expect(rows[1]).toMatchObject({
      status: "error",
      error: "Đã có đại lý dùng tên \"ZZ-TEST Một\" trên tờ khai.",
    });
  });

  it("MST khác nhưng tên viết tắt trùng label của đại lý khác là lỗi trùng label", () => {
    const [row] = classifyAgencyImportRows([
      { line: 2, taxCode: "0100000004", fullName: "Công ty cổ phần vận tải khác", shortName: "G&B" },
    ], catalog);
    expect(row).toMatchObject({
      status: "error",
      error: "Đã có đại lý dùng tên \"G&B\" trên tờ khai.",
    });
  });

  it("tóm tắt tách riêng mới, cập nhật, không đổi và lỗi", () => {
    const rows = classifyAgencyImportRows([
      { line: 2, taxCode: "0100000002", fullName: "Công ty TNHH ABC Việt Nam", shortName: "" },
      { line: 3, taxCode: "0100000001", fullName: "Công ty TNHH FC Logistics mới", shortName: "FCL" },
      { line: 4, taxCode: "0100000001", fullName: "Công ty TNHH FC Logistics Việt Nam", shortName: "FCL" },
      { line: 5, taxCode: "12", fullName: "X", shortName: "" },
    ], catalog);
    expect(summarizeAgencyImport(rows)).toEqual({ total: 4, create: 1, update: 1, valid: 2, unchanged: 1, errors: 1 });
  });
});
