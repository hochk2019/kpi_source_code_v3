// Thống kê tab Điểm cộng trừ (spec report-adjustments-stats, design mục 4).
// Hàm thuần: không mutate đầu vào, điểm làm tròn 2 số lẻ, tỉ lệ 1 số lẻ.
// Chỉ phiếu đã duyệt (D2) đi vào mọi thống kê; "tờ khai lỗi" đếm theo số lượng ghi trên phiếu (D1).
import { ADJUSTMENT_FAULT_BY_CATEGORY } from "../../../../packages/domain/src/kpiAdjustments.js";
import { serviceDateInRange } from "../../../../packages/domain/src/reportingServicePeriod.js";
import { normalizeName } from "@/lib/store.js";

const UNASSIGNED_STAFF_KEY = "__unassigned_staff__";
const UNASSIGNED_TEAM_KEY = "__unassigned_team__";

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;
const round1 = (value) => Math.round((Number(value) || 0) * 10) / 10;
const toList = (value) => (Array.isArray(value) ? value : []);
const approvedOnly = (list) => toList(list).filter((slip) => slip?.status === "approved");

function findCatalogType(slip, catalog) {
  if (!catalog || !Array.isArray(catalog.types)) return null;
  const optionKey = slip?.optionKey;
  if (optionKey) {
    const byKey = catalog.types.find((type) => type?.key === optionKey || type?.optionKey === optionKey);
    if (byKey) return byKey;
  }
  const cat = String(slip?.category ?? "").trim();
  const license = String(slip?.licenseCode ?? "").trim().toUpperCase();
  if (cat === "license_support") {
    if (license === "ZB02") return catalog.types.find((type) => type?.key === "license_zb02" || type?.optionKey === "license_zb02") ?? null;
    if (license === "ZB03") return catalog.types.find((type) => type?.key === "license_zb03" || type?.optionKey === "license_zb03") ?? null;
    return catalog.types.find((type) => type?.key === "license_zb99" || type?.optionKey === "license_zb99") ?? null;
  }
  return catalog.types.find((type) => type?.category === cat && !type?.licenseCode)
    ?? catalog.types.find((type) => type?.key === cat)
    ?? null;
}

export function faultOf(slipOrCategory, catalog = null) {
  if (typeof slipOrCategory === "string") {
    return ADJUSTMENT_FAULT_BY_CATEGORY[slipOrCategory] || null;
  }
  const slip = slipOrCategory;
  const type = findCatalogType(slip, catalog);
  if (type) return type.fault === "staff" || type.fault === "customer" ? type.fault : null;
  if (slip?.fault === "staff" || slip?.fault === "customer") return slip.fault;
  return ADJUSTMENT_FAULT_BY_CATEGORY[slip?.category] || null;
}

// adjustmentsReport.list chứa mọi phiếu của snapshot (mọi tháng) — thống kê trong kỳ phải
// lọc theo tháng YYYY-MM của phiếu nằm trong khoảng, giống buildReportData (design 3.4).
export function filterAdjustmentsInRange(list, range) {
  const startMonth = typeof range?.from === "string" ? range.from.slice(0, 7) : "";
  const endMonth = typeof range?.to === "string" ? range.to.slice(0, 7) : "";
  return toList(list).filter((slip) => {
    if (!serviceDateInRange(slip, range?.from, range?.to)) return false;
    const month = typeof slip?.month === "string" ? slip.month.slice(0, 7) : "";
    if (!month) return false;
    if (startMonth && month < startMonth) return false;
    if (endMonth && month > endMonth) return false;
    return true;
  });
}

// R1 — dải số đầu trang. previous là report.previous?.adjustments (null khi chưa có).
export function buildAdjustmentKeyNumbers({ list, summaryKpi = 0, previous = null } = {}) {
  const approved = approvedOnly(list);
  const positive = round2(approved.filter((s) => Number(s.totalPoints) > 0).reduce((sum, s) => sum + Number(s.totalPoints), 0));
  const negative = round2(Math.abs(approved.filter((s) => Number(s.totalPoints) < 0).reduce((sum, s) => sum + Number(s.totalPoints), 0)));
  const net = round2(positive - negative);
  const approvedCount = approved.length;
  const pendingCount = toList(list).filter((s) => s?.status === "pending").length;
  const rejectedCount = toList(list).filter((s) => s?.status === "rejected").length;
  const denominator = approvedCount + rejectedCount;
  return {
    positive,
    negative,
    net,
    netShare: Number(summaryKpi) ? round1((net / Number(summaryKpi)) * 100) : null,
    approvedCount,
    pendingCount,
    rejectedCount,
    rejectRate: denominator ? round1((rejectedCount / denominator) * 100) : null,
    delta: previous
      ? {
          positive: round2(positive - (Number(previous.positive) || 0)),
          negative: round2(negative - (Number(previous.negative) || 0)),
          approvedCount: approvedCount - (Number(previous.approvedCount) || 0),
        }
      : null,
  };
}

