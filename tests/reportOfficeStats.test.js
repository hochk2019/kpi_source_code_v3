import { describe, expect, it } from "vitest";

import { buildReportData } from "../packages/domain/src/reportingLegacyMath.js";
import { buildReportingReadModels } from "../packages/backend-shared/src/reporting/reportingReadModels.js";

// Fixture của design bảng 7 (spec hq-office-stats): 8 tờ khai, 4 mã chi cục + 1 rỗng.
function declRow(soTk, maHq, loaiHinh, staff) {
  return {
    date: "2026-11-10",
    so_tk: soTk,
    mst: "0100000001",
    cong_ty: "CÔNG TY A",
    loai_hinh: loaiHinh,
    nhan_vien: staff,
    team: "",
    num_items: 1,
    licenses: 0,
    ma_hq: maHq,
  };
}

function fixtureRows() {
  return [
    declRow("101", "18A3", "B11", "Hòa"),
    declRow("102", "18A3", "B11", "Hòa"),
    declRow("103", "18A3", "A11", "Đức"),
    declRow("104", "01PR", "B11", "Đức"),
    declRow("105", "01PR", "E31", "Hòa"),
    declRow("106", "03DA", "A11", "Trang"),
    declRow("107", "", "B11", "Hòa"),
    declRow("108", "99ZZ", "B11", ""),
  ];
}

function buildFixtureReport(extra = {}) {
  return buildReportData(fixtureRows(), { from: "2026-11-01", to: "2026-11-30", ...extra });
}

describe("buildReportData per-office aggregation (spec hq-office-stats design 3 + bảng 7)", () => {
  it("gom tờ khai theo chi cục, xếp decls giảm dần, hoà thì mã tăng dần và mã rỗng đứng CUỐI", () => {
    const report = buildFixtureReport();
    const offices = report.offices || [];
    expect(offices.map((office) => office.maHq)).toEqual(["18A3", "01PR", "03DA", "99ZZ", ""]);
  });

  it("đếm decls và share theo tổng kỳ", () => {
    const report = buildFixtureReport();
    const byCode = new Map((report.offices || []).map((office) => [office.maHq, office]));
    expect(byCode.get("18A3")?.decls).toBe(3);
    expect(byCode.get("01PR")?.decls).toBe(2);
    expect(byCode.get("")?.decls).toBe(1);
    expect(byCode.get("18A3")?.share).toBeCloseTo(3 / 8, 5);
  });

  it("cơ cấu loại hình từng chi cục: đếm đúng, xếp giảm dần, hoà thì theo mã", () => {
    const report = buildFixtureReport();
    const byCode = new Map((report.offices || []).map((office) => [office.maHq, office]));
    expect(byCode.get("18A3")?.loaiHinh).toEqual([
      { code: "B11", decls: 2 },
      { code: "A11", decls: 1 },
    ]);
    expect(byCode.get("01PR")?.loaiHinh).toEqual([
      { code: "B11", decls: 1 },
      { code: "E31", decls: 1 },
    ]);
  });

  it("topStaff là người nhiều tờ nhất tại chi cục; hoà thì theo tên ổn định", () => {
    const report = buildFixtureReport();
    const byCode = new Map((report.offices || []).map((office) => [office.maHq, office]));
    expect(byCode.get("18A3")?.topStaff).toMatchObject({ staffName: "Hòa", decls: 2 });
    // 01PR: duc 1 (B11) vs hoa 1 (E31) — hoà, "Đức" đứng trước theo tên.
    expect(byCode.get("01PR")?.topStaff).toMatchObject({ staffName: "Đức", decls: 1 });
    expect(byCode.get("03DA")?.topStaff).toMatchObject({ staffName: "Trang", decls: 1 });
  });

  it("chi cục toàn tờ không gán nhân viên thì topStaff = null", () => {
    const report = buildFixtureReport();
    const byCode = new Map((report.offices || []).map((office) => [office.maHq, office]));
    expect(byCode.get("99ZZ")?.topStaff).toBeNull();
    // pseudo-office vẫn attribute bình thường
    expect(byCode.get("")?.topStaff).toMatchObject({ staffName: "Hòa", decls: 1 });
  });

  it("adjustments không bao giờ bị đếm vào thống kê chi cục", () => {
    const adjustments = [
      { month: "2026-11", staffName: "Hòa", totalPoints: 2, quantity: 1, status: "approved" },
    ];
    const report = buildFixtureReport({ adjustments });
    const total = (report.offices || []).reduce((sum, office) => sum + office.decls, 0);
    expect(total).toBe(8);
  });

  it("tôn trọng cửa sổ kỳ: tờ ngoài kỳ không vào thống kê", () => {
    const rows = [...fixtureRows(), { ...declRow("109", "18A3", "B11", "Hòa"), date: "2026-10-05" }];
    const report = buildReportData(rows, { from: "2026-11-01", to: "2026-11-30" });
    const byCode = new Map((report.offices || []).map((office) => [office.maHq, office]));
    expect(byCode.get("18A3")?.decls).toBe(3);
  });

  // spec staff-hq-tab R1: dòng chi tiết mang mã chi cục để tab Hải quan của dialog nhân viên gom được.
  it("mỗi dòng chi tiết mang ma_hq đã chuẩn hoá (chữ hoa, rỗng khi không có mã)", () => {
    const rows = [...fixtureRows(), declRow("110", " 18id ", "E42", "Hòa")];
    const report = buildReportData(rows, { from: "2026-11-01", to: "2026-11-30" });
    const bySoTk = new Map((report.rows || []).map((row) => [String(row.so_tk), row]));
    expect(bySoTk.get("101")?.ma_hq).toBe("18A3");
    expect(bySoTk.get("107")?.ma_hq).toBe("");
    expect(bySoTk.get("110")?.ma_hq).toBe("18ID");
  });
});

