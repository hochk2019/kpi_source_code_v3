import { describe, expect, it } from "vitest";
import {
  buildAdjustmentKeyNumbers,
  buildErrorRates,
  buildFaultCompanies,
  buildGroupBalance,
  buildRankShifts,
  buildStaffGroupMatrix,
} from "../src/components/reporting/adjustments/adjustmentsStats.js";

// Phiếu tối thiểu theo shape production (spec report-adjustments-stats, design mục 4).
const slip = (overrides = {}) => ({
  id: overrides.id || Math.random().toString(36).slice(2),
  month: "2026-11",
  category: "support_misc",
  staffName: "Nguyễn Văn A",
  teamName: "Tổ 1",
  taxCode: "",
  companyName: "",
  quantity: 1,
  totalPoints: 1,
  status: "approved",
  ...overrides,
});

const staffRow = (key, name, decls, kpi, extra = {}) => ({
  key,
  name,
  stats: { decls, kpi },
  adjustmentMetrics: { totalPoints: 0, entryCount: 0, positive: 0, negative: 0, neutral: 0 },
  ...extra,
});

describe("buildAdjustmentKeyNumbers — R1", () => {
  const case1 = [
    slip({ totalPoints: 3 }),
    slip({ totalPoints: 4 }),
    slip({ totalPoints: -2 }),
    slip({ totalPoints: -1.5 }),
    slip({ totalPoints: 1, status: "pending" }),
    slip({ totalPoints: -1.5, status: "rejected" }),
  ];

  it("dòng 1: cộng/trừ/ròng chỉ tính phiếu đã duyệt, đếm đủ ba trạng thái, tỉ lệ từ chối 20%", () => {
    const out = buildAdjustmentKeyNumbers({ list: case1, summaryKpi: 787 });
    expect(out.positive).toBe(7);
    expect(out.negative).toBe(3.5);
    expect(out.net).toBe(3.5);
    expect(out.netShare).toBe(0.4);
    expect(out.approvedCount).toBe(4);
    expect(out.pendingCount).toBe(1);
    expect(out.rejectedCount).toBe(1);
    expect(out.rejectRate).toBe(20);
  });

  it("dòng 2: không có phiếu đã xử lý thì tỉ lệ từ chối là null", () => {
    const out = buildAdjustmentKeyNumbers({ list: [slip({ status: "pending" })], summaryKpi: 100 });
    expect(out.rejectRate).toBeNull();
    expect(out.positive).toBe(0);
  });

  it("dòng 3: delta so với kỳ trước; null khi chưa có dữ liệu kỳ trước", () => {
    const withPrev = buildAdjustmentKeyNumbers({
      list: case1,
      summaryKpi: 787,
      previous: { positive: 5, negative: 1, net: 4, approvedCount: 3, pendingCount: 0, rejectedCount: 0 },
    });
    expect(withPrev.delta).toEqual({ positive: 2, negative: 2.5, approvedCount: 1 });
    expect(buildAdjustmentKeyNumbers({ list: case1, summaryKpi: 787 }).delta).toBeNull();
  });
});

describe("buildGroupBalance — R2", () => {
  it("dòng 4: nhóm theo groupKey, sắp xếp theo |ròng| giảm dần, có chi tiết loại bên trong", () => {
    const out = buildGroupBalance([
      slip({ totalPoints: 3 }),
      slip({ totalPoints: 2 }),
      slip({ totalPoints: -1 }),
      slip({ category: "correction_staff", totalPoints: -1.5 }),
    ]);
    expect(out).toHaveLength(2);
    expect(out[0].label).toBe("Hỗ trợ khác");
    expect(out[0].positive).toBe(5);
    expect(out[0].negative).toBe(1);
    expect(out[0].net).toBe(4);
    expect(out[0].count).toBe(3);
    expect(out[1].label).toBe("Sửa tờ khai");
    expect(out[1].net).toBe(-1.5);
    expect(out[1].categories[0].points).toBe(-1.5);
  });
});

