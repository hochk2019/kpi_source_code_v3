// Hàm thuần cho tab Đại lý HQ kiểu "chọn đại lý, xem chi tiết" (spec agency-machine-triage L1).
// Dữ liệu từ GET /api/v4/hq-agencies/catalog/overview.

const fold = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();

const list = (value) => (Array.isArray(value) ? value : []);

export function agencyTotals(agency) {
  const companies = list(agency?.companies);
  return {
    companies: companies.length,
    active: companies.filter((company) => Number(company.d90) > 0).length,
    m0: companies.reduce((sum, company) => sum + (Number(company.m0) || 0), 0),
    m1: companies.reduce((sum, company) => sum + (Number(company.m1) || 0), 0),
  };
}

export function overviewSummary(overview) {
  const agencies = list(overview?.agencies);
  const companies = new Map();
  const agencyCount = new Map();
  for (const agency of agencies) {
    for (const company of list(agency.companies)) {
      companies.set(company.mst, company);
      agencyCount.set(company.mst, (agencyCount.get(company.mst) ?? 0) + 1);
    }
  }
  const active = [...companies.values()].filter((company) => Number(company.d90) > 0).length;
  const top = agencies.map((agency) => ({ label: agency.label, m0: agencyTotals(agency).m0 })).sort((a, b) => b.m0 - a.m0)[0] ?? null;
  return {
    agencyCount: agencies.length,
    notInCatalog: agencies.filter((agency) => !agency.inCatalog).length,
    needsReview: agencies.filter((agency) => agency.needsReview || !agency.inCatalog).length,
    companies: companies.size,
    activeCompanies: active,
    inactiveCompanies: companies.size - active,
    monthTotal: [...companies.values()].reduce((sum, company) => sum + (Number(company.m0) || 0), 0),
    top: top && top.m0 > 0 ? top : null,
    suggestions: list(overview?.suggestions).length,
    multiAgency: [...agencyCount.values()].filter((count) => count > 1).length,
  };
}

export const missingLabels = (overview) => list(overview?.agencies).filter((agency) => !agency.inCatalog).map((agency) => agency.label);

/** filter: "all" | "review" (cần bổ sung hoặc chưa có trong danh mục) | "busy" (có tờ khai tháng này). */
export function filterOverviewAgencies(agencies, { query = "", filter = "all" } = {}) {
  const needle = fold(query).trim();
  return list(agencies).filter((agency) => {
    if (filter === "review" && !(agency.needsReview || !agency.inCatalog)) return false;
    if (filter === "busy" && agencyTotals(agency).m0 <= 0) return false;
    if (!needle) return true;
    const haystack = [agency.label, agency.fullName, agency.taxCode, ...list(agency.companies).flatMap((company) => [company.company, company.mst])]
      .map(fold)
      .join(" ");
    return haystack.includes(needle);
  });
}

export function staffTally(agency) {
  const counts = new Map();
  for (const company of list(agency?.companies)) {
    for (const name of new Set([company.personImport, company.personExport].map((value) => String(value ?? "").trim()).filter(Boolean))) {
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "vi"));
}

/** Nhận định ngắn cho đại lý đang chọn: chưa có trong danh mục, DN không hoạt động, người phụ trách nhiều nhất, máy của đại lý. */
export function agencyInsights(agency) {
  const out = [];
  if (!agency) return out;
  const totals = agencyTotals(agency);
  if (!agency.inCatalog) out.push({ kind: "missing" });
  else if (agency.needsReview) out.push({ kind: "review" });
  if (totals.companies - totals.active > 0) out.push({ kind: "inactive", n: totals.companies - totals.active, total: totals.companies });
  const tally = staffTally(agency);
  if (tally.length && tally[0][1] > 1) out.push({ kind: "staff", name: tally[0][0], n: tally[0][1] });
  if (list(agency.machines).length) out.push({ kind: "machines", machines: list(agency.machines) });
  return out;
}

/** Danh sách đại lý mới của doanh nghiệp sau khi thêm vào / chuyển khỏi / gỡ khỏi đại lý `label`. */
export function agentsAfter(company, label, action, target = "") {
  const others = list(company?.otherAgencies).filter((agent) => fold(agent) !== fold(label));
  const merge = (extra) => (extra && !others.some((agent) => fold(agent) === fold(extra)) ? [...others, extra] : others);
  if (action === "add") return merge(label);
  if (action === "move") return merge(target);
  return others;
}
