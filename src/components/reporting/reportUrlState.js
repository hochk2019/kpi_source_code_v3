// reportUrlState.js — trạng thái trang Báo cáo KPI nằm trên địa chỉ (spec report-page-upgrade design mục 5).
// Thuần: đọc/ghi query string, giữ nguyên mọi tham số khác. Mặc định không được ghi ra.
import { QUICK_RANGE_OPTIONS } from "@/lib/reports.js";
import { REPORT_VIEWS } from "@/components/reporting/reportViews.js";

const QUICK_RANGE_KEYS = new Set(QUICK_RANGE_OPTIONS.map((option) => option.value));
const VIEW_SET = new Set(REPORT_VIEWS);
const DEFAULT_VIEW = "overview";

function toParams(search) {
  return new URLSearchParams(typeof search === "string" ? search.replace(/^\?/, "") : "");
}

function toSearch(params) {
  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
}

function isRealDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.getUTCMonth() === Number(match[2]) - 1 && date.getUTCDate() === Number(match[3]);
}

// Link cũ view=staff&by=company được hiểu là view companies.
function resolveView(params) {
  const view = params.get("view");
  if (view === "staff" && params.get("by") === "company") return "companies";
  return VIEW_SET.has(view) ? view : DEFAULT_VIEW;
}

export function readReportUrlState(search) {
  const params = toParams(search);
  const view = resolveView(params);
  const rangeParam = params.get("range") || "";
  let range = "";
  let from = "";
  let to = "";
  if (rangeParam === "custom") {
    const rawFrom = params.get("from") || "";
    const rawTo = params.get("to") || "";
    if (isRealDate(rawFrom) && isRealDate(rawTo) && rawTo >= rawFrom) {
      range = "custom";
      from = rawFrom;
      to = rawTo;
    }
  } else if (QUICK_RANGE_KEYS.has(rangeParam)) {
    range = rangeParam;
  }
  return {
    view,
    range,
    from,
    to,
    staff: params.get("staff") || "",
    teamKey: view === "teams" ? params.get("team") || "" : "",
  };
}

// patch: { view, range, from, to, staff, teamKey } — khóa vắng mặt thì không đụng tới.
export function writeReportUrlState(search, patch = {}) {
  const params = toParams(search);
  const currentView = resolveView(params);
  // Chuẩn hóa link cũ by=company một lần: ghi view=companies và bỏ by.
  if (params.get("view") === "staff" && params.get("by") === "company") {
    params.set("view", "companies");
    params.delete("by");
  }

  const nextView = patch.view === undefined ? currentView : patch.view;
  if (patch.view !== undefined) {
    if (nextView === DEFAULT_VIEW) params.delete("view");
    else params.set("view", nextView);
    if (nextView !== currentView) {
      params.delete("staff");
      if (currentView === "teams") params.delete("team");
      if (nextView === "companies") params.delete("by");
    }
  }

  if (patch.range !== undefined) {
    if (patch.range) params.set("range", patch.range);
    else params.delete("range");
    if (patch.range === "custom") {
      if (patch.from) params.set("from", patch.from);
      if (patch.to) params.set("to", patch.to);
    } else {
      params.delete("from");
      params.delete("to");
    }
  }

  if (patch.staff !== undefined) {
    if (patch.staff) params.set("staff", patch.staff);
    else params.delete("staff");
  }
  if (patch.teamKey !== undefined) {
    if (patch.teamKey) params.set("team", patch.teamKey);
    else if (nextView === "teams") params.delete("team");
  }

  return toSearch(params);
}
