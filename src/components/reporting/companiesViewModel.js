// Pure helpers cho view "Theo doanh nghiệp" (spec report-page-upgrade task D3).
// Không import React — input truyền vào, output trả ra, không mutate.
// Các hàm buildCompanyRows/filterCompanyRows/COMPANY_TABLE_SORT_KEYS được chuyển
// nguyên trạng từ staffViewModel.js khi chế độ doanh nghiệp tách thành view riêng.

import { normalizeName } from "@/lib/store.js";

export const COMPANY_TABLE_SORT_KEYS = ["cong_ty", "mst", "staff", "decls", "kpi", "isNew"];

function text(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function normalized(value) {
  return normalizeName(value);
}

function finiteNumber(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function numberOrNull(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function roundPoints(value) {
  return Math.round(value * 10) / 10;
}

function companyIdentity(row) {
  const mst = text(row?.mst);
  if (mst) return `mst:${normalized(mst)}`;
  const company = text(row?.cong_ty);
  if (company) return `company:${normalized(company)}`;
  return "";
}

function companyDisplayName(row) {
  return text(row?.cong_ty) || text(row?.name) || text(row?.mst);
}

function isStaffContainer(row) {
  return Array.isArray(row?.rows) || Array.isArray(row?.companies);
}

// Lấy các dòng doanh nghiệp của một staff. Khi rows chi tiết có dữ liệu thì rows
// là nguồn chính; companies đã gom sẵn chỉ là fallback để tránh đếm trùng.
function companyFactsForStaff(staff) {
  const detailRows = Array.isArray(staff?.rows) ? staff.rows : [];
  const detailFacts = detailRows
    .filter((row) => companyIdentity(row))
    .map((row) => ({ row, aggregate: false }));
  if (detailFacts.length) return detailFacts;

  const companyRows = Array.isArray(staff?.companies) ? staff.companies : [];
  return companyRows
    .filter((row) => companyIdentity(row))
    .map((row) => ({ row, aggregate: true }));
}

function uniquePush(list, value) {
  if (value && !list.includes(value)) list.push(value);
}

function looksLikeAggregateCompanyRow(row) {
  if (!row || typeof row !== "object") return false;
  if (row.so_tk || row.date) return false;
  return numberOrNull(row.decls) !== null;
}

function collectCompanySourceEntries(rows) {
  const entries = [];
  const safeRows = Array.isArray(rows) ? rows : [];

  for (const item of safeRows) {
    if (!item) continue;
    if (isStaffContainer(item)) {
      for (const fact of companyFactsForStaff(item)) {
        entries.push({ source: fact.row, parent: item, aggregate: fact.aggregate });
      }
      continue;
    }
    if (!companyIdentity(item)) continue;
    entries.push({ source: item, parent: null, aggregate: looksLikeAggregateCompanyRow(item) });
  }

  return entries;
}

function buildInsightLookup(companyInsights) {
  if (!companyInsights || !Array.isArray(companyInsights.companies)) return null;
  const lookup = new Map();
  for (const row of companyInsights.companies) {
    const mst = text(row?.mst);
    const name = text(row?.name);
    if (mst) lookup.set(`mst:${normalized(mst)}`, row?.isNew === true);
    if (name) lookup.set(`company:${normalized(name)}`, row?.isNew === true);
  }
  return lookup;
}

// Gom rows chi tiết của staff thành một row cho mỗi doanh nghiệp.
// companyInsights (read model server) cung cấp cờ isNew; thiếu insights -> null.
export function buildCompanyRows(rows, companyInsights = null) {
  const entries = collectCompanySourceEntries(rows);
  const insightLookup = buildInsightLookup(companyInsights);
  const groups = new Map();

  for (const entry of entries) {
    const source = entry.source;
    const identity = companyIdentity(source);
    if (!identity) continue;

    if (!groups.has(identity)) {
      groups.set(identity, {
        key: identity,
        cong_ty: companyDisplayName(source),
        mst: text(source?.mst),
        staff: "",
        staffNames: [],
        decls: 0,
        kpi: 0,
        isNew: null,
      });
    }

    const group = groups.get(identity);
    if (!group.cong_ty) group.cong_ty = companyDisplayName(source);
    if (!group.mst) group.mst = text(source?.mst);

    const staffName = text(source?.nhan_vien) || text(source?.staff) || text(entry.parent?.name);
    uniquePush(group.staffNames, staffName);

    group.decls += entry.aggregate ? finiteNumber(source?.decls) : 1;
    group.kpi += finiteNumber(source?.kpi);
  }

  return Array.from(groups.values()).map((group) => {
    const matched = insightLookup?.get(group.key);
    return {
      key: group.key,
      cong_ty: group.cong_ty || group.mst,
      mst: group.mst,
      staff: group.staffNames.join(", "),
      decls: group.decls,
      kpi: roundPoints(group.kpi),
      isNew: insightLookup ? matched === true : null,
    };
  });
}

export function filterCompanyRows(rows, { q = "", newOnly = false } = {}) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const base = newOnly ? safeRows.filter((row) => row?.isNew === true) : safeRows;
  const needle = normalized(text(q));
  if (!needle) return base.slice();
  return base.filter((row) => {
    const candidates = [row?.cong_ty, row?.mst, row?.staff];
    return candidates.some((candidate) => normalized(candidate).includes(needle));
  });
}

// Dải 4 chỉ số đầu view Theo doanh nghiệp (design mục 10):
// count = số doanh nghiệp có tờ khai; newCount = lần đầu có tờ khai trong kỳ;
// topFiveShare = % tờ khai của kỳ thuộc 5 doanh nghiệp nhiều nhất (làm tròn 1 thập phân);
// withoutStaff = doanh nghiệp chưa gán nhân viên phụ trách.
export function buildCompanyStrip(rows, totalDecls) {
  const safeRows = Array.isArray(rows) ? rows : [];
  if (!safeRows.length) return { count: 0, newCount: 0, topFiveShare: 0, withoutStaff: 0 };
  const topFive = safeRows
    .map((row) => finiteNumber(row?.decls))
    .sort((a, b) => b - a)
    .slice(0, 5)
    .reduce((sum, value) => sum + value, 0);
  const total = finiteNumber(totalDecls);
  return {
    count: safeRows.length,
    newCount: safeRows.filter((row) => row?.isNew === true).length,
    topFiveShare: total > 0 ? Math.round((topFive / total) * 1000) / 10 : 0,
    withoutStaff: safeRows.filter((row) => !text(row?.staff)).length,
  };
}

// Param new=1 trên URL: chỉ doanh nghiệp mới (design mục 5).
export function parseCompanyNewParam(raw) {
  return raw === "1";
}

export function serializeCompanyNew(value) {
  return value === true ? "1" : null;
}
