import { describe, expect, it } from "vitest";

import {
  findCell,
  headerAliases,
  suggestUsDateSwap,
  toISO,
} from "@/components/mst-assignment/model/importSheet.js";

describe("headerAliases", () => {
  it("giữ alias tiếng Việt cho các cột import MST", () => {
    expect(headerAliases.mst).toContain("mã số thuế");
    expect(headerAliases.effective_from).toContain("áp dụng từ ngày");
    expect(headerAliases.status).toContain("trạng thái");
    expect(headerAliases.agency).toEqual(expect.arrayContaining(["đại lý", "đại lý hq", "đại lý hải quan", "dai ly", "dai ly hq", "agency"]));
  });
});

describe("toISO", () => {
  it("chuẩn hóa Date object thành yyyy-mm-dd", () => {
    expect(toISO(new Date("2026-03-26T00:00:00.000Z"))).toBe("2026-03-26");
  });

  it("đọc được serial Excel", () => {
    expect(toISO(45292)).toBe("2024-01-01");
  });

  it("chuẩn hóa chuỗi dd/mm/yyyy và yyyy-mm-dd", () => {
    expect(toISO("26/3/2026")).toBe("2026-03-26");
    expect(toISO("2026-3-6")).toBe("2026-03-06");
  });

  it("trả về chuỗi rỗng cho giá trị không parse được", () => {
    expect(toISO("khong-hop-le")).toBe("");
    expect(toISO(null)).toBe("");
  });

  it.each([
    ["05/07/2026", "2026-07-05"],
    ["5-7-2026", "2026-07-05"],
    ["05.07.2026", "2026-07-05"],
    ["05/07/26", "2026-07-05"],
    ["05/07/75", "1975-07-05"],
    ["2026-07-05", "2026-07-05"],
    ["2026.07.05", "2026-07-05"],
    ["13/13/2026", ""],
    [46208, "2026-07-05"],
  ])("toISO(%j) → %j (dd.mm.yyyy, năm 2 chữ số, ngày/tháng ngoài khoảng)", (input, expected) => {
    expect(toISO(input)).toBe(expected);
  });
});

describe("toISO - ngày không tồn tại trên lịch", () => {
  it.each([
    ["29/02/2026"],
    ["31/04/2026"],
    ["31/11/2026"],
    ["2026-02-29"],
    ["2026.04.31"],
  ])("toISO(%j) trả về rỗng vì ngày không có thật", (input) => {
    expect(toISO(input)).toBe("");
  });

  it("vẫn nhận ngày nhuận hợp lệ", () => {
    expect(toISO("29/02/2028")).toBe("2028-02-29");
    expect(toISO("2028-02-29")).toBe("2028-02-29");
  });
});

describe("suggestUsDateSwap", () => {
  it("gợi ý hoán đổi khi chuỗi chỉ đọc được theo kiểu Mỹ tháng/ngày/năm", () => {
    expect(suggestUsDateSwap("02/13/2026")).toBe("13/02/2026");
    expect(suggestUsDateSwap("02/29/2028")).toBe("29/02/2028");
  });

  it.each([
    ["13/13/2026"],
    ["32/01/2026"],
    ["02/29/2026"],
    ["05/07/2026"],
    ["khong-hop-le"],
    ["2026-02-29"],
    [""],
    [null],
  ])("suggestUsDateSwap(%j) trả null", (input) => {
    expect(suggestUsDateSwap(input)).toBeNull();
  });
});

describe("findCell", () => {
  it("đọc giá trị theo alias tiếng Việt có dấu", () => {
    const row = {
      "Mã số thuế (MST)": "0101234567",
      "Áp dụng từ ngày": "2026-03-26",
    };

    expect(findCell(row, "mst")).toBe("0101234567");
    expect(findCell(row, "effective_from")).toBe("2026-03-26");
  });

  it("đọc giá trị theo alias không dấu", () => {
    const row = {
      "nguoi phu trach nhap": "Lan",
      "ghi chu trang thai": "Đang gán",
    };

    expect(findCell(row, "person_import")).toBe("Lan");
    expect(findCell(row, "status")).toBe("Đang gán");
  });

  it("trả về chuỗi rỗng khi không có cột tương ứng", () => {
    expect(findCell({ company: "Công ty A" }, "person_export")).toBe("");
  });
});
