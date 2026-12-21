import { describe, expect, it } from "vitest";

import {
  REPORT_EXPORT_EMPTY_MESSAGE,
  buildCompanyExportDataset,
  buildReportExportDataset,
  buildReportExportFileName,
  resolveReportExportBlockReason,
} from "@/components/reporting/reportViewerExportModel.js";

// Fixture X của design 18.1: summary decls 369, import 182, export 187, kpi 787,
// licensedDecls 8, licenses 10, co 20, coLines 129, companyCount 93; adjustments
// totalPoints 12.5; companyInsights newCompanyCount 5; previous decls 347, kpi 731.
function fixtureX() {
  const declRow1 = {
    date: "2026-11-02",
    so_tk: "10234567890",
    loai_hinh: "A11",
    isExport: false,
    num_items: 10,
    licenses: 2,
    hasCO: true,
    coLineCount: 3,
    licenseSummary: "GP01",
    kpi: 3.5,
    mst: "0101234567",
    cong_ty: "Công ty A",
    nhan_vien: "Lan",
  };
  const declRow2 = {
    date: "2026-11-05",
    so_tk: "30111111111",
    loai_hinh: "B11",
    isExport: true,
    num_items: 2,
    kpi: 2,
    mst: "0101234567",
    cong_ty: "Công ty A",
    nhan_vien: "Lan",
  };
  const adjustmentRow = { date: "2026-11-06", so_tk: "", isAdjustment: true, kpi: 0.5, nhan_vien: "Lan" };

  const report = {
    range: { from: "2026-11-01", to: "2026-11-30" },
    rules: { name: "Bộ quy tắc 2026" },
    summary: {
      decls: 369,
      import: 182,
      export: 187,
      kpi: 787,
      licensedDecls: 8,
      licenses: 10,
      co: 20,
      coLines: 129,
      companyCount: 93,
    },
    adjustments: {
      totalPoints: 12.5,
      applied: [
        {
          // Shape production thật qua toAdjustments (reportingClient.js):
          // có date/displayDate/kpi, KHÔNG có month/totalPoints.
          date: "2026-11-01",
          displayDate: "2026-11",
          staffName: "Lan",
          teamName: "T3",
          label: "Khai bổ sung",
          quantity: 2,
          kpi: 12.5,
          note: "Khách yêu cầu",
        },
      ],
    },
    companyInsights: { newCompanyCount: 5 },
    previous: { summary: { decls: 347, kpi: 731 } },
    daily: [
      { date: "2026-11-02", decls: 15, kpi: 30.5 },
      { date: "2026-11-03", decls: 12, kpi: 24 },
    ],
    trend: {
      series: [
        { key: "2026-06", period: "T6/26", decls: 300, kpi: 640, declsPrev: 280, kpiPrev: 600 },
        { key: "2026-07", period: "T7/26", decls: 310, kpi: 660, declsPrev: null, kpiPrev: null },
        { key: "2026-08", period: "T8/26", decls: 320, kpi: 680, declsPrev: 290, kpiPrev: 610 },
        { key: "2026-09", period: "T9/26", decls: 330, kpi: 700, declsPrev: 295, kpiPrev: 620 },
        { key: "2026-10", period: "T10/26", decls: 340, kpi: 720, declsPrev: 300, kpiPrev: 630 },
        { key: "2026-11", period: "T11/26", decls: 369, kpi: 787, declsPrev: 310, kpiPrev: 650 },
      ],
    },
    staff: {
      list: [
        {
          key: "lan",
          name: "Lan",
          teamLabel: "T3",
          stats: { decls: 2, kpi: 5.5, items: 12, licenses: 2, co: 1, coLines: 3 },
          licenseSummary: "GP01",
          rows: [declRow1, declRow2, adjustmentRow],
        },
      ],
    },
    teams: {
      list: [
        { key: "t3", name: "T3", stats: { decls: 100, kpi: 52, items: 40, licenses: 4, co: 2, coLines: 6 }, licenseSummary: "GP01" },
        { key: "ql", name: "QL", countOnly: true, stats: { decls: 20, kpi: 0 } },
      ],
    },
    previousTeams: undefined,
  };

  const teamRows = [
    { key: "t3", name: "T3", members: 3, decls: 100, kpi: 50, adjust: 2, total: 52, share: 100, change: 5 },
    { key: "ql", name: "QL", members: 1, decls: 20, kpi: 0, adjust: 0, total: 0, share: 0, change: null, countOnly: true },
  ];
  const staffRows = [
    {
      key: "lan",
      name: "Lan",
      team: "T3",
      teamNames: ["T3"],
      decls: 2,
      items: 12,
      kpi: 5,
      adjust: 0.5,
      total: 5.5,
      companies: 1,
      companyNames: ["Công ty A"],
      rank: 1,
      move: 2,
      vsTeam: 10,
    },
  ];
  // Dòng từ buildCompanyOverview (spec company-view-redo L3).
  const companyRows = [
    {
      mst: "0101234567", name: "Công ty A", decls: 2, kpi: 5.5, ppd: 2.8, share: 1, staff: [{ name: "Lan", decls: 2 }], unassigned: 0,
      prevSame: 4, prevFull: 6, change: -0.5, status: "new", agency: "JNB",
    },
  ];
  const companyLostRows = [{ mst: "0109999999", name: "Công ty Z", prevFull: 7, prevSame: 5, lastDate: "2026-11-30", agency: "" }];
  const insights = [{ id: "decls-change", tone: "up", text: "Tờ khai tăng 6.3% so với kỳ trước (369 so với 347)." }];

  return { report, teamRows, staffRows, companyRows, companyLostRows, insights };
}

