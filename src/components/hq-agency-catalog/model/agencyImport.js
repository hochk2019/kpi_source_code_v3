import { computeAgencyLabel, normalizeAgencyLabel } from "../../../../packages/domain/src/agencyLabel.js";
import { planAgencyWrite } from "../../../../packages/domain/src/agencyCatalogRules.js";

const trim = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
const stripDiacritics = (value) => String(value ?? "")
  .replace(/[đĐ]/g, (char) => (char === "Đ" ? "D" : "d"))
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "");
const headerKey = (value) => stripDiacritics(value).toLowerCase().replace(/\s+/g, " ").trim();

const FIELD_ALIASES = {
  taxCode: new Set(["mst", "mst dai ly", "ma so thue"]),
  fullName: new Set(["ten dai ly", "ten cong ty", "ten"]),
  shortName: new Set(["ten viet tat", "viet tat"]),
};

function findCell(row, field) {
  for (const [key, value] of Object.entries(row ?? {})) {
    if (key === "__rowNum__") continue;
    if (FIELD_ALIASES[field].has(headerKey(key))) return value;
  }
  return "";
}

export function extractAgencyImportRows(jsonRows = []) {
  return (Array.isArray(jsonRows) ? jsonRows : [])
    .map((row, index) => {
      const line = Number.isInteger(row?.__rowNum__) ? row.__rowNum__ + 1 : index + 2;
      const taxCode = trim(findCell(row, "taxCode")).replace(/[\s-]+/g, "");
      const fullName = trim(findCell(row, "fullName"));
      const shortName = trim(findCell(row, "shortName"));
      const blank = !taxCode && !fullName && !shortName;
      return blank ? null : { line, taxCode, fullName, shortName };
    })
    .filter(Boolean);
}

const withNormalizedLabel = (item) => item && !item.labelNormalized
  ? { ...item, labelNormalized: normalizeAgencyLabel(item.label) }
  : item;

function matchExisting(input, existing) {
  if (input.taxCode) {
    const byTaxCode = existing.find((item) => item.taxCode === input.taxCode);
    if (byTaxCode) return byTaxCode;
  }
  const label = computeAgencyLabel(input);
  const normalized = normalizeAgencyLabel(label);
  return existing.find((item) => item.labelNormalized === normalized && !trim(item.taxCode)) ?? null;
}

function unchanged(input, current) {
  return trim(input.taxCode) === trim(current.taxCode)
    && trim(input.fullName) === trim(current.fullName)
    && trim(input.shortName) === trim(current.shortName);
}

function projectExisting(input, matched, planned) {
  const value = planned.value;
  return withNormalizedLabel({
    ...(matched ?? {}),
    id: matched?.id ?? `import-${input.line}`,
    taxCode: value.taxCode,
    fullName: value.fullName,
    shortName: value.shortName,
    label: value.label,
    usageCount: matched?.usageCount ?? 0,
  });
}

/** Phân loại thuần các dòng Excel đại lý. Không gọi API, không đoán MST. */
export function classifyAgencyImportRows(rows = [], items = []) {
  const catalogItems = (Array.isArray(items) ? items : []).map(withNormalizedLabel);
  const validationExisting = [...catalogItems];
  const results = [];

  for (const row of Array.isArray(rows) ? rows : []) {
    const input = {
      line: row.line,
      taxCode: trim(row.taxCode).replace(/[\s-]+/g, ""),
      fullName: trim(row.fullName),
      shortName: trim(row.shortName),
    };
    if (!/^\d{10}(\d{3})?$/.test(input.taxCode)) {
      results.push({ ...input, action: "create", status: "error", matched: null, error: "MST đại lý phải có 10 hoặc 13 chữ số.", code: "invalid_request" });
      continue;
    }
    const matched = matchExisting(input, catalogItems);
    const action = matched ? "update" : "create";
    const planned = planAgencyWrite({ action, input, existing: validationExisting, current: matched });
    if (!planned.ok) {
      results.push({ ...input, action, status: "error", matched, error: planned.message, code: planned.code });
      continue;
    }
    const status = matched ? (unchanged(input, matched) ? "unchanged" : "update") : "create";
    results.push({ ...input, action, status, matched, value: planned.value, label: planned.value.label });
    const projected = projectExisting(input, matched, planned);
    const existingIndex = validationExisting.findIndex((item) => item.id === projected.id);
    if (existingIndex >= 0) validationExisting[existingIndex] = projected;
    else validationExisting.push(projected);
  }

  return results;
}

export function summarizeAgencyImport(rows = []) {
  const list = Array.isArray(rows) ? rows : [];
  return {
    total: list.length,
    create: list.filter((row) => row.status === "create").length,
    update: list.filter((row) => row.status === "update").length,
    valid: list.filter((row) => row.status === "create" || row.status === "update").length,
    unchanged: list.filter((row) => row.status === "unchanged").length,
    errors: list.filter((row) => row.status === "error").length,
  };
}
