import { normalizeAgencyLabel, splitAgencyList } from "../../../../packages/domain/src/agencyLabel.js";
import { planAgencyWrite } from "../../../../packages/domain/src/agencyCatalogRules.js";

const collapse = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const searchText = (value) => normalizeAgencyLabel(collapse(value));

export function filterAgencies(items = [], { query = "", needsReviewOnly = false } = {}) {
  const needle = searchText(query);
  return (Array.isArray(items) ? items : []).filter((item) => {
    if (needsReviewOnly && !item.needsReview) return false;
    if (!needle) return true;
    return [item.label, item.fullName, item.shortName, item.taxCode]
      .some((value) => searchText(value).includes(needle));
  });
}

export function sortAgencies(items = []) {
  return [...(Array.isArray(items) ? items : [])].sort((left, right) =>
    String(left.label ?? "").localeCompare(String(right.label ?? ""), "vi", { sensitivity: "base" }),
  );
}

export function resolveAgencyToken(token, items = []) {
  const raw = collapse(token);
  if (!raw) return null;
  const list = Array.isArray(items) ? items : [];
  const compactTaxCode = raw.replace(/[\s-]+/g, "");
  if (/^\d{10}(\d{3})?$/.test(compactTaxCode)) {
    return list.find((item) => item.taxCode === compactTaxCode) ?? null;
  }
  const normalized = normalizeAgencyLabel(raw);
  return (
    list.find((item) => normalizeAgencyLabel(item.label) === normalized) ??
    list.find((item) => normalizeAgencyLabel(item.shortName) === normalized) ??
    null
  );
}

export function resolveAgencyCell(text, items = []) {
  const labels = [];
  const unknown = [];
  for (const token of splitAgencyList(text)) {
    const item = resolveAgencyToken(token, items);
    if (item) labels.push(item.label);
    else unknown.push(token);
  }
  return { labels, unknown };
}

const withNormalizedLabel = (item) => item && !item.labelNormalized
  ? { ...item, labelNormalized: normalizeAgencyLabel(item.label) }
  : item;

export function validateAgencyForm({ action, values, existing = [], current = null }) {
  return planAgencyWrite({
    action,
    input: values,
    existing: existing.map(withNormalizedLabel),
    current: withNormalizedLabel(current),
  });
}
