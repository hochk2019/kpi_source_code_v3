// reportPeriods.js — tính kỳ cho trang Báo cáo KPI (spec report-page-upgrade, design 3.1).
// Thuần: không đọc đồng hồ, chỉ dùng số học ngày theo UTC.

const DAY_MS = 24 * 60 * 60 * 1000;
const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;
const YM = /^(\d{4})-(\d{2})$/;

function pad(value) {
  return String(value).padStart(2, "0");
}

function parseYmd(raw) {
  const match = YMD.exec(typeof raw === "string" ? raw.trim() : "");
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return { year, month, day, ms };
}

function formatMs(ms) {
  const date = new Date(ms);
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function lastDayOf(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function monthKey(year, monthIndex0) {
  const date = new Date(Date.UTC(year, monthIndex0, 1));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`;
}

/** Kỳ liền trước: cả tháng thì lùi đúng số tháng tròn, ngược lại lùi đúng số ngày. */
export function previousWindow(from, to) {
  const start = parseYmd(from);
  const end = parseYmd(to);
  if (!start || !end || end.ms < start.ms) return null;
  const wholeMonths = start.day === 1 && end.day === lastDayOf(end.year, end.month);
  if (wholeMonths) {
    const count = (end.year - start.year) * 12 + (end.month - start.month) + 1;
    const prevFrom = monthKey(start.year, start.month - 1 - count);
    return { from: `${prevFrom}-01`, to: formatMs(start.ms - DAY_MS) };
  }
  const days = Math.round((end.ms - start.ms) / DAY_MS) + 1;
  const prevEnd = start.ms - DAY_MS;
  return { from: formatMs(prevEnd - (days - 1) * DAY_MS), to: formatMs(prevEnd) };
}

/**
 * Kỳ so sánh (spec company-view-redo T1): kỳ liền trước theo lịch; nếu kỳ đang xem chưa hết
 * (from ≤ today < to) thì chỉ lấy cùng số ngày đã qua — 01–21/12 so với 01–21/11.
 * sameDays = true khi đã cắt ngắn. Không có `today` thì như previousWindow. Sai dữ liệu: null.
 */
export function comparisonWindow(from, to, today) {
  const prev = previousWindow(from, to);
  if (!prev) return null;
  const start = parseYmd(from);
  const now = parseYmd(today ?? "");
  const end = parseYmd(to);
  if (!now || now.ms < start.ms || now.ms >= end.ms) return { ...prev, sameDays: false };
  const elapsed = Math.round((now.ms - start.ms) / DAY_MS);
  const clippedMs = parseYmd(prev.from).ms + elapsed * DAY_MS;
  const fullEndMs = parseYmd(prev.to).ms;
  if (clippedMs >= fullEndMs) return { ...prev, sameDays: false };
  return { from: prev.from, to: formatMs(clippedMs), sameDays: true };
}

/** `count` tháng kết thúc ở tháng của `to`, tăng dần; [] khi `to` không đọc được. */
export function trendMonths(to, count = 6) {
  const end = parseYmd(to);
  if (!end || !Number.isInteger(count) || count < 1) return [];
  const keys = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) keys.push(monthKey(end.year, end.month - 1 - offset));
  return keys;
}

/** "2026-02" -> { from: "2026-02-01", to: "2026-02-28" }; sai thì { from: "", to: "" }. */
export function monthRange(key) {
  const match = YM.exec(typeof key === "string" ? key.trim() : "");
  const month = match ? Number(match[2]) : 0;
  if (!match || month < 1 || month > 12) return { from: "", to: "" };
  const year = Number(match[1]);
  return { from: `${match[1]}-${match[2]}-01`, to: `${match[1]}-${match[2]}-${pad(lastDayOf(year, month))}` };
}

/** "2026-11" -> "2025-11". */
export function sameMonthLastYear(key) {
  const match = YM.exec(typeof key === "string" ? key.trim() : "");
  return match ? `${Number(match[1]) - 1}-${match[2]}` : "";
}
