// reportViews.js — dinh nghia 5 view cua trang "Bao cao KPI" (spec ui-refresh-2026, design muc 4).
// URL: ?tab=reports&view=<id> + cac filter params khac.
export const REPORT_VIEWS = ["overview", "teams", "staff", "companies", "hq", "adjustments", "schedule"];

export const REPORT_VIEW_LABELS = {
  overview: "Tổng quan",
  teams: "Theo tổ đội",
  staff: "Theo nhân viên",
  companies: "Theo doanh nghiệp",
  hq: "Theo hải quan",
  adjustments: "Điểm cộng trừ",
  schedule: "Lịch gửi báo cáo",
};

const REPORT_VIEW_SET = new Set(REPORT_VIEWS);

// View mac dinh khi param thieu, khong hop le, hoac la schedule ma nguoi xem la khach.
export function resolveReportView(param, { isGuest = false } = {}) {
  if (typeof param !== "string" || !REPORT_VIEW_SET.has(param)) {
    return "overview";
  }
  if (param === "schedule" && isGuest) {
    return "overview";
  }
  return param;
}

// Doc gia tri tham so `view` tu query string (co the bat dau bang "?" hoac khong).
export function readReportViewParam(search) {
  const params = new URLSearchParams(typeof search === "string" ? search.replace(/^\?/, "") : "");
  const value = params.get("view");
  return value === null ? undefined : value;
}

// Ghi `view` vao query string, giu nguyen moi param khac. `undefined` xoa param view.
export function writeReportViewParam(search, view) {
  const params = new URLSearchParams(typeof search === "string" ? search.replace(/^\?/, "") : "");
  if (view === undefined) {
    params.delete("view");
  } else {
    params.set("view", view);
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
}

// Ghi một param bất kỳ vào query string, giữ nguyên mọi param khác.
// value null/undefined xoá param. Dùng chung cho sort/display của task 2.7+.
export function writeQueryParam(search, name, value) {
  const params = new URLSearchParams(typeof search === "string" ? search.replace(/^\?/, "") : "");
  if (value === null || value === undefined) {
    params.delete(name);
  } else {
    params.set(name, value);
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
}