describe("buildErrorRates — R3", () => {
  it("dòng 5: tờ khai lỗi đếm theo số lượng, tỉ lệ 1 số lẻ", () => {
    const rows = [staffRow("a", "Nguyễn Văn A", 40, 100)];
    const out = buildErrorRates({
      list: [
        slip({ category: "cancel_staff", quantity: 2, totalPoints: -3 }),
        slip({ category: "correction_customer", quantity: 1, totalPoints: 1.5 }),
      ],
      rows,
      by: "staff",
    });
    expect(out.rows[0]).toMatchObject({ staffErrors: 2, staffRate: 5, customerErrors: 1, customerRate: 2.5 });
  });

  it("dòng 6: nhân viên 0 tờ khai và không phiếu bị loại; có phiếu thì giữ với tỉ lệ null", () => {
    const rows = [staffRow("a", "Nguyễn Văn A", 40, 100), staffRow("b", "Trần Thị B", 0, 0), staffRow("c", "Lê Văn C", 0, 0)];
    const out = buildErrorRates({
      list: [slip({ category: "correction_staff", quantity: 1, staffName: "Lê Văn C" })],
      rows,
      by: "staff",
    });
    expect(out.rows.map((row) => row.name)).toEqual(["Nguyễn Văn A", "Lê Văn C"]);
    expect(out.rows[1].staffRate).toBeNull();
  });

  it("dòng 7: count-only không thành dòng nhưng phiếu của họ vẫn vào mức chung", () => {
    const rows = [
      staffRow("a", "Nguyễn Văn A", 40, 100),
      staffRow("m", "Quản Lý", 10, 0, { countOnly: true }),
    ];
    const out = buildErrorRates({
      list: [slip({ category: "cancel_staff", quantity: 1, staffName: "Quản Lý" })],
      rows,
      by: "staff",
    });
    expect(out.rows.map((row) => row.name)).toEqual(["Nguyễn Văn A"]);
    expect(out.total.staffErrors).toBe(1);
    expect(out.total.decls).toBe(50);
  });

  it("theo tổ đội: nhóm phiếu theo teamName, loại dòng chưa gán", () => {
    const rows = [
      { key: "t1", name: "Tổ 1", stats: { decls: 100, kpi: 200 } },
      { key: "__unassigned_team__", name: "Chưa gán tổ đội", stats: { decls: 20, kpi: 10 } },
    ];
    const out = buildErrorRates({
      list: [slip({ category: "correction_staff", quantity: 3, teamName: "Tổ 1" })],
      rows,
      by: "team",
    });
    expect(out.rows).toHaveLength(1);
    expect(out.rows[0]).toMatchObject({ name: "Tổ 1", staffErrors: 3, staffRate: 3 });
    expect(out.total.decls).toBe(100);
  });

  it("phiếu của người không có trong danh sách không làm vỡ và không vào mức chung của ai", () => {
    const rows = [staffRow("a", "Nguyễn Văn A", 40, 100)];
    const out = buildErrorRates({ list: [slip({ category: "cancel_staff", staffName: "Người Xa Lạ" })], rows, by: "staff" });
    expect(out.rows[0].staffErrors).toBe(0);
  });
});

describe("buildRankShifts — R5", () => {
  it("dòng 8: xếp hạng lại theo KPI thuần, change dương là lên hạng", () => {
    const a = staffRow("a", "Nguyễn Văn A", 40, 120);
    a.adjustmentMetrics.totalPoints = 10;
    const b = staffRow("b", "Trần Thị B", 40, 115);
    const out = buildRankShifts([a, b]);
    expect(out).toHaveLength(2);
    const shiftA = out.find((entry) => entry.key === "a");
    expect(shiftA).toMatchObject({ pureRank: 2, rank: 1, change: 1, points: 10 });
    expect(out.find((entry) => entry.key === "b")).toMatchObject({ pureRank: 1, rank: 2, change: -1 });
  });

  it("không đổi hạng thì không có trong danh sách; count-only không xếp hạng", () => {
    const a = staffRow("a", "Nguyễn Văn A", 40, 120);
    a.adjustmentMetrics.totalPoints = 2;
    const b = staffRow("b", "Trần Thị B", 40, 115);
    const manager = staffRow("m", "Quản Lý", 0, 0, { countOnly: true });
    const out = buildRankShifts([a, b, manager]);
    expect(out).toEqual([]);
  });
});

