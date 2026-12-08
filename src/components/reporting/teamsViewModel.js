// Pure helpers cho view "Theo tổ đội" (spec ui-refresh-2026 task 2.7).
// Không import React — input truyền vào, output trả ra.

import { percentChange } from "@/components/reporting/overview/overviewMath.js";
import { previousWindow } from "../../../packages/domain/src/reportPeriods.js";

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

// Cửa sổ kỳ trước (spec report-page-upgrade design 3.1): kỳ tròn tháng thì lùi đúng số tháng
// tròn, còn lại lùi đúng số ngày liền trước `from`.
export function computePreviousWindow(from, to) {
  return previousWindow(from, to);
}

// Chế độ hiển thị của view Theo tổ đội: Bảng (mặc định) hoặc Biểu đồ.
export function parseTeamsDisplayParam(raw) {
  return raw === "chart" ? "chart" : "table";
}

// null khi table — mặc định không xuất hiện trên URL (giữ URL sạch).
export function serializeTeamsDisplay(display) {
  return display === "chart" ? "chart" : null;
}
