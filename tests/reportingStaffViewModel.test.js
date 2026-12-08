import { describe, expect, it } from "vitest";

import {
  DEFAULT_STAFF_SORT,
  buildCompanyRows,
  buildStaffRows,
  buildStaffTotals,
  filterCompanyRows,
  filterStaffRows,
  parseStaffByParam,
  parseStaffQueryParam,
  parseStaffSortParam,
  parseStaffTeamParam,
  serializeStaffBy,
  serializeStaffQuery,
  serializeStaffSort,
  serializeStaffTeam,
} from "@/components/reporting/staffViewModel.js";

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

describe("buildStaffRows", () => {
  it("tách Điểm KPI chưa cộng trừ, Cộng trừ và Tổng điểm đã cộng trừ", () => {
    const rows = buildStaffRows([makeStaff()]);
    expect(rows[0]).toMatchObject({
      key: "staff-an",
      name: "Nguyễn Văn An",
      team: "Team X",
      decls: 10,
      items: 25,
      kpi: 80,
      adjust: 20,
      total: 100,
    });
  });

  it("đếm số doanh nghiệp distinct theo MST hoặc tên công ty từ rows chi tiết", () => {
    const rows = buildStaffRows([makeStaff()]);
    expect(rows[0].companies).toBe(2);
    expect(rows[0].companyNames).toEqual(["Công ty An Phát", "Công ty Bình Minh"]);
  });

  it("fallback đếm doanh nghiệp từ companies đã gom khi rows chi tiết rỗng", () => {
    const rows = buildStaffRows([
      makeStaff({
        rows: [],
        companies: [
          { mst: "0101234567", cong_ty: "Công ty An Phát", decls: 2, kpi: 20 },
          { mst: "0101234567", cong_ty: "Công ty An Phát", decls: 1, kpi: 5 },
          { mst: "", cong_ty: "Công ty Không MST", decls: 1, kpi: 3 },
        ],
      }),
    ]);
    expect(rows[0].companies).toBe(2);
  });

  it("chịu được staff thiếu stats/rows/adjustmentMetrics và không mutate input", () => {
    const input = [{ key: "x", name: "An", teamLabel: "Team X" }];
    const snapshot = JSON.parse(JSON.stringify(input));
    const rows = buildStaffRows(input);
    expect(rows[0]).toMatchObject({ key: "x", decls: 0, items: 0, kpi: 0, adjust: 0, total: 0, companies: 0 });
    expect(input).toEqual(snapshot);
  });
});

describe("filterStaffRows", () => {
  const staffList = [makeStaff(), makeSecondStaff()];

  it("lọc theo tên nhân viên không dấu, không phân biệt hoa thường", () => {
    const result = filterStaffRows(staffList, { q: "nguyen van an" });
    expect(result.map((row) => row.key)).toEqual(["staff-an"]);
  });

  it("lọc theo MST trong rows chi tiết", () => {
    const result = filterStaffRows(staffList, { q: "0107654321" });
    expect(result.map((row) => row.key)).toEqual(["staff-an"]);
  });

  it("lọc theo tên công ty không dấu", () => {
    const result = filterStaffRows(staffList, { q: "binh minh" });
    expect(result.map((row) => row.key)).toEqual(["staff-an"]);
  });

  it("lọc theo công ty trong companies fallback khi rows chi tiết rỗng", () => {
    const fallbackStaff = makeStaff({
      key: "staff-fallback",
      rows: [],
      companies: [{ mst: "0300000000", cong_ty: "Công ty Fallback", decls: 1, kpi: 2 }],
    });
    const result = filterStaffRows([fallbackStaff, makeSecondStaff()], { q: "fallback" });
    expect(result.map((row) => row.key)).toEqual(["staff-fallback"]);
  });

  it("lọc theo key tổ đội (key read model là tên tổ đã normalize)", () => {
    const result = filterStaffRows(staffList, { team: "team x" });
    expect(result.map((row) => row.key)).toEqual(["staff-an"]);
  });

  it("team rỗng hoặc all thì không lọc; kết hợp được team và q", () => {
    expect(filterStaffRows(staffList, { team: "all" })).toHaveLength(2);
    expect(filterStaffRows(staffList, {})).toHaveLength(2);
    const result = filterStaffRows(staffList, { team: "team y", q: "0101234567" });
    expect(result.map((row) => row.key)).toEqual(["staff-binh"]);
  });
});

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

describe("buildStaffTotals", () => {
  it("cộng tổng tờ khai, mục hàng, điểm KPI, cộng trừ và tổng điểm trên rows đã lọc", () => {
    const rows = buildStaffRows([makeStaff(), makeSecondStaff()]);
    expect(buildStaffTotals(rows)).toEqual({ decls: 15, items: 34, kpi: 130, adjust: 20, total: 150 });
  });

  it("rows rỗng trả tổng 0", () => {
    expect(buildStaffTotals([])).toEqual({ decls: 0, items: 0, kpi: 0, adjust: 0, total: 0 });
  });
});

describe("parse/serialize URL params của view Theo nhân viên", () => {
  it("sort mặc định kpi:desc khi thiếu hoặc sai", () => {
    expect(parseStaffSortParam(null)).toEqual(DEFAULT_STAFF_SORT);
    expect(parseStaffSortParam("bogus:desc")).toEqual(DEFAULT_STAFF_SORT);
    expect(parseStaffSortParam("kpi:sideways")).toEqual(DEFAULT_STAFF_SORT);
  });

  it("parse đúng cột sort của cả bảng nhân viên và bảng doanh nghiệp", () => {
    for (const key of ["name", "team", "decls", "items", "kpi", "adjust", "total", "companies", "cong_ty", "mst", "staff", "isNew"]) {
      expect(parseStaffSortParam(`${key}:asc`)).toEqual({ key, direction: "asc" });
    }
  });

  it("serialize sort trả null khi mặc định, chuỗi khi khác", () => {
    expect(serializeStaffSort(DEFAULT_STAFF_SORT)).toBeNull();
    expect(serializeStaffSort({ key: "total", direction: "asc" })).toBe("total:asc");
  });

  it("q trim và serialize null khi rỗng", () => {
    expect(parseStaffQueryParam("  An Phát  ")).toBe("An Phát");
    expect(parseStaffQueryParam(null)).toBe("");
    expect(serializeStaffQuery("")).toBeNull();
    expect(serializeStaffQuery(" 0101 ")).toBe("0101");
  });

  it("team mặc định all và serialize null khi all/rỗng", () => {
    expect(parseStaffTeamParam(null)).toBe("all");
    expect(parseStaffTeamParam("team x")).toBe("team x");
    expect(serializeStaffTeam("all")).toBeNull();
    expect(serializeStaffTeam("team x")).toBe("team x");
  });

  it("by mặc định staff, chỉ chấp nhận company là giá trị khác", () => {
    expect(parseStaffByParam(null)).toBe("staff");
    expect(parseStaffByParam("bogus")).toBe("staff");
    expect(parseStaffByParam("company")).toBe("company");
    expect(serializeStaffBy("staff")).toBeNull();
    expect(serializeStaffBy("company")).toBe("company");
  });
});

describe("buildStaffRows với countOnly (spec team-roster-manager-dates 4.2)", () => {
  it("truyền countOnly qua row để bảng hiển thị gạch ngang ở ô điểm", () => {
    const rows = buildStaffRows([makeStaff({ countOnly: true })]);
    expect(rows[0].countOnly).toBe(true);
  });

  it("nhân viên thường không có countOnly", () => {
    const rows = buildStaffRows([makeStaff()]);
    expect(rows[0].countOnly).toBeUndefined();
  });
});
