// Pure helpers cho view Tổng quan (spec ui-refresh-2026 task 2.3).
// Không import React hay store — mọi input truyền vào, mọi output trả ra.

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

const METRIC_UNIT = { kpi: "điểm KPI", decls: "tờ khai" };

function formatMetricValue(value, metric) {
  if (!Number.isFinite(value)) return "";
  return new Intl.NumberFormat("vi-VN", {
    minimumFractionDigits: metric === "kpi" ? 1 : 0,
    maximumFractionDigits: metric === "kpi" ? 1 : 0,
  }).format(value);
}

// Chuyển series read model thành rows cho trend chart theo metric đã chọn:
// value = tháng hiện tại, prevYear = cùng kỳ năm trước, prevMonth = tháng liền trước trong series.
export function buildTrendChartRows(series, metric) {
  const rows = Array.isArray(series) ? series : [];
  return rows.map((row, index) => {
    const previous = index > 0 ? rows[index - 1] : null;
    const prevYearValue = row ? row[`${metric}Prev`] : null;
    return {
      period: row?.period || "",
      value: Number(row?.[metric] || 0),
      prevYear: Number.isFinite(prevYearValue) ? prevYearValue : null,
      prevMonth: previous ? Number(previous[metric] || 0) : null,
    };
  });
}

// Nội dung tooltip trend chart: tháng, giá trị, cùng kỳ năm trước, so với tháng trước.
// Dòng nào không có dữ liệu thì bỏ — không hiển thị số liệu bịa.
export function buildTrendTooltipLines(row, metric) {
  const unit = METRIC_UNIT[metric] || "";
  const lines = [];

  if (Number.isFinite(row?.value)) {
    lines.push({ key: "value", text: `${formatMetricValue(row.value, metric)} ${unit}`.trim() });
  }
  if (Number.isFinite(row?.prevYear)) {
    lines.push({ key: "prevYear", text: `Cùng kỳ năm trước: ${formatMetricValue(row.prevYear, metric)}` });
  }
  const change = percentChange(row?.value, row?.prevMonth);
  if (change !== null) {
    lines.push({ key: "prevMonth", text: `So với tháng trước: ${formatChange(change)}` });
  }

  return { title: `Tháng ${row?.period || ""}`, lines };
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

// 5 ô số liệu của strip Tổng quan (design 4.1). Input là các mảnh read model đã có;
// ô nào không có baseline thì để trống change — không bịa số.
export function buildStripCells({ summary = {}, adjustments = {}, comparison = null, from = "", to = "", newCompanyCount } = {}) {
  const suffix = previousPeriodSuffix(from, to);
  const current = comparison?.current || {};
  const previous = comparison?.previous || {};

  const declsChange = comparison ? percentChange(current.decls, previous.decls) : null;
  const kpiChange = comparison ? percentChange(current.kpi, previous.kpi) : null;

  const declsChangeText = declsChange !== null && formatChange(declsChange)
    ? `${formatChange(declsChange)} ${suffix}`
    : "";
  const kpiChangeText = kpiChange !== null ? formatChange(kpiChange) : "";

  const declsTotal = Number(summary.decls) || 0;
  const coCount = Number(summary.co) || 0;
  const coPercent = declsTotal > 0 ? Math.round((coCount / declsTotal) * 1000) / 10 : null;

  return [
    {
      key: "decls",
      label: "Tổng tờ khai",
      value: formatIntVi(summary.decls),
      subtext: declsChangeText || `${formatIntVi(summary.import)} nhập, ${formatIntVi(summary.export)} xuất`,
      tone: declsChangeText ? (declsChange > 0 ? "up" : "down") : null,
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
    },
    {
      key: "companies",
      label: "Doanh nghiệp",
      value: formatIntVi(summary.companyCount),
      subtext: Number.isFinite(newCompanyCount) ? `${formatIntVi(newCompanyCount)} mới trong kỳ` : "",
      tone: null,
    },
    {
      key: "co",
      label: "Tờ khai có C/O",
      value: coPercent === null ? "—" : `${formatDecimalVi(coPercent)}%`,
      subtext: coPercent === null
        ? "Chưa có tờ khai trong kỳ"
        : `${formatIntVi(coCount)} trên ${formatIntVi(declsTotal)}`,
      tone: null,
    },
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