describe("buildFaultCompanies — R6", () => {
  it("dòng 9: nhóm theo MST, phiếu không có doanh nghiệp xuống cuối", () => {
    const out = buildFaultCompanies([
      slip({ category: "correction_customer", taxCode: "X", companyName: "Công ty X", quantity: 1, totalPoints: 1.5 }),
      slip({ category: "cancel_customer", taxCode: "X", companyName: "Công ty X", quantity: 2, totalPoints: 3 }),
      slip({ category: "correction_customer", quantity: 1, totalPoints: 1.5 }),
      slip({ category: "correction_staff", taxCode: "Y", companyName: "Công ty Y", quantity: 5 }),
    ]);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ taxCode: "X", errors: 3, count: 2 });
    expect(out[1]).toMatchObject({ key: "__none__", name: "Chưa ghi doanh nghiệp", errors: 1 });
  });

  it("phiếu lỗi nhân viên không vào danh sách doanh nghiệp", () => {
    expect(buildFaultCompanies([slip({ category: "correction_staff", taxCode: "Y" })])).toEqual([]);
  });
});

describe("buildStaffGroupMatrix — R4", () => {
  it("dòng 10: dòng theo tổng ròng giảm dần, ô có điểm và số phiếu, maxAbs lớn nhất", () => {
    const out = buildStaffGroupMatrix([
      slip({ staffName: "Lê Thị Mai", teamName: "Tổ 2", totalPoints: 2.5 }),
      slip({ staffName: "Lê Thị Mai", teamName: "Tổ 2", totalPoints: 1.5 }),
      slip({ staffName: "Phạm Quốc Bảo", teamName: "Tổ 2", totalPoints: 2 }),
      slip({ staffName: "Phạm Quốc Bảo", teamName: "Tổ 2", category: "correction_staff", totalPoints: -1.5 }),
    ]);
    expect(out.rows.map((row) => row.name)).toEqual(["Lê Thị Mai", "Phạm Quốc Bảo"]);
    expect(out.rows[0].total).toBe(4);
    expect(out.rows[1].total).toBe(0.5);
    expect(out.maxAbs).toBe(4);
    expect(out.rows[1].cells.correction).toEqual({ points: -1.5, count: 1 });
    expect(out.groups.map((group) => group.key)).toEqual(["support_misc", "correction"]);
  });

  it("loại phiếu lạ vẫn có nhóm thay vì làm vỡ ma trận", () => {
    const out = buildStaffGroupMatrix([slip({ category: "loai_la_xyz", totalPoints: 1 })]);
    expect(out.rows).toHaveLength(1);
    expect(out.groups).toHaveLength(1);
  });
});

describe("slip-type-catalog U20: thống kê đọc danh mục truyền vào", () => {
  const customCatalog = {
    groups: [
      { key: "support", name: "Hỗ trợ", order: 0, system: true },
      { key: "group-extra", name: "Đào tạo", order: 1, system: false },
    ],
    types: [
      {
        key: "custom-err-1",
        category: "custom-err-1",
        group: "group-extra",
        name: "Khai sai hồ sơ tự tạo",
        kind: "quantity",
        unit: -1,
        fault: "staff",
        status: "active",
      },
      {
        key: "custom-cust-1",
        category: "custom-cust-1",
        group: "group-extra",
        name: "Khách đổi chứng từ",
        kind: "quantity",
        unit: 1,
        fault: "customer",
        status: "active",
      },
    ],
  };

  it("buildErrorRates tính loại tự tạo fault 'staff' vào lỗi nhân viên khi truyền catalog", () => {
    const rows = [staffRow("a", "Nguyễn Văn A", 50, 100)];
    const out = buildErrorRates({
      list: [slip({ category: "custom-err-1", optionKey: "custom-err-1", quantity: 2, totalPoints: -2 })],
      rows,
      by: "staff",
      catalog: customCatalog,
    });
    expect(out.rows[0]).toMatchObject({ staffErrors: 2, staffRate: 4, customerErrors: 0 });
  });

  it("buildFaultCompanies tính loại tự tạo fault 'customer' và buildGroupBalance/Matrix lấy tên nhóm từ catalog", () => {
    const list = [
      slip({ category: "custom-cust-1", optionKey: "custom-cust-1", taxCode: "0101", companyName: "Công ty A", quantity: 3, totalPoints: 3 }),
    ];
    const companies = buildFaultCompanies(list, customCatalog);
    expect(companies).toHaveLength(1);
    expect(companies[0]).toMatchObject({ taxCode: "0101", errors: 3 });

    const balance = buildGroupBalance(list, customCatalog);
    expect(balance[0]).toMatchObject({ key: "group-extra", label: "Đào tạo", positive: 3 });

    const matrix = buildStaffGroupMatrix(list, customCatalog);
    expect(matrix.groups).toEqual([{ key: "group-extra", label: "Đào tạo" }]);
  });
});