describe("buildReportingReadModels display-name qua catalog (spec hq-office-stats design 3)", () => {
  const catalog = { "18A3": "HQ Bắc Ninh", "01PR": "HQ Hà Nội" };

  function buildModels() {
    return buildReportingReadModels(fixtureRows(), {
      from: "2026-11-01",
      to: "2026-11-30",
      officeCatalog: catalog,
    });
  }

  it("resolve tên qua catalog; mã lạ giữ nguyên mã; mã rỗng thành 'Chưa rõ chi cục'", () => {
    const models = buildModels();
    const offices = models?.summary?.offices || [];
    const byCode = new Map(offices.map((office) => [office.maHq, office]));
    expect(byCode.get("18A3")?.displayName).toBe("HQ Bắc Ninh");
    expect(byCode.get("01PR")?.displayName).toBe("HQ Hà Nội");
    expect(byCode.get("03DA")?.displayName).toBe("03DA");
    expect(byCode.get("99ZZ")?.displayName).toBe("99ZZ");
    expect(byCode.get("")?.displayName).toBe("Chưa rõ chi cục");
  });

  it("không có catalog thì fallback về mã (môi trường chưa có bảng danh mục)", () => {
    const models = buildReportingReadModels(fixtureRows(), { from: "2026-11-01", to: "2026-11-30" });
    const offices = models?.summary?.offices || [];
    const byCode = new Map(offices.map((office) => [office.maHq, office]));
    expect(byCode.get("18A3")?.displayName).toBe("18A3");
    expect(byCode.get("")?.displayName).toBe("Chưa rõ chi cục");
  });

  // spec hq-view-upgrade design 1: chi cục chỉ có ở cùng kỳ trước cũng resolve tên qua catalog.
  it("officesPreviousOnly có tên hiển thị và officesTimelineUnit đi qua read model", () => {
    const rows = [...fixtureRows(), { ...declRow("301", "01PR", "B11", "Hòa"), date: "2026-10-12" }, { ...declRow("302", "77XX", "B11", "Hòa"), date: "2026-10-12" }];
    const models = buildReportingReadModels(rows, { from: "2026-11-01", to: "2026-11-30", officeCatalog: { ...catalog, "77XX": "HQ Thử" } });
    expect(models.summary.officesPreviousOnly).toEqual([{ maHq: "77XX", decls: 1, displayName: "HQ Thử" }]);
    expect(models.summary.officesTimelineUnit).toBe("day");
    expect(models.summary.offices.find((office) => office.maHq === "01PR")?.prevDecls).toBe(1);
  });
});

