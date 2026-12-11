// Tham số không đi vào bộ lọc đã lưu (design 7.7: trừ page, decl, dtab).
const PRESET_EXCLUDED_KEYS = new Set(["page", "decl", "dtab"]);

export function presetFiltersFromParams(urlParams = {}) {
  const filters = {};
  for (const [key, value] of Object.entries(urlParams)) {
    if (PRESET_EXCLUDED_KEYS.has(key)) continue;
    if (value === "" || value === null || value === undefined) continue;
    filters[key] = value;
  }
  return filters;
}

// Khoa loc nao khong co trong preset thi reset ve rong khi ap — "ap dung no khoi phuc bo loc".
const PRESET_RESET_KEYS = ["range", "month", "from", "to", "q", "staff", "team", "type", "hq", "kind", "flags", "deleted", "sort"];

export function buildPresetApplyPatch(filters = {}) {
  const patch = { page: "" };
  for (const key of PRESET_RESET_KEYS) patch[key] = "";
  return { ...patch, ...filters };
}
