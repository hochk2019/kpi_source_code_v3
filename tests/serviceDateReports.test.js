import { describe, expect, it } from "vitest";
import { buildReportingViewModel } from "../packages/api-client/src/reportingClient.js";
import { buildMonthlyReportingAggregates, buildReportingReadModels } from "../packages/backend-shared/src/reporting/reportingReadModels.js";
import { attachViewExtras, buildPreviousSummary } from "../packages/backend-shared/src/reporting/reportingViewExtras.js";
import { buildReportingTrend } from "../packages/backend-shared/src/reporting/reportingTrend.js";
import { buildMonthlyReportingAggregates as serverMonths } from "../server-v4/src/modules/reporting/reportingAggregateBuilder.ts";
import { digestInputFromView } from "../server-v4/src/modules/report-delivery/reportDigestBuilder.ts";
import { createReportDigestWorkbook } from "../server-v4/src/modules/report-delivery/reportDigestWorkbook.ts";
import { buildReportExportDataset, resolveReportExportBlockReason } from "../src/components/reporting/reportViewerExportModel.js";
import { resolveReportingExportState } from "../src/components/reporting/reportingExportState.js";
import { generateStaffReport } from "../packages/backend-shared/src/reporting/reportExport.js";
import ExcelJS from "exceljs";
import { buildAdjustmentsOverview } from "../src/components/reporting/adjustments/adjustmentsOverview.js";

const week = { from: "2026-12-14", to: "2026-12-20" };
const next = { from: "2026-12-21", to: "2026-12-27" };
const slip = {
  id: "service-01", category: "support_dynamic", quantity: 1, totalPoints: 7.5, status: "approved",
  staffName: "An", teamName: "Tổ A", month: "2026-12", serviceDate: week.to, createdAt: "2026-12-22T08:00:00Z",
  customerId: "svc-1", customerName: "Đại lý A", customerTaxCode: "0123456789", customerKind: "agency",
  companyName: "Công ty B", taxCode: "0234567890",
};
const adjusted = (range, adjustments = [slip]) => attachViewExtras(buildReportingReadModels([], { ...range, adjustments }), range);

