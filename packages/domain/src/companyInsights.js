import { normalizeStr, toISODate, isExportDecl } from "./reportingLegacySupport.js";

const FIELD_FALLBACKS = {
  mst: ["mst", "ma_so_thue"],
  name: ["cong_ty", "congTy", "customer", "ten_cong_ty"],
  date: ["date", "raw_date", "rawDate", "ngay", "ngay_dang_ky", "date_created"],
  loaiHinh: ["loai_hinh", "loaiHinh", "loai_hinh_tm"],
  kpi: ["kpi"],
  soTk: ["so_tk", "soToKhai", "so_tk_tm"],
  channel: ["customs_channel", "luong"],
  agency: ["agency_text", "dai_ly"],
  office: ["ma_hq", "customs_office_code"],
};

const DAY_TIMELINE_MAX_DAYS = 62;

function rankCounts(map, keyName) {
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))
    .map(([key, decls]) => ({ [keyName]: key, decls }));
}

const CHANNELS = ["xanh", "vang", "do"];

function monthKeysEndingAt(toISO, count = 12) {
  const year = Number(toISO.slice(0, 4));
  const month = Number(toISO.slice(5, 7));
  const keys = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(year, month - 1 - offset, 1));
    keys.push(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return keys;
}

function mostFrequent(values) {
  const counts = new Map();
  for (const value of values) if (value) counts.set(value, (counts.get(value) || 0) + 1);
  let best = "";
  let bestCount = 0;
  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

const within = (date, range) => Boolean(range) && date >= range.from && date <= range.to;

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
    previousOnly: [],
  };
}

/**
 * buildCompanyInsights(rows, { from, to, fields?, companyKpi? })
 * rows: toan bo rows to khai (khong loc theo ky) — can toan bo de xac dinh
 * isNew (ngay som nhat cua MST nam trong ky).
 * fields: map ten truong tuy chon { mst, name, date, loaiHinh, kpi, soTk }.
 * companyKpi: map mst -> diem KPI tu read model bao cao (du phong khi row khong co kpi).
 */
export function buildCompanyInsights(rows, { from, to, fields, companyKpi, comparison, previous } = {}) {
  if (!Array.isArray(rows) || rows.length === 0) return emptyInsights();
  const fromISO = toISODate(from);
  const toISO = toISODate(to);
  if (!fromISO || !toISO) return emptyInsights();
  // spec company-view-redo T2: comparison = kỳ so sánh (cùng số ngày), previous = cả kỳ liền trước.
  const sameRange = comparison && toISODate(comparison.from) && toISODate(comparison.to)
    ? { from: toISODate(comparison.from), to: toISODate(comparison.to) } : null;
  const fullRange = previous && toISODate(previous.from) && toISODate(previous.to)
    ? { from: toISODate(previous.from), to: toISODate(previous.to) } : null;
  const compare = Boolean(sameRange && fullRange);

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
      channel: normalizeStr(readField(row, "channel", fields)).toLowerCase(),
      agency: normalizeStr(readField(row, "agency", fields)),
      office: normalizeStr(readField(row, "office", fields)).toUpperCase(),
    });
  }

  const companies = [];
  const loaiHinhMap = new Map();
  let importCount = 0;
  let exportCount = 0;

  const previousOnly = [];
  const months = compare ? monthKeysEndingAt(toISO) : [];
  // Theo ngày chỉ khi kỳ ≤ 62 ngày (như mốc thời gian chi cục) để dữ liệu gửi về không phình to.
  const dayTimeline = (Date.parse(`${toISO}T00:00:00Z`) - Date.parse(`${fromISO}T00:00:00Z`)) / 86400000 + 1 <= DAY_TIMELINE_MAX_DAYS;
  for (const entry of byMst.values()) {
    const inPeriod = entry.entries.filter((item) => item.date >= fromISO && item.date <= toISO);
    if (inPeriod.length === 0) {
      const prevEntries = compare ? entry.entries.filter((item) => within(item.date, fullRange)) : [];
      if (prevEntries.length) {
        previousOnly.push({
          mst: entry.mst,
          name: entry.name || entry.mst,
          prevFull: prevEntries.length,
          prevSame: entry.entries.filter((item) => within(item.date, sameRange)).length,
          lastDate: prevEntries.reduce((last, item) => (item.date > last ? item.date : last), ""),
          agency: mostFrequent(prevEntries.map((item) => item.agency)),
        });
      }
      continue;
    }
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
    if (compare) {
      const prevFull = entry.entries.filter((item) => within(item.date, fullRange)).length;
      company.prevSame = entry.entries.filter((item) => within(item.date, sameRange)).length;
      company.prevFull = prevFull;
      company.lastBefore = entry.entries.reduce((last, item) => (item.date < fromISO && item.date > last ? item.date : last), "");
      company.status = isNew ? "new" : prevFull === 0 ? "back" : "";
      company.channels = { xanh: 0, vang: 0, do: 0, chua: 0 };
      for (const item of inPeriod) company.channels[CHANNELS.includes(item.channel) ? item.channel : "chua"] += 1;
      company.agency = mostFrequent(inPeriod.map((item) => item.agency));
      const perMonth = new Map();
      for (const item of entry.entries) perMonth.set(item.date.slice(0, 7), (perMonth.get(item.date.slice(0, 7)) || 0) + 1);
      company.monthly = months.map((key) => ({ key, decls: perMonth.get(key) || 0 }));
      // Chi tiết trong kỳ cho tab Theo doanh nghiệp khi trang không tải từng dòng tờ khai.
      const types = new Map();
      const offices = new Map();
      const days = new Map();
      let imports = 0;
      for (const item of inPeriod) {
        types.set(item.loaiHinh || "?", (types.get(item.loaiHinh || "?") || 0) + 1);
        offices.set(item.office, (offices.get(item.office) || 0) + 1);
        if (dayTimeline) days.set(item.date, (days.get(item.date) || 0) + 1);
        if (!isExportDecl(item.soTk, item.loaiHinh)) imports += 1;
      }
      company.types = rankCounts(types, "code");
      company.offices = rankCounts(offices, "maHq");
      company.imports = imports;
      company.exports = inPeriod.length - imports;
      company.days = [...days.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, decls]) => ({ date, decls }));
    }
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
    previousOnly: previousOnly.sort((a, b) => (b.prevFull !== a.prevFull ? b.prevFull - a.prevFull : a.name.localeCompare(b.name, "vi"))),
  };
}
