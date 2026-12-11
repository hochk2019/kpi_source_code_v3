import React, { useMemo } from "react";

import { KeyNumbersStrip } from "@/components/reporting/overview/KeyNumbersStrip.jsx";
import { TrendChart } from "@/components/reporting/overview/TrendChart.jsx";
import { LeadingStaffPanel } from "@/components/reporting/overview/LeadingStaffPanel.jsx";
import { TeamKpiPanel } from "@/components/reporting/overview/TeamKpiPanel.jsx";
import { TopCompaniesPanel } from "@/components/reporting/overview/TopCompaniesPanel.jsx";
import { DeclCompositionPanel } from "@/components/reporting/overview/DeclCompositionPanel.jsx";
import { NewCompaniesPopover } from "@/components/reporting/overview/NewCompaniesPopover.jsx";
import { TodoPanel } from "@/components/reporting/overview/TodoPanel.jsx";
import { buildStripCells, previousPeriodSuffix } from "@/components/reporting/overview/overviewMath.js";
import { InsightsPanel } from "@/components/reporting/overview/InsightsPanel.jsx";
import { buildInsights } from "@/components/reporting/overview/insights.js";
import { DailyVolumeChart } from "@/components/reporting/overview/DailyVolumeChart.jsx";
import { useEntranceKey } from "@/components/reporting/shared/motion.js";

// "trong kỳ 01/11 đến 30/11/2026" (L8); thiếu ngày thì chỉ "trong kỳ".
function formatCompanyCaption(from, to) {
  const start = /^(\d{4})-(\d{2})-(\d{2})$/.exec(from || "");
  const end = /^(\d{4})-(\d{2})-(\d{2})$/.exec(to || "");
  if (!start || !end) return "trong kỳ";
  return `trong kỳ ${start[3]}/${start[2]} đến ${end[3]}/${end[2]}/${end[1]}`;
}

