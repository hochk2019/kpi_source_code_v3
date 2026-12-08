// reportLinks.js — địa chỉ liên kết từ trang Báo cáo KPI sang các trang khác
// (spec report-page-upgrade design mục 7). Thuần, trả về chuỗi query bắt đầu bằng "?".
// Id tab đã kiểm với KPICalculator.tsx: import, mst-hq, adjustments, rules.

function toQuery(pairs) {
  const params = new URLSearchParams();
  for (const [key, value] of pairs) {
    if (value) params.set(key, value);
  }
  return `?${params.toString()}`;
}

/** Trang Tờ khai đã lọc sẵn: kỳ, nhân viên (tên như lưu trên tờ khai), tổ, từ khóa, cờ lọc. */
export function declarationsHref({ from, to, staff, team, q, flags } = {}) {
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
  ]);
}

export function mstHref({ q } = {}) {
  return toQuery([
    ["tab", "mst-hq"],
    ["q", q],
  ]);
}

export function adjustmentsHref() {
  return "?tab=adjustments";
}

export function rulesHref() {
  return "?tab=rules";
}
