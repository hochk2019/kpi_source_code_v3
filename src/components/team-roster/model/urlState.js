// Đọc/ghi tham số URL của trang Tổ đội (design 6.8), mẫu mst-periods/model/urlState.js.
// Ghi bằng history.replaceState, giữ nguyên tab và mọi tham số ngoài; giá trị mặc định không ghi.

const PANEL_VALUES = new Set(["attention", "history"]);
const MANAGED_PARAMS = ["q", "left", "panel", "member"];

const normalizeState = (state) => ({
  q: typeof state?.q === "string" ? state.q : "",
  left: state?.left === true || state?.left === "1",
  panel: PANEL_VALUES.has(state?.panel) ? state.panel : "",
  member: typeof state?.member === "string" ? state.member : "",
});

/** Đọc trạng thái từ chuỗi query; tham số thiếu/giá trị lạ nhận mặc định. */
export function readTeamRosterUrlState(search) {
  const params = new URLSearchParams(typeof search === "string" ? search : "");
  return normalizeState({
    q: params.get("q") ?? "",
    left: params.get("left") ?? "",
    panel: params.get("panel") ?? "",
    member: params.get("member") ?? "",
  });
}

const serialize = (search, state) => {
  const params = new URLSearchParams(search);
  for (const key of MANAGED_PARAMS) params.delete(key);
  if (state.q) params.set("q", state.q);
  if (state.left) params.set("left", "1");
  if (state.panel) params.set("panel", state.panel);
  if (state.member) params.set("member", state.member);
  const query = params.toString();
  return query ? `?${query}` : "";
};

/** Gộp `patch` vào trạng thái đang có trong URL rồi replaceState; trả trạng thái sau khi gộp. */
export function writeTeamRosterUrlState(patch) {
  const { pathname, search, hash } = window.location;
  const next = normalizeState({ ...readTeamRosterUrlState(search), ...patch });
  window.history.replaceState(window.history.state, "", `${pathname}${serialize(search, next)}${hash}`);
  return next;
}
