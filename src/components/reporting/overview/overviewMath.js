// Pure helpers cho view Tổng quan (spec ui-refresh-2026 task 2.3).
// Không import React hay store — mọi input truyền vào, mọi output trả ra.
import { declarationsHref } from "@/components/reporting/shared/reportLinks.js";

// Phần trăm thay đổi so với kỳ trước, làm tròn 1 chữ số thập phân.
// null khi không có baseline (previous thiếu hoặc bằng 0).
export function percentChange(current, previous) {
  if (!Number.isFinite(previous) || previous === 0) return null;
  if (!Number.isFinite(current)) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

// "+4,1%" / "−2,0%" / "" — luôn có dấu khi khác 0, rỗng khi không có baseline
// hoặc không đổi (không hướng lên/xuống thì không tô màu, tránh nhiễu).
export function formatChange(value) {
  if (!Number.isFinite(value) || value === 0) return "";
  const formatted = new Intl.NumberFormat("vi-VN", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Math.abs(value));
  return `${value > 0 ? "+" : "−"}${formatted}%`;
}

function formatMetricValue(value, metric) {
  if (!Number.isFinite(value)) return "";
  return new Intl.NumberFormat("vi-VN", {
    minimumFractionDigits: metric === "kpi" ? 1 : 0,
    maximumFractionDigits: metric === "kpi" ? 1 : 0,
  }).format(value);
}

const asNumberOrNull = (value) => (Number.isFinite(value) ? value : null);

// Chuyển series read model (sáu tháng) thành rows cho trend chart (design 6.2):
// prevMonthKpi = điểm KPI của tháng liền trước trong series, null ở tháng đầu.
export function buildTrendChartRows(series) {
  const rows = Array.isArray(series) ? series : [];
  return rows.map((row, index) => ({
    period: row?.period || "",
    decls: Number(row?.decls || 0),
    kpi: Number(row?.kpi || 0),
    declsPrev: asNumberOrNull(row?.declsPrev),
    kpiPrev: asNumberOrNull(row?.kpiPrev),
    prevMonthKpi: index > 0 ? Number(rows[index - 1]?.kpi || 0) : null,
  }));
}

// Nội dung tooltip trend chart (design 6.2): dòng nào không có dữ liệu thì bỏ, không bịa số.
export function buildTrendTooltipLines(row) {
  const lines = [];
  const withPrev = (current, prev, metric, label, suffix) => {
    const base = `${label}: ${formatMetricValue(current, metric)}`;
    return Number.isFinite(prev) ? `${base} (${suffix} ${formatMetricValue(prev, metric)})` : base;
  };

  if (Number.isFinite(row?.decls)) {
    lines.push({ key: "decls", text: withPrev(row.decls, row?.declsPrev, "decls", "Tờ khai", "năm trước") });
  }
  if (Number.isFinite(row?.kpi)) {
    lines.push({ key: "kpi", text: withPrev(row.kpi, row?.kpiPrev, "kpi", "Điểm KPI", "năm trước") });
  }
  const change = percentChange(row?.kpi, row?.prevMonthKpi);
  if (change !== null) {
    lines.push({ key: "change", text: `So với tháng trước: ${formatChange(change)} điểm KPI` });
  }

  return { title: `Tháng ${row?.period || ""}`, lines };
}

// Chế độ "Theo tổ" của biểu đồ xu hướng (design 6.2): mỗi tổ có mặt ở một tháng nào đó một ô,
// màu theo thứ tự điểm của tháng cuối giảm dần (tổ không có ở tháng cuối xếp sau, theo tên).
// Mỗi ô mang cả điểm KPI và số tờ khai của tháng đó.
export function buildTrendTeamSeries(series) {
  const months = Array.isArray(series) ? series : [];
  const known = new Map();
  for (const month of months) {
    for (const team of Array.isArray(month?.teams) ? month.teams : []) {
      if (team?.key && !known.has(team.key)) known.set(team.key, team.name || team.key);
    }
  }
  const lastTeams = Array.isArray(months[months.length - 1]?.teams) ? months[months.length - 1].teams : [];
  const lastKpi = new Map(lastTeams.map((team) => [team.key, Number(team.kpi) || 0]));
  const ordered = [...known.entries()]
    .map(([key, name]) => ({ key, name, last: lastKpi.has(key) ? lastKpi.get(key) : -1 }))
    .sort((a, b) => b.last - a.last || String(a.name).localeCompare(String(b.name), "vi"))
    .map(({ key, name }, colorIndex) => ({ key, name, colorIndex }));

  const rows = months.map((month) => {
    const byKey = new Map(
      (Array.isArray(month?.teams) ? month.teams : []).map((team) => [
        team.key,
        { kpi: Number(team.kpi) || 0, decls: Number(team.decls) || 0 },
      ]),
    );
    const row = { period: month?.period || "" };
    for (const team of ordered) row[team.key] = byKey.has(team.key) ? byKey.get(team.key) : null;
    return row;
  });

  return { teams: ordered, rows };
}

// Định dạng giá trị theo metric cho bảng/tooltip — kpi 1 số thập phân, tờ khai nguyên.
export function formatTrendValue(value, metric) {
  return formatMetricValue(value, metric);
}

function formatIntVi(value) {
  return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 }).format(Number(value || 0));
}

function formatDecimalVi(value) {
  return new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(Number(value || 0));
}

// "+18,0" / "−3,5" / "0,0" — điểm cộng trừ luôn mang dấu khi khác 0.
function formatSignedDecimalVi(value) {
  const num = Number(value || 0);
  if (num > 0) return `+${formatDecimalVi(num)}`;
  if (num < 0) return `−${formatDecimalVi(Math.abs(num))}`;
  return formatDecimalVi(0);
}

