import { describe, expect, it } from "vitest";
import {
  buildCompanyOverview,
  buildCompanyInsightItems,
  filterCompanyOverview,
} from "../src/components/reporting/companies/companyOverviewModel.js";

// spec company-view-redo L1/T2/T3: model tab Theo doanh nghiệp kiểu B.
const row = (mst, cong_ty, extra = {}) => ({
  mst, cong_ty, date: "2026-12-05", loai_hinh: "A12", ma_hq: "18A3", isExport: false, kpi: 2, num_items: 3, licenses: 0, hasCO: false, ...extra,
});
const STAFF = [
  { key: "hoa", name: "Nguyễn Xuân Hòa", rows: [
    row("01", "CÔNG TY A", { kpi: 3 }), row("01", "CÔNG TY A", { isExport: true, loai_hinh: "B11", date: "2026-12-06", kpi: 1 }),
    row("02", "CÔNG TY B"),
  ] },
  { key: "hang", name: "Nguyễn Thị Hằng", rows: [row("01", "CÔNG TY A", { ma_hq: "18BC", licenses: 2, hasCO: true })] },
  { key: "__unassigned_staff__", name: "Chưa gán", rows: [row("03", "CÔNG TY C", { nhan_vien: "Chưa gán" })] },
];
const INSIGHTS = {
  companies: [
    { mst: "01", name: "CÔNG TY A", decls: 3, isNew: false, prevSame: 12, prevFull: 20, lastBefore: "2026-11-28", status: "", channels: { xanh: 2, vang: 0, do: 1, chua: 0 }, agency: "JNB", monthly: [{ key: "2026-12", decls: 3 }] },
    { mst: "02", name: "CÔNG TY B", decls: 1, isNew: false, prevSame: 0, prevFull: 0, lastBefore: "2026-08-01", status: "back", channels: { xanh: 1, vang: 0, do: 0, chua: 0 }, agency: "", monthly: [] },
    { mst: "03", name: "CÔNG TY C", decls: 1, isNew: true, prevSame: 0, prevFull: 0, lastBefore: "", status: "new", channels: { xanh: 0, vang: 0, do: 0, chua: 1 }, agency: "", monthly: [] },
  ],
  previousOnly: [
    { mst: "09", name: "CÔNG TY KOMOS", prevFull: 71, prevSame: 50, lastDate: "2026-11-30", agency: "JNB" },
    { mst: "08", name: "CÔNG TY NHỎ", prevFull: 2, prevSame: 1, lastDate: "2026-11-10", agency: "" },
  ],
};

describe("buildCompanyOverview", () => {
  const ov = buildCompanyOverview({ staff: STAFF, companyInsights: INSIGHTS });
  const a = ov.rows.find((r) => r.mst === "01");

  it("gom theo doanh nghiệp từ dòng tờ khai: nhân viên, chưa gán, nhập/xuất, loại hình, chi cục, điểm/tờ", () => {
    expect(ov.rows.map((r) => r.mst)).toEqual(["01", "02", "03"]);
    expect(a).toMatchObject({
      name: "CÔNG TY A", decls: 3, kpi: 6, ppd: 2, imports: 2, exports: 1, items: 9, licenses: 2, co: 1,
      staff: [{ name: "Nguyễn Xuân Hòa", decls: 2 }, { name: "Nguyễn Thị Hằng", decls: 1 }], unassigned: 0,
      types: [{ code: "A12", decls: 2 }, { code: "B11", decls: 1 }],
      offices: [{ maHq: "18A3", decls: 2 }, { maHq: "18BC", decls: 1 }],
      days: [{ date: "2026-12-05", decls: 2 }, { date: "2026-12-06", decls: 1 }],
      rank: 1, prevSame: 12, change: -0.75, status: "", agency: "JNB",
    });
    expect(a.share).toBeCloseTo(0.6);
    expect(ov.rows.find((r) => r.mst === "03")).toMatchObject({ staff: [], unassigned: 1, status: "new", change: null });
  });

  it("tổng: số DN, cùng kỳ, mới/quay lại, kỳ này chưa có tờ, độ tập trung, DN có tờ chưa gán", () => {
    expect(ov.totals).toEqual({
      count: 3, prevCount: 3, newCount: 1, backCount: 1, lostCount: 2, lostBig: 1,
      totalDecls: 5, halfCount: 1, topFiveShare: 100, ppdAll: 2, unassignedCompanies: 1,
    });
    expect(ov.lost.map((r) => r.mst)).toEqual(["09", "08"]);
  });

  it("chưa có số liệu so sánh từ máy chủ (bản cũ): vẫn chạy, không có số cùng kỳ", () => {
    const plain = buildCompanyOverview({ staff: STAFF, companyInsights: { companies: [{ mst: "03", isNew: true }] } });
    expect(plain.rows.find((r) => r.mst === "01")).toMatchObject({ prevSame: null, change: null, status: "" });
    expect(plain.rows.find((r) => r.mst === "03").status).toBe("new");
    expect(plain.hasComparison).toBe(false);
  });
});

