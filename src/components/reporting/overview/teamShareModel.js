// teamShareModel.js — số liệu cho hai vòng tròn của khối "Điểm KPI theo tổ đội" (spec report-page-upgrade
// design 6.2, L12, D10). Thuần.
import { formatChange, percentChange } from "@/components/reporting/overview/overviewMath.js";

const toNumber = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const percent = (part, total) => (total > 0 ? Math.round((part / total) * 1000) / 10 : 0);

/**
 * buildTeamShares(teamList) -> { kpiTotal, declTotal, rows }
 * Trước hết các tổ tính điểm (điểm giảm dần rồi tên, colorIndex 0, 1, 2...), sau đó các tổ chỉ đếm số tờ có
 * ít nhất một tờ khai (colorIndex null, kpi null, kpiShare null). kpiTotal chỉ cộng nhóm đầu; declTotal cộng
 * số tờ của mọi dòng nên khớp với dải số đầu trang (D10).
 */
export function buildTeamShares(teamList) {
  const teams = (Array.isArray(teamList) ? teamList : []).filter(Boolean);
  const scored = teams
    .filter((team) => !team.countOnly)
    .map((team) => ({ team, kpi: toNumber(team.stats?.kpi), decls: toNumber(team.stats?.decls) }))
    .sort((a, b) => b.kpi - a.kpi || String(a.team.name || "").localeCompare(String(b.team.name || ""), "vi"));
  const countOnly = teams
    .filter((team) => team.countOnly && toNumber(team.stats?.decls) > 0)
    .map((team) => ({ team, decls: toNumber(team.stats?.decls) }))
    .sort((a, b) => String(a.team.name || "").localeCompare(String(b.team.name || ""), "vi"));

  const kpiTotal = scored.reduce((sum, item) => sum + item.kpi, 0);
  const declTotal = [...scored, ...countOnly].reduce((sum, item) => sum + item.decls, 0);

  const rows = [
    ...scored.map((item, index) => ({
      key: item.team.key,
      name: item.team.name,
      countOnly: false,
      kpi: item.kpi,
      kpiShare: percent(item.kpi, kpiTotal),
      decls: item.decls,
      declShare: percent(item.decls, declTotal),
      colorIndex: index,
      raw: item.team,
    })),
    ...countOnly.map((item) => ({
      key: item.team.key,
      name: item.team.name,
      countOnly: true,
      kpi: null,
      kpiShare: null,
      decls: item.decls,
      declShare: percent(item.decls, declTotal),
      colorIndex: null,
      raw: item.team,
    })),
  ];

  return { kpiTotal, declTotal, rows };
}

const kpiFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * buildTeamPrevRows(teamList, previousTeams) -> [{ key, name, kpi, prev }] cho chế độ "So kỳ trước":
 * chỉ tổ tính điểm, điểm giảm dần; tổ vắng ở kỳ trước có prev 0.
 */
export function buildTeamPrevRows(teamList, previousTeams) {
  const previous = new Map(
    (Array.isArray(previousTeams) ? previousTeams : []).filter((team) => team?.key).map((team) => [team.key, toNumber(team.kpi)]),
  );
  return (Array.isArray(teamList) ? teamList : [])
    .filter((team) => team && !team.countOnly)
    .map((team) => ({ key: team.key, name: team.name, kpi: toNumber(team.stats?.kpi), prev: previous.get(team.key) ?? 0 }))
    .sort((a, b) => b.kpi - a.kpi || String(a.name || "").localeCompare(String(b.name || ""), "vi"));
}

/** Tooltip của một cặp cột: dòng "Thay đổi" bỏ khi kỳ trước bằng 0. */
export function buildTeamPrevTooltip(row) {
  const lines = [
    { key: "now", text: `Kỳ này: ${kpiFormat.format(toNumber(row?.kpi))}` },
    { key: "prev", text: `Kỳ trước: ${kpiFormat.format(toNumber(row?.prev))}` },
  ];
  if (toNumber(row?.prev) > 0) {
    const change = percentChange(toNumber(row?.kpi), toNumber(row?.prev));
    lines.push({ key: "change", text: `Thay đổi: ${change === 0 ? "0,0%" : formatChange(change)}` });
  }
  return { title: row?.name || "", lines };
}

/**
 * buildDonutSegments(values) -> [{ start, length }] — phân số của một vòng (0 đến 1) cho mỗi giá trị.
 * Tổng bằng 0 thì không có đoạn nào; đoạn 0 giữ chỗ với length 0.
 */
export function buildDonutSegments(values) {
  const list = (Array.isArray(values) ? values : []).map(toNumber);
  const total = list.reduce((sum, value) => sum + Math.max(0, value), 0);
  if (total <= 0) return [];
  let cursor = 0;
  return list.map((value) => {
    const length = Math.max(0, value) / total;
    const segment = { start: cursor, length };
    cursor += length;
    return segment;
  });
}
