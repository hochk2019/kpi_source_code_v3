// Tach diem mot to khai thanh 3 phan (co ban + muc hang / giay phep / C/O) bang phuong phap
// hieu so: chay lai computeKPI tren ban sao cua row da rong tung nhom truong. Khong copy cong thuc.
// Danh sach truong da doi chieu voi computeKPI trong src/lib/rules.js (ghi trong progress.md muc D9).

const LICENSE_FIELDS = [
  "licenseCodes",
  "licenseSourceCodes",
  "licenseExcludedCodes",
  "licenses",
  "license_count",
  "licenseManualCount",
  "manual_license_count",
  "licensesList",
  "licenseReconciled",
  "so_luong_gp",
  "soLuongGiayPhep",
  "__raw", // computeKPI chi doc __raw de fallback parse giay phep; bo luon tranh so dem song lai
];

const CO_FIELDS = ["has_co", "hasCO", "co", "co_line_count", "coLines", "co_codes"];

// readCoLineCount (packages/domain/src/co.js) quet khoa cua row theo dang chuan hoa
// (chu thuong, bo gach duoi). Bo moi khoa cua row khop mot trong cac dang nay.
const CO_KEY_NORMALIZED = new Set([
  "colinecount",
  "colines",
  "coline",
  "coitems",
  "coitem",
  "cocount",
  "codong",
  "donghangapco",
  "donghangco",
  "sodongco",
  "sodongapco",
]);

function normalizeKey(key) {
  return String(key).toLowerCase().replace(/_/g, "");
}

function stripFields(row, fields, dropCoPatternKeys) {
  const copy = { ...row };
  for (const field of fields) delete copy[field];
  if (dropCoPatternKeys) {
    for (const key of Object.keys(copy)) {
      if (CO_KEY_NORMALIZED.has(normalizeKey(key))) delete copy[key];
    }
  }
  return copy;
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

export function breakdownScore(row, rule, computeKPI) {
  const total = computeKPI(row, rule);
  const withoutLicenses = computeKPI(stripFields(row, LICENSE_FIELDS, false), rule);
  const withoutCo = computeKPI(stripFields(row, CO_FIELDS, true), rule);
  const licenses = total - withoutLicenses;
  const co = total - withoutCo;
  return {
    total: round2(total),
    licenses: round2(licenses),
    co: round2(co),
    baseAndItems: round2(total - licenses - co),
  };
}
