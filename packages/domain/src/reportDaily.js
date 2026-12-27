// reportDaily.js — số liệu theo ngày cho trang Báo cáo KPI (spec report-page-upgrade, design 3.2).
// Thuần: không đọc đồng hồ; phiếu điểm (isAdjustment) không bao giờ được đếm là tờ khai.

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DAYS = 366;

function dateOf(row) {
  const text = typeof row?.date === "string" ? row.date.slice(0, 10) : "";
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : "";
}

function isDeclaration(row) {
  return Boolean(row) && typeof row === "object" && row.isAdjustment !== true;
}

function parseUtc(text) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof text === "string" ? text.trim() : "");
  if (!match) return null;
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const check = new Date(ms);
  return check.getUTCMonth() === Number(match[2]) - 1 && check.getUTCDate() === Number(match[3]) ? ms : null;
}

function formatUtc(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Một mục mỗi ngày của kỳ (kể cả ngày không có tờ khai); [] khi kỳ sai hoặc dài quá 366 ngày. */
export function buildDailySeries(rows, { from, to } = {}) {
  const start = parseUtc(from);
  const end = parseUtc(to);
  if (start === null || end === null || end < start) return [];
  const days = Math.round((end - start) / DAY_MS) + 1;
  if (days > MAX_DAYS) return [];
  const byDate = new Map();
  for (let i = 0; i < days; i += 1) byDate.set(formatUtc(start + i * DAY_MS), { decls: 0, kpi: 0 });
  for (const row of Array.isArray(rows) ? rows : []) {
    const declaration = isDeclaration(row);
    if (!declaration && !row?.adjustment?.serviceDate) continue;
    const bucket = byDate.get(dateOf(row));
    if (!bucket) continue;
    if (declaration) bucket.decls += 1;
    bucket.kpi += Number(row.kpi) || 0;
  }
  return Array.from(byDate, ([date, value]) => ({
    date,
    decls: value.decls,
    kpi: Math.round(value.kpi * 10) / 10,
  }));
}

/** Số tờ khai (có ngày hợp lệ) có số giấy phép tính điểm lớn hơn 0. */
export function countLicensedDecls(rows) {
  return (Array.isArray(rows) ? rows : []).filter(
    (row) => isDeclaration(row) && dateOf(row) !== "" && Number(row.licenses) > 0,
  ).length;
}

/** Số dòng tờ khai (không tính phiếu điểm). */
export function countDeclarationRows(rows) {
  return (Array.isArray(rows) ? rows : []).filter(isDeclaration).length;
}
