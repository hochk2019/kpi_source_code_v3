import { describe, it, expect } from "vitest";
import { buildCompanyInsights } from "@/components/reporting/companyInsights.js";

const FIELDS = { mst: "m", name: "n", date: "d", loaiHinh: "lh", kpi: "k", soTk: "stk" };
const PERIOD = { from: "2026-11-01", to: "2026-11-30" };

function row(mst, name, date, extra = {}) {
  return { m: mst, n: name, d: date, ...extra };
}

function build(rows, extra = {}) {
  return buildCompanyInsights(rows, { ...PERIOD, fields: FIELDS, ...extra });
}

describe("buildCompanyInsights — bang test cua spec 2.5", () => {
  it("dem decls trong ky, isNew theo ngay som nhat tren toan bo rows", () => {
    const out = build([
      row("111", "A", "05/11/2026"),
      row("111", "A", "10/11/2026"),
      row("222", "B", "07/11/2026"),
      row("222", "B", "20/09/2026"),
    ]);
    expect(out.companyCount).toBe(2);
    expect(out.newCompanyCount).toBe(1);
    expect(out.companies).toHaveLength(2);
    const [a, b] = out.companies;
    expect(a).toMatchObject({ mst: "111", name: "A", decls: 2, isNew: true });
    expect(b).toMatchObject({ mst: "222", name: "B", decls: 1, isNew: false });
  });

  it("ngay cuoi ky tinh ca ngay 30/11 (bao ham)", () => {
    const out = build([row("333", "C", "30/11/2026")]);
    expect(out.companyCount).toBe(1);
    expect(out.companies[0]).toMatchObject({ mst: "333", decls: 1, isNew: true });
  });

  it("ngay ngoai ky (01/12) khong tinh", () => {
    const out = build([row("333", "C", "01/12/2026")]);
    expect(out.companyCount).toBe(0);
    expect(out.companies).toHaveLength(0);
  });

  it("row khong co MST bi bo qua", () => {
    const out = build([row("", "D", "05/11/2026"), row(null, "D", "05/11/2026")]);
    expect(out.companyCount).toBe(0);
  });

  it("row co ngay khong doc duoc khong tinh gi ca", () => {
    const out = build([row("444", "E", "khong phai ngay")]);
    expect(out.companyCount).toBe(0);
    expect(out.companies).toHaveLength(0);
  });

  it("hai cong ty cung so decls xep theo ten tang dan", () => {
    const out = build([
      row("111", "Bình Minh", "05/11/2026"),
      row("222", "An Phát", "06/11/2026"),
    ]);
    expect(out.companies.map((c) => c.name)).toEqual(["An Phát", "Bình Minh"]);
  });
});

describe("buildCompanyInsights — chi tiet bo sung", () => {
  it("newCompanies liet ke MST, ten, firstDate ISO va decls trong ky", () => {
    const out = build([
      row("111", "A", "05/11/2026"),
      row("111", "A", "10/11/2026"),
      row("222", "B", "07/11/2026"),
      row("222", "B", "20/09/2026"),
    ]);
    expect(out.newCompanies).toEqual([
      { mst: "111", name: "A", firstDate: "2026-11-05", decls: 2 },
    ]);
  });

  it("loaiHinh dem theo ma trong ky, xep giam dan, bo ma rong", () => {
    const out = build([
      row("111", "A", "05/11/2026", { lh: "E31" }),
      row("111", "A", "06/11/2026", { lh: "E31" }),
      row("222", "B", "07/11/2026", { lh: "B11" }),
      row("222", "B", "08/11/2026", { lh: "" }),
      row("333", "C", "01/12/2026", { lh: "E31" }),
    ]);
    expect(out.loaiHinh).toEqual([
      { code: "E31", decls: 2 },
      { code: "B11", decls: 1 },
    ]);
  });

  it("dem nhap/xuat trong ky theo isExportDecl", () => {
    const out = build([
      row("111", "A", "05/11/2026", { lh: "E31", stk: "1001" }),
      row("111", "A", "06/11/2026", { lh: "B11", stk: "1002" }),
      row("222", "B", "07/11/2026", { lh: "E31", stk: "1003" }),
    ]);
    expect(out.importCount).toBe(2);
    expect(out.exportCount).toBe(1);
  });

  it("kpi cong don tu rows khi row co kpi", () => {
    const out = build([
      row("111", "A", "05/11/2026", { k: 1.5 }),
      row("111", "A", "06/11/2026", { k: 2.5 }),
    ]);
    expect(out.companies[0].kpi).toBe(4);
  });

  it("kpi lay tu companyKpi cua read model khi row khong co", () => {
    const out = build(
      [row("111", "A", "05/11/2026")],
      { companyKpi: { "111": 12.5 } },
    );
    expect(out.companies[0].kpi).toBe(12.5);
  });

  it("kpi bi bo qua khi ca row lan read model deu khong co", () => {
    const out = build([row("111", "A", "05/11/2026")]);
    expect(out.companies[0].kpi).toBeUndefined();
  });

  it("doc ten truong mac dinh cua du lieu that khi khong truyen fields", () => {
    const out = buildCompanyInsights(
      [
        { mst: "111", cong_ty: "A", ngay_dang_ky: "05/11/2026", loai_hinh: "E31" },
        { ma_so_thue: "222", ten_cong_ty: "B", raw_date: "2026-11-07", loaiHinh: "B11" },
      ],
      PERIOD,
    );
    expect(out.companyCount).toBe(2);
    expect(out.companies[0]).toMatchObject({ mst: "111", name: "A" });
    expect(out.loaiHinh).toHaveLength(2);
  });

  it("chuoi rong va null tra ket qua rong", () => {
    expect(buildCompanyInsights(null, PERIOD).companyCount).toBe(0);
    expect(buildCompanyInsights([], PERIOD).companies).toEqual([]);
  });
});
