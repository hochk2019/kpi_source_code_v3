import { formatYmdDate } from "../rulesEditorCopy.js";

export const scopes = {
  direct: "Khách trực tiếp",
  agency: "Qua một đại lý",
  declaration: "Riêng một tờ khai",
  all: "Mọi tờ của MST",
};

export function exceptionLabels(row) {
  let scope = scopes[row.scope] || "";
  if (row.scope === "agency") scope = [row.agencyName || "Đại lý", row.agencyTaxCode].join(" · ");
  if (row.scope === "declaration") scope = "Tờ " + row.declarationNo;
  if (row.legacyAgency) scope += " · Nhãn cũ " + row.legacyAgency;
  return {
    scope,
    action: row.action === "include" ? "Tính điểm" : "Loại trừ",
    period: row.to ? formatYmdDate(row.from) + " – " + formatYmdDate(row.to) : "Từ " + formatYmdDate(row.from),
    codes: [...(row.codes || [])].sort().join(", "),
  };
}

export function exceptionDiff(exceptions = []) {
  return exceptions.map(row => {
    const { scope, action, period, codes } = exceptionLabels(row);
    return [row.taxCode, scope, action, codes, period, row.reason].join(" · ");
  }).sort().join("\n");
}
