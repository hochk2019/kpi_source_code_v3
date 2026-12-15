import { rangeDates } from "../adminFormat.js";

// admin-area-upgrade D2 (design 2.4): bo loc cua muc Nhat ky tren URL — q/area/actor/range
// (today/7d mac dinh/30d/custom), from/to chi di kem custom. Doc mot lan luc mo, ghi bang
// replaceState de khong them vao lich su trinh duyet.

export const RANGE_IDS = ["today", "7d", "30d", "custom"];

export function readParams() {
  return new URLSearchParams(window.location.search);
}

export function writeParams(updates) {
  const params = readParams();
  for (const [key, value] of Object.entries(updates)) {
    if (value === null || value === undefined || value === "") {
      params.delete(key);
    } else {
      params.set(key, value);
    }
  }
  window.history.replaceState(
    window.history.state,
    "",
    `${window.location.pathname}?${params.toString()}${window.location.hash || ""}`,
  );
}

export function initialFilters() {
  const params = readParams();
  const range = params.get("range");
  return {
    q: params.get("q") || "",
    area: params.get("area") || "",
    actor: params.get("actor") || "",
    range: RANGE_IDS.includes(range) ? range : "7d",
    from: params.get("from") || "",
    to: params.get("to") || "",
  };
}

/** Bo loc -> cap khoa viet len URL; null nghia la xoa khoa do (mac dinh khong ghi). */
export function filtersToUrl(filters) {
  return {
    q: filters.q || null,
    area: filters.area || null,
    actor: filters.actor || null,
    range: filters.range === "7d" ? null : filters.range,
    from: filters.range === "custom" ? filters.from || null : null,
    to: filters.range === "custom" ? filters.to || null : null,
  };
}

/** Bo loc -> tham so gui API: range today/7d/30d tinh ra from/to theo gio Viet Nam. */
export function filtersToQuery(filters) {
  const dates = rangeDates(filters.range, { from: filters.from, to: filters.to });
  return {
    q: filters.q || undefined,
    area: filters.area || undefined,
    actor: filters.actor || undefined,
    from: dates.from,
    to: dates.to,
  };
}

/** Co it nhat mot bo loc khac mac dinh khong (dieu kien hien nut "Xoa bo loc"). */
export function hasActiveFilter(filters) {
  return Boolean(filters.q || filters.area || filters.actor || filters.range !== "7d");
}
