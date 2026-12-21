import { describe, expect, it } from "vitest";

import { parseCompanyNewParam, serializeCompanyNew } from "@/components/reporting/companiesViewModel.js";

// Phần gom/lọc/dải số của tab Theo doanh nghiệp: tests/companyOverviewModel.test.js (spec company-view-redo).
describe("parse/serialize param new", () => {
  it("parseCompanyNewParam chi nhan 1", () => {
    expect(parseCompanyNewParam("1")).toBe(true);
    expect(parseCompanyNewParam(null)).toBe(false);
    expect(parseCompanyNewParam("0")).toBe(false);
  });

  it("serializeCompanyNew bo mac dinh tat", () => {
    expect(serializeCompanyNew(false)).toBeNull();
    expect(serializeCompanyNew(true)).toBe("1");
  });
});
