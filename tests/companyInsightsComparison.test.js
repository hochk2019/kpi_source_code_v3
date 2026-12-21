import { describe, expect, it } from "vitest";
import { buildCompanyInsights } from "../packages/domain/src/companyInsights.js";

// spec company-view-redo T2/T3: số liệu theo doanh nghiệp cần lịch sử — tính trên toàn bộ dòng đã đọc.
const r = (mst, name, date, extra = {}) => ({ mst, cong_ty: name, date, loai_hinh: "A12", ...extra });
const ROWS = [
  // A: kỳ này 3 tờ (2 xanh, 1 đỏ, đại lý JNB 2 lần), cùng kỳ trước 1, cả kỳ trước 2, tháng 10 có 1.
  r("0100000001", "CÔNG TY A", "2026-12-02", { customs_channel: "xanh", agency_text: "JNB" }),
  r("0100000001", "CÔNG TY A", "2026-12-05", { customs_channel: "xanh", agency_text: "JNB" }),
  r("0100000001", "CÔNG TY A", "2026-12-20", { customs_channel: "do", agency_text: "" }),
  r("0100000001", "CÔNG TY A", "2026-11-10"),
  r("0100000001", "CÔNG TY A", "2026-11-28"),
  r("0100000001", "CÔNG TY A", "2026-10-03"),
  // B: quay lại — có tờ tháng 9, tháng 11 không có.
  r("0200000002", "CÔNG TY B", "2026-12-15", { customs_channel: "vang" }),
  r("0200000002", "CÔNG TY B", "2026-09-01"),
  // C: kỳ này chưa có tờ; tháng 11 có 3 (cùng kỳ 01–21/11: 2).
  r("0300000003", "CÔNG TY C", "2026-11-02", { agency_text: "KORNET" }),
  r("0300000003", "CÔNG TY C", "2026-11-21"),
  r("0300000003", "CÔNG TY C", "2026-11-25"),
  // D: mới.
  r("0400000004", "CÔNG TY D", "2026-12-18"),
];
const OPTIONS = {
  from: "2026-12-01",
  to: "2026-12-31",
  comparison: { from: "2026-11-01", to: "2026-11-21" },
  previous: { from: "2026-11-01", to: "2026-11-30" },
};

describe("buildCompanyInsights — so sánh kỳ trước (spec company-view-redo)", () => {
  const out = buildCompanyInsights(ROWS, OPTIONS);
  const by = new Map(out.companies.map((c) => [c.mst, c]));

  it("cùng kỳ, cả kỳ trước, lần cuối có tờ trước kỳ", () => {
    expect(by.get("0100000001")).toMatchObject({ decls: 3, prevSame: 1, prevFull: 2, lastBefore: "2026-11-28", isNew: false, status: "" });
    expect(by.get("0200000002")).toMatchObject({ decls: 1, prevSame: 0, prevFull: 0, lastBefore: "2026-09-01", isNew: false, status: "back" });
    expect(by.get("0400000004")).toMatchObject({ decls: 1, prevSame: 0, prevFull: 0, lastBefore: "", isNew: true, status: "new" });
  });

  it("luồng hải quan và đại lý (tên ghi nhiều nhất trong kỳ)", () => {
    expect(by.get("0100000001").channels).toEqual({ xanh: 2, vang: 0, do: 1, chua: 0 });
    expect(by.get("0100000001").agency).toBe("JNB");
    expect(by.get("0400000004").channels).toEqual({ xanh: 0, vang: 0, do: 0, chua: 1 });
  });

  it("12 tháng kết thúc ở tháng của kỳ", () => {
    const monthly = by.get("0100000001").monthly;
    expect(monthly).toHaveLength(12);
    expect(monthly[0]).toEqual({ key: "2026-01", decls: 0 });
    expect(monthly.slice(-3)).toEqual([{ key: "2026-10", decls: 1 }, { key: "2026-11", decls: 2 }, { key: "2026-12", decls: 3 }]);
  });

  it("chi tiết trong kỳ cho tab Doanh nghiệp: loại hình, chi cục, nhập/xuất, theo ngày (kỳ ≤ 62 ngày)", () => {
    const rows = [
      ...ROWS,
      r("0100000001", "CÔNG TY A", "2026-12-20", { loai_hinh: "B11", ma_hq: "18A3", so_tk: "30000000001" }),
    ];
    const a = buildCompanyInsights(rows, OPTIONS).companies.find((c) => c.mst === "0100000001");
    expect(a.types).toEqual([{ code: "A12", decls: 3 }, { code: "B11", decls: 1 }]);
    expect(a.offices).toEqual([{ maHq: "", decls: 3 }, { maHq: "18A3", decls: 1 }]);
    expect([a.imports, a.exports]).toEqual([3, 1]);
    expect(a.days).toEqual([{ date: "2026-12-02", decls: 1 }, { date: "2026-12-05", decls: 1 }, { date: "2026-12-20", decls: 2 }]);
    const year = buildCompanyInsights(rows, { ...OPTIONS, from: "2026-01-01", to: "2026-12-31" }).companies.find((c) => c.mst === "0100000001");
    expect(year.days).toEqual([]);
  });

  it("doanh nghiệp kỳ này chưa có tờ (có tờ cả kỳ trước), nhiều tờ trước", () => {
    expect(out.previousOnly).toEqual([{ mst: "0300000003", name: "CÔNG TY C", prevFull: 3, prevSame: 2, lastDate: "2026-11-25", agency: "KORNET" }]);
  });

  it("thiếu comparison/previous: giữ hành vi cũ, không có trường so sánh", () => {
    const old = buildCompanyInsights(ROWS, { from: "2026-12-01", to: "2026-12-31" });
    expect(old.companies.find((c) => c.mst === "0100000001")).toEqual({ mst: "0100000001", name: "CÔNG TY A", decls: 3, isNew: false, kpi: 0 });
    expect(old.previousOnly).toEqual([]);
  });
});
