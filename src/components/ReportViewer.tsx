import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { fetchReportingViewModel } from "../../packages/api-client/src/reportingClient.js";
import useReportViewerTemplates from "@/components/reporting/useReportViewerTemplates.js";
import { SectionSurface } from "@/components/designSystem/shellPrimitives.tsx";
import { PageLayout } from "@/components/layout/PageLayout";
import { FilterBar } from "@/components/designSystem/primitives";
import { ReportViewerExportMenu } from "@/components/reporting/ReportViewerExportMenu";
import { ReportViewTabs } from "@/components/reporting/ReportViewTabs.jsx";
import { resolveReportView, readReportViewParam, writeReportViewParam, writeQueryParam } from "@/components/reporting/reportViews.js";
import { writeReportUrlState } from "@/components/reporting/reportUrlState.js";
import { ReportCopyLinkButton } from "@/components/reporting/ReportCopyLinkButton.jsx";
import { ReportFreshLine } from "@/components/reporting/ReportFreshLine.jsx";
import { useEcusSyncedAt } from "@/components/reporting/useEcusSyncedAt.js";
import { ScoringInfo } from "@/components/reporting/ScoringInfo.jsx";
import { declarationsHref } from "@/components/reporting/shared/reportLinks.js";
import { ReportOverviewView } from "@/components/reporting/ReportOverviewView.jsx";
import { ReportTeamsView } from "@/components/reporting/ReportTeamsView.jsx";
import { leadNamesByTeam } from "@/components/team-roster/model/rosterView.js";
import { getTeamRoster } from "@/lib/storeRuntime.js";
import { ReportStaffView } from "@/components/reporting/ReportStaffView.jsx";
import { ReportCompaniesView } from "@/components/reporting/ReportCompaniesView.jsx";
import { ReportHqView } from "@/components/reporting/hq/ReportHqView.jsx";
import { parsePageParam, parsePageSizeParam, serializePage, serializePageSize } from "@/components/reporting/pagination.js";
import { COMPANY_TABLE_SORT_KEYS, parseCompanyNewParam, serializeCompanyNew } from "@/components/reporting/companiesViewModel.js";
import { ReportAdjustmentsView } from "@/components/reporting/ReportAdjustmentsView.jsx";
import { resolveReportingExportState } from "@/components/reporting/reportingExportState.js";
import {
  DEFAULT_STAFF_SORT,
  STAFF_TABLE_SORT_KEYS,
  parseStaffQueryParam,
  parseStaffShowParam,
  parseStaffSortParam,
  parseStaffTeamParam,
  serializeStaffQuery,
  serializeStaffShow,
  serializeStaffSort,
  serializeStaffTeam,
} from "@/components/reporting/staffViewModel.js";
import { buildRankMoves } from "@/components/reporting/overview/rankModel.js";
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
import { useTodoCounts } from "@/components/reporting/useTodoCounts.js";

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

function writeStaffViewParams(
  search: string,
  state: { q: string; team: string; show: string; sort: StaffSortState },
) {
  let next = writeQueryParam(search, "q", serializeStaffQuery(state.q));
  next = writeQueryParam(next, "team", serializeStaffTeam(state.team));
  // design muc 9: by khong bao gio duoc ghi lai; xoa sach param cu neu con.
  next = writeQueryParam(next, "by", null);
  next = writeQueryParam(next, "show", serializeStaffShow(state.show));
  next = writeQueryParam(next, "sort", serializeStaffSort(state.sort));
  return next;
}

