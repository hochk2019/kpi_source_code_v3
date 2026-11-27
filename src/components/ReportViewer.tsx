import React, { useEffect, useMemo, useRef, useState } from "react";
import { t } from '@/lib/i18n.js';

import "../print.css";

import {
  normalizeStr,
  KPI_ADJUSTMENTS_KEY,
  DECL_KEY,
  MST_KEY,
  RULES_KEY,
  TEAM_KEY,
} from "@/lib/store.js";

import { subscribe as subscribeStorage } from "@/lib/storageClient.js";

import { loadRules, loadRuleSets } from "@/lib/rules.js";

import {
  ReportingControlsPanel,
  ReportingSchedulePanel,
} from "@/components/reporting/ReportingPanels.tsx";
import { ArrowLeft } from "lucide-react";
import {
  formatDecimal,
  formatInt,
  sortStatsCollection,
} from "@/components/reporting/reportingDetailUtils.js";
import { ReportingScopeExplorerPanel } from "@/components/reporting/ReportingScopeExplorerPanel.jsx";
import useReportViewerActions from "@/components/reporting/useReportViewerActions.js";
import useReportViewerPreferences from "@/components/reporting/useReportViewerPreferences.js";
import useReportViewerReadModel from "@/components/reporting/useReportViewerReadModel.js";
import useReportViewerTemplates from "@/components/reporting/useReportViewerTemplates.js";
import { SectionHeader, SectionSurface } from "@/components/designSystem/shellPrimitives.tsx";
import { PageLayout } from "@/components/layout/PageLayout";
import { FilterBar } from "@/components/designSystem/primitives";
import { ReportViewerExportMenu } from "@/components/reporting/ReportViewerExportMenu";
import { ReportViewTabs } from "@/components/reporting/ReportViewTabs.jsx";
import { resolveReportView, readReportViewParam, writeReportViewParam, writeQueryParam } from "@/components/reporting/reportViews.js";
import { ReportOverviewView } from "@/components/reporting/ReportOverviewView.jsx";
import { ReportTeamsView } from "@/components/reporting/ReportTeamsView.jsx";
import {
  parseTeamsDisplayParam,
  parseTeamsSortParam,
  serializeTeamsDisplay,
  serializeTeamsSort,
} from "@/components/reporting/teamsViewModel.js";
import { buildTodoRows } from "@/components/reporting/overview/todoRows.js";
import { emitCommand } from "@/lib/commandBus.js";
import { fetchWithAuth } from "@/auth/localAuth.js";

const ExportAuditReportEmbedded = React.lazy(() => import("@/components/ExportAuditReport"));

import { isAdminRole } from "../../packages/domain/src/accountRoles.js";

import { ReportingAdjustmentsPanel } from "@/components/reporting/ReportingAdjustmentsPanel.jsx";

import type { AuthAccountView } from '@/types';
import { ChevronLeft } from "lucide-react";

interface ReportViewerProps {
  canExport?: boolean;
  currentUser?: AuthAccountView | null;
  backTarget?: string | null;
  backLabel?: string;
  onNavigate?: (target: string) => void;
}

const REPORTING_REFRESH_KEYS = [DECL_KEY, MST_KEY, RULES_KEY, TEAM_KEY, KPI_ADJUSTMENTS_KEY];
const REPORT_VIEWER_SECTION_IDS = {
  insights: "report-viewer-insights",
  explorer: "report-viewer-explorer",
  schedule: "report-viewer-schedule",
  notes: "report-viewer-notes",
};

