// Hiển thị và lọc danh sách MST của tab Gán MST (design 6.1): nhãn/tông trạng thái, văn bản
// khoảng ngày giai đoạn, lọc nhanh một lượt trên trình duyệt. Hàm thuần, không đọc cache hay API.

import { normalizeName } from "@/lib/storeCoreHelpers.js";
import { MST_PERIODS_COPY } from "../mstPeriodsCopy.js";

const DAY_MS = 86400000;

const copy = MST_PERIODS_COPY;

const text = (value) => String(value ?? "").trim();

const displayDate = (isoDate) => (isoDate ? isoDate.split("-").reverse().join("/") : "");

/** "01/01/2026 → nay", "Từ đầu → 30/06/2026"; đầu rỗng là "Từ đầu", cuối rỗng là "nay". */
export function rangeText(period) {
  const from = text(period?.effective_from);
  const to = text(period?.effective_to);
  const range = copy.panel.range;
  return range.pattern
    .replace("{from}", from ? displayDate(from) : range.fromStart)
    .replace("{to}", to ? displayDate(to) : range.toNow);
}

const lowerBound = (period) => text(period?.effective_from) || "0000-00-00";
const upperBound = (period) => text(period?.effective_to) || "9999-12-31";

/** Khóa ổn định của một giai đoạn trong danh sách chọn; hai giai đoạn không chồng nhau không trùng cặp ngày này. */
export function periodKey(period) {
  return `${text(period?.effective_from)}|${text(period?.effective_to)}`;
}

/** Giai đoạn mới nhất trước; mốc bắt đầu rỗng là xa nhất về quá khứ, mốc kết thúc rỗng là xa nhất về sau. */
export function sortPeriodsNewestFirst(periods) {
  return [...(Array.isArray(periods) ? periods : [])].sort(
    (a, b) => upperBound(b).localeCompare(upperBound(a)) || lowerBound(b).localeCompare(lowerBound(a)),
  );
}

/** Giai đoạn đang chạy tại `today` (yyyy-mm-dd); biên rỗng là mở về một phía. */
export function isPeriodRunningOn(period, today) {
  const day = text(today);
  if (!day) return false;
  return lowerBound(period) <= day && day <= upperBound(period);
}

/** Giai đoạn mặc định khi người dùng mở áp dụng lại tay: đang chạy nếu có, không thì giai đoạn mới nhất. */
export function defaultReapplyPeriod(periods, today) {
  const ordered = sortPeriodsNewestFirst(periods);
  return ordered.find((period) => isPeriodRunningOn(period, today)) ?? ordered[0] ?? null;
}

/** Khoảng lọc re-apply của một giai đoạn; biên mở được bỏ khỏi request thay vì bịa một ngày. */
export function reapplyScopeOfPeriod(period) {
  const scope = {};
  const from = text(period?.effective_from);
  const to = text(period?.effective_to);
  if (from) scope.from = from;
  if (to) scope.to = to;
  return scope;
}

/** Nhãn trạng thái của một mục tổng quan; partial tách theo chiều thiếu người. */
export function stateLabel({ state, missing } = {}) {
  if (state === "partial") {
    if (missing === "import") return copy.states.partialImport;
    if (missing === "export") return copy.states.partialExport;
    return copy.strip.partial;
  }
  return copy.states[state] ?? "";
}

const STATE_TONES = Object.freeze({
  assigned: "success",
  pending: "warning",
  review: "warning",
  not_required: "neutral",
  partial: "warning",
  conflict: "destructive",
  expired: "neutral",
});

export const isServiceOnlyMst = (item) => item?.state === "not_required" || item?.state === "review";

/** Tông huy hiệu trạng thái theo token ds-* (design 6.5). */
export function stateTone(state) {
  return STATE_TONES[state] ?? "neutral";
}

const personsOf = (period) => (period ? [period.person_import, period.person_export] : []);

const periodsOf = (item) => [item?.current, item?.latest].filter(Boolean);

const searchText = value => normalizeName(value).replace(/đ/g, "d");
const searchBlobOf = (item) =>
  searchText(
    [item?.mst, item?.company, item?.shortName, ...periodsOf(item).flatMap((period) => personsOf(period))].filter(Boolean).join(" "),
  );

// Khớp người: đúng chuỗi như trước; khi có memberKeyOf (bản đồ tên/bí danh -> khóa nhân viên chuẩn)
// thì hai tên khác nhau vẫn khớp nếu cùng trỏ về một nhân viên — vd tờ khai ghi "Hà bé" còn nhân
// viên là "Đặng Thu Hà". Chỉ khớp khi cả hai phía cùng phân giải được, tránh khớp bừa tên lạ.
const matchesPerson = (item, staff, memberKeyOf) =>
  periodsOf(item).some((period) =>
    personsOf(period).some((name) => {
      if (name === staff) return true;
      if (!memberKeyOf) return false;
      const personKey = memberKeyOf(name);
      const staffKey = memberKeyOf(staff);
      return Boolean(personKey) && personKey === staffKey;
    }),
  );

const matchesTeam = (item, team) => periodsOf(item).some((period) => period.team === team);

const utcDay = (isoText) => {
  const [year, month, day] = String(isoText ?? "").slice(0, 10).split("-").map(Number);
  return Date.UTC(year, month - 1, day);
};

/**
 * Lọc các mục tổng quan theo bộ lọc thanh công cụ. Giá trị rỗng/thiếu nghĩa là không lọc chiều đó.
 * `q` khớp chuỗi con không phân biệt hoa thường/dấu (normalizeName) trên MST, công ty, tên người phụ trách;
 * `staff`/`team` khớp chính xác theo người/tổ của giai đoạn hiện tại hoặc mới nhất; `changed` ('7'/'30')
 * giữ mục có lastChangedAt trong N ngày tính tới `today` (yyyy-mm-dd), kể cả mốc đúng N ngày trước.
 */
export function filterItems(items, filters = {}, today = "", memberKeyOf = null) {
  const list = Array.isArray(items) ? items : [];
  const state = text(filters.state);
  const query = searchText(filters.q ?? "");
  const staff = text(filters.staff);
  const team = text(filters.team);
  const origin = text(filters.origin);
  const changedDays = Number(filters.changed);
  const hasChanged = (filters.changed === "7" || filters.changed === "30") && Number.isFinite(changedDays);
  const todayUtc = utcDay(today);

  return list.filter((item) => {
    if (state && item?.state !== state) return false;
    if (query && !searchBlobOf(item).includes(query)) return false;
    if (staff && !matchesPerson(item, staff, memberKeyOf)) return false;
    if (team && !matchesTeam(item, team)) return false;
    if (origin && item?.origin !== origin) return false;
    if (hasChanged) {
      if (!item?.lastChangedAt) return false;
      const diffDays = Math.round((todayUtc - utcDay(item.lastChangedAt)) / DAY_MS);
      if (!Number.isFinite(diffDays) || diffDays < 0 || diffDays > changedDays) return false;
    }
    return true;
  });
}
