import React, { useMemo } from "react";

import { KeyNumbersStrip } from "@/components/reporting/overview/KeyNumbersStrip.jsx";
import { TrendChart } from "@/components/reporting/overview/TrendChart.jsx";
import { LeadingStaffPanel } from "@/components/reporting/overview/LeadingStaffPanel.jsx";
import { TeamKpiPanel } from "@/components/reporting/overview/TeamKpiPanel.jsx";
import { TopCompaniesPanel } from "@/components/reporting/overview/TopCompaniesPanel.jsx";
import { DeclCompositionPanel } from "@/components/reporting/overview/DeclCompositionPanel.jsx";
import { NewCompaniesPopover } from "@/components/reporting/overview/NewCompaniesPopover.jsx";
import { TodoPanel } from "@/components/reporting/overview/TodoPanel.jsx";
import { buildStripCells } from "@/components/reporting/overview/overviewMath.js";

// View "Tổng quan" của trang Báo cáo KPI (spec ui-refresh-2026 task 2.3 + 2.4 + 2.5):
// strip 5 ô số liệu + biểu đồ xu hướng tương tác + các bảng xếp hạng
// "Nhân viên dẫn đầu", "Điểm KPI theo tổ đội", "Doanh nghiệp nhiều tờ khai nhất"
// và panel "Cơ cấu tờ khai".
// Ô thứ 5 của strip là "Tờ khai có C/O" (quyết định của Lan) — dữ liệu từ summary.co.
// Ô "Doanh nghiệp" là button mở popover liệt kê doanh nghiệp mới trong kỳ (task 2.5).
// Click một dòng nhân viên/tổ đội/doanh nghiệp điều hướng sang view chi tiết tương ứng
// qua onSelectStaff/onSelectTeam/onSelectCompany do ReportViewer truyền xuống.
export function ReportOverviewView({
  report,
  from = "",
  to = "",
  topStaffMetric = "kpi",
  onTopStaffMetricChange,
  topStaffVisibleCount = 5,
  onTopStaffVisibleCountChange,
  teamPanelView = "rank",
  onTeamPanelViewChange,
  onSelectStaff,
  onSelectTeam,
  companyInsights = null,
  companyCount = 5,
  onCompanyCountChange,
  onSelectCompany,
  todoRows = [],
  onTodoNavigate,
}) {
  const stripCells = useMemo(() => {
    const cells = buildStripCells({
      summary: report?.summary || {},
      adjustments: report?.adjustments || {},
      comparison: report?.trend?.comparison || null,
      from,
      to,
      newCompanyCount: companyInsights ? companyInsights.newCompanyCount : undefined,
    });

    if (companyInsights) {
      return cells.map((cell) => (
        cell.key === "companies"
          ? { ...cell, popover: <NewCompaniesPopover items={companyInsights.newCompanies} /> }
          : cell
      ));
    }
    return cells;
  }, [report, from, to, companyInsights]);

  const insights = companyInsights || {
    companies: [],
    loaiHinh: [],
    importCount: 0,
    exportCount: 0,
  };
  const totalDecls = insights.importCount + insights.exportCount;

  return (
    <section data-testid="report-view-overview" aria-label="Tổng quan KPI" className="space-y-4">
      <KeyNumbersStrip cells={stripCells} />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <TrendChart data={report?.trend?.series || []} />
        <TodoPanel rows={todoRows} onNavigate={onTodoNavigate} />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <LeadingStaffPanel
          staffList={report?.staff?.list || []}
          metric={topStaffMetric}
          onMetricChange={onTopStaffMetricChange}
          count={topStaffVisibleCount}
          onCountChange={onTopStaffVisibleCountChange}
          onSelectStaff={onSelectStaff}
        />
        <TeamKpiPanel
          teamList={report?.teams?.list || []}
          onSelectTeam={onSelectTeam}
          viewMode={teamPanelView}
          onViewModeChange={onTeamPanelViewChange}
        />
        <TopCompaniesPanel
          companies={insights.companies}
          totalDecls={totalDecls}
          count={companyCount}
          onCountChange={onCompanyCountChange}
          onSelectCompany={onSelectCompany}
        />
        <DeclCompositionPanel
          importCount={insights.importCount}
          exportCount={insights.exportCount}
          loaiHinh={insights.loaiHinh}
        />
      </div>
    </section>
  );
}

export default ReportOverviewView;
