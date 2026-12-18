import { diffSlipCatalog as domainDiffSlipCatalog, formatSlipPoints } from "../../../../packages/domain/src/slipCatalog.js";
import { SLIP_GROUPS } from "../../../../packages/domain/src/slipPoints.js";
import { CATALOG as copy } from "../pointSlipsCopy.js";

// Helper thuần cho giao diện Danh mục loại phiếu (spec slip-type-catalog, design §1, §1.1, §1.2).

export function normalizeCatalogSpaces(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function compareKey(value) {
  return normalizeCatalogSpaces(value).toLowerCase();
}

export function formatCatalogPoints(n, options = {}) {
  return formatSlipPoints(n, options);
}

export function diffSlipCatalog(before, after) {
  if (!before || !after) return [];
  return domainDiffSlipCatalog(before, after);
}

export function formatCatalogDateTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mi = String(date.getMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${date.getFullYear()} ${hh}:${mi}`;
}

export function isValidCatalogUnit(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return false;
  if (value < -1000 || value > 1000) return false;
  const rounded = Math.round(value * 100) / 100;
  return Math.abs(value - rounded) < 1e-9;
}

export function validateGroupName(name, groups, editingKey = null) {
  const clean = normalizeCatalogSpaces(name);
  if (clean.length < 1 || clean.length > 60) {
    return copy.errInvalidGroupName;
  }
  const needle = compareKey(clean);
  const dup = (Array.isArray(groups) ? groups : []).some(
    (g) => g.key !== editingKey && compareKey(g.name) === needle,
  );
  if (dup) return copy.errDuplicateGroupName;
  return "";
}

export function validateTypeName(name, groupKey, types, editingKey = null) {
  const clean = normalizeCatalogSpaces(name);
  if (clean.length < 1 || clean.length > 80) {
    return copy.errInvalidTypeName;
  }
  const needle = compareKey(clean);
  const dup = (Array.isArray(types) ? types : []).some(
    (t) => t.group === groupKey && t.key !== editingKey && compareKey(t.name) === needle,
  );
  if (dup) return copy.errDuplicateTypeName;
  return "";
}

export function parseUnitInput(raw) {
  if (raw === null || raw === undefined) return Number.NaN;
  const text = String(raw).trim().replace(",", ".");
  if (!text) return Number.NaN;
  return Number(text);
}

export function validateTypeDraft({ name, group, unitRaw, extraUnitRaw = null, kind = "quantity" }, types, editingKey = null) {
  const nameError = validateTypeName(name, group, types, editingKey);
  let unitError = "";
  let extraUnitError = "";
  if (kind === "quantity") {
    const unit = parseUnitInput(unitRaw);
    if (!isValidCatalogUnit(unit)) {
      unitError = copy.errInvalidUnit;
    }
    if (extraUnitRaw !== null && extraUnitRaw !== undefined && String(extraUnitRaw).trim() !== "") {
      const extraUnit = parseUnitInput(extraUnitRaw);
      if (!isValidCatalogUnit(extraUnit)) {
        extraUnitError = copy.errInvalidUnit;
      }
    }
  }
  return {
    nameError,
    unitError,
    extraUnitError,
    valid: !nameError && !unitError && !extraUnitError,
  };
}

export function cloneCatalog(catalog) {
  if (!catalog || typeof catalog !== "object") {
    return { version: 0, savedAt: null, savedBy: null, groups: [], types: [] };
  }
  return {
    version: Number(catalog.version) || 0,
    savedAt: catalog.savedAt ?? null,
    savedBy: catalog.savedBy ?? null,
    groups: Array.isArray(catalog.groups) ? catalog.groups.map((g) => ({ ...g })) : [],
    types: Array.isArray(catalog.types)
      ? catalog.types.map((t) => ({ ...t, aliases: Array.isArray(t.aliases) ? [...t.aliases] : [] }))
      : [],
  };
}

export function createCustomKey(prefix) {
  const id = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${id}`;
}

export function isCatalogTypeModified(before, afterType) {
  if (!before || !afterType) return false;
  const prev = (before.types ?? []).find((t) => t.key === afterType.key);
  if (!prev) return true;
  return (
    prev.name !== afterType.name
    || prev.group !== afterType.group
    || prev.unit !== afterType.unit
    || prev.extraUnit !== afterType.extraUnit
    || prev.status !== afterType.status
    || prev.order !== afterType.order
    || prev.needsDeclaration !== afterType.needsDeclaration
    || prev.fault !== afterType.fault
    || prev.noteRequired !== afterType.noteRequired
  );
}

/** Chuyển danh sách `types` của GET /page thành các nhóm theo thứ tự; fallback SLIP_GROUPS khi rỗng. */
export function groupsFromPageTypes(types, { includeArchived = false, keepOptionKey = "" } = {}) {
  const list = Array.isArray(types) ? types : [];
  if (list.length === 0) {
    return SLIP_GROUPS.map((group) => ({
      key: group.key,
      label: group.label,
      options: [...group.options],
    }));
  }
  const map = new Map();
  for (const type of list) {
    if (!type || !type.optionKey) continue;
    const isArchived = type.status === "archived";
    if (!includeArchived && isArchived && type.optionKey !== keepOptionKey) continue;
    const groupKey = type.group || "other";
    const fallbackGroup = SLIP_GROUPS.find((g) => g.key === groupKey);
    const groupLabel = type.groupLabel || fallbackGroup?.label || groupKey;
    if (!map.has(groupKey)) {
      map.set(groupKey, { key: groupKey, label: groupLabel, options: [] });
    }
    map.get(groupKey).options.push({
      ...type,
      label: type.label || type.name || type.optionKey,
      name: type.name || type.label || type.optionKey,
      group: groupKey,
      groupLabel,
      noteAlways: Boolean(type.noteAlways ?? type.noteRequired),
      hasExtra: Boolean(type.hasExtra ?? (type.extraUnit !== null && type.extraUnit !== undefined)),
    });
  }
  return [...map.values()].filter((g) => g.options.length > 0);
}