export default function ReportViewer({
  canExport = true,
  currentUser = null,
  backTarget = null,
  backLabel = "Quay lại",
  onNavigate,
}: ReportViewerProps) {
  const {
    storedRuleId,
    quickRange,
    setQuickRange,
    from,
    setFrom,
    to,
    setTo,
    scope,
    setScope,
    selectedStaff,
    setSelectedStaff,
    selectedTeam,
    setSelectedTeam,
    staffViewMode,
    setStaffViewMode,
    teamViewMode,
    setTeamViewMode,
    staffSortKey,
    setStaffSortKey,
    teamSortKey,
    setTeamSortKey,
    topStaffMetric,
    setTopStaffMetric,
    topStaffVisibleCount,
    setTopStaffVisibleCount,
    teamPanelView,
    setTeamPanelView,
    companyCount,
    setCompanyCount,
    columnVisibility,
    exportColumns,
    handleToggleColumnVisibility,
    scheduleCollapsed,
    setScheduleCollapsed,
    selectedRuleId,
    setSelectedRuleId,
    adjustmentPageSize,
    adjustmentPage,
    setAdjustmentPage,
    detailPageSize,
    detailPageSizeMode,
    detailPageSizeCustomInput,
    templatePayload,
    staffDetailPage,
    setStaffDetailPage,
    teamDetailPage,
    setTeamDetailPage,
    applyTemplateFilters,
    handleQuickRangeChange,
    handleDetailPageSizeChange,
    handleDetailPageSizeCustomInputChange,
    handleAdjustmentPageSizeChange,
  } = useReportViewerPreferences();

  const {
    templates,
    selectedTemplateId,
    appliedTemplate,
    appliedTemplateUpdatedAt,
    templateBusy,
    templateSaving,
    handleSelectTemplate,
    handleApplySelectedTemplate,
    handleSaveTemplateAsNew,
    handleOverwriteSelectedTemplate,
    handleDeleteSelectedTemplate,
    handleRefreshTemplates,
  } = useReportViewerTemplates({
    templatePayload,
    onApplyTemplateFilters: applyTemplateFilters,
  });

  const isAdmin = isAdminRole(currentUser?.role);

  // --- Trang thai view theo URL (spec ui-refresh-2026 task 2.2) ---
  const [activeView, setActiveView] = useState(() =>
    resolveReportView(readReportViewParam(window.location.search), { isGuest: !isAdmin }),
  );

  // Task 2.7 — view Theo tổ đội: sort + chế độ hiển thị giữ trên URL
  // (sort=<column>:<asc|desc>, display=chart; mặc định kpi:desc/bảng thì URL sạch).
  const [teamsSort, setTeamsSort] = useState(() =>
    parseTeamsSortParam(new URLSearchParams(window.location.search).get("sort")),
  );
  const [teamsDisplay, setTeamsDisplay] = useState(() =>
    parseTeamsDisplayParam(new URLSearchParams(window.location.search).get("display")),
  );

  const pushTeamsViewParams = (nextSort, nextDisplay) => {
    let search = writeQueryParam(window.location.search, "sort", serializeTeamsSort(nextSort));
    search = writeQueryParam(search, "display", serializeTeamsDisplay(nextDisplay));
    window.history.pushState({}, "", window.location.pathname + search);
  };

  const handleTeamsSortChange = (nextSort) => {
    if (!nextSort) return;
    setTeamsSort(nextSort);
    pushTeamsViewParams(nextSort, teamsDisplay);
  };

  const handleTeamsDisplayChange = (nextDisplay) => {
    setTeamsDisplay(nextDisplay);
    pushTeamsViewParams(teamsSort, nextDisplay);
  };

  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      setActiveView(
        resolveReportView(readReportViewParam(window.location.search), { isGuest: !isAdmin }),
      );
      setTeamsSort(parseTeamsSortParam(params.get("sort")));
      setTeamsDisplay(parseTeamsDisplayParam(params.get("display")));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [isAdmin]);

  // Khach ma dang o view schedule (doi quyen giua phien) thi quay ve overview.
  useEffect(() => {
    if (!isAdmin && activeView === "schedule") {
      setActiveView("overview");
    }
  }, [isAdmin, activeView]);

  const handleReportViewChange = (nextView) => {
    const resolved = resolveReportView(nextView, { isGuest: !isAdmin });
    const nextSearch = writeReportViewParam(
      window.location.search,
      resolved === "overview" ? undefined : resolved,
    );
    window.history.pushState({}, "", window.location.pathname + nextSearch);
    setActiveView(resolved);
  };

  // Task 2.4: click một dòng trong bảng xếp hạng ở view Tổng quan thì mở
  // view chi tiết tương ứng với nhân viên/tổ đội đó đang được chọn.
  const handleSelectStaffFromOverview = (staff) => {
    if (!staff?.key) return;
    setSelectedStaff(staff.key);
    handleReportViewChange("staff");
  };

  const handleSelectTeamFromOverview = (team) => {
    if (!team?.key) return;
    setSelectedTeam(team.key);
    // Click-through từ Tổng quan luôn mở chi tiết trong chế độ bảng (task 2.7).
    if (teamsDisplay !== "table") {
      handleTeamsDisplayChange("table");
    }
    handleReportViewChange("teams");
  };

  // Task 2.7: click dòng nhân viên trong chi tiết tổ -> mở view Theo nhân viên
  // của đúng người đó (cùng keyspace staff với members của tổ).
  const handleSelectMemberFromTeam = (member) => {
    if (!member?.key) return;
    setSelectedStaff(member.key);
    handleReportViewChange("staff");
  };

  // Task 2.5: MST đang được lọc trong bảng "Theo doanh nghiệp" (view staff, chế độ Tổng quan)
  // sau khi click một doanh nghiệp ở trang Tổng quan. Null nghĩa là không lọc.
  const [selectedMst, setSelectedMst] = useState<string | null>(null);

  const handleSelectCompanyFromOverview = (company) => {
    if (!company?.mst) return;
    setSelectedMst(company.mst);
    setStaffViewMode("summary");
    handleReportViewChange("staff");
  };

  const handleClearMstFilter = () => {
    setSelectedMst(null);
  };

  const [ruleCollection, setRuleCollection] = useState(() => loadRuleSets());

  const [rules, setRulesState] = useState(() =>
    loadRules(storedRuleId || undefined),
  );

  const activeRule = useMemo(() => {
    const sets = Array.isArray(ruleCollection?.sets) ? ruleCollection.sets : [];

    return sets.find((item) => item.id === ruleCollection?.activeId) || null;
  }, [ruleCollection]);

  const {
    baselineSummary,
    bumpVersion,
    handleReloadData,
    previousReport,
    reloading,
    report,
    reportError,
    reportLoading,
    scheduleReadModel,
    version,
  } = useReportViewerReadModel({
    from,
    to,
    selectedRuleId,
    selectedRuleKey: normalizeStr(selectedRuleId),
    activeRuleId: activeRule?.id || "",
    rules,
    refreshKeys: REPORTING_REFRESH_KEYS,
    schedulesEnabled: currentUser?.username !== 'guest',
    // Task 2.7: chỉ tải thêm read model kỳ trước khi view Theo tổ đội đang mở
    // (tránh request chắc chắn không cần thiết ở các view khác).
    includePreviousPeriod: activeView === "teams",
  });

  // Tổng điểm kỳ trước theo key tổ — nguồn cho cột "So với kỳ trước" (task 2.7).
  const previousTeamsKpi = useMemo(() => {
    const map = new Map();
    const prevList = (previousReport as unknown as Record<string, unknown>)?.teams as
      | { list?: Array<{ key?: string; stats?: { kpi?: number } }> }
      | undefined;
    if (Array.isArray(prevList?.list)) {
      for (const team of prevList.list) {
        if (team?.key) {
          map.set(team.key, Number(team?.stats?.kpi) || 0);
        }
      }
    }
    return map;
  }, [previousReport]);

  // Task 2.5 (server-side): company insights do server tính trong read model —
  // khách read-only cũng nhận được mà không cần tải rows tờ khai thô về trình duyệt.
  // `report.companyInsights` luôn có trong view model (empty shape khi chưa tải).
  const companyInsights = (report as unknown as Record<string, unknown>).companyInsights ?? null;

  // Task 2.6 — "Việc cần xử lý": khách (chưa đăng nhập hoặc tài khoản guest) chỉ xem,
  // không được thao tác; chỉ người dùng đăng nhập thật mới thấy link hành động và
  // mới tải tóm tắt cảnh báo (tránh request chắc chắn không cần thiết).
  const canAct = !!currentUser?.username && currentUser.username !== "guest";
  const [outstandingAlerts, setOutstandingAlerts] = useState(0);

  useEffect(() => {
    if (!canAct) {
      setOutstandingAlerts(0);
      return undefined;
    }
    const controller = new AbortController();
    (async () => {
      try {
        const response = await fetchWithAuth("/api/v4/declarations/imports/alerts", {
          cache: "no-store",
          credentials: "include",
          signal: controller.signal,
        });
        if (!response.ok) return;
        const payload = await response.json().catch(() => null);
        const summary = payload?.summary || payload?.data?.summary || payload?.data || {};
        const outstanding = Number(summary?.outstanding);
        setOutstandingAlerts(Number.isFinite(outstanding) && outstanding > 0 ? Math.floor(outstanding) : 0);
      } catch {
        // Lỗi mạnh/abort: giữ nguyên 0, panel chỉ là chỉ số phụ.
      }
    })();
    return () => controller.abort();
  }, [canAct]);

  const todoRows = useMemo(() => {
    const counts = (report as unknown as Record<string, unknown>).assignmentCounts as
      | { missingStaff?: number; missingTeam?: number }
      | undefined;
    const adjustmentsInfo = (report as unknown as Record<string, unknown>).adjustments as
      | { pendingCount?: number }
      | undefined;
    return buildTodoRows({
      unassignedStaff: counts?.missingStaff || 0,
      unassignedTeam: counts?.missingTeam || 0,
      unreviewedAlerts: outstandingAlerts,
      pendingAdjustments: adjustmentsInfo?.pendingCount || 0,
      can: { assign: canAct, reviewAlerts: canAct, reviewAdjustments: canAct },
    });
  }, [report, outstandingAlerts, canAct]);

  const handleTodoNavigate = (target) => {
    if (!target || typeof target !== "object") return;
    if (typeof target.reportView === "string") {
      handleReportViewChange(target.reportView);
      return;
    }
    if (typeof target.tab === "string") {
      emitCommand("navigate:tab", { tab: target.tab, focus: target.focus || null });
    }
  };


  useEffect(() => {
    setRuleCollection(loadRuleSets());
  }, [version]);

  const storageTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debouncedRefresh = useMemo(() => {
    return () => {
      if (storageTimerRef.current) clearTimeout(storageTimerRef.current);
      storageTimerRef.current = setTimeout(() => {
        setRuleCollection(loadRuleSets());
        bumpVersion();
      }, 100);
    };
  }, [bumpVersion]);

  useEffect(() => {
    return () => {
      if (storageTimerRef.current) clearTimeout(storageTimerRef.current);
    };
  }, []);

  // Subscription DECL_KEY: khi dữ liệu tờ khai đổi (tab khác import), cache browser
  // cập nhật → refetch read model server (server tự tính lại cả company insights).
  useEffect(() => {
    const unsubscribeDeclarations = subscribeStorage(DECL_KEY, debouncedRefresh);

    const unsubscribeAdjustments = subscribeStorage(KPI_ADJUSTMENTS_KEY, debouncedRefresh);

    const unsubscribeRules = subscribeStorage(RULES_KEY, debouncedRefresh);

    const unsubscribeTeams = subscribeStorage(TEAM_KEY, debouncedRefresh);

    const unsubscribeMst = subscribeStorage(MST_KEY, debouncedRefresh);

    return () => {
      unsubscribeDeclarations();

      unsubscribeAdjustments();

      unsubscribeRules();

      unsubscribeTeams();

      unsubscribeMst();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bumpVersion]);

  useEffect(() => {
    const sets = Array.isArray(ruleCollection?.sets) ? ruleCollection.sets : [];

    if (!sets.length) {
      setRulesState(loadRules());

      return;
    }

    const availableIds = new Set(sets.map((item) => item.id));

    let targetId = selectedRuleId && availableIds.has(selectedRuleId) ? selectedRuleId : "";

    if (!targetId) {
      if (storedRuleId && availableIds.has(storedRuleId)) {
        targetId = storedRuleId;
      }
    }

    if (!targetId) {
      const activeId = ruleCollection?.activeId;

      if (activeId && availableIds.has(activeId)) {
        targetId = activeId;
      } else {
        targetId = sets[0].id;
      }
    }

    if (targetId !== selectedRuleId) {
      setSelectedRuleId(targetId);

      return;
    }

    setRulesState(loadRules(targetId || undefined));
  }, [ruleCollection, selectedRuleId, setSelectedRuleId, storedRuleId]);

  const ruleComparison = useMemo(() => {
    if (!baselineSummary) {
      return null;
    }

    const currentSummary = report?.summary;

    const baselineStats = baselineSummary.summary;

    if (!currentSummary || !baselineStats) {
      return null;
    }

    return {
      kpi: (currentSummary.kpi || 0) - (baselineStats.kpi || 0),

      decls: (currentSummary.decls || 0) - (baselineStats.decls || 0),

      items: (Number((currentSummary as unknown as Record<string, unknown>).items) || 0) - (Number((baselineStats as unknown as Record<string, unknown>).items) || 0),
    };
  }, [baselineSummary, report]);

  const ruleOptions = useMemo(() => {
    const sets = Array.isArray(ruleCollection?.sets) ? ruleCollection.sets : [];

    return sets.map((set) => {
      const versionLabel = Number.isFinite(Number(set.version)) ? `v${Number(set.version)}` : "";

      const activeBadge = ruleCollection?.activeId === set.id ? ` • ${t('report.rule.activeBadge')}` : "";

      const name = set.name || set.id || t('report.rule.defaultName');

      return {
        value: set.id,

        label: `${name} ${versionLabel}`.trim() + activeBadge,
      };
    });
  }, [ruleCollection]);

  const selectedRuleMeta = useMemo(() => {
    const sets = Array.isArray(ruleCollection?.sets) ? ruleCollection.sets : [];

    return sets.find((set) => set.id === selectedRuleId) || null;
  }, [ruleCollection, selectedRuleId]);

  const displayReportSchedules = useMemo(() => {
    return scheduleReadModel.items;
  }, [scheduleReadModel.items]);

  const scheduleAggregateStatus = scheduleReadModel.aggregateStatus;

  const nextScheduleRun = useMemo(() => {
    const activeSchedules = (displayReportSchedules || []).filter((item) => item && item.active);

    const sorted = activeSchedules

      .slice()

      .filter((item) => item.nextRun)

      .sort((a, b) => {
        const dateA = new Date(a.nextRun || 0).getTime();

        const dateB = new Date(b.nextRun || 0).getTime();

        return dateA - dateB;
      });

    return sorted[0] || null;
  }, [displayReportSchedules]);

  const ruleDeltaLabel = useMemo(() => {
    if (!ruleComparison) {
      return "";
    }

    const kpiLabel = `${ruleComparison.kpi >= 0 ? "+" : ""}${formatDecimal(ruleComparison.kpi || 0)} ${t('report.unit.points')}`;

    const declLabel = `${ruleComparison.decls >= 0 ? "+" : ""}${formatInt(ruleComparison.decls || 0)} ${t('report.unit.declarations')}`;

    return `${kpiLabel} • ${declLabel}`;
  }, [ruleComparison]);

  useEffect(() => {
    if (scope === "staff" && selectedStaff !== "all") {
      const exists = report.staff.list.some((item) => item.key === selectedStaff);

      if (!exists) {
        setSelectedStaff("all");
      }
    }
  }, [scope, selectedStaff, report.staff.list, setSelectedStaff]);

  useEffect(() => {
    if (scope === "team" && selectedTeam !== "all") {
      const exists = report.teams.list.some((item) => item.key === selectedTeam);

      if (!exists) {
        setSelectedTeam("all");
      }
    }
  }, [scope, selectedTeam, report.teams.list, setSelectedTeam]);

  const summary = report.summary;

  const adjustmentsReport = report.adjustments;



  const staffOptions = useMemo(() => {
    const base = [{ value: "all", label: t('report.filter.allStaff', { count: report.staff.list.length }) }];

    return base.concat(
      report.staff.list.map((item) => ({
        value: item.key,

        label:
          item.teamLabel && item.teamLabel !== t('report.status.noTeamAssigned')
            ? `${item.name} — ${item.teamLabel}`
            : item.name,
      })),
    );
  }, [report.staff.list]);

  const teamOptions = useMemo(() => {
    const base = [{ value: "all", label: t('report.filter.allTeams', { count: report.teams.list.length }) }];

    return base.concat(report.teams.list.map((item) => ({ value: item.key, label: item.name })));
  }, [report.teams.list]);

  const sortedStaffList = useMemo(() => {
    return sortStatsCollection(report.staff.list, staffSortKey, (item) => item?.name || "");
  }, [report.staff.list, staffSortKey]);

  const sortedTeamList = useMemo(() => {
    return sortStatsCollection(report.teams.list, staffSortKey, (item) => item?.name || "");
  }, [report.teams.list, staffSortKey]);

  const companySummaryAllStaff = useMemo(() => {
    return sortStatsCollection((report.companies as unknown as Record<string, unknown>).rows as Array<{ name?: string }>, staffSortKey, (item) => item?.name || "");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [(report.companies as unknown as Record<string, unknown>).rows, staffSortKey]);

  const companySummaryAllTeams = useMemo(() => {
    return sortStatsCollection((report.companies as unknown as Record<string, unknown>).groups as Array<{ name?: string }>, staffSortKey, (item) => item?.name || "");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [(report.companies as unknown as Record<string, unknown>).groups, staffSortKey]);

  const filteredStaffList = sortedStaffList;

  const filteredTeamList = sortedTeamList;

  // Task 2.5: lọc bảng doanh nghiệp theo MST sau khi click-through từ Tổng quan.
  const filteredCompanySummaryStaff = useMemo(() => {
    if (!selectedMst) return companySummaryAllStaff;
    return (companySummaryAllStaff as Array<{ mst?: string }>).filter(
      (row) => normalizeStr(row?.mst) === normalizeStr(selectedMst),
    );
  }, [companySummaryAllStaff, selectedMst]);

  const filteredCompanySummaryTeam = companySummaryAllTeams;

  useEffect(() => {
    if (selectedStaff !== "all" || staffViewMode !== "detail") {
      if (staffDetailPage !== 0) {
        setStaffDetailPage(0);
      }

      return;
    }

    const totalPages = Math.max(1, Math.ceil(filteredStaffList.length / detailPageSize)) || 1;

    if (staffDetailPage > totalPages - 1) {
      setStaffDetailPage(totalPages - 1);
    }
  }, [
    detailPageSize,
    filteredStaffList.length,
    selectedStaff,
    setStaffDetailPage,
    staffDetailPage,
    staffViewMode,
  ]);

  useEffect(() => {
    if (selectedTeam !== "all" || teamViewMode !== "detail") {
      if (teamDetailPage !== 0) {
        setTeamDetailPage(0);
      }

      return;
    }

    const totalPages = Math.max(1, Math.ceil(filteredTeamList.length / detailPageSize)) || 1;

    if (teamDetailPage > totalPages - 1) {
      setTeamDetailPage(totalPages - 1);
    }
  }, [
    detailPageSize,
    filteredTeamList.length,
    selectedTeam,
    setTeamDetailPage,
    teamDetailPage,
    teamViewMode,
  ]);

  // Dong bo scope explorer theo view dang hien thi tren URL.
  useEffect(() => {
    if (activeView === "teams" && scope !== "team") {
      setScope("team");
    } else if (activeView === "staff" && scope !== "staff") {
      setScope("staff");
    }
  }, [activeView, scope, setScope]);

  const handleExplorerScopeChange = (nextScope) => {
    setScope(nextScope);
    if (nextScope === "team" && activeView !== "teams") {
      handleReportViewChange("teams");
    } else if (nextScope !== "team" && activeView !== "staff") {
      handleReportViewChange("staff");
    }
  };

  const activeStaff = selectedStaff !== "all" ? report.staff.byKey.get(selectedStaff) : null;

  const activeTeam = selectedTeam !== "all" ? report.teams.byKey.get(selectedTeam) : null;

  const {
    scheduleDraft,
    editingScheduleId,
    exporting,
    handleScheduleFieldChange,
    handleToggleScheduleFormat,
    handleToggleDeliveryChannel,
    handleEditSchedule,
    handleResetScheduleForm,
    handleSaveSchedule,
    handleDeleteSchedule,
    handleExportStaffAll,
    handleExportStaffDetail,
    handleExportTeamAll,
    handleExportTeamDetail,
  } = useReportViewerActions({
    canExport,
    summary,
    report,
    exportColumns,
    reportLoading,
    reportError,
  });

  const excludeCodes = report.rules?.licenseExcludedSummary || t('report.status.none');

  const ruleApply = (report.rules as unknown as Record<string, unknown>)?.ruleApply as string || t('report.rule.systemDefault');

  const ruleComparisonLabel = ruleComparison ? ruleDeltaLabel : "";

  const activeRuleMessage =
    ruleCollection?.activeId === (selectedRuleMeta?.id || "")
      ? t('report.rule.activeMessage')
      : `${t('report.rule.activeLabel')} ${activeRule?.name || "—"}`;

  return (
    <PageLayout title="Báo cáo KPI" actions={<>{backTarget && (<button type="button" onClick={() => onNavigate?.(backTarget)} className="inline-flex items-center gap-1 text-sm text-ds-text-secondary hover:text-ds-accent transition-colors"><ChevronLeft size={14} />{backLabel}</button>)}</>}>
    <div className="space-y-4" data-report-print-root="">
      {/* Sub-header: tabs 5 view + dieu khien ky/loc + xuat bao cao (spec ui-refresh-2026 muc 4) */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 print:hidden">
        <ReportViewTabs activeView={activeView} onChange={handleReportViewChange} isGuest={!isAdmin} />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <ReportingControlsPanel
            reloading={reloading}
            onReloadData={handleReloadData}
            quickRange={quickRange}
            onQuickRangeChange={handleQuickRangeChange}
            from={from}
            to={to}
            onFromChange={(value: string) => {
              setFrom(value);
              setQuickRange("custom");
            }}
            onToChange={(value: string) => {
              setTo(value);
              setQuickRange("custom");
            }}
            ruleOptions={ruleOptions}
            selectedRuleId={selectedRuleId}
            onRuleChange={setSelectedRuleId}
            selectedRuleVersionLabel={
              selectedRuleMeta?.version != null ? `v${selectedRuleMeta.version}` : "—"
            }
            ruleComparisonLabel={ruleComparisonLabel}
            activeRuleMessage={activeRuleMessage}
            nextScheduleRun={nextScheduleRun}
            reportRange={report.range}
            ruleApply={ruleApply}
            scheduleAggregateStatus={scheduleAggregateStatus}
            templates={templates}
            selectedTemplateId={selectedTemplateId}
            appliedTemplate={appliedTemplate}
            appliedTemplateUpdatedAt={appliedTemplateUpdatedAt}
            templateBusy={templateBusy}
            templateSaving={templateSaving}
            onSelectTemplate={handleSelectTemplate}
            onApplySelectedTemplate={handleApplySelectedTemplate}
            onSaveTemplateAsNew={handleSaveTemplateAsNew}
            onOverwriteSelectedTemplate={handleOverwriteSelectedTemplate}
            onDeleteSelectedTemplate={handleDeleteSelectedTemplate}
            onRefreshTemplates={handleRefreshTemplates}
            summaryDeclsText={`${report.summary?.decls || 0} tờ khai`}
          />
          <ReportViewerExportMenu
            canExport={canExport}
            busy={exporting}
            report={report}
            reportLoading={reportLoading}
            reportError={reportError}
            scope={scope}
            staffList={filteredStaffList}
            teamList={filteredTeamList}
            activeStaff={activeStaff}
            activeTeam={activeTeam}
            columnVisibility={columnVisibility}
          />
        </div>
      </div>

      {activeView === "overview" ? (
        <>
          <ReportOverviewView
            report={report}
            from={from}
            to={to}
            topStaffMetric={topStaffMetric}
            onTopStaffMetricChange={setTopStaffMetric}
            topStaffVisibleCount={topStaffVisibleCount}
            onTopStaffVisibleCountChange={setTopStaffVisibleCount}
            teamPanelView={teamPanelView}
            onTeamPanelViewChange={setTeamPanelView}
            onSelectStaff={handleSelectStaffFromOverview}
            onSelectTeam={handleSelectTeamFromOverview}
            companyInsights={companyInsights}
            companyCount={companyCount}
            onCompanyCountChange={setCompanyCount}
            onSelectCompany={handleSelectCompanyFromOverview}
            todoRows={todoRows}
            onTodoNavigate={handleTodoNavigate}
          />

          <SectionSurface id={REPORT_VIEWER_SECTION_IDS.notes} aria-label={t('report.section.notesTitle')}>
            <SectionHeader
              title={t('report.section.notesTitle')}
              titleAs="h3"
              info={t('report.section.notesDesc')}
            />

            <div className="space-y-2 text-sm text-ds-text-secondary">
              <p>{t('report.notes.kpiCalculation')}</p>

              <p>{t('report.notes.excludedLicenses', { codes: excludeCodes })}</p>

              <p>{t('report.notes.printExport', { shortcut: 'Ctrl+P' })}</p>
            </div>
          </SectionSurface>
        </>
      ) : null}

      {activeView === "teams" ? (
        <SectionSurface id={REPORT_VIEWER_SECTION_IDS.explorer} aria-label={t('report.section.explorerAria')}>
          <SectionHeader
            title={t('report.section.explorerTitle')}
            titleAs="h3"
            info={t('report.section.explorerDesc')}
          />
          <ReportTeamsView
            reportLoading={reportLoading}
            reportError={reportError}
            teams={report.teams.list}
            previousTeamsKpi={previousTeamsKpi}
            companyGroups={filteredCompanySummaryTeam}
            from={from}
            to={to}
            sort={teamsSort}
            onSortChange={handleTeamsSortChange}
            displayMode={teamsDisplay}
            onDisplayModeChange={handleTeamsDisplayChange}
            expandedTeamKey={selectedTeam !== "all" ? selectedTeam : null}
            onExpandTeam={(key) => setSelectedTeam(key || "all")}
            onSelectMember={handleSelectMemberFromTeam}
            canExport={canExport}
            exporting={exporting}
            onExportAll={handleExportTeamAll}
            onExportDetail={handleExportTeamDetail}
            columnVisibility={columnVisibility}
            onToggleColumnVisibility={handleToggleColumnVisibility}
            detailPageSize={detailPageSize}
            detailPageSizeMode={detailPageSizeMode}
            detailPageSizeCustomInput={detailPageSizeCustomInput}
            onDetailPageSizeChange={handleDetailPageSizeChange}
            onDetailPageSizeCustomInputChange={handleDetailPageSizeCustomInputChange}
            formatInt={formatInt}
            formatDecimal={formatDecimal}
          />
        </SectionSurface>
      ) : null}

      {activeView === "staff" ? (
        <SectionSurface id={REPORT_VIEWER_SECTION_IDS.explorer} aria-label={t('report.section.explorerAria')}>
          <SectionHeader
            title={t('report.section.explorerTitle')}
            titleAs="h3"
            info={t('report.section.explorerDesc')}
          />
          {activeView === "staff" && selectedMst ? (
            <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="inline-flex items-center gap-2 rounded-full border border-[color:var(--ds-border-subtle)] bg-[color:var(--ds-surface-muted)] px-3 py-1 text-[color:var(--ds-text-primary)]">
                <span className="text-xs text-[color:var(--ds-text-secondary)]">Đang lọc theo MST:</span>
                <span className="font-semibold tabular-nums">{selectedMst}</span>
                <button
                  type="button"
                  aria-label="Xoá lọc doanh nghiệp"
                  onClick={handleClearMstFilter}
                  className="rounded-full px-1.5 py-0.5 text-xs font-semibold text-[color:var(--ds-accent-text,var(--ds-accent))] hover:bg-[color:var(--ds-surface-hover,rgba(0,0,0,0.06))]"
                >
                  Xoá lọc
                </button>
              </span>
            </div>
          ) : null}
          <ReportingScopeExplorerPanel
            scope="staff"
            onScopeChange={handleExplorerScopeChange}
            selectedStaff={selectedStaff}
            onSelectedStaffChange={setSelectedStaff}
            selectedTeam={selectedTeam}
            onSelectedTeamChange={setSelectedTeam}
            staffOptions={staffOptions}
            teamOptions={teamOptions}
            columnVisibility={columnVisibility}
            onToggleColumnVisibility={handleToggleColumnVisibility}
            reportLoading={reportLoading}
            reportError={reportError}
            summary={summary}
            staffViewMode={staffViewMode}
            setStaffViewMode={setStaffViewMode}
            staffSortKey={staffSortKey}
            setStaffSortKey={setStaffSortKey}
            staffDetailPage={staffDetailPage}
            setStaffDetailPage={setStaffDetailPage}
            filteredStaffList={filteredStaffList}
            filteredCompanySummaryStaff={filteredCompanySummaryStaff}
            activeStaff={activeStaff}
            handleExportStaffAll={handleExportStaffAll}
            handleExportStaffDetail={handleExportStaffDetail}
            teamViewMode={teamViewMode}
            setTeamViewMode={setTeamViewMode}
            teamSortKey={teamSortKey}
            setTeamSortKey={setTeamSortKey}
            teamDetailPage={teamDetailPage}
            setTeamDetailPage={setTeamDetailPage}
            filteredTeamList={filteredTeamList}
            filteredCompanySummaryTeam={filteredCompanySummaryTeam}
            activeTeam={activeTeam}
            handleExportTeamAll={handleExportTeamAll}
            handleExportTeamDetail={handleExportTeamDetail}
            canExport={canExport}
            exporting={exporting}
            detailPageSize={detailPageSize}
            detailPageSizeMode={detailPageSizeMode}
            detailPageSizeCustomInput={detailPageSizeCustomInput}
            handleDetailPageSizeChange={handleDetailPageSizeChange}
            handleDetailPageSizeCustomInputChange={handleDetailPageSizeCustomInputChange}
            formatInt={formatInt}
            formatDecimal={formatDecimal}
          />
        </SectionSurface>
      ) : null}

      {activeView === "adjustments" ? (
        <div id="report-viewer-adjustments">
          <ReportingAdjustmentsPanel
            adjustmentsReport={adjustmentsReport}
            adjustmentPageSize={adjustmentPageSize}
            adjustmentPage={adjustmentPage}
            onAdjustmentPageChange={setAdjustmentPage}
            onAdjustmentPageSizeChange={handleAdjustmentPageSizeChange}
            formatInt={formatInt}
            formatDecimal={formatDecimal}
          />
        </div>
      ) : null}

      {activeView === "schedule" && isAdmin ? (
        <div id={REPORT_VIEWER_SECTION_IDS.schedule} className="space-y-6">
          <ReportingSchedulePanel
            collapsed={scheduleCollapsed}
            onToggleCollapsed={() => setScheduleCollapsed((value) => !value)}
            nextScheduleRun={nextScheduleRun}
            scheduleAggregateStatus={scheduleAggregateStatus}
            scheduleDraft={scheduleDraft}
            editingScheduleId={editingScheduleId}
            onSubmit={handleSaveSchedule}
            onFieldChange={handleScheduleFieldChange}
            onToggleFormat={handleToggleScheduleFormat}
            onToggleDeliveryChannel={handleToggleDeliveryChannel}
            onReset={handleResetScheduleForm}
            onEdit={handleEditSchedule}
            onDelete={handleDeleteSchedule}
            schedules={displayReportSchedules}
          />
          <React.Suspense fallback={null}>
            {/* @ts-expect-error ExportAuditReport is .jsx without TS types */}
            <ExportAuditReportEmbedded currentUser={currentUser} embedded />
          </React.Suspense>
        </div>
      ) : null}
    </div>
    </PageLayout>
  );
}