function buildX(overrides = {}) {
  const base = fixtureX();
  return buildReportExportDataset({
    report: base.report,
    view: "overview",
    teamRows: base.teamRows,
    staffRows: base.staffRows,
    companyRows: base.companyRows,
    companyLostRows: base.companyLostRows,
    insights: base.insights,
    columnVisibility: {},
    suffix: "so với kỳ trước",
    exportedAt: "09/12/2026 10:30",
    ...overrides,
  });
}

describe("buildReportExportDataset", () => {
  it("case 1: sheets đúng thứ tự đủ 9 trang tính", () => {
    const dataset = buildX();
    expect(dataset.sheets.map((sheet) => sheet.name)).toEqual([
      "Tổng quan",
      "Nhận định",
      "Theo tổ đội",
      "Theo nhân viên",
      "Theo doanh nghiệp",
      "Theo ngày",
      "Xu hướng 6 tháng",
      "Tờ khai",
      "Phiếu điểm",
    ]);
  });

  it("case 1b: sheet Phiếu điểm điền đúng Tháng và Điểm từ shape production (date/displayDate/kpi)", () => {
    const dataset = buildX();
    const sheet = dataset.sheets.find((item) => item.name === "Phiếu điểm");
    const rows = sheet.table.rows;
    expect(rows).toHaveLength(1);
    expect(rows[0][0]).toBe("11/2026");
    expect(rows[0][1]).toBe("Lan");
    expect(rows[0][5]).toBe(12.5);
    expect(rows[0][6]).toBe("Khách yêu cầu");
  });

  it("case 2: không insights và không adjustments thì bỏ sheet Nhận định và Phiếu điểm", () => {
    const base = fixtureX();
    const report = {
      ...base.report,
      adjustments: { totalPoints: 0, applied: [] },
    };
    const dataset = buildX({ report, insights: [] });
    const names = dataset.sheets.map((sheet) => sheet.name);
    expect(names).not.toContain("Nhận định");
    expect(names).not.toContain("Phiếu điểm");
    expect(names[0]).toBe("Tổng quan");
  });

  it("case 3: sheet Tổng quan có 11 chỉ tiêu đúng thứ tự, kỳ trước và % thay đổi", () => {
    const dataset = buildX();
    const sheet = dataset.sheets.find((item) => item.name === "Tổng quan");
    expect(sheet.table.rows.map((row) => row[0])).toEqual([
      "Tổng tờ khai",
      "Tờ khai nhập",
      "Tờ khai xuất",
      "Điểm KPI",
      "Điểm cộng trừ",
      "Doanh nghiệp",
      "Doanh nghiệp mới",
      "Tờ khai có giấy phép",
      "Số giấy phép",
      "Tờ khai có C/O",
      "Dòng C/O",
    ]);
    expect(sheet.table.rows[0]).toEqual(["Tổng tờ khai", 369, 347, 6.3]);
    expect(sheet.table.rows[3]).toEqual(["Điểm KPI", 787, 731, 7.7]);
    expect(sheet.table.rows[7]).toEqual(["Tờ khai có giấy phép", 8, "", ""]);
    expect(sheet.preface[1][0]).toBe("Kỳ báo cáo");
    expect(sheet.preface[0]).toEqual(["Báo cáo KPI"]);
    expect(sheet.preface[2]).toEqual(["Bộ quy tắc", "Bộ quy tắc 2026"]);
    expect(sheet.preface[3]).toEqual(["Xuất lúc", "09/12/2026 10:30"]);
  });

  it("case 4: tổ count-only có ô điểm rỗng và ghi chú chỉ đếm số tờ", () => {
    const dataset = buildX();
    const sheet = dataset.sheets.find((item) => item.name === "Theo tổ đội");
    const qlRow = sheet.table.rows.find((row) => row[0] === "QL");
    const headers = sheet.table.columns.map((col) => col.header);
    const kpiIndex = headers.indexOf("Điểm KPI");
    const totalIndex = headers.indexOf("Tổng điểm");
    expect(qlRow[kpiIndex]).toBe("");
    expect(qlRow[totalIndex]).toBe("");
    expect(qlRow[qlRow.length - 1]).toBe("Chỉ đếm số tờ, không tính điểm");
  });

  it("case 5: sheet Tờ khai có 2 dòng (bỏ isAdjustment), Phiếu điểm có 1 dòng", () => {
    const dataset = buildX();
    const decls = dataset.sheets.find((item) => item.name === "Tờ khai");
    const adjustments = dataset.sheets.find((item) => item.name === "Phiếu điểm");
    expect(decls.table.rows).toHaveLength(2);
    expect(adjustments.table.rows).toHaveLength(1);
  });

  it("case 6: csv theo view đang xem — staff rồi schedule", () => {
    const staffDataset = buildX({ view: "staff" });
    expect(staffDataset.csv.slug).toBe("nhan-vien");
    const staffSheet = staffDataset.sheets.find((item) => item.name === "Theo nhân viên");
    expect(staffDataset.csv.table).toEqual(staffSheet.table);

    const scheduleDataset = buildX({ view: "schedule" });
    expect(scheduleDataset.csv.slug).toBe("tong-quan");
    const overviewSheet = scheduleDataset.sheets.find((item) => item.name === "Tổng quan");
    expect(scheduleDataset.csv.table).toEqual(overviewSheet.table);
  });

  it("case 7: tên file CSV theo slug view và kỳ", () => {
    expect(buildReportExportFileName({ from: "2026-11-01", to: "2026-11-30" }, "csv", "nhan-vien")).toBe(
      "bao-cao-kpi-nhan-vien-01-11-2026-30-11-2026.csv",
    );
  });

  it("case 8: summary decls 0 trả lý do chặn không có dữ liệu", () => {
    expect(resolveReportExportBlockReason({ summary: { decls: 0 } })).toBe(REPORT_EXPORT_EMPTY_MESSAGE);
    expect(resolveReportExportBlockReason({ summary: { decls: 5 } })).toBe("");
  });

  it("tỷ trọng tờ khai của tổ là phần trăm một chữ số thập phân", () => {
    const dataset = buildX();
    const sheet = dataset.sheets.find((item) => item.name === "Theo tổ đội");
    const headers = sheet.table.columns.map((col) => col.header);
    const declShareIndex = headers.indexOf("Tỷ trọng tờ khai (%)");
    const t3Row = sheet.table.rows.find((row) => row[0] === "T3");
    // T3: 100 / (100 + 20) = 83.3%
    expect(t3Row[declShareIndex]).toBe(83.3);
  });

  it("sheet Theo ngày có Thứ tiếng Việt và ngày dạng dd/mm/yyyy", () => {
    const dataset = buildX();
    const sheet = dataset.sheets.find((item) => item.name === "Theo ngày");
    expect(sheet.table.rows).toHaveLength(2);
    // 02/11/2026 là Thứ Hai.
    expect(sheet.table.rows[0].slice(0, 3)).toEqual(["02/11/2026", "Thứ Hai", 15]);
  });

  it("sheet Xu hướng 6 tháng có 6 dòng, null thành chuỗi rỗng", () => {
    const dataset = buildX();
    const sheet = dataset.sheets.find((item) => item.name === "Xu hướng 6 tháng");
    expect(sheet.table.rows).toHaveLength(6);
    expect(sheet.table.rows[1][3]).toBe("");
    expect(sheet.table.rows[1][4]).toBe("");
    expect(sheet.table.rows[0]).toEqual(["T6/26", 300, 640, 280, 600]);
  });

  it("sheet xu hướng thêm cột tờ khai và điểm KPI của từng tổ khi chuỗi tháng có tổ", () => {
    const base = fixtureX();
    const series = [
      {
        key: "2026-11",
        period: "11/2026",
        decls: 369,
        kpi: 787,
        declsPrev: 331,
        kpiPrev: 702,
        teams: [
          { key: "t3", name: "Tổ 3", decls: 139, kpi: 296.4 },
          { key: "t1", name: "Tổ 1", decls: 98, kpi: 214 },
        ],
      },
    ];
    const dataset = buildX({ report: { ...base.report, trend: { series } } });
    const sheet = dataset.sheets.find((item) => item.name === "Xu hướng 1 tháng");
    expect(sheet.table.columns.map((col) => col.header)).toEqual([
      "Tháng",
      "Tờ khai",
      "Điểm KPI",
      "Tờ khai năm trước",
      "Điểm KPI năm trước",
      "Tổ 3 · Tờ khai",
      "Tổ 3 · Điểm KPI",
      "Tổ 1 · Tờ khai",
      "Tổ 1 · Điểm KPI",
    ]);
    expect(sheet.table.rows[0]).toEqual(["11/2026", 369, 787, 331, 702, 139, 296.4, 98, 214]);
  });

  it("server trả 12 tháng: sheet xu hướng có đủ 12 dòng và tên theo số tháng thật", () => {
    const base = fixtureX();
    const series = Array.from({ length: 12 }, (_, index) => ({
      key: "m" + index, period: "T" + (index + 1), decls: index, kpi: index, declsPrev: null, kpiPrev: null,
    }));
    const dataset = buildX({ report: { ...base.report, trend: { series } } });
    const sheet = dataset.sheets.find((item) => item.name === "Xu hướng 12 tháng");
    expect(sheet.table.rows).toHaveLength(12);
    expect(dataset.sheets.some((item) => item.name === "Xu hướng 6 tháng")).toBe(false);
  });

  it("sheet Theo nhân viên có cột Hạng và So với trung bình tổ", () => {
    const dataset = buildX();
    const sheet = dataset.sheets.find((item) => item.name === "Theo nhân viên");
    const headers = sheet.table.columns.map((col) => col.header);
    expect(headers.slice(0, 4)).toEqual(["Hạng", "Thay đổi hạng", "Nhân viên", "Tổ đội"]);
    expect(headers).toContain("So với trung bình tổ (%)");
    const row = sheet.table.rows[0];
    expect(row[0]).toBe(1);
    expect(row[1]).toBe(2);
    expect(row[headers.indexOf("So với trung bình tổ (%)")]).toBe(10);
  });

  it("sheet Theo doanh nghiệp: MST dạng text, cùng kỳ, chênh lệch, điểm/tờ, trạng thái, dòng kỳ này chưa có tờ (spec company-view-redo L3)", () => {
    const dataset = buildX();
    const sheet = dataset.sheets.find((item) => item.name === "Theo doanh nghiệp");
    const headers = sheet.table.columns.map((col) => col.header);
    expect(headers).toEqual(["Doanh nghiệp", "MST", "Nhân viên", "Tờ khai", "Cùng kỳ trước", "Chênh lệch", "Tỷ trọng (%)", "Điểm KPI", "Điểm/tờ", "Trạng thái", "Đại lý"]);
    expect(sheet.table.columns.find((col) => col.header === "MST").type).toBe("text");
    expect(sheet.table.rows).toEqual([
      ["Công ty A", "0101234567", "Lan", 2, 4, -2, 100, 5.5, 2.8, "Mới", "JNB"],
      ["Công ty Z", "0109999999", "", 0, 5, -5, 0, 0, 0, "Kỳ này chưa có tờ", ""],
    ]);
  });

  it("buildCompanyExportDataset: nút Xuất Excel của tab chỉ có trang Theo doanh nghiệp (sửa lỗi nút gửi loại báo cáo máy chủ không có)", () => {
    const base = fixtureX();
    const dataset = buildCompanyExportDataset({ range: { from: "2026-12-01", to: "2026-12-31" }, overview: { rows: base.companyRows, lost: base.companyLostRows } });
    expect(dataset.range).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(dataset.sheets.map((sheet) => sheet.name)).toEqual(["Theo doanh nghiệp"]);
    expect(dataset.sheets[0].table.rows).toHaveLength(2);
    expect(dataset.csv.slug).toBe("doanh-nghiep");
  });

  it("csv slug theo từng view: teams/companies/adjustments/overview", () => {
    expect(buildX({ view: "teams" }).csv.slug).toBe("to-doi");
    expect(buildX({ view: "companies" }).csv.slug).toBe("doanh-nghiep");
    expect(buildX({ view: "adjustments" }).csv.slug).toBe("diem-cong-tru");
    expect(buildX({ view: "overview" }).csv.slug).toBe("tong-quan");
  });
});
