// Phiếu cũ vẫn theo quy tắc tháng. Phiếu có ngày phải thuộc ngày thực hiện,
// kể cả khi được tạo hoặc duyệt muộn sang một kỳ khác.
export function serviceDateInRange(slip, from = "", to = "") {
  if (!slip || slip.deletedAt) return false;
  const day = slip.serviceDate;
  if (day == null || day === "") return true;
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  if (day < "2026-12-01" || day.slice(0, 7) !== String(slip.month || "").slice(0, 7)) return false;
  if ((from && day < from) || (to && day > to)) return false;
  const stamp = Date.parse(day);
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === day;
}