describe("buildCompanyOverview — trang tải không kèm dòng tờ khai (rows:false)", () => {
  // Đúng dạng trang Báo cáo nhận: staff.companies gộp sẵn, rows rỗng; chi tiết trong kỳ lấy từ companyInsights.
  const STAFF_AGG = [
    { key: "hoa", name: "Nguyễn Xuân Hòa", rows: [], companies: [{ mst: "01", cong_ty: "CÔNG TY A", decls: 2, kpi: 4, items: 6, licenses: 0, co: 0 }] },
    { key: "hang", name: "Nguyễn Thị Hằng", rows: [], companies: [{ mst: "01", cong_ty: "CÔNG TY A", decls: 1, kpi: 2, items: 3, licenses: 2, co: 1 }] },
    { key: "__unassigned_staff__", name: "Chưa gán", rows: [], companies: [{ mst: "03", cong_ty: "CÔNG TY C", decls: 1, kpi: 2, items: 3, licenses: 0, co: 0 }] },
  ];
  const DETAIL = {
    companies: [
      { ...INSIGHTS.companies[0], types: [{ code: "A12", decls: 2 }, { code: "B11", decls: 1 }], offices: [{ maHq: "18A3", decls: 3 }], imports: 2, exports: 1, days: [{ date: "2026-12-05", decls: 3 }] },
      { ...INSIGHTS.companies[2], types: [{ code: "A12", decls: 1 }], offices: [], imports: 1, exports: 0, days: [] },
    ],
    previousOnly: [],
  };

  it("số tờ, điểm, nhân viên từ bản gộp; loại hình, chi cục, nhập/xuất, theo ngày từ máy chủ", () => {
    const ov = buildCompanyOverview({ staff: STAFF_AGG, companyInsights: DETAIL });
    expect(ov.rows.find((r) => r.mst === "01")).toMatchObject({
      name: "CÔNG TY A", decls: 3, kpi: 6, ppd: 2, items: 9, licenses: 2, co: 1,
      staff: [{ name: "Nguyễn Xuân Hòa", decls: 2 }, { name: "Nguyễn Thị Hằng", decls: 1 }], unassigned: 0,
      types: [{ code: "A12", decls: 2 }, { code: "B11", decls: 1 }], offices: [{ maHq: "18A3", decls: 3 }],
      imports: 2, exports: 1, days: [{ date: "2026-12-05", decls: 3 }], prevSame: 12,
    });
    expect(ov.rows.find((r) => r.mst === "03")).toMatchObject({ decls: 1, unassigned: 1, staff: [], status: "new" });
    expect(ov.totals.unassignedCompanies).toBe(1);
  });
});

describe("filterCompanyOverview", () => {
  const ov = buildCompanyOverview({ staff: STAFF, companyInsights: INSIGHTS });
  it("lọc nhanh + tìm (không dấu, theo tên, MST, nhân viên)", () => {
    expect(filterCompanyOverview(ov, { filter: "down" }).map((r) => r.mst)).toEqual(["01"]);
    expect(filterCompanyOverview(ov, { filter: "fresh" }).map((r) => r.mst)).toEqual(["02", "03"]);
    expect(filterCompanyOverview(ov, { filter: "lost" }).map((r) => r.mst)).toEqual(["09", "08"]);
    expect(filterCompanyOverview(ov, { filter: "unassigned" }).map((r) => r.mst)).toEqual(["03"]);
    expect(filterCompanyOverview(ov, { q: "hang" }).map((r) => r.mst)).toEqual(["01"]);
    expect(filterCompanyOverview(ov, { q: "cong ty b" }).map((r) => r.mst)).toEqual(["02"]);
  });
});

describe("buildCompanyInsightItems", () => {
  it("nhận định: giảm mạnh, khách lớn kỳ này chưa có tờ, mới/quay lại, độ tập trung, luồng đỏ, chưa gán", () => {
    const ov = buildCompanyOverview({ staff: STAFF, companyInsights: INSIGHTS });
    const items = buildCompanyInsightItems(ov);
    expect(items.map((i) => i.kind)).toEqual(["down", "lost", "fresh", "concentration", "unassigned"]);
    expect(items[0]).toMatchObject({ text: "CÔNG TY A giảm mạnh nhất: 12 → 3 tờ so với cùng kỳ.", action: { type: "pick", mst: "01" } });
    expect(items[1]).toMatchObject({ text: "1 doanh nghiệp kỳ trước có từ 5 tờ nhưng kỳ này chưa có tờ nào: CÔNG TY KOMOS (71 tờ).", action: { type: "filter", filter: "lost" } });
    expect(items[2].text).toBe("1 doanh nghiệp lần đầu có tờ khai, 1 doanh nghiệp quay lại sau ít nhất một kỳ không có tờ.");
    expect(items[3].text).toBe("1/3 doanh nghiệp làm ra một nửa số tờ khai của kỳ.");
    expect(items[4]).toMatchObject({ text: "1 doanh nghiệp có tờ khai chưa gán nhân viên.", action: { type: "filter", filter: "unassigned" } });
  });
});