describe("Báo cáo phiếu khách dịch vụ", () => {
  it("tính một lần trên ranh giới tuần, giữ nguyên quy tắc tháng cũ khi chưa có ngày", () => {
    const slips = [slip, { ...slip, id: "trừ", totalPoints: -2, serviceDate: next.from }];
    expect(adjusted(week, slips).summary.summary).toMatchObject({ kpi: 7.5, decls: 0 });
    expect(adjusted(next, slips).summary.summary).toMatchObject({ kpi: -2, decls: 0 });
    expect(adjusted({ from: week.to, to: week.to }, slips).summary.summary.kpi).toBe(7.5);
    expect(adjusted({ from: "2026-12-01", to: "2026-12-31" }, slips).summary.summary.kpi).toBe(5.5);
    const legacy = [{ ...slip, id: "tháng", serviceDate: undefined, totalPoints: 4 }];
    expect(adjusted(week, legacy).summary.summary.kpi).toBe(4);
    expect(adjusted(next, legacy).summary.summary.kpi).toBe(4);
    expect(adjusted(next, legacy).summary.daily.every((row) => row.kpi === 0)).toBe(true);
  });

  it("không tạo tờ khai hoặc doanh nghiệp giả, giữ riêng thông tin bên thuê", () => {
    const view = adjusted(week);
    expect(view.summary.summary).toMatchObject({ kpi: 7.5, decls: 0, companyCount: 0 });
    expect(view.summary.companies.staff).toEqual([]);
    expect(view.summary.trend.series[0]).toMatchObject({ kpi: 7.5, decls: 0 });
    expect(view.summary.daily.at(-1)).toEqual({ date: week.to, decls: 0, kpi: 7.5 });
    for (const { items } of [view.staff, view.teams]) {
      expect(items[0].stats).toMatchObject({ kpi: 7.5, decls: 0 });
      expect(items[0].daily.at(-1)).toEqual({ date: week.to, decls: 0, kpi: 7.5 });
      expect(items[0].rows[0]).toMatchObject({
        date: week.to, cong_ty: "Công ty B", mst: "0234567890",
        adjustment: { customerName: "Đại lý A", customerTaxCode: "0123456789", serviceDate: week.to },
      });
    }
  });

  it("bỏ phiếu đã xóa, không cộng phiếu chờ, từ chối hay có ngày khác tháng", () => {
    const slips = [{ ...slip, deletedAt: week.to }, { ...slip, status: "pending" }, { ...slip, status: "rejected" },
      { ...slip, month: "2026-11" }, { ...slip, serviceDate: "2026-12-32" }];
    const view = adjusted(week, slips);
    expect(view.summary.summary.kpi).toBe(0);
    expect(view.summary.adjustments).toMatchObject({ pendingCount: 1, rejectedCount: 1, approvedCount: 0 });
    expect(adjusted({}, slips).summary.summary.kpi).toBe(0);
  });

  it("so sánh kỳ và biểu đồ điểm theo ngày làm, không theo ngày tạo", () => {
    const slips = [slip, { ...slip, id: "tuần sau", serviceDate: next.from, totalPoints: 9 }];
    const previous = buildPreviousSummary([], { ...next, adjustments: slips });
    expect(previous.summary).toEqual({ kpi: 7.5, decls: 0 });
    expect(previous.adjustments).toMatchObject({ net: 7.5, approvedCount: 1 });
    const view = adjusted(next, slips);
    expect(view.summary.trend.comparison.previous).toMatchObject({ kpi: 7.5, decls: 0 });
    const chart = buildAdjustmentsOverview({ list: slips, range: week });
    expect(chart.people[0].timeline).toEqual([{ key: week.to, points: 7.5 }]);
    expect(chart.strip.approvedCount).toBe(1);
  });

  it("chỉ có phiếu vẫn tạo kỳ tổng hợp, lọc đúng ngày ở cả hai bộ tổng hợp", async () => {
    for (const range of [week, next]) {
      const options = { rows: [], adjustments: [slip], roster: { teams: [] }, rules: {}, ...range };
      const result = buildMonthlyReportingAggregates([], options);
      const server = await serverMonths(options);
      for (const data of [result, server]) {
        expect(data.total).toBe(range === week ? 1 : 0);
        if (range === week) expect(data.items[0].summary).toMatchObject({ decls: 0, kpi: 7.5 });
      }
    }
    const trend = buildReportingTrend([], { adjustments: [slip], to: "2027-12-31", months: 1 });
    expect(trend.series.at(-1)).toMatchObject({ kpiPrev: 7.5, declsPrev: 0 });
  });

  it("Excel xuất từ giao diện có ngày và thông tin bên thuê", () => {
    const report = buildReportingViewModel(adjusted(week));
    const data = buildReportExportDataset({ report });
    const table = data.sheets.find((sheet) => sheet.name === "Phiếu điểm").table;
    expect(table.rows[0]).toEqual(expect.arrayContaining(["12/2026", "20/12/2026", "Đại lý A", "0123456789"]));
    expect(data.sheets.some((sheet) => sheet.name === "Tờ khai")).toBe(false);
    expect(resolveReportExportBlockReason({ summary: report.summary })).toBe("");
    expect(resolveReportingExportState({ summary: report.summary }).canExport).toBe(true);
  });

  it("Excel nhân viên giữ ngày chỉ có dịch vụ, không tính phiếu thành tờ của công ty", async () => {
    const view = adjusted(week);
    const {buffer} = await generateStaffReport({ staff: view.staff.items[0], range: week });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const days = wb.getWorksheet("Theo ngày").getSheetValues().filter(Boolean);
    expect(days.some(r => r.includes("20/12/2026") && r.includes(7.5))).toBe(true);
    expect(wb.getWorksheet("Công ty").getSheetValues().flat()).not.toContain(slip.companyName);
  });

  it("giữ doanh nghiệp được phục vụ riêng khi xuất báo cáo chung và báo cáo nhân viên", async () => {
    const view = adjusted(week, [{ ...slip, beneficiaryName: "Nhà máy Giáp", beneficiaryTaxCode: "0001234567" }]);
    expect(view.summary.summary).toMatchObject({ kpi: 7.5, decls: 0, companyCount: 0 });
    expect(view.staff.items[0].rows[0].adjustment).toMatchObject({ customerName: "Đại lý A", beneficiaryTaxCode: "0001234567" });
    const report = buildReportingViewModel(view);
    const sheet = buildReportExportDataset({ report }).sheets.find((item) => item.name === "Phiếu điểm").table;
    expect(sheet.rows[0]).toEqual(expect.arrayContaining(["Đại lý A", "Nhà máy Giáp", "0001234567"]));
    const { buffer } = await generateStaffReport({ staff: view.staff.items[0], range: week });
    const excel = new ExcelJS.Workbook();
    await excel.xlsx.load(buffer);
    expect(excel.getWorksheet("Phiếu dịch vụ").getSheetValues().flat()).toEqual(
      expect.arrayContaining(["Bên thuê dịch vụ", "Doanh nghiệp được phục vụ", "Đại lý A", "Nhà máy Giáp", "0001234567"]),
    );
  });

  it("email và bảng ngày của tệp đính kèm đúng kỳ và không tính tăng số tờ", () => {
    const input = digestInputFromView("2026-W51", week, adjusted(week));
    expect(input.summary).toMatchObject({ decls: 0, kpi: 7.5, adjustmentPoints: 7.5 });
    expect(input.daily.at(-1)).toEqual({ date: week.to, decls: 0, kpi: 7.5 });
    const sheet = createReportDigestWorkbook(input).getWorksheet("Theo ngày");
    expect(sheet.getCell("B5").value).toContain("dịch vụ");
    expect(digestInputFromView("2026-W52", next, adjusted(next)).summary).toMatchObject({ kpi: 0, decls: 0, adjustmentPoints: 0 });
  });
});
