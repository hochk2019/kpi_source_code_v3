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

import { ReportingControlsPanel } from "@/components/reporting/ReportingPanels.tsx";
import { ScheduleView } from "@/components/reporting/schedule/ScheduleView.jsx";
import { ArrowLeft } from "lucide-react";
import {
  formatDecimal,
  formatInt,
  sortStatsCollection,
} from "@/components/reporting/reportingDetailUtils.js";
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
import { writeReportUrlState } from "@/components/reporting/reportUrlState.js";
import { ReportCopyLinkButton } from "@/components/reporting/ReportCopyLinkButton.jsx";
import { ReportOverviewView } from "@/components/reporting/ReportOverviewView.jsx";
import { ReportTeamsView } from "@/components/reporting/ReportTeamsView.jsx";
import { leadNamesByTeam } from "@/components/team-roster/model/rosterView.js";
import { getTeamRoster } from "@/lib/storeRuntime.js";
import { ReportStaffView } from "@/components/reporting/ReportStaffView.jsx";
import { ReportAdjustmentsView } from "@/components/reporting/ReportAdjustmentsView.jsx";
import { resolveReportingExportState } from "@/components/reporting/reportingExportState.js";
import {
  COMPANY_TABLE_SORT_KEYS,
  DEFAULT_STAFF_SORT,
  STAFF_TABLE_SORT_KEYS,
  parseStaffByParam,
  parseStaffQueryParam,
  parseStaffSortParam,
  parseStaffTeamParam,
  serializeStaffBy,
  serializeStaffQuery,
  serializeStaffSort,
  serializeStaffTeam,
} from "@/components/reporting/staffViewModel.js";
import {
  parseTeamsDisplayParam,
  parseTeamsSortParam,
  serializeTeamsDisplay,
  serializeTeamsSort,
} from "@/components/reporting/teamsViewModel.js";
import {
  parseAdjustmentsParams,
  writeAdjustmentsParams,
} from "@/components/reporting/adjustmentsViewModel.js";
import { buildTodoRows } from "@/components/reporting/overview/todoRows.js";
import { emitCommand } from "@/lib/commandBus.js";
import { fetchWithAuth } from "@/auth/localAuth.js";

const ExportAuditReportEmbedded = React.lazy(() => import("@/components/ExportAuditReport"));

import { isAdminRole } from "../../packages/domain/src/accountRoles.js";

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

type StaffSortState = { key: string; direction: "asc" | "desc" };
type AdjustmentsSortState = { key: string; direction: "asc" | "desc" };
const DEFAULT_REPORT_STAFF_SORT = DEFAULT_STAFF_SORT as StaffSortState;

function resolveStaffSortForMode(sort: StaffSortState | null | undefined, by: string): StaffSortState {
  const keys = by === "company" ? COMPANY_TABLE_SORT_KEYS : STAFF_TABLE_SORT_KEYS;
  return sort && (keys as readonly string[]).includes(sort.key) ? sort : { ...DEFAULT_REPORT_STAFF_SORT };
}

