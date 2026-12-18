import { SLIP_GROUPS } from "../../../../packages/domain/src/slipPoints.js";

// Đọc/ghi tham số URL của trang Điểm cộng trừ (design 5.1), mẫu team-roster/model/urlState.js.
// Ghi bằng history.replaceState, giữ nguyên mọi tham số ngoài; giá trị mặc định không ghi.

const STATUS_VALUES = new Set(["pending", "approved", "rejected"]);
const GROUP_KEYS = new Set(SLIP_GROUPS.map((group) => group.key));
const SYSTEM_OPTION_KEYS = new Set(SLIP_GROUPS.flatMap((group) => group.options.map((option) => option.optionKey)));
const DYNAMIC_CATALOG_KEY = /^(group|custom)-[a-z0-9-]+$/i;
const MONTH_PATTERN = /^\d{4}-\d{2}$/;
const MANAGED_PARAMS = ["month", "q", "status", "team", "group", "staff", "mine", "slip", "new", "ref"];

const isValidGroupFilter = (value) => {
  if (typeof value !== "string" || !value) return false;
  return GROUP_KEYS.has(value) || SYSTEM_OPTION_KEYS.has(value) || DYNAMIC_CATALOG_KEY.test(value);
};

const normalizeState = (state) => ({
  month: MONTH_PATTERN.test(typeof state?.month === "string" ? state.month : "") ? state.month : "",
  q: typeof state?.q === "string" ? state.q : "",
  status: STATUS_VALUES.has(state?.status) ? state.status : "",
  team: typeof state?.team === "string" ? state.team : "",
  group: isValidGroupFilter(state?.group) ? state.group : "",
  staff: typeof state?.staff === "string" ? state.staff : "",
  mine: state?.mine === false || state?.mine === "0" ? false : true,
  slip: typeof state?.slip === "string" ? state.slip : "",
  new: state?.new === true || state?.new === "1",
  ref: typeof state?.ref === "string" ? state.ref : "",
});

/** Đọc trạng thái từ chuỗi query; tham số thiếu/giá trị lạ nhận mặc định. */
export function readPointSlipsUrlState(search) {
  const params = new URLSearchParams(typeof search === "string" ? search : "");
  return normalizeState({
    month: params.get("month") ?? "",
    q: params.get("q") ?? "",
    status: params.get("status") ?? "",
    team: params.get("team") ?? "",
    group: params.get("group") ?? "",
    staff: params.get("staff") ?? "",
    mine: params.get("mine") ?? "",
    slip: params.get("slip") ?? "",
    new: params.get("new") ?? "",
    ref: params.get("ref") ?? "",
  });
}

const serialize = (search, state) => {
  const params = new URLSearchParams(search);
  for (const key of MANAGED_PARAMS) params.delete(key);
  if (state.month) params.set("month", state.month);
  if (state.q) params.set("q", state.q);
  if (state.status) params.set("status", state.status);
  if (state.team) params.set("team", state.team);
  if (state.group) params.set("group", state.group);
  if (state.staff) params.set("staff", state.staff);
  if (!state.mine) params.set("mine", "0");
  if (state.slip) params.set("slip", state.slip);
  if (state.new) params.set("new", "1");
  if (state.ref) params.set("ref", state.ref);
  const query = params.toString();
  return query ? `?${query}` : "";
};

/** Gộp `patch` vào trạng thái đang có trong URL rồi replaceState; trả trạng thái sau khi gộp. */
export function writePointSlipsUrlState(patch) {
  const { pathname, search, hash } = window.location;
  const next = normalizeState({ ...readPointSlipsUrlState(search), ...patch });
  window.history.replaceState(window.history.state, "", `${pathname}${serialize(search, next)}${hash}`);
  return next;
}
