// Pure helpers cho view "Theo tổ đội" (spec ui-refresh-2026 task 2.7).
// Không import React — input truyền vào, output trả ra.

import { percentChange } from "@/components/reporting/overview/overviewMath.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export const TEAMS_SORT_KEYS = ["name", "members", "decls", "kpi", "adjust", "total", "share", "change"];

export const DEFAULT_TEAMS_SORT = { key: "kpi", direction: "desc" };

// Đọc param sort=<column>:<asc|desc>; sai hoặc thiếu -> mặc định kpi:desc.
export function parseTeamsSortParam(raw) {
  if (typeof raw === "string" && raw.includes(":")) {
    const [key, direction] = raw.split(":");
    if (TEAMS_SORT_KEYS.includes(key) && (direction === "asc" || direction === "desc")) {
      return { key, direction };
    }
  }
  return { ...DEFAULT_TEAMS_SORT };
}

// null khi là mặc định — giữ URL sạch (cùng pattern param view).
export function serializeTeamsSort(sort) {
  if (!sort || !TEAMS_SORT_KEYS.includes(sort.key)) return null;
  const direction = sort.direction === "asc" ? "asc" : "desc";
  if (sort.key === DEFAULT_TEAMS_SORT.key && direction === DEFAULT_TEAMS_SORT.direction) return null;
  return `${sort.key}:${direction}`;
}