// View "Tổng quan" của trang Báo cáo KPI (spec ui-refresh-2026 task 2.3 + 2.4 + 2.5,
// report-page-upgrade C1): strip 5 ô số liệu rồi bốn hàng lưới 2fr : 1fr theo thứ tự Lan đã duyệt:
//   Xu hướng 6 tháng | Nhân viên dẫn đầu
//   Điểm KPI theo tổ đội | Nhận định trong kỳ (C3)
//   Khối lượng theo ngày (C4) | Cơ cấu tờ khai
//   Doanh nghiệp nhiều tờ khai nhất | Việc cần xử lý
// Ô thứ 5 của strip là "Tờ khai có giấy phép" (quyết định của Lan).
// Ô "Doanh nghiệp" là button mở popover liệt kê doanh nghiệp mới trong kỳ (task 2.5).
// Click một dòng nhân viên/tổ đội/doanh nghiệp điều hướng sang view chi tiết tương ứng
// qua onSelectStaff/onSelectTeam/onSelectCompany do ReportViewer truyền xuống.
export function ReportOverviewView({
  report,
  from = "",
  to = "",
  topStaffMetric = "kpi",
  onTopStaffMetricChange,
  topStaffVisibleCount = "auto",
  onTopStaffVisibleCountChange,
  teamPanelView = "share",
  onTeamPanelViewChange,
  trendMonths = 6,
  onTrendMonthsChange,
  onSelectStaff,
  onSelectTeam,
  companyInsights = null,
  companyCount = 5,
  onCompanyCountChange,
  onSelectCompany,
  onSwitchView,
  todoRows = [],
}) {
  const entrance = useEntranceKey([from, to, report?.meta?.ruleId ?? report?.meta?.ruleSetId ?? ""].join("|"));
  const animate = entrance.animate;
  // Strip + 4 hàng của mục 6 nhận class report-enter với trễ 0/50/100/150/200ms (design 12).
  // Gộp với class gốc của khối: spread className riêng sẽ ghi đè mất lưới 2 cột (cng-2dlu).
  const enterProps = (delayMs, baseClass = "") =>
    animate
      ? { className: [baseClass, "report-enter"].filter(Boolean).join(" "), style: { "--report-enter-delay": delayMs + "ms" } }
      : { className: baseClass || undefined };

  const stripCells = useMemo(() => {
    const cells = buildStripCells({
      summary: report?.summary || {},
      adjustments: report?.adjustments || {},
      previous: report?.previous || null,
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

  const companyData = companyInsights || {
    companies: [],
    loaiHinh: [],
    importCount: 0,
    exportCount: 0,
  };
  const totalDecls = companyData.importCount + companyData.exportCount;
  const companyCaption = formatCompanyCaption(from, to);
  const insightItems = useMemo(
    () =>
      buildInsights({
        summary: report?.summary,
        previous: report?.previous || null,
        teams: report?.teams?.list,
        staff: report?.staff?.list,
        companyInsights,
        suffix: previousPeriodSuffix(from, to),
      }),
    [report, companyInsights, from, to],
  );

  // Server trả 12 tháng; màn hình hiện 6 hoặc 12 tháng cuối theo lựa chọn (cả biểu đồ tổ đội).
  const trendSeries = useMemo(() => {
    const series = Array.isArray(report?.trend?.series) ? report.trend.series : [];
    return series.slice(-trendMonths);
  }, [report, trendMonths]);

  const ROW = "grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]";
  const LEFT = "min-w-0 lg:col-start-1";
  const RIGHT = "min-w-0 lg:col-start-2";
  // "Nhân viên dẫn đầu" cao đúng bằng ô bên cạnh: từ 1024px ô này là mốc tọa độ và giãn theo hàng lưới,
  // panel bên trong nằm tuyệt đối (design 6.2), nên nó không bao giờ làm hàng cao thêm.
  const RIGHT_FILL = `${RIGHT} lg:relative lg:self-stretch`;

  return (
    <section data-testid="report-view-overview" aria-label="Tổng quan KPI" className="space-y-4">
      <div {...enterProps(0)}>
        <KeyNumbersStrip cells={stripCells} onSwitchView={onSwitchView} animate={animate} />
      </div>

      <div {...enterProps(50, ROW)}>
        <div className={LEFT}>
          <TrendChart data={trendSeries} months={trendMonths} onMonthsChange={onTrendMonthsChange} animate={animate} />
        </div>
        <div className={RIGHT_FILL}>
          <LeadingStaffPanel
            staffList={report?.staff?.list || []}
            previousStaff={report?.previous?.staff ?? null}
            onViewAll={onSwitchView ? () => onSwitchView("staff") : undefined}
            metric={topStaffMetric}
            onMetricChange={onTopStaffMetricChange}
            count={topStaffVisibleCount}
            onCountChange={onTopStaffVisibleCountChange}
            onSelectStaff={onSelectStaff}
          />
        </div>
      </div>

      <div {...enterProps(100, ROW)}>
        <div className={LEFT}>
          <TeamKpiPanel
            teamList={report?.teams?.list || []}
            trendSeries={trendSeries}
            previousTeams={report?.previous?.teams ?? null}
            onSelectTeam={onSelectTeam}
            viewMode={teamPanelView}
            onViewModeChange={onTeamPanelViewChange}
            animate={animate}
          />
        </div>
        <div className={RIGHT}>
          <InsightsPanel insights={insightItems} onOpen={(target) => onSwitchView && onSwitchView(target.view, target)} />
        </div>
      </div>

      <div {...enterProps(150, ROW)}>
        <div className={LEFT}>
          <DailyVolumeChart daily={report?.daily || []} animate={animate} />
        </div>
        <div className={RIGHT_FILL}>
          <DeclCompositionPanel
            importCount={companyData.importCount}
            exportCount={companyData.exportCount}
            offices={report?.offices}
            onViewAll={onSwitchView ? () => onSwitchView("hq") : undefined}
          />
        </div>
      </div>

      <div {...enterProps(200, ROW)}>
        <div className={LEFT}>
          <TopCompaniesPanel
            companies={companyData.companies}
            totalDecls={totalDecls}
            count={companyCount}
            onCountChange={onCompanyCountChange}
            onSelectCompany={onSelectCompany}
            onViewAll={onSwitchView ? () => onSwitchView("companies") : undefined}
            totalCount={companyData.companies.length}
            caption={companyCaption}
          />
        </div>
        <div className={RIGHT}>
          <TodoPanel rows={todoRows} />
        </div>
      </div>
    </section>
  );
}

export default ReportOverviewView;