// spec hq-view-upgrade design mục 1: chi tiết chi cục cho tab "Theo hải quan" kiểu B.
describe("buildReportData chi tiết chi cục (spec hq-view-upgrade design 1)", () => {
  function withPrevious() {
    return [
      ...fixtureRows(),
      { ...declRow("201", "18A3", "B11", "Hòa"), date: "2026-10-15" },
      { ...declRow("202", "18A3", "A11", "Đức"), date: "2026-10-20" },
      { ...declRow("203", "77XX", "B11", "Hòa"), date: "2026-10-31" },
      { ...declRow("204", "18A3", "B11", "Hòa"), date: "2026-09-30" },
    ];
  }
  const officeMap = (report) => new Map((report.offices || []).map((office) => [office.maHq, office]));

  it("prevDecls đếm cùng kỳ trước (02/10–31/10), bỏ tờ ngoài cửa sổ", () => {
    const report = buildReportData(withPrevious(), { from: "2026-11-01", to: "2026-11-30" });
    const office = officeMap(report).get("18A3");
    expect(office.decls).toBe(3);
    expect(office.prevDecls).toBe(2);
  });

  it("có officeComparison (spec company-view-redo T1): đếm theo đúng kỳ so sánh, kể cả ngày ngoài kỳ liền trước cùng độ dài", () => {
    // Kỳ liền trước cùng độ dài của 01–30/11 là 02/10–31/10; comparison 01/10–15/10 chứa ngày 01/10 nằm ngoài cửa sổ đó.
    const rows = [...withPrevious(), { ...declRow("205", "18A3", "B11", "Hòa"), date: "2026-10-01" }];
    const report = buildReportData(rows, { from: "2026-11-01", to: "2026-11-30", officeComparison: { from: "2026-10-01", to: "2026-10-15" } });
    expect(officeMap(report).get("18A3").prevDecls).toBe(2);
    expect(report.officesPreviousOnly).toEqual([]);
  });

  it("đủ danh sách nhân viên, chưa gán, doanh nghiệp, mốc thời gian, nhập/xuất", () => {
    const report = buildReportData(withPrevious(), { from: "2026-11-01", to: "2026-11-30" });
    const office = officeMap(report).get("18A3");
    expect(office.staff.map((s) => [s.staffName, s.decls])).toEqual([["Hòa", 2], ["Đức", 1]]);
    expect(office.topStaff).toMatchObject({ staffName: "Hòa", decls: 2 });
    expect(office.unassigned).toBe(0);
    expect(office.companyCount).toBe(1);
    expect(office.topCompanies).toEqual([{ mst: "0100000001", name: "CÔNG TY A", decls: 3 }]);
    expect(office.timeline).toEqual([{ key: "2026-11-10", decls: 3 }]);
    expect(office.imports + office.exports).toBe(3);
    expect(report.officesTimelineUnit).toBe("day");
  });

  it("chi cục toàn tờ chưa gán: unassigned đúng, staff rỗng", () => {
    const report = buildReportData(withPrevious(), { from: "2026-11-01", to: "2026-11-30" });
    const office = officeMap(report).get("99ZZ");
    expect(office.unassigned).toBe(1);
    expect(office.staff).toEqual([]);
  });

  it("officesPreviousOnly liệt kê chi cục chỉ có tờ ở cùng kỳ trước", () => {
    const report = buildReportData(withPrevious(), { from: "2026-11-01", to: "2026-11-30" });
    expect(report.officesPreviousOnly).toEqual([{ maHq: "77XX", decls: 1 }]);
  });

  it("kỳ dài hơn 62 ngày thì mốc thời gian theo tháng", () => {
    const report = buildReportData(withPrevious(), { from: "2026-09-01", to: "2026-11-30" });
    expect(report.officesTimelineUnit).toBe("month");
    expect(officeMap(report).get("18A3").timeline).toEqual([
      { key: "2026-09", decls: 1 },
      { key: "2026-10", decls: 2 },
      { key: "2026-11", decls: 3 },
    ]);
  });

  it("điểm KPI chi cục bằng tổng kpi các dòng chi tiết cùng mã", () => {
    const report = buildReportData(withPrevious(), { from: "2026-11-01", to: "2026-11-30" });
    for (const office of report.offices) {
      const sum = (report.rows || []).filter((row) => row.ma_hq === office.maHq).reduce((acc, row) => acc + (Number(row.kpi) || 0), 0);
      expect(office.kpi).toBeCloseTo(sum, 6);
    }
  });
});