// Hậu tố so sánh của strip: kỳ đúng một tháng dương lịch thì gọi tên tháng liền trước,
// còn lại (nhiều tháng, thiếu ngày) dùng "kỳ trước".
export function previousPeriodSuffix(from, to) {
  const start = Date.parse(`${from || ""}T00:00:00`);
  const end = Date.parse(`${to || ""}T00:00:00`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return "so với kỳ trước";

  const startDate = new Date(start);
  const endDate = new Date(end);
  const sameMonth = startDate.getFullYear() === endDate.getFullYear() && startDate.getMonth() === endDate.getMonth();
  const firstDay = startDate.getDate() === 1;
  const lastDay = new Date(endDate.getFullYear(), endDate.getMonth() + 1, 0).getDate() === endDate.getDate();

  if (sameMonth && firstDay && lastDay) {
    if (startDate.getMonth() === 0) {
      return `so với tháng 12/${startDate.getFullYear() - 1}`;
    }
    return `so với tháng ${startDate.getMonth()}`;
  }
  return "so với kỳ trước";
}

// 5 ô số liệu của strip Tổng quan (design 6.1). Thay đổi so với kỳ trước lấy từ `previous`
// (báo cáo kỳ liền trước); không có baseline thì để trống change — không bịa số.
export function buildStripCells({ summary = {}, adjustments = {}, previous = null, from = "", to = "", newCompanyCount } = {}) {
  const suffix = previousPeriodSuffix(from, to);
  const prevSummary = previous?.summary || null;

  const declsChange = prevSummary ? percentChange(Number(summary.decls), prevSummary.decls) : null;
  const kpiChange = prevSummary ? percentChange(Number(summary.kpi), prevSummary.kpi) : null;

  const declsChangeText = declsChange !== null && formatChange(declsChange)
    ? `${formatChange(declsChange)} ${suffix}`
    : "";
  const kpiChangeText = kpiChange !== null ? formatChange(kpiChange) : "";

  const declsTotal = Number(summary.decls) || 0;
  const licensedDecls = Number(summary.licensedDecls) || 0;
  const licenses = Number(summary.licenses) || 0;
  const licenseCount = Number(summary.licenseCount) || 0;
  const coCount = Number(summary.co) || 0;
  const coLines = Number(summary.coLines) || 0;
  const licensedShare = declsTotal > 0 ? Math.round((licensedDecls / declsTotal) * 1000) / 10 : null;

  const licensedCell = {
    key: "licensed",
    label: "Tờ khai có giấy phép",
    value: formatIntVi(licensedDecls),
    subtext: `${formatIntVi(licenses)} giấy phép · ${formatIntVi(coCount)} tờ có C/O`,
    tone: null,
    tooltip: {
      title: "Tờ khai có giấy phép",
      lines: [
        `${formatIntVi(licensedDecls)} trên ${formatIntVi(declsTotal)} tờ khai`,
        `${formatIntVi(licenses)} giấy phép, ${formatIntVi(licenseCount)} mã khác nhau`,
        `${formatIntVi(coCount)} tờ có C/O, ${formatIntVi(coLines)} dòng C/O`,
      ],
    },
  };
  if (licensedShare !== null) licensedCell.subvalue = `${formatDecimalVi(licensedShare)}%`;

  return [
    {
      key: "decls",
      label: "Tổng tờ khai",
      value: formatIntVi(summary.decls),
      subtext: declsChangeText || `${formatIntVi(summary.import)} nhập, ${formatIntVi(summary.export)} xuất`,
      tone: declsChangeText ? (declsChange > 0 ? "up" : "down") : null,
      href: declarationsHref({ from, to }),
    },
    {
      key: "kpi",
      label: "Điểm KPI",
      value: formatDecimalVi(summary.kpi),
      subtext: kpiChangeText,
      tone: kpiChangeText ? (kpiChange > 0 ? "up" : "down") : null,
    },
    {
      key: "adjust",
      label: "Điểm cộng trừ",
      value: formatSignedDecimalVi(adjustments.totalPoints),
      subtext: `${formatIntVi(adjustments.approvedCount)} đã duyệt, ${formatIntVi(adjustments.pendingCount)} chờ duyệt`,
      tone: null,
      view: "adjustments",
    },
    {
      key: "companies",
      label: "Doanh nghiệp",
      value: formatIntVi(summary.companyCount),
      subtext: Number.isFinite(newCompanyCount) ? `${formatIntVi(newCompanyCount)} mới trong kỳ` : "",
      tone: null,
      view: "companies",
    },
    licensedCell,
  ];
}

// rankStaff — hàm thuần cho bảng "Nhân viên dẫn đầu" (spec ui-refresh-2026 task 2.4):
// sắp xếp theo stats.kpi hoặc stats.decls giảm dần, hoà điểm thì tên a-z (localeCompare 'vi'),
// trả về `count` dòng đầu ('all' = tất cả). Không mutate input.
// Nhân viên countOnly (quản lý chỉ đếm số tờ, spec team-roster-manager-dates 4.2) không xếp hạng.
export function rankStaff(rows = [], { metric = "kpi", count = 5 } = {}) {
  const key = metric === "decls" ? "decls" : "kpi";
  const eligible = (Array.isArray(rows) ? rows : []).filter((row) => !row?.countOnly);
  const sorted = [...eligible].sort((a, b) => {
    const diff = (Number(b?.stats?.[key]) || 0) - (Number(a?.stats?.[key]) || 0);
    if (diff !== 0) return diff;
    return String(a?.name || "").localeCompare(String(b?.name || ""), "vi");
  });
  if (count === "all") return sorted;
  const limit = Number(count);
  return Number.isFinite(limit) && limit > 0 ? sorted.slice(0, limit) : sorted;
}