function writeStaffViewParams(
  search: string,
  state: { q: string; team: string; by: string; sort: StaffSortState },
) {
  let next = writeQueryParam(search, "q", serializeStaffQuery(state.q));
  next = writeQueryParam(next, "team", serializeStaffTeam(state.team));
  next = writeQueryParam(next, "by", serializeStaffBy(state.by));
  next = writeQueryParam(next, "sort", serializeStaffSort(state.sort));
  return next;
}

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
    staffSortKey,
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
    selectedRuleId,
    setSelectedRuleId,
    detailPageSize,
    detailPageSizeMode,
    detailPageSizeCustomInput,
    templatePayload,
    applyTemplateFilters,
    handleQuickRangeChange,
    handleDetailPageSizeChange,
    handleDetailPageSizeCustomInputChange,
  } = useReportViewerPreferences();

  const {
    templates,
    selectedTemplateId,
    appliedTemplate,
    appliedTemplateUpdatedAt,
    templateBusy,
    templateSaving,
    handleSelectTemplate,
    handleApplyTemplate,
    handleApplySelectedTemplate,
    handleSaveTemplateAsNew,
    handleOverwriteTemplate,
    handleOverwriteSelectedTemplate,
    handleRenameTemplate,
    handleDeleteTemplate,
    handleDeleteSelectedTemplate,
    handleRefreshTemplates,
  } = useReportViewerTemplates({
    templatePayload,
    onApplyTemplateFilters: applyTemplateFilters,
  });

  const isAdmin = isAdminRole(currentUser?.role);

  // --- Trang thai view theo URL (spec ui-refresh-2026 task 2.2) ---
  // Link cũ view=staff&by=company vẫn mở chế độ doanh nghiệp của view nhân viên cho tới task D3,
  // lúc đó mới chuyển hẳn sang view companies (design mục 5, D8).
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

  // Task 2.8a — view Theo nhân viên: q/team/by/sort đều giữ trên URL.
  const [staffQuery, setStaffQuery] = useState(() =>
    parseStaffQueryParam(new URLSearchParams(window.location.search).get("q")),
  );
  const [staffTeam, setStaffTeam] = useState(() =>
    parseStaffTeamParam(new URLSearchParams(window.location.search).get("team")),
  );
  const [staffBy, setStaffBy] = useState(() =>
    parseStaffByParam(new URLSearchParams(window.location.search).get("by")),
  );
  const [staffSort, setStaffSort] = useState<StaffSortState>(() =>
    parseStaffSortParam(new URLSearchParams(window.location.search).get("sort")) as StaffSortState,
  );

  // Task 2.9a — view Điểm cộng trừ: q/status/team/sort giữ trên URL theo
  // cùng pattern 2.8. Vì param sort dùng chung tên giữa các view, mỗi view tự
  // canonical hoá key khi được mở.
  const [adjustmentsQuery, setAdjustmentsQuery] = useState(() =>
    parseAdjustmentsParams(window.location.search).query,
  );
  const [adjustmentsStatus, setAdjustmentsStatus] = useState(() =>
    parseAdjustmentsParams(window.location.search).status,
  );
  const [adjustmentsTeam, setAdjustmentsTeam] = useState(() =>
    parseAdjustmentsParams(window.location.search).team,
  );
  const [adjustmentsSort, setAdjustmentsSort] = useState<AdjustmentsSortState>(() =>
    parseAdjustmentsParams(window.location.search).sort as AdjustmentsSortState,
  );
  // Panel chi tiết là state local của màn hình; không serialize lên URL (task 2.8b).
  const [staffDetailPanelKey, setStaffDetailPanelKey] = useState<string | null>(null);

  const handleSelectStaffForDetail = (nextKey: string | null | undefined) => {
    const trimmedKey = typeof nextKey === "string" ? nextKey.trim() : "";
    const key = trimmedKey && trimmedKey !== "all" ? trimmedKey : null;
    setStaffDetailPanelKey(key);
    setSelectedStaff(key || "all");
  };

  const pushStaffViewParams = (
    nextState: { q: string; team: string; by: string; sort: StaffSortState },
    { replace = false }: { replace?: boolean } = {},
  ) => {
    const search = writeStaffViewParams(window.location.search, nextState);
    window.history[replace ? "replaceState" : "pushState"]({}, "", window.location.pathname + search);
  };

  const handleStaffQueryChange = (nextQuery) => {
    const query = typeof nextQuery === "string" ? nextQuery : "";
    setStaffQuery(query);
    pushStaffViewParams({ q: query, team: staffTeam, by: staffBy, sort: staffSort }, { replace: true });
  };

  const handleStaffTeamChange = (nextTeam) => {
    const team = typeof nextTeam === "string" ? nextTeam : "all";
    setStaffTeam(team);
    pushStaffViewParams({ q: staffQuery, team, by: staffBy, sort: staffSort });
  };

  const handleStaffByChange = (nextBy) => {
    const by = nextBy === "company" ? "company" : "staff";
    const sort = resolveStaffSortForMode(staffSort, by);
    setStaffBy(by);
    setStaffSort(sort);
    pushStaffViewParams({ q: staffQuery, team: staffTeam, by, sort });
  };

  const handleStaffSortChange = (nextSort: StaffSortState | null | undefined) => {
    if (!nextSort) return;
    setStaffSort(nextSort);
    pushStaffViewParams({ q: staffQuery, team: staffTeam, by: staffBy, sort: nextSort });
  };

  const pushAdjustmentsViewParams = (
    nextState: { query: string; status: string; team: string; sort: AdjustmentsSortState },
    { replace = false }: { replace?: boolean } = {},
  ) => {
    const search = writeAdjustmentsParams(window.location.search, nextState);
    window.history[replace ? "replaceState" : "pushState"]({}, "", window.location.pathname + search);
  };

  const handleAdjustmentsQueryChange = (nextQuery) => {
    const query = typeof nextQuery === "string" ? nextQuery : "";
    setAdjustmentsQuery(query);
    pushAdjustmentsViewParams(
      { query, status: adjustmentsStatus, team: adjustmentsTeam, sort: adjustmentsSort },
      { replace: true },
    );
  };

  const handleAdjustmentsStatusChange = (nextStatus) => {
    const status = typeof nextStatus === "string" ? nextStatus : "all";
    setAdjustmentsStatus(status);
    pushAdjustmentsViewParams({ query: adjustmentsQuery, status, team: adjustmentsTeam, sort: adjustmentsSort });
  };

  const handleAdjustmentsTeamChange = (nextTeam) => {
    const team = typeof nextTeam === "string" && nextTeam.trim() ? nextTeam : "all";
    setAdjustmentsTeam(team);
    pushAdjustmentsViewParams({ query: adjustmentsQuery, status: adjustmentsStatus, team, sort: adjustmentsSort });
  };

  const handleAdjustmentsSortChange = (nextSort: AdjustmentsSortState | null | undefined) => {
    if (!nextSort) return;
    setAdjustmentsSort(nextSort);
    pushAdjustmentsViewParams({ query: adjustmentsQuery, status: adjustmentsStatus, team: adjustmentsTeam, sort: nextSort });
  };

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
      setStaffQuery(parseStaffQueryParam(params.get("q")));
      setStaffTeam(parseStaffTeamParam(params.get("team")));
      setStaffBy(parseStaffByParam(params.get("by")));
      setStaffSort(parseStaffSortParam(params.get("sort")) as StaffSortState);
      const adjustmentsParams = parseAdjustmentsParams(window.location.search);
      setAdjustmentsQuery(adjustmentsParams.query);
      setAdjustmentsStatus(adjustmentsParams.status);
      setAdjustmentsTeam(adjustmentsParams.team);
      setAdjustmentsSort(adjustmentsParams.sort as AdjustmentsSortState);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [isAdmin]);

  // Kỳ báo cáo nằm trên địa chỉ (design mục 5): chỉ ghi khi người dùng đổi kỳ, nên mở trang
  // bình thường không làm địa chỉ dài thêm.
  const periodUrlReadyRef = useRef(false);
  useEffect(() => {
    if (!periodUrlReadyRef.current) {
      periodUrlReadyRef.current = true;
      return;
    }
    const next = writeReportUrlState(window.location.search, { range: quickRange, from, to });
    if (next !== window.location.search) {
      window.history.replaceState({}, "", window.location.pathname + next);
    }
  }, [quickRange, from, to]);

  const getReportShareHref = () =>
    window.location.origin +
    window.location.pathname +
    writeReportUrlState(window.location.search, { range: quickRange, from, to });

  // Khach ma dang o view schedule (doi quyen giua phien) thi quay ve overview.
  useEffect(() => {
    if (!isAdmin && activeView === "schedule") {
      setActiveView("overview");
    }
  }, [isAdmin, activeView]);

  const handleReportViewChange = (nextView) => {
    const resolved = resolveReportView(nextView, { isGuest: !isAdmin });
    let nextSearch = writeReportViewParam(
      window.location.search,
      resolved === "overview" ? undefined : resolved,
    );
    // Param sort là chung cho teams/staff nhưng keys hợp lệ khác nhau. Khi đổi view,
    // ghi lại sort của đúng view đích để URL không lệch với trạng thái đang render.
    if (resolved === "staff") {
      const canonicalStaffSort = resolveStaffSortForMode(staffSort, staffBy);
      if (canonicalStaffSort !== staffSort) setStaffSort(canonicalStaffSort);
      nextSearch = writeStaffViewParams(nextSearch, {
        q: staffQuery,
        team: staffTeam,
        by: staffBy,
        sort: canonicalStaffSort,
      });
    } else if (resolved === "teams") {
      nextSearch = writeQueryParam(nextSearch, "sort", serializeTeamsSort(teamsSort));
      nextSearch = writeQueryParam(nextSearch, "display", serializeTeamsDisplay(teamsDisplay));
    } else if (resolved === "adjustments") {
      nextSearch = writeAdjustmentsParams(nextSearch, {
        query: adjustmentsQuery,
        status: adjustmentsStatus,
        team: adjustmentsTeam,
        sort: adjustmentsSort,
      });
    }
    window.history.pushState({}, "", window.location.pathname + nextSearch);
    setActiveView(resolved);
  };

  // Click-through vào view staff: filter thật của 2.8a là q/team/by/sort trên URL.
  // selectedStaff vẫn được cập nhật để giữ contract dữ liệu hiện có cho các hook/panel khác.
  const openStaffViewWithParams = ({ query, by, staffKey }) => {
    const nextBy = by === "company" ? "company" : "staff";
    const nextSort = resolveStaffSortForMode(null, nextBy);
    const trimmedStaffKey = typeof staffKey === "string" ? staffKey.trim() : "";
    const nextStaffKey = trimmedStaffKey && trimmedStaffKey !== "all" ? trimmedStaffKey : null;
    setStaffQuery(query);
    setStaffTeam("all");
    setStaffBy(nextBy);
    setStaffSort(nextSort);
    setSelectedStaff(nextStaffKey || "all");
    setStaffDetailPanelKey(nextBy === "staff" ? nextStaffKey : null);
    let search = writeReportViewParam(window.location.search, "staff");
    search = writeStaffViewParams(search, { q: query, team: "all", by: nextBy, sort: nextSort });
    window.history.pushState({}, "", window.location.pathname + search);
    setActiveView("staff");
  };

  // Task 2.4: click một dòng trong bảng xếp hạng ở view Tổng quan thì mở
  // view chi tiết tương ứng với nhân viên/tổ đội đó đang được chọn.
  const handleSelectStaffFromOverview = (staff) => {
    if (!staff?.key) return;
    openStaffViewWithParams({ query: staff?.name || staff.key, by: "staff", staffKey: staff.key });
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
    openStaffViewWithParams({ query: member?.name || member.key, by: "staff", staffKey: member.key });
  };

  // Task 2.5/2.8a: click doanh nghiệp ở overview -> staff view, chế độ công ty,
  // q=MST. Người dùng xoá ô search là khôi phục đủ các công ty.
  const handleSelectCompanyFromOverview = (company) => {
    if (!company?.mst) return;
    openStaffViewWithParams({ query: company.mst, by: "company", staffKey: "all" });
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

      const isActive = ruleCollection?.activeId === set.id;
      const activeBadge = isActive ? ` • ${t('report.rule.activeBadge')} (${t('report.rule.perDeclaration')})` : "";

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

  const sortedStaffList = useMemo(() => {
    return sortStatsCollection(report.staff.list, staffSortKey, (item) => item?.name || "");
  }, [report.staff.list, staffSortKey]);

  const sortedTeamList = useMemo(() => {
    return sortStatsCollection(report.teams.list, staffSortKey, (item) => item?.name || "");
  }, [report.teams.list, staffSortKey]);

  const companySummaryAllTeams = useMemo(() => {
    return sortStatsCollection((report.companies as unknown as Record<string, unknown>).groups as Array<{ name?: string }>, staffSortKey, (item) => item?.name || "");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [(report.companies as unknown as Record<string, unknown>).groups, staffSortKey]);

  const filteredStaffList = sortedStaffList;

  const filteredTeamList = sortedTeamList;

  const filteredCompanySummaryTeam = companySummaryAllTeams;

  // Dong bo scope explorer theo view dang hien thi tren URL.
  useEffect(() => {
    if (activeView === "teams" && scope !== "team") {
      setScope("team");
    } else if (activeView === "staff" && scope !== "staff") {
      setScope("staff");
    }
  }, [activeView, scope, setScope]);

  // activeStaff phải đi cùng panel đang thật sự mở. Không lấy trực tiếp từ
  // selectedStaff preference để tránh export nhầm một nhân viên cũ sau reload,
  // khi panel local đã đóng (task 2.8b).
  const activeStaff = staffDetailPanelKey ? report.staff.byKey.get(staffDetailPanelKey) : null;

  const activeTeam = selectedTeam !== "all" ? report.teams.byKey.get(selectedTeam) : null;

  const {
    scheduleDraft,
    editingScheduleId,
    scheduleSaving,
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

  const staffExportState = resolveReportingExportState({
    canExport,
    exporting,
    reportLoading,
    reportError,
    summary,
  });

  const excludeCodes = report.rules?.licenseExcludedSummary || t('report.status.none');

  const ruleApply = (report.rules as unknown as Record<string, unknown>)?.ruleApply as string || t('report.rule.systemDefault');

  const ruleComparisonLabel = ruleComparison ? ruleDeltaLabel : "";

  const activeRuleMessage =
    ruleCollection?.activeId === (selectedRuleMeta?.id || "")
      ? t('report.rule.activeMessage')
      : `${t('report.rule.activeLabel')} ${activeRule?.name || "—"}`;

  const teamLeads = leadNamesByTeam(getTeamRoster() ?? {});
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
          <ReportCopyLinkButton getHref={getReportShareHref} />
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
          <ReportTeamsView
            teamLeads={teamLeads}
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
          <ReportStaffView
            reportLoading={reportLoading}
            reportError={reportError}
            staff={report.staff.list}
            staffByKey={report.staff.byKey}
            teams={report.teams.list}
            companyInsights={companyInsights}
            query={staffQuery}
            team={staffTeam}
            by={staffBy}
            sort={staffSort}
            selectedStaffKey={staffDetailPanelKey}
            onQueryChange={handleStaffQueryChange}
            onTeamChange={handleStaffTeamChange}
            onByChange={handleStaffByChange}
            onSortChange={handleStaffSortChange}
            onSelectStaff={handleSelectStaffForDetail}
            canExport={staffExportState.canExport}
            exportDisabledReason={staffExportState.disabledReason}
            exporting={exporting}
            onExportStaffDetail={handleExportStaffDetail}
            onExportStaffAll={handleExportStaffAll}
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

      {activeView === "companies" ? (
        <p className="py-8 text-center text-sm text-[color:var(--ds-text-muted)]">Đang xây dựng</p>
      ) : null}

      {activeView === "adjustments" ? (
        <div id="report-viewer-adjustments">
          <ReportAdjustmentsView
            adjustmentsReport={adjustmentsReport}
            query={adjustmentsQuery}
            status={adjustmentsStatus}
            team={adjustmentsTeam}
            sort={adjustmentsSort}
            onQueryChange={handleAdjustmentsQueryChange}
            onStatusChange={handleAdjustmentsStatusChange}
            onTeamChange={handleAdjustmentsTeamChange}
            onSortChange={handleAdjustmentsSortChange}
            onNavigate={onNavigate}
            reportRange={report.range}
            formatInt={formatInt}
            formatDecimal={formatDecimal}
          />
        </div>
      ) : null}

      {activeView === "schedule" && isAdmin ? (
        <div id={REPORT_VIEWER_SECTION_IDS.schedule}>
          <ScheduleView
            nextScheduleRun={nextScheduleRun}
            scheduleAggregateStatus={scheduleAggregateStatus}
            scheduleDraft={scheduleDraft}
            editingScheduleId={editingScheduleId}
            scheduleSaving={scheduleSaving}
            onSubmitSchedule={handleSaveSchedule}
            onScheduleFieldChange={handleScheduleFieldChange}
            onToggleScheduleFormat={handleToggleScheduleFormat}
            onToggleDeliveryChannel={handleToggleDeliveryChannel}
            onResetScheduleForm={handleResetScheduleForm}
            onEditSchedule={handleEditSchedule}
            onDeleteSchedule={handleDeleteSchedule}
            schedules={displayReportSchedules}
            templates={templates}
            appliedTemplate={appliedTemplate}
            appliedTemplateUpdatedAt={appliedTemplateUpdatedAt}
            templateBusy={templateBusy}
            templateSaving={templateSaving}
            onApplyTemplate={handleApplyTemplate}
            onOverwriteTemplate={handleOverwriteTemplate}
            onRenameTemplate={handleRenameTemplate}
            onDeleteTemplate={handleDeleteTemplate}
            onSaveTemplateAsNew={handleSaveTemplateAsNew}
            onRefreshTemplates={handleRefreshTemplates}
            exportAuditContent={(
              <React.Suspense fallback={null}>
                {/* @ts-expect-error ExportAuditReport is .jsx without TS types */}
                <ExportAuditReportEmbedded currentUser={currentUser} embedded />
              </React.Suspense>
            )}
          />
        </div>
      ) : null}
    </div>
    </PageLayout>
  );
}
