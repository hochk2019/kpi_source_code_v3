// Đọc/ghi tham số URL của trang Tờ khai (design 7.2), mẫu point-slips/model/urlState.js.
// Ghi bằng history.replaceState, giữ nguyên mọi tham số ngoài; giá trị mặc định không ghi.
// Legacy một lần lúc mount: noStaff=1/noTeam=1/needsReconcile=1 gộp vào flags và bị xóa khỏi URL.

const RANGE_VALUES = new Set(["month", "custom", "all"]);
const KIND_VALUES = new Set(["import", "export"]);
const SORT_VALUES = new Set([
  "date_desc", "date_asc", "soTk_desc", "soTk_asc", "company_asc", "company_desc",
  "staff_asc", "staff_desc", "items_desc", "items_asc",
]);
const FLAG_VALUES = new Set([
  "noStaff",
  "noTeam",
  "stale",
  "late",
  "reviewed",
  "unreviewed",
  "co",
  "duplicate",
  "mismatch",
  "pendingMachine",
]);
const SIZE_VALUES = new Set([25, 50, 100, 200]);
const DTAB_VALUES = new Set(["info", "kpi", "history"]);
const MONTH_PATTERN = /^\d{4}-\d{2}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const MANAGED_PARAMS = [
  "range", "month", "from", "to", "q", "staff", "team", "type", "kind", "flags",
  "deleted", "sort", "page", "size", "decl", "dtab", "hq",
];
// Tham số của trang cũ: đọc một lần lúc mount rồi xóa hẳn khỏi URL (design 7.2).
const LEGACY_PARAMS = ["noStaff", "noTeam", "needsReconcile"];
// Chạm một trong các khóa này nghĩa là đổi kỳ/tìm kiếm/bộ lọc: page về 1.
const FILTER_KEYS = new Set([
  "range", "month", "from", "to", "q", "staff", "team", "type", "kind", "flags", "deleted", "sort", "hq",
]);

const text = (value) => (typeof value === "string" ? value.trim() : "");
const monthOf = (value) => {
  const candidate = text(value);
  if (!MONTH_PATTERN.test(candidate)) return "";
  const mm = Number(candidate.slice(5, 7));
  return mm >= 1 && mm <= 12 ? candidate : "";
};
const dateOf = (value) => (DATE_PATTERN.test(text(value)) ? text(value) : "");

const flagsOf = (value) => {
  const seen = [];
  for (const part of text(value).split(",")) {
    const name = part.trim();
    if (FLAG_VALUES.has(name) && !seen.includes(name)) seen.push(name);
  }
  return seen.join(",");
};

const mergeFlags = (current, additions) => {
  const merged = [];
  for (const name of [...current.split(","), ...additions]) {
    if (name && !merged.includes(name)) merged.push(name);
  }
  return merged.join(",");
};

// spec hq-office-stats design 6: mã chi cục viết hoa; sentinel __none__ (tờ trống chi cục)
// không bị viết hoa — y hệt chuẩn hoá phía máy chủ để option của select khớp giá trị.
const hqOf = (value) => {
  const raw = text(value);
  return raw.toLowerCase() === "__none__" ? "__none__" : raw.toUpperCase();
};

const normalizeState = (state) => ({
  range: RANGE_VALUES.has(state?.range) ? state.range : "month",
  month: monthOf(state?.month),
  from: dateOf(state?.from),
  to: dateOf(state?.to),
  q: typeof state?.q === "string" ? state.q : "",
  staff: typeof state?.staff === "string" ? state.staff : "",
  team: typeof state?.team === "string" ? state.team : "",
  type: typeof state?.type === "string" ? state.type : "",
  hq: hqOf(state?.hq),
  kind: KIND_VALUES.has(state?.kind) ? state.kind : "",
  flags: flagsOf(state?.flags),
  deleted: state?.deleted === "1" ? "1" : "",
  sort: SORT_VALUES.has(state?.sort) ? state.sort : "date_desc",
  page: Number.isInteger(Number(state?.page)) && Number(state?.page) >= 1 ? Number(state.page) : 1,
  size: SIZE_VALUES.has(Number(state?.size)) ? Number(state.size) : 50,
  decl: typeof state?.decl === "string" ? state.decl : "",
  dtab: DTAB_VALUES.has(state?.dtab) ? state.dtab : "info",
});

/** Đọc trạng thái từ chuỗi query; tham số thiếu/giá trị lạ nhận mặc định.
 *  Legacy noStaff=1/noTeam=1/needsReconcile=1 gộp thành flags noStaff/noTeam/stale. */
export function readDeclarationsUrlState(search) {
  const params = new URLSearchParams(typeof search === "string" ? search : "");
  const legacy = [];
  if (params.get("noStaff") === "1") legacy.push("noStaff");
  if (params.get("noTeam") === "1") legacy.push("noTeam");
  if (params.get("needsReconcile") === "1") legacy.push("stale");
  const state = normalizeState({
    range: params.get("range") ?? "",
    month: params.get("month") ?? "",
    from: params.get("from") ?? "",
    to: params.get("to") ?? "",
    q: params.get("q") ?? "",
    staff: params.get("staff") ?? "",
    team: params.get("team") ?? "",
    type: params.get("type") ?? "",
    hq: params.get("hq") ?? "",
    kind: params.get("kind") ?? "",
    flags: params.get("flags") ?? "",
    deleted: params.get("deleted") ?? "",
    sort: params.get("sort") ?? "",
    page: params.get("page") ?? "",
    size: params.get("size") ?? "",
    decl: params.get("decl") ?? "",
    dtab: params.get("dtab") ?? "",
  });
  if (legacy.length) state.flags = mergeFlags(state.flags, legacy);
  return state;
}

const serialize = (search, state) => {
  const params = new URLSearchParams(search);
  for (const key of [...MANAGED_PARAMS, ...LEGACY_PARAMS]) params.delete(key);
  if (state.range !== "month") params.set("range", state.range);
  if (state.month) params.set("month", state.month);
  if (state.from) params.set("from", state.from);
  if (state.to) params.set("to", state.to);
  if (state.q) params.set("q", state.q);
  if (state.staff) params.set("staff", state.staff);
  if (state.team) params.set("team", state.team);
  if (state.type) params.set("type", state.type);
  if (state.hq) params.set("hq", state.hq);
  if (state.kind) params.set("kind", state.kind);
  if (state.flags) params.set("flags", state.flags);
  if (state.deleted) params.set("deleted", "1");
  if (state.sort !== "date_desc") params.set("sort", state.sort);
  if (state.page > 1) params.set("page", String(state.page));
  if (state.size !== 50) params.set("size", String(state.size));
  if (state.decl) params.set("decl", state.decl);
  if (state.dtab !== "info") params.set("dtab", state.dtab);
  const query = params.toString();
  return query ? `?${query}` : "";
};

/** Gộp `patch` vào trạng thái đang có trong URL rồi replaceState; trả trạng thái sau khi gộp.
 *  Đổi kỳ/tìm kiếm/bộ lọc reset page về 1 trừ khi patch tự chỉ page; mở panel không reset. */
export function writeDeclarationsUrlState(patch) {
  const { pathname, search, hash } = window.location;
  const touchesFilter = Object.keys(patch ?? {}).some((key) => FILTER_KEYS.has(key));
  const merged = { ...readDeclarationsUrlState(search), ...patch };
  if (touchesFilter && patch.page === undefined) merged.page = 1;
  const next = normalizeState(merged);
  window.history.replaceState(window.history.state, "", `${pathname}${serialize(search, next)}${hash}`);
  return next;
}
