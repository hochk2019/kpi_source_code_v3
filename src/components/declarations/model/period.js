import { QUICK_RANGE_OPTIONS, computeQuickRange } from "../../../../packages/domain/src/reportingDateRanges.js";

// Bộ chọn kỳ của trang Tờ khai (Lan yêu cầu 2026-12-07): lọc nhanh tuần/tháng/quý/năm/tất cả và
// khoảng ngày tự chọn. Không thêm tham số URL mới — chỉ dùng range/month/from/to đã có (design 3.2):
// tháng = range=month; quý/năm/tuần/khoảng ngày = range=custom; tất cả = range=all. Nhãn và mũi
// tên trái/phải suy ra từ from/to (một quý trọn vẹn hiện "Quý 4/2026" và đi theo quý).
// Danh sách lọc nhanh và cách tính ngày dùng chung với trang Báo cáo KPI.

export const PERIOD_PRESETS = QUICK_RANGE_OPTIONS.filter((option) => option.value !== "custom");

const MAX_DAYS = 366;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const pad2 = (n) => String(n).padStart(2, "0");
const iso = (y, m, d) => `${y}-${pad2(m)}-${pad2(d)}`;
const lastDay = (y, m) => new Date(y, m, 0).getDate();
const monthKeyOf = (date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
const viDate = (value) => `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}`;

const isValidDate = (value) => {
  if (!DATE_PATTERN.test(value || "")) return false;
  const [y, m, d] = value.split("-").map(Number);
  return m >= 1 && m <= 12 && d >= 1 && d <= lastDay(y, m);
};

const dayCount = (from, to) => {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000) + 1;
};

const MONTH_PATCH = (month) => ({ range: "month", month, from: "", to: "" });
const CUSTOM_PATCH = (from, to) => ({ range: "custom", month: "", from, to });

// Khoảng from..to có phải một tháng/quý/năm trọn vẹn không.
function wholeUnit(from, to) {
  if (!isValidDate(from) || !isValidDate(to)) return null;
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  if (fd !== 1 || td !== lastDay(ty, tm) || fy !== ty) return null;
  if (fm === tm) return { unit: "month", year: fy, index: fm };
  if (fm === 1 && tm === 12) return { unit: "year", year: fy, index: 1 };
  if ((fm - 1) % 3 === 0 && tm === fm + 2) return { unit: "quarter", year: fy, index: (fm - 1) / 3 + 1 };
  return null;
}

// Kỳ đang xem quy về một đơn vị: { unit, year, index } với month (index 1..12), quarter (1..4),
// year; hoặc { unit: "custom" | "all" }.
function currentUnit(url, today) {
  if (url?.range === "all") return { unit: "all" };
  if (url?.range === "custom") return wholeUnit(url.from, url.to) || { unit: "custom" };
  const month = url?.month || monthKeyOf(today);
  return { unit: "month", year: Number(month.slice(0, 4)), index: Number(month.slice(5, 7)) };
}

function unitPatch({ unit, year, index }) {
  if (unit === "month") return MONTH_PATCH(iso(year, index, 1).slice(0, 7));
  if (unit === "quarter") {
    const startMonth = (index - 1) * 3 + 1;
    return CUSTOM_PATCH(iso(year, startMonth, 1), iso(year, startMonth + 2, lastDay(year, startMonth + 2)));
  }
  return CUSTOM_PATCH(iso(year, 1, 1), iso(year, 12, 31));
}

const UNITS_PER_YEAR = { month: 12, quarter: 4, year: 1 };

function shifted(current, delta) {
  if (current.unit === "year") return { ...current, year: current.year + delta };
  const per = UNITS_PER_YEAR[current.unit];
  const total = current.year * per + (current.index - 1) + delta;
  return { unit: current.unit, year: Math.floor(total / per), index: (total % per) + 1 };
}

/** Nhãn hiển thị và đơn vị của kỳ đang xem. */
export function describePeriod(url, today = new Date()) {
  const current = currentUnit(url, today);
  if (current.unit === "all") return { unit: "all", label: "Mọi thời gian" };
  if (current.unit === "custom") {
    const from = url?.from || "";
    const to = url?.to || "";
    return { unit: "custom", label: from && to ? `${viDate(from)} – ${viDate(to)}` : "Khoảng ngày…" };
  }
  if (current.unit === "quarter") return { unit: "quarter", label: `Quý ${current.index}/${current.year}` };
  if (current.unit === "year") return { unit: "year", label: `Năm ${current.year}` };
  return { unit: "month", label: `Tháng ${current.index}/${current.year}` };
}

/** Bản vá URL cho một mục lọc nhanh. */
export function presetPatch(option, today = new Date()) {
  if (option === "all_time") return { range: "all", month: "", from: "", to: "" };
  const { from, to } = computeQuickRange(option, today);
  if (!from || !to) return null;
  const whole = wholeUnit(from, to);
  if (whole?.unit === "month") {
    const key = from.slice(0, 7);
    return MONTH_PATCH(key === monthKeyOf(today) ? "" : key);
  }
  return CUSTOM_PATCH(from, to);
}

/** Mục lọc nhanh khớp kỳ đang xem ("" khi không mục nào khớp). */
export function activePreset(url, today = new Date()) {
  if (url?.range === "all") return "all_time";
  const target = url?.range === "custom" ? CUSTOM_PATCH(url.from, url.to) : MONTH_PATCH(url?.month === monthKeyOf(today) ? "" : url?.month || "");
  for (const option of PERIOD_PRESETS) {
    const patch = presetPatch(option.value, today);
    if (patch && patch.range === target.range && patch.month === target.month && patch.from === target.from && patch.to === target.to) {
      return option.value;
    }
  }
  return "";
}

/** Mũi tên trái/phải: lùi/tiến một tháng/quý/năm. Khoảng ngày tự chọn và Mọi thời gian: null. */
export function shiftPeriod(url, delta, today = new Date()) {
  const current = currentUnit(url, today);
  if (!UNITS_PER_YEAR[current.unit]) return null;
  return unitPatch(shifted(current, delta));
}

/** Có tiến được không: kỳ kế tiếp phải bắt đầu không muộn hơn hôm nay. */
export function canShiftNext(url, today = new Date()) {
  const next = shiftPeriod(url, 1, today);
  if (!next) return false;
  const start = next.range === "month" ? `${next.month || monthKeyOf(today)}-01` : next.from;
  const todayIso = iso(today.getFullYear(), today.getMonth() + 1, today.getDate());
  return start <= todayIso;
}

/** Kiểm khoảng ngày tự chọn — cùng câu với máy chủ (design 3.2). "" là hợp lệ. */
export function validateCustomRange(from, to) {
  if (!isValidDate(from) || !isValidDate(to)) return "Khoảng ngày không hợp lệ.";
  if (to < from) return "Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.";
  if (dayCount(from, to) > MAX_DAYS) return "Khoảng ngày tối đa 366 ngày.";
  return "";
}
