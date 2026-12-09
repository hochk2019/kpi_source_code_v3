import { describe, expect, it } from "vitest";

import { buildCompanyRows, buildCompanyStrip, filterCompanyRows, parseCompanyNewParam, serializeCompanyNew } from "@/components/reporting/companiesViewModel.js";

function makeStaff(overrides = {}) {
  return {
    key: "staff-an",
    name: "Nguyễn Văn An",
    teamLabel: "Team X",
    teamNames: ["Team X"],
    stats: { decls: 10, items: 25, kpi: 100, import: 6, export: 4 },
    adjustmentMetrics: { totalPoints: 20, entryCount: 2 },
    rows: [
      {
        so_tk: "TK1",
        mst: "0101234567",
        cong_ty: "Công ty An Phát",
        nhan_vien: "Nguyễn Văn An",
        team: "Team X",
        kpi: 40,
        num_items: 4,
      },
      {
        so_tk: "TK2",
        mst: "0101234567",
        cong_ty: "Công ty An Phát",
        nhan_vien: "Nguyễn Văn An",
        team: "Team X",
        kpi: 20,
        num_items: 2,
      },
      {
        so_tk: "TK3",
        mst: "0107654321",
        cong_ty: "Công ty Bình Minh",
        nhan_vien: "Nguyễn Văn An",
        team: "Team X",
        kpi: 10,
        num_items: 1,
      },
    ],
    companies: [],
    ...overrides,
  };
}

function makeSecondStaff(overrides = {}) {
  return makeStaff({
    key: "staff-binh",
    name: "Trần Thị Bình",
    teamLabel: "Team Y",
    teamNames: ["Team Y"],
    stats: { decls: 5, items: 9, kpi: 50, import: 2, export: 3 },
    adjustmentMetrics: { totalPoints: 0, entryCount: 0 },
    rows: [
      {
        so_tk: "TK4",
        mst: "0101234567",
        cong_ty: "Công ty An Phát",
        nhan_vien: "Trần Thị Bình",
        team: "Team Y",
        kpi: 5,
        num_items: 1,
      },
    ],
    ...overrides,
  });
}

describe("buildCompanyRows", () => {
  const insights = {
    companies: [
      { mst: "0101234567", name: "Công ty An Phát", decls: 3, kpi: 65, isNew: true },
      { mst: "0107654321", name: "Công ty Bình Minh", decls: 1, kpi: 10, isNew: false },
    ],
  };

  it("gom theo doanh nghiệp qua nhiều nhân viên, cộng tờ khai và KPI", () => {
    const rows = buildCompanyRows([makeStaff(), makeSecondStaff()], insights);
    const anPhat = rows.find((row) => row.mst === "0101234567");
    expect(anPhat).toMatchObject({
      cong_ty: "Công ty An Phát",
      mst: "0101234567",
      decls: 3,
      kpi: 65,
      isNew: true,
    });
    expect(anPhat.staff).toBe("Nguyễn Văn An, Trần Thị Bình");
  });

  it("giữ row doanh nghiệp riêng và đánh dấu isNew false khi insights nói false", () => {
    const rows = buildCompanyRows([makeStaff()], insights);
    const binhMinh = rows.find((row) => row.mst === "0107654321");
    expect(binhMinh).toMatchObject({ decls: 1, kpi: 10, isNew: false });
  });

  it("fallback dùng companies đã gom khi staff không có rows chi tiết", () => {
    const rows = buildCompanyRows([
      makeStaff({
        rows: [],
        companies: [{ mst: "0101234567", cong_ty: "Công ty An Phát", staff: "Nguyễn Văn An", decls: 4, kpi: 30 }],
      }),
    ], insights);
    expect(rows[0]).toMatchObject({ decls: 4, kpi: 30, staff: "Nguyễn Văn An" });
  });

  it("thiếu companyInsights thì isNew là null để UI có thể bỏ cột Mới", () => {
    const rows = buildCompanyRows([makeStaff()], null);
    expect(rows[0].isNew).toBeNull();
  });

  it("bỏ qua rows không có cả MST lẫn tên công ty", () => {
    const rows = buildCompanyRows([
      makeStaff({ rows: [{ so_tk: "ADJ", kpi: 99, nhan_vien: "Nguyễn Văn An" }] }),
    ], insights);
    expect(rows).toEqual([]);
  });
});

describe("filterCompanyRows", () => {
  const companyRows = buildCompanyRows([makeStaff(), makeSecondStaff()], {
    companies: [{ mst: "0101234567", name: "Công ty An Phát", isNew: true }],
  });

  it("lọc theo MST, tên công ty hoặc nhân viên phụ trách không dấu", () => {
    expect(filterCompanyRows(companyRows, { q: "0107654321" })).toHaveLength(1);
    expect(filterCompanyRows(companyRows, { q: "an phat" })[0].mst).toBe("0101234567");
    expect(filterCompanyRows(companyRows, { q: "tran thi binh" })[0].mst).toBe("0101234567");
  });
});

// Bang test design muc 10 (spec report-page-upgrade D3).
describe("buildCompanyStrip", () => {
  const stripRows = [
    { decls: 81, isNew: false, staff: "A" },
    { decls: 52, isNew: false, staff: "B" },
    { decls: 40, isNew: false, staff: "" },
    { decls: 27, isNew: true, staff: "C" },
    { decls: 22, isNew: true, staff: "D" },
    { decls: 10, isNew: false, staff: "E" },
  ];

  it("row 1: dem so doanh nghiep, moi trong ky, ty trong top 5 va chua gan nhan vien", () => {
    expect(buildCompanyStrip(stripRows, 369)).toEqual({ count: 6, newCount: 2, topFiveShare: 60.2, withoutStaff: 1 });
  });

  it("row 2: rows rong thi moi chi so la 0", () => {
    expect(buildCompanyStrip([], 0)).toEqual({ count: 0, newCount: 0, topFiveShare: 0, withoutStaff: 0 });
  });
});

describe("filterCompanyRows newOnly", () => {
  const rows = [
    { cong_ty: "Công ty A", mst: "01", staff: "An", isNew: true },
    { cong_ty: "Công ty B", mst: "02", staff: "Bình", isNew: false },
  ];

  it("newOnly chi giu doanh nghiep moi", () => {
    expect(filterCompanyRows(rows, { newOnly: true })).toHaveLength(1);
    expect(filterCompanyRows(rows, { newOnly: true })[0].mst).toBe("01");
  });

  it("newOnly ket hop duoc voi q", () => {
    expect(filterCompanyRows(rows, { q: "cong ty a", newOnly: true })).toHaveLength(1);
    expect(filterCompanyRows(rows, { q: "cong ty b", newOnly: true })).toHaveLength(0);
  });
});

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
