import React, { useMemo } from "react";

import { TeamPieWidget, TopStaffWidget } from "@/components/reporting/ReportingOverviewWidgets.jsx";
import { KeyNumbersStrip } from "@/components/reporting/overview/KeyNumbersStrip.jsx";
import { TrendChart } from "@/components/reporting/overview/TrendChart.jsx";
import { buildStripCells } from "@/components/reporting/overview/overviewMath.js";
import { formatDecimal, formatInt } from "@/components/reporting/reportingDetailUtils.js";
import { useChartPalette } from "@/designSystem/hooks.js";

// View "Tong quan" cua trang Bao cao KPI (spec ui-refresh-2026 task 2.3):
// strip 5 ô số liệu + biểu đồ xu hướng tương tác; các widget xếp hạng còn lại
// giữ nguyên bản cũ chờ task 2.4/2.5 thay thế.
// Ô thứ 5 của strip là "Tờ khai có C/O" (quyết định của Lan, thay cho ô gán đủ
// trong design 4.1 vì ít hữu ích thực tế) — dữ liệu lấy từ summary.co của read model.
export function ReportOverviewView({ report, from = "", to = "" }) {
  const chartPalette = useChartPalette();

  const stripCells = useMemo(() => {
    return buildStripCells({
      summary: report?.summary || {},
      adjustments: report?.adjustments || {},
      comparison: report?.trend?.comparison || null,
      from,
      to,
    });
  }, [report, from, to]);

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
      <KeyNumbersStrip cells={stripCells} />

      <TrendChart data={report?.trend?.series || []} />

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
