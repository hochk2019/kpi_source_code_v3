import { beforeEach, describe, expect, it, vi } from "vitest";

const { computeKPISpy } = vi.hoisted(() => ({ computeKPISpy: vi.fn() }));

vi.mock("../packages/domain/src/reportingKpiComputation.js", async () => {
  const actual = await vi.importActual("../packages/domain/src/reportingKpiComputation.js");
  computeKPISpy.mockImplementation(actual.computeKPI);
  return { ...actual, computeKPI: computeKPISpy };
});

import { buildReportData } from "../packages/domain/src/reportingLegacyMath.js";

// perf-read-speedup B2: chỉ dòng trong [đầu kỳ trước → cuối kỳ xem] mới được tính KPI.
const DATES = ["2026-08-15", "2026-09-30", "2026-10-01", "2026-10-20", "2026-11-05", "2026-11-30", "2026-12-01", "2027-01-10"];

function rows() {
  return DATES.map((date, index) => ({ so_tk: String(10500000000 + index), date, nhan_vien: "Lan", loai_hinh: "A11", num_items: 2 }));
}

describe("buildReportData lọc trước khi tính (perf-read-speedup B2)", () => {
  beforeEach(() => {
    computeKPISpy.mockClear();
  });

  // Kỳ trước của so sánh là cửa sổ CÙNG ĐỘ DÀI 30 ngày (02/10 → 31/10), không phải tháng lịch:
  // dòng 01/10 nằm ngoài nên không được tính.
  it("kỳ 11/2026: chỉ tính 20/10, 05/11, 30/11; số liệu kỳ này và kỳ trước đúng", () => {
    const report = buildReportData(rows(), { from: "2026-11-01", to: "2026-11-30" });
    expect(computeKPISpy).toHaveBeenCalledTimes(3);
    expect(report.summary.decls).toBe(2);
    expect(report.trend.comparison.previous.decls).toBe(1);
  });

  it("kỳ lệch tháng 15/10 → 14/11 (kỳ trước 14/09 → 14/10): dòng 30/09, 01/10, 20/10 và 05/11 được tính", () => {
    const report = buildReportData(rows(), { from: "2026-10-15", to: "2026-11-14" });
    expect(computeKPISpy).toHaveBeenCalledTimes(4);
    expect(report.summary.decls).toBe(2);
    expect(report.trend.comparison.previous.decls).toBe(2);
  });

  it("thiếu ngày kết thúc hoặc không có kỳ: không lọc trước, mọi dòng đều được tính", () => {
    buildReportData(rows(), { from: "2026-11-01" });
    expect(computeKPISpy).toHaveBeenCalledTimes(DATES.length);
    computeKPISpy.mockClear();
    buildReportData(rows(), {});
    expect(computeKPISpy).toHaveBeenCalledTimes(DATES.length);
  });
});
