// Đọc/ghi tham số URL của tab Gán MST (design 6.3). Ghi bằng history.replaceState, giữ nguyên mọi
// tham số ngoài (tab, section...); giá trị trùng mặc định không xuất hiện trong URL. Giá trị hợp lệ
// không bao giờ bị ghi đè: ghi một chiều không đụng tới các chiều khác.

const MST_TAB_VALUES = new Set(["mst", "hq", "machines", "customers", "signals"]);
const MST_VIEW_VALUES = new Set(["profile", "history"]);
const STATE_VALUES = new Set(["pending", "partial", "expired", "conflict", "assigned", "not_required", "review"]);
const ORIGIN_VALUES = new Set(["import", "manual"]);
const CHANGED_VALUES = new Set(["7", "30"]);

// handoverTo/handoverFrom: link "Mở Gán MST" của dialog Xử lý lệch (ecus-operator-attribution design 6.3).
const MANAGED_PARAMS = ["mstTab", "q", "state", "staff", "team", "origin", "changed", "page", "mst", "mstView", "agency", "handoverTo", "handoverFrom"];
const YMD = /^\d{4}-\d{2}-\d{2}$/;

const oneOf = (value, allowed) => (allowed.has(value) ? value : "");

const pageOf = (raw) => {
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : 1;
};

const normalizeState = (state) => ({
  mstTab: MST_TAB_VALUES.has(state?.mstTab) ? state.mstTab : "mst",
  q: typeof state?.q === "string" ? state.q : "",
  state: oneOf(state?.state, STATE_VALUES),
  staff: typeof state?.staff === "string" ? state.staff : "",
  team: typeof state?.team === "string" ? state.team : "",
  origin: oneOf(state?.origin, ORIGIN_VALUES),
  changed: oneOf(state?.changed, CHANGED_VALUES),
  page: pageOf(state?.page),
  mst: typeof state?.mst === "string" ? state.mst : "",
  mstView: state?.mst && MST_VIEW_VALUES.has(state.mstView) ? state.mstView : "assignment",
  agency: state?.agency === "new" ? "new" : "",
  handoverTo: typeof state?.handoverTo === "string" ? state.handoverTo.trim() : "",
  handoverFrom: typeof state?.handoverFrom === "string" && YMD.test(state.handoverFrom) ? state.handoverFrom : "",
});

/** Đọc trạng thái từ chuỗi query; tham số thiếu/giá trị lạ nhận mặc định (state lạ bị loại). */
export function readMstPeriodsUrlState(search) {
  const params = new URLSearchParams(typeof search === "string" ? search : "");
  return normalizeState({
    mstTab: params.get("mstTab") ?? "mst",
    q: params.get("q") ?? "",
    state: params.get("state") ?? "",
    staff: params.get("staff") ?? "",
    team: params.get("team") ?? "",
    origin: params.get("origin") ?? "",
    changed: params.get("changed") ?? "",
    page: params.get("page") ?? "1",
    mst: params.get("mst") ?? "",
    mstView: params.get("mstView"),
    agency: params.get("agency") ?? "",
    handoverTo: params.get("handoverTo") ?? "",
    handoverFrom: params.get("handoverFrom") ?? "",
  });
}

const serialize = (search, state) => {
  const params = new URLSearchParams(search);
  for (const key of MANAGED_PARAMS) params.delete(key);
  if (state.mstTab !== "mst") params.set("mstTab", state.mstTab);
  if (state.q) params.set("q", state.q);
  if (state.state) params.set("state", state.state);
  if (state.staff) params.set("staff", state.staff);
  if (state.team) params.set("team", state.team);
  if (state.origin) params.set("origin", state.origin);
  if (state.changed) params.set("changed", state.changed);
  if (state.page > 1) params.set("page", String(state.page));
  if (state.mst) params.set("mst", state.mst);
  if (state.mstView !== "assignment") params.set("mstView", state.mstView);
  if (state.agency) params.set("agency", state.agency);
  if (state.handoverTo) params.set("handoverTo", state.handoverTo);
  if (state.handoverFrom) params.set("handoverFrom", state.handoverFrom);
  const query = params.toString();
  return query ? `?${query}` : "";
};

/** Gộp `patch` vào trạng thái đang có trong URL rồi replaceState; trả trạng thái sau khi gộp. */
export function writeMstPeriodsUrlState(patch) {
  const { pathname, search, hash } = window.location;
  const current = readMstPeriodsUrlState(search);
  if (Object.hasOwn(patch, "mst") && patch.mst !== current.mst) current.mstView = "assignment";
  const next = normalizeState({ ...current, ...patch });
  window.history.replaceState(window.history.state, "", `${pathname}${serialize(search, next)}${hash}`);
  return next;
}