function finiteNumber(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

// Dựng rows cho bảng tổ đội từ dữ liệu read model.
// - Điểm KPI = stats.kpi trừ điểm cộng trừ (domain đã cộng adjustment vào stats.kpi).
// - Tổng điểm = stats.kpi (đã gồm cộng trừ) -> số học nhất quán: Tổng = KPI + Cộng trừ.
// - Tỷ trọng = tổng điểm tổ / tổng điểm mọi tổ trong danh sách truyền vào (% 1 chữ số).
// - So với kỳ trước = % thay đổi tổng điểm; prevKpiByKey: Map key -> tổng điểm kỳ trước.
export function buildTeamRows(teams, prevKpiByKey) {
  const safeTeams = Array.isArray(teams) ? teams : [];
  const prevMap = prevKpiByKey instanceof Map ? prevKpiByKey : new Map();

  const rows = safeTeams.map((team) => {
    const stats = team?.stats && typeof team.stats === "object" ? team.stats : {};
    const adjust = finiteNumber(team?.adjustmentMetrics?.totalPoints);
    const total = finiteNumber(stats.kpi);
    const prevTotal = prevMap.get(team?.key);
    return {
      key: team?.key || "",
      name: team?.name || "",
      members: Array.isArray(team?.members) ? team.members.length : 0,
      decls: finiteNumber(stats.decls),
      kpi: total - adjust,
      adjust,
      total,
      share: 0,
      change: Number.isFinite(prevTotal) ? percentChange(total, prevTotal) : null,
      // Tổ countOnly (quản lý chỉ đếm số tờ): bảng giữ dòng, ô điểm hiển thị "—",
      // không tính vào tổng điểm mọi tổ khi chia tỷ trọng.
      ...(team?.countOnly ? { countOnly: true } : {}),
    };
  });

  const grandTotal = rows.reduce((sum, row) => sum + (row.countOnly ? 0 : row.total), 0);
  for (const row of rows) {
    row.share = grandTotal > 0 ? Math.round((row.total / grandTotal) * 1000) / 10 : 0;
  }
  return rows;
}

function formatISODate(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseISODate(raw) {
  if (typeof raw !== "string") return null;
  const match = raw.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!match) return null;
  const time = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isFinite(time) ? time : null;
}

// Cửa sổ kỳ trước: cùng độ dài, liền ngay trước `from` — y hệt logic comparison
// của domain (reportingLegacyMath: prevEnd = start - 1 ngày, dài bằng kỳ hiện tại).
export function computePreviousWindow(from, to) {
  const startMs = parseISODate(from);
  const endMs = parseISODate(to);
  if (startMs === null || endMs === null || endMs < startMs) return null;
  const rangeMs = endMs - startMs + DAY_MS;
  const prevEnd = startMs - DAY_MS;
  const prevStart = prevEnd - rangeMs + DAY_MS;
  return { from: formatISODate(new Date(prevStart)), to: formatISODate(new Date(prevEnd)) };
}

const DAY_BUCKET_MAX_SPAN = 62;

// Mini trend của một tổ trong kỳ: gom KPI + số tờ khai theo ngày (kỳ <= 62 ngày)
// hoặc theo tháng (kỳ dài hơn). Bucket nào không có tờ khai vẫn xuất hiện với 0
// để đường trend liên tục. Rows ngoài kỳ hoặc thiếu ngày bị bỏ qua.
export function buildTeamMiniTrend(rows, { from, to } = {}) {
  let startMs = parseISODate(from);
  let endMs = parseISODate(to);
  const safeRows = Array.isArray(rows) ? rows : [];

  if (startMs === null || endMs === null || endMs < startMs) {
    // Kỳ "Tất cả" (computeQuickRange trả from/to rỗng) hoặc custom chưa chọn ngày:
    // không có khung kỳ nào để gom — fallback lấy min/max ngày của chính dữ liệu
    // thay vì hiển thị trend trống khi dữ liệu tồn tại.
    let minMs = null;
    let maxMs = null;
    for (const row of safeRows) {
      const rowMs = parseISODate(row?.date);
      if (rowMs === null) continue;
      if (minMs === null || rowMs < minMs) minMs = rowMs;
      if (maxMs === null || rowMs > maxMs) maxMs = rowMs;
    }
    if (minMs === null) {
      return { bucket: "day", points: [] };
    }
    startMs = minMs;
    endMs = maxMs;
  }

  const spanDays = Math.round((endMs - startMs) / DAY_MS) + 1;
  const bucket = spanDays <= DAY_BUCKET_MAX_SPAN ? "day" : "month";

  const points = [];
  const indexByKey = new Map();

  if (bucket === "day") {
    for (let time = startMs; time <= endMs; time += DAY_MS) {
      const date = new Date(time);
      const key = formatISODate(date);
      const label = `${String(date.getUTCDate()).padStart(2, "0")}/${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
      indexByKey.set(key, points.length);
      points.push({ key, label, kpi: 0, decls: 0 });
    }
  } else {
    const cursor = new Date(Date.UTC(new Date(startMs).getUTCFullYear(), new Date(startMs).getUTCMonth(), 1));
    const endMonth = new Date(endMs).getUTCMonth();
    const endYear = new Date(endMs).getUTCFullYear();
    while (cursor.getUTCFullYear() < endYear || (cursor.getUTCFullYear() === endYear && cursor.getUTCMonth() <= endMonth)) {
      const key = `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, "0")}`;
      const label = `${String(cursor.getUTCMonth() + 1).padStart(2, "0")}/${cursor.getUTCFullYear()}`;
      indexByKey.set(key, points.length);
      points.push({ key, label, kpi: 0, decls: 0 });
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
  }

  for (const row of safeRows) {
    const rowMs = parseISODate(row?.date);
    if (rowMs === null || rowMs < startMs || rowMs > endMs) continue;
    const date = new Date(rowMs);
    const key =
      bucket === "day"
        ? formatISODate(date)
        : `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
    const index = indexByKey.get(key);
    if (index === undefined) continue;
    points[index].kpi += finiteNumber(row?.kpi);
    points[index].decls += 1;
  }

  for (const point of points) {
    point.kpi = Math.round(point.kpi * 10) / 10;
  }

  return { bucket, points };
}

// Chế độ hiển thị của view Theo tổ đội: Bảng (mặc định) hoặc Biểu đồ.
export function parseTeamsDisplayParam(raw) {
  return raw === "chart" ? "chart" : "table";
}

// null khi table — mặc định không xuất hiện trên URL (giữ URL sạch).
export function serializeTeamsDisplay(display) {
  return display === "chart" ? "chart" : null;
}
