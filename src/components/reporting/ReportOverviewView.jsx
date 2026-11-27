import React, { useMemo } from "react";

import { KeyNumbersStrip } from "@/components/reporting/overview/KeyNumbersStrip.jsx";
import { TrendChart } from "@/components/reporting/overview/TrendChart.jsx";
import { LeadingStaffPanel } from "@/components/reporting/overview/LeadingStaffPanel.jsx";
import { TeamKpiPanel } from "@/components/reporting/overview/TeamKpiPanel.jsx";
import { buildStripCells } from "@/components/reporting/overview/overviewMath.js";

// View "Tổng quan" của trang Báo cáo KPI (spec ui-refresh-2026 task 2.3 + 2.4):
// strip 5 ô số liệu + biểu đồ xu hướng tương tác + hai bảng xếp hạng
// "Nhân viên dẫn đầu" và "Điểm KPI theo tổ đội" (RankedList, thay pie/bar cũ).
// Ô thứ 5 của strip là "Tờ khai có C/O" (quyết định của Lan) — dữ liệu từ summary.co.
// Click một dòng nhân viên/tổ đội điều hướng sang view chi tiết tương ứng
// qua onSelectStaff/onSelectTeam do ReportViewer truyền xuống.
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
}) {
  const stripCells = useMemo(() => {
    return buildStripCells({
      summary: report?.summary || {},
      adjustments: report?.adjustments || {},
      comparison: report?.trend?.comparison || null,
      from,
      to,
    });
  }, [report, from, to]);

  return (
    <section data-testid="report-view-overview" aria-label="Tổng quan KPI" className="space-y-4">
      <KeyNumbersStrip cells={stripCells} />

      <TrendChart data={report?.trend?.series || []} />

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
      </div>
    </section>
  );
}

export default ReportOverviewView;
