import React, { useMemo } from "react";

import { SummaryCard, TeamPieWidget, TopStaffWidget, TrendLineChart } from "@/components/reporting/ReportingOverviewWidgets.jsx";
import { formatDecimal, formatInt } from "@/components/reporting/reportingDetailUtils.js";
import { useChartPalette } from "@/designSystem/hooks.js";

// View "Tong quan" cua trang Bao cao KPI (spec ui-refresh-2026 task 2.2):
// cac widget von hien thi o trang dashboard cu, nhung nguon du lieu la
// useReportViewerReadModel (report object) — cung mot API read model.
export function ReportOverviewView({ report }) {
  const chartPalette = useChartPalette();

  const summary = report?.summary || {};
  const adjustments = report?.adjustments || {};

  const summaryCards = useMemo(() => [
    {
      title: "Tổng số tờ khai",
      value: formatInt(summary.decls || 0),
      subtitle: `Nhập: ${formatInt(summary.import || 0)} · Xuất: ${formatInt(summary.export || 0)}`,
    },
    {
      title: "Tổng điểm KPI",
      value: formatDecimal(summary.kpi || 0),
      subtitle: "Đã gồm điểm theo loại giấy phép",
    },
    {
      title: "Điểm cộng trừ",
      value: formatDecimal(adjustments.totalPoints || 0),
      subtitle: `Đã duyệt: ${formatInt(adjustments.approvedCount || 0)} · Chờ duyệt: ${formatInt(adjustments.pendingCount || 0)}`,
    },
    {
      title: "Số doanh nghiệp",
      value: formatInt(summary.companyCount || 0),
      subtitle: "Đang được phân bổ trong kỳ",
    },
  ], [summary.decls, summary.import, summary.export, summary.kpi, summary.companyCount, adjustments.totalPoints, adjustments.approvedCount, adjustments.pendingCount]);

  const teamPieData = useMemo(() => (report?.teams?.list || []).map((item) => ({
    name: item.name,
    value: Math.round((item.stats?.kpi || 0) * 10) / 10,
  })), [report?.teams?.list]);

  const teamDeclPieData = useMemo(() => (report?.teams?.list || []).map((item) => ({
    name: item.name,
    value: Number(item.stats?.decls || 0),
  })), [report?.teams?.list]);

  const topStaffByKpi = useMemo(() => (report?.staff?.list || [])
    .map((item) => ({
      ...item,
      team: item.teamLabel !== "Chưa gán tổ đội" ? item.teamLabel : "Chưa gán tổ đội",
    }))
    .filter((item) => item?.stats?.kpi > 0)
    .sort((a, b) => (b.stats?.kpi || 0) - (a.stats?.kpi || 0)),
  [report?.staff?.list]);

  const topStaffByDecls = useMemo(() => (report?.staff?.list || [])
    .map((item) => ({
      ...item,
      decls: Number(item?.stats?.decls || 0),
      team: item.teamLabel !== "Chưa gán tổ đội" ? item.teamLabel : "Chưa gán tổ đội",
    }))
    .filter((item) => item.decls > 0)
    .sort((a, b) => b.decls - a.decls),
  [report?.staff?.list]);

  return (
    <section data-testid="report-view-overview" aria-label="Tổng quan KPI" className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 [&>.ds-card]:mt-0">
        {summaryCards.map((card) => (
          <SummaryCard key={card.title} title={card.title} value={card.value} subtitle={card.subtitle} />
        ))}
      </div>

      <TrendLineChart
        data={report?.trend?.series || []}
        comparison={report?.trend?.comparison || null}
        palette={chartPalette}
      />

      {/* team pie luon render — widget tu xu ly empty state */}
      <TeamPieWidget
        kpiData={teamPieData}
        declData={teamDeclPieData}
        palette={chartPalette}
        formatInt={formatInt}
        formatDecimal={formatDecimal}
      />

      <TopStaffWidget
        kpiData={topStaffByKpi}
        declData={topStaffByDecls}
        palette={chartPalette}
        formatInt={formatInt}
        formatDecimal={formatDecimal}
        onMetricChange={() => {}}
        onVisibleCountPreferenceChange={() => {}}
      />
    </section>
  );
}

export default ReportOverviewView;
