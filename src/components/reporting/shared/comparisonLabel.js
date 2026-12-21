// Nhãn kỳ so sánh của trang Báo cáo (spec company-view-redo T1). Kỳ do máy chủ tính
// (summary.comparison = { from, to, sameDays }); giao diện chỉ ghi chữ, không tự tính lại.

const YMD = /^\d{4}-\d{2}-\d{2}$/;

/** "01/11–21/11"; ghi kèm năm khi kỳ so sánh khác năm với ngày cuối kỳ đang xem. "" khi thiếu. */
export function comparisonRangeText(comparison, to) {
  if (!comparison || !YMD.test(comparison.from || "") || !YMD.test(comparison.to || "")) return "";
  const withYear = String(comparison.to).slice(0, 4) !== String(to || "").slice(0, 4);
  const fmt = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}${withYear ? `/${iso.slice(0, 4)}` : ""}`;
  return `${fmt(comparison.from)}–${fmt(comparison.to)}`;
}

export function comparisonLabel(comparison, to) {
  const range = comparisonRangeText(comparison, to);
  if (!range) return "So với kỳ trước";
  return `${comparison.sameDays ? "So với cùng kỳ" : "So với kỳ trước"} (${range})`;
}
