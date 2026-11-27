import { normalizeStr, toISODate, isExportDecl } from "@/lib/store.js";

const FIELD_FALLBACKS = {
  mst: ["mst", "ma_so_thue"],
  name: ["cong_ty", "congTy", "customer", "ten_cong_ty"],
  date: ["date", "raw_date", "rawDate", "ngay", "ngay_dang_ky", "date_created"],
  loaiHinh: ["loai_hinh", "loaiHinh", "loai_hinh_tm"],
  kpi: ["kpi"],
  soTk: ["so_tk", "soToKhai", "so_tk_tm"],
};

function readField(row, kind, fields) {
  if (!row || typeof row !== "object") return "";
  const custom = fields?.[kind];
  if (typeof custom === "string" && custom) {
    return row[custom];
  }
  for (const key of FIELD_FALLBACKS[kind]) {
    if (row[key] !== undefined && row[key] !== null && row[key] !== "") {
      return row[key];
    }
  }
  return "";
}

function emptyInsights() {
  return {
    companies: [],
    companyCount: 0,
    newCompanyCount: 0,
    newCompanies: [],
    loaiHinh: [],
    importCount: 0,
    exportCount: 0,
  };
}

/**
 * buildCompanyInsights(rows, { from, to, fields?, companyKpi? })
 * rows: toan bo rows to khai luu trong decl_rows_v1 (khong loc theo ky) —
 * can toan bo de xac dinh isNew (ngay som nhat cua MST nam trong ky).
 * fields: map ten truong tuy chon { mst, name, date, loaiHinh, kpi, soTk }.
 * companyKpi: map mst -> diem KPI tu read model bao cao (du phong khi row khong co kpi).
 */
export function buildCompanyInsights(rows, { from, to, fields, companyKpi } = {}) {
  if (!Array.isArray(rows) || rows.length === 0) return emptyInsights();
  const fromISO = toISODate(from);
  const toISO = toISODate(to);
  if (!fromISO || !toISO) return emptyInsights();

  const byMst = new Map();
  for (const row of rows) {
    const mst = normalizeStr(readField(row, "mst", fields));
    if (!mst) continue;
    const dateISO = toISODate(readField(row, "date", fields));
    if (!dateISO) continue;
    if (!byMst.has(mst)) {
      byMst.set(mst, { mst, name: "", firstDate: dateISO, entries: [] });
    }
    const entry = byMst.get(mst);
    const name = normalizeStr(readField(row, "name", fields));
    if (!entry.name && name) entry.name = name;
    if (dateISO < entry.firstDate) entry.firstDate = dateISO;
    entry.entries.push({
      date: dateISO,
      loaiHinh: normalizeStr(readField(row, "loaiHinh", fields)).toUpperCase(),
      kpi: Number(readField(row, "kpi", fields)),
      soTk: normalizeStr(readField(row, "soTk", fields)),
    });
  }

  const companies = [];
  const loaiHinhMap = new Map();
  let importCount = 0;
  let exportCount = 0;

  for (const entry of byMst.values()) {
    const inPeriod = entry.entries.filter((item) => item.date >= fromISO && item.date <= toISO);
    if (inPeriod.length === 0) continue;
    const isNew = entry.firstDate >= fromISO && entry.firstDate <= toISO;

    let kpi;
    const rowKpi = inPeriod.reduce((sum, item) => sum + (Number.isFinite(item.kpi) ? item.kpi : 0), 0);
    if (inPeriod.some((item) => Number.isFinite(item.kpi))) {
      kpi = rowKpi;
    } else if (companyKpi && Number.isFinite(Number(companyKpi[entry.mst]))) {
      kpi = Number(companyKpi[entry.mst]);
    }

    for (const item of inPeriod) {
      if (item.loaiHinh) {
        loaiHinhMap.set(item.loaiHinh, (loaiHinhMap.get(item.loaiHinh) || 0) + 1);
      }
      if (isExportDecl(item.soTk, item.loaiHinh)) exportCount += 1;
      else importCount += 1;
    }

    const company = {
      mst: entry.mst,
      name: entry.name || entry.mst,
      decls: inPeriod.length,
      isNew,
    };
    if (kpi !== undefined) company.kpi = kpi;
    companies.push(company);
  }

  companies.sort((a, b) => {
    if (b.decls !== a.decls) return b.decls - a.decls;
    return a.name.localeCompare(b.name, "vi");
  });

  const newCompanies = companies
    .filter((company) => company.isNew)
    .map((company) => ({
      mst: company.mst,
      name: company.name,
      firstDate: byMst.get(company.mst).firstDate,
      decls: company.decls,
    }))
    .sort((a, b) => (a.firstDate === b.firstDate
      ? a.name.localeCompare(b.name, "vi")
      : a.firstDate < b.firstDate ? 1 : -1));

  const loaiHinh = [...loaiHinhMap.entries()]
    .map(([code, decls]) => ({ code, decls }))
    .sort((a, b) => (b.decls !== a.decls ? b.decls - a.decls : a.code.localeCompare(b.code)));

  return {
    companies,
    companyCount: companies.length,
    newCompanyCount: newCompanies.length,
    newCompanies,
    loaiHinh,
    importCount,
    exportCount,
  };
}