// R3 — lỗi trên 100 tờ khai theo nhân viên hoặc tổ đội. rows là report.staff.list hoặc report.teams.list.
export function buildErrorRates({ list, rows, by = "staff", catalog = null } = {}) {
  const approved = approvedOnly(list).filter((slip) => faultOf(slip, catalog));
  const unassignedKey = by === "team" ? UNASSIGNED_TEAM_KEY : UNASSIGNED_STAFF_KEY;
  const units = toList(rows).filter((row) => row && row.key !== unassignedKey);
  const matchSlip = (unit) => (slip) => {
    if (by === "team") return normalizeName(slip.teamName || "") === normalizeName(unit.name || "");
    return normalizeName(slip.staffName || "") === normalizeName(unit.name || "");
  };
  const errorsFor = (unit, kind) => {
    const match = matchSlip(unit);
    return approved.filter((slip) => faultOf(slip, catalog) === kind && match(slip)).reduce((sum, slip) => sum + (Number(slip.quantity) || 0), 0);
  };
  const rate = (errors, decls) => (decls ? round1((errors / decls) * 100) : null);
  const tableRows = [];
  let totalDecls = 0;
  let totalStaffErrors = 0;
  let totalCustomerErrors = 0;
  for (const unit of units) {
    const decls = Number(unit.stats?.decls) || 0;
    const staffErrors = errorsFor(unit, "staff");
    const customerErrors = errorsFor(unit, "customer");
    // Tổng chung gồm cả nhân viên count-only (phiếu của họ vẫn là lỗi thật), trừ dòng chưa gán.
    totalDecls += decls;
    totalStaffErrors += staffErrors;
    totalCustomerErrors += customerErrors;
    if (unit.countOnly === true) continue;
    if (!decls && !staffErrors && !customerErrors) continue;
    tableRows.push({
      key: unit.key,
      name: unit.name,
      decls,
      staffErrors,
      staffRate: rate(staffErrors, decls),
      customerErrors,
      customerRate: rate(customerErrors, decls),
    });
  }
  tableRows.sort((a, b) => (b.staffRate ?? 0) - (a.staffRate ?? 0) || b.decls - a.decls || String(a.name).localeCompare(String(b.name), "vi"));
  return {
    rows: tableRows,
    total: {
      decls: totalDecls,
      staffErrors: totalStaffErrors,
      staffRate: rate(totalStaffErrors, totalDecls),
      customerErrors: totalCustomerErrors,
      customerRate: rate(totalCustomerErrors, totalDecls),
    },
  };
}

// R6 — doanh nghiệp phải sửa/huỷ do lỗi khách, nhóm theo MST (fallback tên), "Chưa ghi doanh nghiệp" cuối.
export function buildFaultCompanies(list, catalog = null) {
  const NONE = "__none__";
  const companies = new Map();
  for (const slip of approvedOnly(list).filter((entry) => faultOf(entry, catalog) === "customer")) {
    const taxCode = String(slip.taxCode || "").trim();
    const companyName = String(slip.companyName || "").trim();
    const key = taxCode || companyName || NONE;
    const company = companies.get(key) || {
      key,
      name: key === NONE ? "Chưa ghi doanh nghiệp" : companyName || taxCode,
      taxCode,
      errors: 0,
      count: 0,
      points: 0,
    };
    company.errors += Number(slip.quantity) || 0;
    company.count += 1;
    company.points = round2(company.points + (Number(slip.totalPoints) || 0));
    companies.set(key, company);
  }
  return [...companies.values()].sort((a, b) => (a.key === NONE ? 1 : 0) - (b.key === NONE ? 1 : 0) || b.errors - a.errors);
}
