// reportLinks.js — địa chỉ liên kết từ trang Báo cáo KPI sang các trang khác
// (spec report-page-upgrade design mục 7). Thuần, trả về chuỗi query bắt đầu bằng "?".
// Id tab đã kiểm với KPICalculator.tsx: import, mst-hq, adjustments, rules.

import { normalizeName } from "@/lib/storeCoreHelpers.js";

function toQuery(pairs) {
  const params = new URLSearchParams();
  for (const [key, value] of pairs) {
    if (value) params.set(key, value);
  }
  return `?${params.toString()}`;
}

/** Trang Tờ khai đã lọc sẵn: kỳ, nhân viên (tên như lưu trên tờ khai), tổ, từ khóa, cờ lọc,
 * cơ quan hải quan (spec hq-office-stats D6/D7 — mã chi cục hoặc sentinel "__none__"). */
export function declarationsHref({ from, to, staff, team, q, flags, hq } = {}) {
  const hasRange = Boolean(from) && Boolean(to);
  return toQuery([
    ["tab", "import"],
    ["importTab", "list"],
    ["range", hasRange ? "custom" : ""],
    ["from", hasRange ? from : ""],
    ["to", hasRange ? to : ""],
    ["staff", staff],
    ["team", team],
    ["q", q],
    ["flags", flags],
    ["hq", hq],
  ]);
}

export function mstHref({ q } = {}) {
  return toQuery([
    ["tab", "mst-hq"],
    ["q", q],
  ]);
}

function monthOf(value) {
  const match = typeof value === "string" ? /^(\d{4}-\d{2})-\d{2}$/.exec(value.trim()) : null;
  return match ? match[1] : "";
}

/**
 * Trang Phiếu điểm: kỳ nằm gọn một tháng thì mang month=YYYY-MM (trang phiếu mặc định mở
 * tháng hiện tại — cng-182o); kỳ trải hai tháng thì không đoán tháng. status lọc trạng thái phiếu.
 */
export function adjustmentsHref({ from, to, status } = {}) {
  const fromMonth = monthOf(from);
  const sameMonth = fromMonth && fromMonth === monthOf(to);
  return toQuery([
    ["tab", "adjustments"],
    ["month", sameMonth ? fromMonth : ""],
    ["status", status],
  ]);
}


export function rulesHref() {
  return "?tab=rules";
}

// admin-area-upgrade E3 (design 11.2): link toi view "Theo nhan vien" cua trang Bao cao.
// Param staff la KEY nhan vien (normalizeName: khong dau, viet thuong) — ReportViewer doc
// key nay de mo dialog chi tiet dung nguoi; ten co dau khong match key va param bi go.
export function staffReportHref({ staff } = {}) {
  return toQuery([
    ["tab", "reports"],
    ["view", "staff"],
    ["staff", staff ? normalizeName(staff) : ""],
  ]);
}
