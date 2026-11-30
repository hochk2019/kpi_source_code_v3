import { describe, expect, it } from "vitest";
import {
  filterAgencies,
  resolveAgencyCell,
  resolveAgencyToken,
  sortAgencies,
  validateAgencyForm,
} from "../src/components/hq-agency-catalog/model/agencyCatalogModel.js";

const items = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    taxCode: "0999000021",
    fullName: "Công ty TNHH FC LOGISTICS Việt Nam",
    shortName: "",
    label: "FC LOGISTICS",
    usageCount: 0,
    needsReview: false,
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    taxCode: "0999000022",
    fullName: "Công ty G&B",
    shortName: "G&B",
    label: "G&B",
    usageCount: 2,
    needsReview: false,
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    taxCode: "",
    fullName: "",
    shortName: "FCL",
    label: "FCL",
    usageCount: 1,
    needsReview: true,
  },
];

describe("hq agency catalog model", () => {
  it("lọc theo tên, tên viết tắt và MST không phân biệt dấu", () => {
    expect(filterAgencies(items, { query: "fc logis" })).toHaveLength(1);
    expect(filterAgencies(items, { query: "g&b" })).toHaveLength(1);
    expect(filterAgencies(items, { query: "0999000022" })).toHaveLength(1);
  });

  it("lọc các đại lý cần bổ sung", () => {
    const result = filterAgencies(items, { needsReviewOnly: true });
    expect(result).toHaveLength(1);
    expect(result[0].label).toBe("FCL");
  });

  it("sắp xếp theo tên trên tờ khai", () => {
    expect(sortAgencies(items).map((item) => item.label)).toEqual(["FC LOGISTICS", "FCL", "G&B"]);
  });

  it("resolve token theo MST khi token có 10 hoặc 13 chữ số", () => {
    expect(resolveAgencyToken("0999000021", items)?.label).toBe("FC LOGISTICS");
    expect(resolveAgencyToken("0999-000 021", items)?.label).toBe("FC LOGISTICS");
    expect(resolveAgencyToken("FC LOGISTICS", items)?.taxCode).toBe("0999000021");
    expect(resolveAgencyToken("g&b", items)?.label).toBe("G&B");
  });

  it("resolve một ô đại lý giữ khoảng trắng trong tên và tách đúng separator", () => {
    expect(resolveAgencyCell("FC LOGISTICS, G&B; FCL|KHÔNG CÓ", items)).toEqual({
      labels: ["FC LOGISTICS", "G&B", "FCL"],
      unknown: ["KHÔNG CÓ"],
    });
  });

  it("validate là wrapper của quy tắc dùng chung và trả đúng message MST", () => {
    const result = validateAgencyForm({
      action: "create",
      values: { taxCode: "123", fullName: "Công ty TNHH FC LOGISTICS Việt Nam", shortName: "" },
      existing: items,
    });
    expect(result.ok).toBe(false);
    expect(result.message).toBe("MST đại lý phải có 10 hoặc 13 chữ số.");
  });

  it("validate phát hiện trùng label dù item public không có labelNormalized", () => {
    const result = validateAgencyForm({
      action: "create",
      values: { taxCode: "0999000099", fullName: "x", shortName: "fc logistics" },
      existing: items,
    });
    expect(result.ok).toBe(false);
    expect(result.code).toBe("hq_agency_duplicate_label");
  });
});