// Link cũ view=staff&by=company được hiểu là view companies một lần (design mục 5, task D2).
function resolveCanonicalReportView(search: string, isGuest: boolean) {
  const params = new URLSearchParams(search);
  if (params.get("view") === "staff" && params.get("by") === "company") return "companies";
  return resolveReportView(readReportViewParam(search), { isGuest });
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
    selectedTeam,
    setSelectedTeam,
    staffSortKey,
    topStaffMetric,
    setTopStaffMetric,
    topStaffVisibleCount,
    setTopStaffVisibleCount,
    teamPanelView,
    setTeamPanelView,
    trendMonths,
    setTrendMonths,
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
  // Link cũ view=staff&by=company được rewrite một lần thành view=companies
  // (chế độ doanh nghiệp không còn trong view nhân viên từ task D2, design mục 5).
  const [activeView, setActiveView] = useState(() =>
    resolveCanonicalReportView(window.location.search, !isAdmin),
  );

  // Task 2.7 — view Theo tổ đội: sort + chế độ hiển thị giữ trên URL
  // (sort=<column>:<asc|desc>, display=chart; mặc định kpi:desc/bảng thì URL sạch).
  const [teamsSort, setTeamsSort] = useState(() =>
    parseTeamsSortParam(new URLSearchParams(window.location.search).get("sort")),
  );
  const [teamsDisplay, setTeamsDisplay] = useState(() =>
    parseTeamsDisplayParam(new URLSearchParams(window.location.search).get("display")),
  );

  // Task 2.8a — view Theo nhân viên: q/team/show/sort đều giữ trên URL.
  const [staffQuery, setStaffQuery] = useState(() =>
    parseStaffQueryParam(new URLSearchParams(window.location.search).get("q")),
  );
  const [staffTeam, setStaffTeam] = useState(() =>
    parseStaffTeamParam(new URLSearchParams(window.location.search).get("team")),
  );
  const [staffShow, setStaffShow] = useState(() =>
    parseStaffShowParam(new URLSearchParams(window.location.search).get("show")),
  );
  const [staffSort, setStaffSort] = useState<StaffSortState>(() =>
    parseStaffSortParam(new URLSearchParams(window.location.search).get("sort")) as StaffSortState,
  );

  // Task D3 — view Theo doanh nghiệp: dùng chung param q/sort với view nhân viên
  // (đúng hành vi cũ của chế độ công ty), thêm new/size/page trên URL (design mục 5, 10).
  const [companiesNewOnly, setCompaniesNewOnly] = useState(() =>
    parseCompanyNewParam(new URLSearchParams(window.location.search).get("new")),
  );
  const [companiesSize, setCompaniesSize] = useState(() =>
    parsePageSizeParam(new URLSearchParams(window.location.search).get("size")),
  );
  const [companiesPage, setCompaniesPage] = useState(() =>
    parsePageParam(new URLSearchParams(window.location.search).get("page")),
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
  // errBy: chế độ xem bảng "Lỗi trên 100 tờ khai" (spec report-adjustments-stats), mặc định theo nhân viên.
  const [adjustmentsErrBy, setAdjustmentsErrBy] = useState<"staff" | "team">(() =>
    parseAdjustmentsParams(window.location.search).errBy === "team" ? "team" : "staff",
  );
  // Dialog chi tiết nhân viên lấy key từ URL param `staff` (design mục 9):
  // deep-link mở thẳng dialog, đóng dialog gỡ param, Người trước/sau dùng replaceState.
  const [staffDetailPanelKey, setStaffDetailPanelKey] = useState<string | null>(() => {
    const raw = new URLSearchParams(window.location.search).get("staff");
    const key = typeof raw === "string" ? raw.trim() : "";
    return key && key !== "all" ? key : null;
  });

  const handleSelectStaffForDetail = (
    nextKey: string | null | undefined,
    { replace = false }: { replace?: boolean } = {},
  ) => {
    const trimmedKey = typeof nextKey === "string" ? nextKey.trim() : "";
    const key = trimmedKey && trimmedKey !== "all" ? trimmedKey : null;
    setStaffDetailPanelKey(key);
    const search = writeQueryParam(window.location.search, "staff", key);
    window.history[replace ? "replaceState" : "pushState"]({}, "", window.location.pathname + search);
  };

  const handleNavigateStaffForDetail = (nextKey: string | null | undefined) => {
    handleSelectStaffForDetail(nextKey, { replace: true });
  };

  const pushStaffViewParams = (
    nextState: { q: string; team: string; show: string; sort: StaffSortState },
    { replace = false }: { replace?: boolean } = {},
  ) => {
    const search = writeStaffViewParams(window.location.search, nextState);
    window.history[replace ? "replaceState" : "pushState"]({}, "", window.location.pathname + search);
  };

  // design mục 10: q/sort/new/size/page của view doanh nghiệp đều nằm trên URL;
  // đổi search/filter/sort/size thì về trang 1.
  const writeCompaniesViewParams = (
    search: string,
    state: { q: string; sort: StaffSortState; newOnly: boolean; size: number; page: number },
  ) => {
    let next = writeQueryParam(search, "q", serializeStaffQuery(state.q));
    next = writeQueryParam(next, "sort", serializeStaffSort(state.sort));
    next = writeQueryParam(next, "new", serializeCompanyNew(state.newOnly));
    next = writeQueryParam(next, "size", serializePageSize(state.size));
    next = writeQueryParam(next, "page", serializePage(state.page));
    return next;
  };

  const pushCompaniesViewParams = (
    nextState: { q: string; sort: StaffSortState; newOnly: boolean; size: number; page: number },
    { replace = false }: { replace?: boolean } = {},
  ) => {
    const search = writeCompaniesViewParams(window.location.search, nextState);
    window.history[replace ? "replaceState" : "pushState"]({}, "", window.location.pathname + search);
  };

  const handleCompaniesQueryChange = (nextQuery) => {
    const query = typeof nextQuery === "string" ? nextQuery : "";
    setStaffQuery(query);
    setCompaniesPage(1);
    pushCompaniesViewParams({ q: query, sort: staffSort, newOnly: companiesNewOnly, size: companiesSize, page: 1 }, { replace: true });
  };

  const handleCompaniesNewOnlyChange = (nextNewOnly) => {
    const value = nextNewOnly === true;
    setCompaniesNewOnly(value);
    setCompaniesPage(1);
    pushCompaniesViewParams({ q: staffQuery, sort: staffSort, newOnly: value, size: companiesSize, page: 1 });
  };

  const handleCompaniesSortChange = (nextSort) => {
    if (!nextSort) return;
    setStaffSort(nextSort);
    setCompaniesPage(1);
    pushCompaniesViewParams({ q: staffQuery, sort: nextSort, newOnly: companiesNewOnly, size: companiesSize, page: 1 });
  };

  const handleCompaniesSizeChange = (nextSize) => {
    const size = parsePageSizeParam(String(nextSize));
    setCompaniesSize(size);
    setCompaniesPage(1);
    pushCompaniesViewParams({ q: staffQuery, sort: staffSort, newOnly: companiesNewOnly, size, page: 1 });
  };

  const handleCompaniesPageChange = (nextPage) => {
    const page = parsePageParam(String(nextPage));
    setCompaniesPage(page);
    pushCompaniesViewParams({ q: staffQuery, sort: staffSort, newOnly: companiesNewOnly, size: companiesSize, page });
  };

  const handleStaffQueryChange = (nextQuery) => {
    const query = typeof nextQuery === "string" ? nextQuery : "";
    setStaffQuery(query);
    pushStaffViewParams({ q: query, team: staffTeam, show: staffShow, sort: staffSort }, { replace: true });
  };

  const handleStaffTeamChange = (nextTeam) => {
    const team = typeof nextTeam === "string" ? nextTeam : "all";
    setStaffTeam(team);
    pushStaffViewParams({ q: staffQuery, team, show: staffShow, sort: staffSort });
  };

  const handleStaffShowChange = (nextShow) => {
    const show = parseStaffShowParam(typeof nextShow === "string" ? nextShow : "");
    setStaffShow(show);
    pushStaffViewParams({ q: staffQuery, team: staffTeam, show, sort: staffSort });
  };

  const handleStaffSortChange = (nextSort: StaffSortState | null | undefined) => {
    if (!nextSort) return;
    setStaffSort(nextSort);
    pushStaffViewParams({ q: staffQuery, team: staffTeam, show: staffShow, sort: nextSort });
  };

  const pushAdjustmentsViewParams = (
    nextState: { query: string; status: string; team: string; sort: AdjustmentsSortState },
    { replace = false }: { replace?: boolean } = {},
  ) => {
    const search = writeAdjustmentsParams(window.location.search, { ...nextState, errBy: adjustmentsErrBy });
    window.history[replace ? "replaceState" : "pushState"]({}, "", window.location.pathname + search);
  };

  const handleAdjustmentsErrByChange = (nextErrBy: string) => {
    const errBy = nextErrBy === "team" ? "team" : "staff";
    setAdjustmentsErrBy(errBy);
    const search = writeAdjustmentsParams(window.location.search, {
      query: adjustmentsQuery,
      status: adjustmentsStatus,
      team: adjustmentsTeam,
      sort: adjustmentsSort,
      errBy,
    });
    window.history.pushState({}, "", window.location.pathname + search);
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
      setActiveView(resolveCanonicalReportView(window.location.search, !isAdmin));
      setTeamsSort(parseTeamsSortParam(params.get("sort")));
      setTeamsDisplay(parseTeamsDisplayParam(params.get("display")));
      setStaffQuery(parseStaffQueryParam(params.get("q")));
      setStaffTeam(parseStaffTeamParam(params.get("team")));
      setStaffShow(parseStaffShowParam(params.get("show")));
      setStaffSort(parseStaffSortParam(params.get("sort")) as StaffSortState);
      setCompaniesNewOnly(parseCompanyNewParam(params.get("new")));
      setCompaniesSize(parsePageSizeParam(params.get("size")));
      setCompaniesPage(parsePageParam(params.get("page")));
      const staffParam = (params.get("staff") || "").trim();
      setStaffDetailPanelKey(staffParam && staffParam !== "all" ? staffParam : null);
      if (params.get("view") === "teams") setSelectedTeam(params.get("team") || "all");
      const adjustmentsParams = parseAdjustmentsParams(window.location.search);
      setAdjustmentsQuery(adjustmentsParams.query);
      setAdjustmentsStatus(adjustmentsParams.status);
      setAdjustmentsTeam(adjustmentsParams.team);
      setAdjustmentsSort(adjustmentsParams.sort as AdjustmentsSortState);
      setAdjustmentsErrBy(adjustmentsParams.errBy === "team" ? "team" : "staff");
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [isAdmin, setSelectedTeam]);

  // Rewrite link cũ view=staff&by=company một lần khi mount (design mục 5):
  // canonical hoá thành view=companies, bỏ by, giữ nguyên q và các param khác.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("view") === "staff" && params.get("by") === "company") {
      const next = writeReportUrlState(window.location.search, {});
      window.history.replaceState({}, "", window.location.pathname + next);
    }
  }, []);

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

  const handleReportViewChange = (nextView, targetParams = null) => {
    const resolved = resolveReportView(nextView, { isGuest: !isAdmin });
    let nextSearch = writeReportViewParam(
      window.location.search,
      resolved === "overview" ? undefined : resolved,
    );
    // Param sort là chung cho teams/staff nhưng keys hợp lệ khác nhau. Khi đổi view,
    // ghi lại sort của đúng view đích để URL không lệch với trạng thái đang render.
    if (resolved === "staff") {
      const canonicalStaffSort =
        staffSort && (STAFF_TABLE_SORT_KEYS as readonly string[]).includes(staffSort.key)
          ? staffSort
          : { ...DEFAULT_REPORT_STAFF_SORT };
      if (canonicalStaffSort !== staffSort) setStaffSort(canonicalStaffSort);
      nextSearch = writeStaffViewParams(nextSearch, {
        q: staffQuery,
        team: staffTeam,
        show: staffShow,
        sort: canonicalStaffSort,
      });
    } else if (resolved === "teams") {
      nextSearch = writeQueryParam(nextSearch, "sort", serializeTeamsSort(teamsSort));
      nextSearch = writeQueryParam(nextSearch, "display", serializeTeamsDisplay(teamsDisplay));
    } else if (resolved === "companies") {
      const canonicalCompanySort =
        staffSort && (COMPANY_TABLE_SORT_KEYS as readonly string[]).includes(staffSort.key)
          ? staffSort
          : { ...DEFAULT_REPORT_STAFF_SORT };
      if (canonicalCompanySort !== staffSort) setStaffSort(canonicalCompanySort);
      if (targetParams && targetParams.new === "1") setCompaniesNewOnly(true);
      setCompaniesPage(1);
      nextSearch = writeCompaniesViewParams(nextSearch, {
        q: staffQuery,
        sort: canonicalCompanySort,
        newOnly: targetParams && targetParams.new === "1" ? true : companiesNewOnly,
        size: companiesSize,
        page: 1,
      });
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
  const openStaffViewWithParams = ({ query, staffKey }) => {
    const nextSort = { ...DEFAULT_REPORT_STAFF_SORT };
    const trimmedStaffKey = typeof staffKey === "string" ? staffKey.trim() : "";
    const nextStaffKey = trimmedStaffKey && trimmedStaffKey !== "all" ? trimmedStaffKey : null;
    setStaffQuery(query);
    setStaffTeam("all");
    setStaffSort(nextSort);
    setStaffDetailPanelKey(nextStaffKey);
    let search = writeReportViewParam(window.location.search, "staff");
    search = writeStaffViewParams(search, { q: query, team: "all", show: staffShow, sort: nextSort });
    search = writeQueryParam(search, "staff", nextStaffKey);
    window.history.pushState({}, "", window.location.pathname + search);
    setActiveView("staff");
  };

  // Task 2.4: click một dòng trong bảng xếp hạng ở view Tổng quan thì mở
  // view chi tiết tương ứng với nhân viên/tổ đội đó đang được chọn.
  const handleSelectStaffFromOverview = (staff) => {
    if (!staff?.key) return;
    openStaffViewWithParams({ query: staff?.name || staff.key, staffKey: staff.key });
  };
  // Spec report-adjustments-stats R3.5: bấm tên nhân viên trong bảng lỗi/đổi hạng
  // của tab Điểm cộng trừ mở dialog người đó trong view "Theo nhân viên" (click-through),
  // giống hành vi bấm từ bảng xếp hạng ở Tổng quan. Panel chỉ truyền key nên tra tên từ list.
  const handleSelectStaffFromAdjustments = (staffKey) => {
    const key = typeof staffKey === "string" ? staffKey.trim() : "";
    if (!key) return;
    const rows = Array.isArray(report.staff.list) ? report.staff.list : [];
    const staff = rows.find((row) => row?.key === key);
    openStaffViewWithParams({ query: staff?.name || key, staffKey: key });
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
    openStaffViewWithParams({ query: member?.name || member.key, staffKey: member.key });
  };

  // Task 2.5/2.8a: click doanh nghiệp ở overview -> staff view, chế độ công ty,
  // q=MST. Người dùng xoá ô search là khôi phục đủ các công ty.
  // design mục 6.2/10 (task D3): click doanh nghiệp ở overview mở view Theo doanh
  // nghiệp với q=MST. Người dùng xoá ô search là khôi phục đủ các công ty.
  const handleSelectCompanyFromOverview = (company) => {
    if (!company?.mst) return;
    const nextSort = { ...DEFAULT_REPORT_STAFF_SORT };
    setStaffQuery(company.mst);
    setStaffSort(nextSort);
    setCompaniesPage(1);
    let search = writeReportViewParam(window.location.search, "companies");
    search = writeCompaniesViewParams(search, { q: company.mst, sort: nextSort, newOnly: companiesNewOnly, size: companiesSize, page: 1 });
    window.history.pushState({}, "", window.location.pathname + search);
    setActiveView("companies");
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
  });

  // Menu "Xuất báo cáo" (design 18.1): chỉ tải read model rows:1 khi người dùng bấm xuất —
  // cùng query (from, to, ruleId) với trang đang xem, khác rows để có đủ dòng tờ khai.
  const fetchExportReport = useCallback(
    () => fetchReportingViewModel({ from, to, ruleId: selectedRuleId, rows: true }, rules),
    [from, to, selectedRuleId, rules],
  );

  // "So với kỳ trước" của bảng tổ và strip chi tiết lấy từ report.previous.teams
  // (đã nhúng trong read model chính — không còn request kỳ trước riêng, design mục 8).
  const previousTeams = useMemo(() => {
    const prev = (report as unknown as Record<string, unknown>)?.previous as
      | { teams?: Array<{ key?: string; kpi?: number }> }
      | null
      | undefined;
    return Array.isArray(prev?.teams) ? prev.teams : [];
  }, [report]);

  // design muc 9: len/xuong hang cua tung nhan vien so voi ky truoc.
  const previousStaff = useMemo(() => {
    const prev = (report as unknown as Record<string, unknown>)?.previous as
      | { staff?: Array<{ key?: string; rank?: number }> }
      | null
      | undefined;
    return Array.isArray(prev?.staff) ? prev.staff : [];
  }, [report]);

  const staffRankMoves = useMemo(
    () => buildRankMoves(report.staff.list, previousStaff),
    [report.staff.list, previousStaff],
  );

  // Task 2.5 (server-side): company insights do server tính trong read model —
  // khách read-only cũng nhận được mà không cần tải rows tờ khai thô về trình duyệt.
  // `report.companyInsights` luôn có trong view model (empty shape khi chưa tải).
  const companyInsights = (report as unknown as Record<string, unknown>).companyInsights ?? null;

  // "Việc cần xử lý" (spec report-page-upgrade design 6.5): khách (chưa đăng nhập hoặc tài khoản guest)
  // chỉ xem, không có liên kết hành động. Bốn số lấy từ dải số của trang Tờ khai cho đúng kỳ đang xem,
  // nên bấm sang trang đó thấy đúng con số này; lỗi thì dùng số dự phòng của báo cáo.
  const canAct = !!currentUser?.username && currentUser.username !== "guest";
  const todoCounts = useTodoCounts({ from, to });
  const ecusSyncedAt = useEcusSyncedAt({ enabled: canAct });

  const todoRows = useMemo(() => {
    const assignment = (report as unknown as Record<string, unknown>).assignmentCounts as
      | { missingStaff?: number; missingTeam?: number }
      | undefined;
    const adjustmentsInfo = (report as unknown as Record<string, unknown>).adjustments as
      | { pendingCount?: number }
      | undefined;
    const unknownTypeCodes = (report as unknown as Record<string, unknown>).unknownTypeCodes as
      | Array<{ code?: string; count?: number }>
      | undefined;
    // spec unknown-type-codes R4.1: dòng cảnh báo chỉ dành cho tài khoản có quyền sửa quy tắc.
    const canEditRules = canAct && Boolean(currentUser?.permissions?.rulesEdit);
    return buildTodoRows({
      counts: todoCounts ?? { noStaff: assignment?.missingStaff || 0, noTeam: assignment?.missingTeam || 0 },
      pendingAdjustments: adjustmentsInfo?.pendingCount || 0,
      unknownTypeCodes: canEditRules ? unknownTypeCodes ?? [] : [],
      from,
      to,
      can: { assign: canAct, reviewAlerts: canAct, reviewAdjustments: canAct, editRules: canEditRules },
    });
  }, [report, todoCounts, canAct, currentUser, from, to]);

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
    // Danh sách rỗng = báo cáo chưa tải xong (mở link có team=): chưa kết luận tổ không tồn tại.
    if (activeView === "teams" && selectedTeam !== "all" && report.teams.list.length > 0) {
      const exists = report.teams.list.some((item) => item.key === selectedTeam);

      if (!exists) {
        setSelectedTeam("all");
      }
    }
  }, [activeView, selectedTeam, report.teams.list, setSelectedTeam]);

  // Tổ đang mở nằm trên địa chỉ để Sao chép liên kết giữ được nó (cng-d1z1).
  useEffect(() => {
    if (activeView !== "teams") return;
    const next = writeReportUrlState(window.location.search, {
      teamKey: selectedTeam !== "all" ? selectedTeam : "",
    });
    if (next !== window.location.search) {
      window.history.replaceState({}, "", window.location.pathname + next);
    }
  }, [activeView, selectedTeam]);

  const summary = report.summary;

  const adjustmentsReport = report.adjustments;

  const companySummaryAllTeams = useMemo(() => {
    return sortStatsCollection((report.companies as unknown as Record<string, unknown>).groups as Array<{ name?: string }>, staffSortKey, (item) => item?.name || "");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [(report.companies as unknown as Record<string, unknown>).groups, staffSortKey]);

  const filteredCompanySummaryTeam = companySummaryAllTeams;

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
    handleExportCompanySummary,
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

  const excludedLicenseCodes = String(report.rules?.licenseExcludedSummary || '')
    .split(',')
    .map((code) => code.trim())
    .filter((code) => code && code !== '—');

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
          <ScoringInfo
            ruleName={String(selectedRuleMeta?.name || report.rules?.name || '')}
            ruleVersion={selectedRuleMeta?.version != null ? `v${selectedRuleMeta.version}` : ''}
            ruleMode={(report as unknown as { ruleMode?: string }).ruleMode === 'timeline' ? 'timeline' : 'single'}
            rulePeriodsInRange={Number((report as unknown as { rulePeriodsInRange?: number }).rulePeriodsInRange || 0)}
            excludedCodes={excludedLicenseCodes}
            explanation={t('report.notes.kpiCalculation')}
          />
          <ReportCopyLinkButton getHref={getReportShareHref} />
          <ReportViewerExportMenu
            canExport={canExport}
            busy={exporting}
            report={report}
            reportLoading={reportLoading}
            reportError={reportError}
            view={activeView}
            columnVisibility={columnVisibility}
            fetchExportReport={fetchExportReport}
          />
        </div>
      </div>

      <ReportFreshLine
        from={from}
        to={to}
        loggedIn={canAct}
        syncedAt={ecusSyncedAt}
        lateCount={todoCounts?.late || 0}
        lateHref={declarationsHref({ from, to, flags: 'late' })}
      />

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
            trendMonths={trendMonths}
            onTrendMonthsChange={setTrendMonths}
            onSelectStaff={handleSelectStaffFromOverview}
            onSelectTeam={handleSelectTeamFromOverview}
            companyInsights={companyInsights}
            companyCount={companyCount}
            onCompanyCountChange={setCompanyCount}
            onSelectCompany={handleSelectCompanyFromOverview}
            onSwitchView={handleReportViewChange}
            todoRows={todoRows}
          />
        </>
      ) : null}

      {activeView === "teams" ? (
        <SectionSurface id={REPORT_VIEWER_SECTION_IDS.explorer} aria-label={t('report.section.explorerAria')}>
          <ReportTeamsView
            teamLeads={teamLeads}
            reportLoading={reportLoading}
            reportError={reportError}
            teams={report.teams.list}
            previousTeams={previousTeams}
            companyGroups={filteredCompanySummaryTeam}
            from={from}
            to={to}
            ruleId={selectedRuleId}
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
            query={staffQuery}
            team={staffTeam}
            show={staffShow}
            sort={staffSort}
            selectedStaffKey={staffDetailPanelKey}
            onQueryChange={handleStaffQueryChange}
            onTeamChange={handleStaffTeamChange}
            onShowChange={handleStaffShowChange}
            onSortChange={handleStaffSortChange}
            onSelectStaff={handleSelectStaffForDetail}
            onNavigateStaff={handleNavigateStaffForDetail}
            rankMoves={staffRankMoves}
            from={from}
            to={to}
            ruleId={selectedRuleId}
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
        <ReportCompaniesView
          reportLoading={reportLoading}
          reportError={reportError}
          staff={report.staff.list}
          companyInsights={companyInsights}
          totalDecls={report.summary?.decls || 0}
          query={staffQuery}
          newOnly={companiesNewOnly}
          sort={staffSort}
          page={companiesPage}
          size={companiesSize}
          onQueryChange={handleCompaniesQueryChange}
          onNewOnlyChange={handleCompaniesNewOnlyChange}
          onSortChange={handleCompaniesSortChange}
          onPageChange={handleCompaniesPageChange}
          onSizeChange={handleCompaniesSizeChange}
          from={from}
          to={to}
          canExport={canExport !== false}
          exporting={exporting}
          onExport={handleExportCompanySummary}
          canAct={canAct}
        />
      ) : null}

      {activeView === "hq" ? (
        <ReportHqView
          reportLoading={reportLoading}
          reportError={reportError}
          offices={report.offices}
          from={from}
          to={to}
          onSelectStaff={handleSelectStaffFromOverview}
          onRetry={handleReloadData}
        />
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
            staffList={report.staff.list}
            teamList={report.teams.list}
            summaryKpi={report.summary?.kpi || 0}
            previousAdjustments={(report as unknown as Record<string, unknown>)?.previous
              ? ((report as unknown as { previous?: { adjustments?: unknown } }).previous?.adjustments ?? null)
              : null}
            errBy={adjustmentsErrBy}
            onErrByChange={handleAdjustmentsErrByChange}
            onSelectStaff={handleSelectStaffFromAdjustments}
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
