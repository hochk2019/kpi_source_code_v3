/**
 * @deprecated Legacy reporting math — retained for backward compatibility.
 * New code should use `packages/domain/src/reporting.js` (resolveReportingRule, buildReportingReadModels).
 * Migration tracked under CQ-007/BL-005.
 */
import {

  normalizeName,

  normalizeStr,

  toISODate,

  isExportDecl,

  KPI_ADJUSTMENT_CATEGORY_CONFIG,
  roundAdjustmentPoint,

} from "./reportingLegacySupport.js";

import { addAdjustmentTotals, cloneAdjustmentTotals, createAdjustmentTotals } from "./kpiAdjustments.js";

import { computeKPI, buildLicenseConfigMaps, DEFAULT_RULES } from "./reportingKpiComputation.js";

import { formatDisplayDate } from "./format.js";

import { computeLicenseSnapshot } from "./licenseSummary.js";

import { normalizeRuleTimeline, resolveRuleEntry, rulesWithLaterCodes, timelinePeriods } from "./ruleTimeline.js";
import { listUnclassifiedTypeCodes } from "./unclassifiedTypeCodes.js";
import { normalizeSlipCatalog, slipFullLabel, slipGroupOf, slipTypeByCategory } from "./slipCatalog.js";

import { buildTeamTimeline, lastDayOfMonth, resolveTeamMember } from "./teamTimeline.js";
import { serviceDateInRange } from "./reportingServicePeriod.js";



const UNASSIGNED_STAFF_KEY = "__unassigned_staff__";

const UNASSIGNED_TEAM_KEY = "__unassigned_team__";



function cloneDate(date) {

  return new Date(date.getTime());

}



function formatISO(date) {

  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  const y = d.getFullYear();

  const m = String(d.getMonth() + 1).padStart(2, "0");

  const day = String(d.getDate()).padStart(2, "0");

  return `${y}-${m}-${day}`;

}



// Kỳ liền trước cùng độ dài với [start, end]: nguồn duy nhất cho so sánh kỳ trước và cho lọc trước
// trong buildReportData (perf-read-speedup B2) — hai nơi phải luôn cùng một cửa sổ.
function previousPeriodRange(start, end) {

  const startDate = new Date(start);

  const endDate = new Date(end);

  const rangeMs = endDate.getTime() - startDate.getTime() + 24 * 60 * 60 * 1000;

  const prevEnd = new Date(startDate.getTime() - 24 * 60 * 60 * 1000);

  const prevStart = new Date(prevEnd.getTime() - rangeMs + 24 * 60 * 60 * 1000);

  return { prevFromISO: formatISO(prevStart), prevToISO: formatISO(prevEnd) };

}

/** Cửa sổ đọc tờ khai tối thiểu cho một báo cáo (perf cng-86k7): kỳ xem + kỳ so sánh + 6 tháng xu hướng và YoY. */
export function buildReportingDeclarationReadRange(from, to) {
  const start = from ? String(from).trim() : "";
  const end = to ? String(to).trim() : "";
  if (!start || !end) {
    return null;
  }

  const { prevFromISO } = previousPeriodRange(start, end);
  const endMonth = end.slice(0, 7);
  const [y, m] = endMonth.split("-").map(Number);
  const trendStart = new Date(y, m - 1 - 5, 1);
  const yoyStart = new Date(trendStart.getFullYear() - 1, trendStart.getMonth(), 1);
  const readFrom = [prevFromISO, formatISO(trendStart), formatISO(yoyStart), start].sort()[0];
  return { from: readFrom, to: end };
}



function startOfWeek(date) {

  const base = cloneDate(date);

  const day = base.getDay();

  const diff = (day === 0 ? -6 : 1 - day);

  base.setDate(base.getDate() + diff);

  return new Date(base.getFullYear(), base.getMonth(), base.getDate());

}



function endOfWeek(date) {

  const start = startOfWeek(date);

  start.setDate(start.getDate() + 6);

  return start;

}



function startOfMonth(date) {

  return new Date(date.getFullYear(), date.getMonth(), 1);

}



function endOfMonth(date) {

  return new Date(date.getFullYear(), date.getMonth() + 1, 0);

}



function getQuarter(date) {

  return Math.floor(date.getMonth() / 3);

}



function startOfQuarter(date) {

  const quarter = getQuarter(date);

  return new Date(date.getFullYear(), quarter * 3, 1);

}



function endOfQuarter(date) {

  const quarter = getQuarter(date);

  return new Date(date.getFullYear(), quarter * 3 + 3, 0);

}



function startOfYear(date) {

  return new Date(date.getFullYear(), 0, 1);

}



function endOfYear(date) {

  return new Date(date.getFullYear(), 12, 0);

}



function formatMonthLabel(key) {

  if (!key || typeof key !== "string" || key.length < 7) return key || "";

  const [year, month] = key.split("-");

  return `${month}/${year}`;

}



export const QUICK_RANGE_OPTIONS = [

  { value: "this_week", label: "Tuần này" },

  { value: "last_week", label: "Tuần trước" },

  { value: "this_month", label: "Tháng này" },

  { value: "last_month", label: "Tháng trước" },

  { value: "this_quarter", label: "Quý này" },

  { value: "last_quarter", label: "Quý trước" },

  { value: "this_year", label: "Năm nay" },

  { value: "last_year", label: "Năm trước" },

  { value: "all_time", label: "Tất cả" },

  { value: "custom", label: "Tùy chỉnh" },

];



export function computeQuickRange(option, base = new Date()) {

  const today = new Date(base.getFullYear(), base.getMonth(), base.getDate());

  switch (option) {

    case "this_week": {

      const start = startOfWeek(today);

      const end = endOfWeek(today);

      return { from: formatISO(start), to: formatISO(end) };

    }

    case "last_week": {

      const start = startOfWeek(today);

      start.setDate(start.getDate() - 7);

      const end = endOfWeek(start);

      return { from: formatISO(start), to: formatISO(end) };

    }

    case "this_month": {

      const start = startOfMonth(today);

      const end = endOfMonth(today);

      return { from: formatISO(start), to: formatISO(end) };

    }

    case "last_month": {

      const start = startOfMonth(today);

      start.setMonth(start.getMonth() - 1);

      const end = endOfMonth(start);

      return { from: formatISO(start), to: formatISO(end) };

    }

    case "this_quarter": {

      const start = startOfQuarter(today);

      const end = endOfQuarter(today);

      return { from: formatISO(start), to: formatISO(end) };

    }

    case "last_quarter": {

      const start = startOfQuarter(today);

      start.setMonth(start.getMonth() - 3);

      const end = endOfQuarter(start);

      return { from: formatISO(start), to: formatISO(end) };

    }

    case "this_year": {

      const start = startOfYear(today);

      const end = endOfYear(today);

      return { from: formatISO(start), to: formatISO(end) };

    }

    case "last_year": {

      const start = startOfYear(today);

      start.setFullYear(start.getFullYear() - 1);

      const end = endOfYear(start);

      return { from: formatISO(start), to: formatISO(end) };

    }

    case "all_time":

      return { from: "", to: "" };

    default:

      return { from: "", to: "" };

  }

}



function createStats() {

  return {

    decls: 0,

    import: 0,

    export: 0,

    items: 0,

    licenses: 0,

    kpi: 0,

    co: 0,

    coLines: 0,

    licenseCodes: new Set(),

  };

}



function ensureStaffAdjustmentEntry(map, key, name, teamName) {

  if (!key) return null;

  if (!map.has(key)) {

    map.set(key, {

      key,

      name: name || 'Chưa gán',

      teamNames: new Set(),

      totals: createAdjustmentTotals(),

    });

  }

  const entry = map.get(key);

  if (name && !entry.name) {

    entry.name = name;

  }

  if (teamName) {

    entry.teamNames.add(teamName);

  }

  return entry;

}



function ensureTeamAdjustmentEntry(map, key, name) {

  if (!key) return null;

  if (!map.has(key)) {

    map.set(key, {

      key,

      name: name || 'Chưa gán tổ đội',

      totals: createAdjustmentTotals(),

    });

  }

  const entry = map.get(key);

  if (name && !entry.name) {

    entry.name = name;

  }

  return entry;

}



function accumulate(stats, row) {

  if (row.isAdjustment && row.adjustment?.serviceDate) {
    stats.kpi += row.kpi;
    return;
  }

  stats.decls += 1;

  stats.items += row.num_items;

  stats.licenses += row.licenses;

  stats.kpi += row.kpi;

  if (row.isExport) {

    stats.export += 1;

  } else {

    stats.import += 1;

  }



  if (row.hasCO) {

    stats.co += 1;

  }

  const coLines = Number(row.coLineCount || row.co_line_count || 0);

  if (Number.isFinite(coLines)) {

    stats.coLines += coLines;

  }



  const codes = Array.isArray(row.licenseCodes)

    ? row.licenseCodes

    : Array.isArray(row.licenseSourceCodes)

    ? row.licenseSourceCodes

    : [];

  if (stats.licenseCodes instanceof Set) {

    for (const code of codes) {

      const normalized = normalizeStr(code).toUpperCase();

      if (normalized) {

        stats.licenseCodes.add(normalized);

      }

    }

  }

}



function finalizeStats(stats) {

  const { licenseCodes: rawLicenseSet, ...rest } = stats;

  const licenseSet = rawLicenseSet instanceof Set ? rawLicenseSet : new Set();

  const licenseCodes = Array.from(licenseSet);

  return {

    ...rest,

    kpi: Math.round(rest.kpi * 10) / 10,

    co: rest.co,

    coLines: rest.coLines,

    licenseCodes,

    licenseCount: licenseCodes.length,

  };

}



function normalizeDateCandidate(value, preferMonthFirst = false) {

  if (!value) return "";

  if (value instanceof Date && !Number.isNaN(value.getTime())) {

    return formatISO(value);

  }



  const str = normalizeStr(value);

  if (!str) return "";



  const strictIso = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (strictIso) {

    const month = Number.parseInt(strictIso[2], 10);

    const day = Number.parseInt(strictIso[3], 10);

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {

      return `${strictIso[1]}-${strictIso[2]}-${strictIso[3]}`;

    }

    if (month > 12 && day >= 1 && day <= 12) {

      return `${strictIso[1]}-${strictIso[3]}-${strictIso[2]}`;

    }

  }



  return toISODate(str, { preferMonthFirst });

}



function resolveDate(values, preferMonthFirstHint = false) {

  const list = Array.isArray(values) ? values : [values];

  const candidates = list.filter((v) => v !== undefined && v !== null);

  const trusted = [];

  const fallback = [];

  const isoPattern = /^\d{4}-\d{2}-\d{2}$/;

  for (const candidate of candidates) {

    if (candidate instanceof Date) {

      trusted.push(candidate);

      continue;

    }

    if (typeof candidate === "string" && isoPattern.test(candidate.trim())) {

      trusted.push(candidate);

      continue;

    }

    fallback.push(candidate);

  }

  for (const candidate of trusted) {

    const normalized = normalizeDateCandidate(candidate, false);

    if (normalized) return normalized;

  }

  const orders = preferMonthFirstHint ? [true, false] : [false, true];

  for (const prefer of orders) {

    for (const candidate of fallback) {

      const normalized = normalizeDateCandidate(candidate, prefer);

      if (normalized) return normalized;

    }

  }

  return "";

}



function sanitizeRow(row, preferMonthFirst = false) {

  if (!row || typeof row !== "object") return null;

  const date = resolveDate(

    [row.date, row.raw_date, row.rawDate, row.ngay, row.ngay_dang_ky, row.date_created],

    preferMonthFirst

  );

  const so_tk = normalizeStr(row.so_tk || row.soToKhai || row.so_tk_tm || "");

  if (!date || !so_tk) return null;



  const loai_hinh = normalizeStr(row.loai_hinh || row.loaiHinh || row.loai_hinh_tm || "");

  const mst = normalizeStr(row.mst || row.ma_so_thue || "");

  const cong_ty = normalizeStr(row.cong_ty || row.congTy || row.customer || row.ten_cong_ty || "");

  const nhan_vien = normalizeStr(row.nhan_vien || row.nhanVien || row.nhanvien || row.staff || "");

  const team = normalizeStr(row.team || row.to_doi || row.toDoi || "");

  const num_items = Number(row.num_items ?? row.muc_hang ?? row.mucHang ?? 0) || 0;

  const licenses = Number(row.licenses ?? row.so_luong_gp ?? row.soLuongGiayPhep ?? 0) || 0;

  const kpiInput = {

    ...row,

    loaiHinh: row.loaiHinh || loai_hinh,

    loai_hinh,

    num_items,

    muc_hang: num_items,

    licenses,

    so_luong_gp: licenses,

  };



  return {

    ...kpiInput,

    date,

    so_tk,

    loai_hinh,

    mst,

    cong_ty,

    nhan_vien,

    team,

    num_items,

    licenses,

  };

}



function detectPreferredMonthFirst(rows) {

  let monthFirst = 0;

  let dayFirst = 0;



  const consider = (value) => {

    const str = normalizeStr(value);

    if (!str) return;



    const iso = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T].*)?$/);

    if (iso) {

      const month = Number.parseInt(iso[2], 10);

      const day = Number.parseInt(iso[3], 10);

      if (month > 12 && day >= 1 && day <= 12) {

        monthFirst += 1;

        return;

      }

      if (day > 12 && month > 12) {

        monthFirst += 1;

        return;

      }

      return;

    }



    const slash = str.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})(?:[ T].*)?$/);

    if (slash) {

      const first = Number.parseInt(slash[1], 10);

      const second = Number.parseInt(slash[2], 10);

      if (first > 12 && second <= 12) {

        dayFirst += 1;

        return;

      }

      if (second > 12 && first <= 12) {

        monthFirst += 1;

      }

    }

  };



  for (const row of Array.isArray(rows) ? rows : []) {

    if (!row || typeof row !== "object") continue;

    consider(row.raw_date);

    consider(row.rawDate);

    consider(row.date);

    consider(row.ngay);

    consider(row.ngay_dang_ky);

    consider(row.date_created);

  }



  return monthFirst > dayFirst;

}



export function buildReportData(rowsInput, { roster, rules, from, to, adjustments = [], ruleTimeline, slipCatalog, officeComparison } = {}) {

  const rows = Array.isArray(rowsInput) ? rowsInput : [];

  const effectiveRules = rules && rules.groups ? rules : DEFAULT_RULES;
  const cachedLicenseMaps = buildLicenseConfigMaps(effectiveRules?.license || {});

  const timeline = normalizeRuleTimeline(ruleTimeline);
  const licenseMapsByEntry = new Map();
  function licenseMapsForEntry(timelineEntry) {
    const key = String(timelineEntry.id);
    if (!licenseMapsByEntry.has(key)) {
      licenseMapsByEntry.set(key, buildLicenseConfigMaps(timelineEntry.rules?.license || {}));
    }
    return licenseMapsByEntry.get(key);
  }



  const sanitizedRoster = roster && roster.teams ? roster : { version: 1, teams: [] };

  const teamTimeline = buildTeamTimeline(sanitizedRoster);



  const preferMonthFirst = detectPreferredMonthFirst(rows);



  let start = from ? from.trim() : "";

  let end = to ? to.trim() : "";

  if (start && !/^\d{4}-\d{2}-\d{2}$/.test(start)) {

    start = toISODate(start, { preferMonthFirst });

  }

  if (end && !/^\d{4}-\d{2}-\d{2}$/.test(end)) {

    end = toISODate(end, { preferMonthFirst });

  }

  if (start && end && start > end) {

    const tmp = start;

    start = end;

    end = tmp;

  }



  const summaryStats = createStats();

  const companyKeys = new Set();

  const staffMap = new Map();

  const teamMap = new Map();



  function ensureStaff(key, name) {

    const finalKey = key || UNASSIGNED_STAFF_KEY;

    if (!staffMap.has(finalKey)) {

      const label = name || "Chưa gán";

      staffMap.set(finalKey, {

        key: finalKey,

        name: label,

        teams: new Set(),

        stats: createStats(),

        rows: [],

        // Bộ đếm nội bộ cho countOnly (design 4.1): chỉ tính dòng tờ khai, không tính điểm bổ sung.
        declRows: 0,

        countOnlyDeclRows: 0,

      });

    }

    return staffMap.get(finalKey);

  }



  function ensureTeam(name) {

    const normalized = normalizeName(name);

    const key = normalized || UNASSIGNED_TEAM_KEY;

    if (!teamMap.has(key)) {

      const label = name || "Chưa gán tổ đội";

      teamMap.set(key, {

        key,

        name: label,

        stats: createStats(),

        rows: [],

        members: new Map(),

        rosterMembers: new Set(),

      });

    }

    return teamMap.get(key);

  }



  function ensureTeamMember(teamEntry, staffKey, staffName) {

    const key = staffKey || UNASSIGNED_STAFF_KEY;

    if (!teamEntry.members.has(key)) {

      teamEntry.members.set(key, {

        key,

        name: staffName || "Chưa gán",

        stats: createStats(),

        rows: [],

      });

    }

    return teamEntry.members.get(key);

  }



  // perf-read-speedup B2: comparisonRows chỉ nuôi computeStatsInRange(prevFromISO, prevToISO) bên dưới,
  // nên dòng nằm ngoài cả kỳ xem lẫn kỳ liền trước không đóng góp gì — bỏ qua trước khi tính KPI/giấy phép.
  // Mốc thời gian tính y hệt computeStatsInRange. Thiếu start hoặc end thì không so sánh kỳ trước: không lọc.
  const prefilterRange = start && end ? previousPeriodRange(start, end) : null;

  // spec company-view-redo T1: kỳ so sánh của chi cục (comparisonWindow) có thể bắt đầu sớm hơn kỳ liền
  // trước cùng độ dài (vd tháng 2 so với cả tháng 1) — giữ cả những dòng đó khi lọc trước.
  const comparisonRange = officeComparison && officeComparison.from && officeComparison.to ? { from: String(officeComparison.from), to: String(officeComparison.to) } : null;
  const prefilterFromISO = prefilterRange?.prevFromISO && comparisonRange && comparisonRange.from < prefilterRange.prevFromISO
    ? comparisonRange.from
    : prefilterRange?.prevFromISO;
  const prefilterFromTs = prefilterFromISO ? new Date(prefilterFromISO).getTime() : Number.NEGATIVE_INFINITY;

  const prefilterToTs = prefilterRange?.prevToISO ? new Date(prefilterRange.prevToISO).getTime() : Number.POSITIVE_INFINITY;



  const preparedRows = [];

  const comparisonRows = [];
  const typeCodeItems = [];

  // spec hq-office-stats design 3: tích lũy theo chi cục trong cùng pass duyệt tờ khai,
  // dùng chính staffKey/staffName đã resolve của staff view — không viết lại attribution.
  const officeAcc = new Map();
  // spec hq-view-upgrade design 1: số tờ cùng kỳ trước theo chi cục (cùng cửa sổ previousPeriodRange)
  // và đơn vị mốc thời gian — theo ngày khi kỳ ≤ 62 ngày, theo tháng khi dài hơn hoặc thiếu from/to.
  const officePrevAcc = new Map();
  const officeTimelineByDay = Boolean(start && end)
    && (new Date(end).getTime() - new Date(start).getTime()) / (24 * 60 * 60 * 1000) + 1 <= 62;

  const adjustmentMeta = {

    list: [],

    applied: [],

    totalPoints: 0,

    pendingCount: 0,

    approvedCount: 0,

    rejectedCount: 0,

    appliedCount: 0,

    totalsByCategory: createAdjustmentTotals(),

    byStaff: new Map(),

    byTeam: new Map(),

  };



  for (const raw of rows) {
    const deletedAtValues = [
      raw?.deleted_at,
      raw?.deletedAt,
      raw?.deleted_at_tm,
      raw?.deletedAtTm,
      raw?.deleted,
      raw?.deletedFlag,
      raw?.isDeleted,
    ];

    const isSoftDeleted = deletedAtValues.some((value) => {
      if (value === undefined || value === null) return false;
      if (typeof value === "boolean") return value;
      if (typeof value === "number") return value !== 0;
      return normalizeStr(value) !== "";
    });

    if (isSoftDeleted) continue;

    const sanitized = sanitizeRow(raw, preferMonthFirst);

    if (!sanitized) continue;



    const { date } = sanitized;

    if (prefilterRange && (date < start || date > end)) {
      const ts = date ? new Date(date).getTime() : Number.NaN;
      if (!Number.isNaN(ts) && (ts < prefilterFromTs || ts > prefilterToTs)) continue;
    }

    // Always recompute so the report reflects the currently selected rules.

    // date-effective scoring (R3.1): co lich ap dung thi moi dong tinh theo bo quy tac
    // co hieu luc o ngay cua dong do; khong co lich thi nhu cu (bo quy tac hien hanh).
    const rowEntry = timeline.length ? resolveRuleEntry(timeline, date) : null;

    const rowRules = rowEntry ? rulesWithLaterCodes(timeline, rowEntry) : effectiveRules;

    const rowLicenseMaps = rowEntry ? licenseMapsForEntry(rowEntry) : cachedLicenseMaps;

    const baseKpi = computeKPI(sanitized, rowRules, rowLicenseMaps);

    // Resolve trước cả comparison push (design 4.1 spec team-roster-manager-dates):
    // tờ khai của người đang ở nhóm quản lý vẫn đếm số tờ nhưng có 0 điểm.
    const resolved = resolveTeamMember(teamTimeline, sanitized.nhan_vien, date);

    const kpiValue = resolved.countOnly ? 0 : baseKpi;

    const exportFlag = isExportDecl(sanitized.so_tk, sanitized.loai_hinh);



    const licenseSnapshot = computeLicenseSnapshot(sanitized, rowRules);

    const normalizedLicenseCount = Number.isFinite(licenseSnapshot.includedCount)

      ? licenseSnapshot.includedCount

      : Number.isFinite(sanitized.licenses)

      ? Number(sanitized.licenses)

      : licenseSnapshot.includedCodes.length;



    comparisonRows.push({

      date,

      num_items: sanitized.num_items,

      licenses: Number.isFinite(normalizedLicenseCount) ? normalizedLicenseCount : 0,

      kpi: kpiValue,

      isExport: exportFlag,
    });
    const officePrevFrom = comparisonRange ? comparisonRange.from : prefilterRange?.prevFromISO;
    const officePrevTo = comparisonRange ? comparisonRange.to : prefilterRange?.prevToISO;
    if (officePrevFrom && officePrevTo && date >= officePrevFrom && date <= officePrevTo) {
      const prevOfficeCode = normalizeStr(sanitized.ma_hq || sanitized.customs_office_code || "").toUpperCase();
      officePrevAcc.set(prevOfficeCode, (officePrevAcc.get(prevOfficeCode) || 0) + 1);
    }
    if (start && date < start) continue;
    if (end && date > end) continue;
    typeCodeItems.push({ code: sanitized.loai_hinh, date });



    const staffKey = resolved.known ? normalizeName(resolved.name) : normalizeName(sanitized.nhan_vien);

    const staffName = resolved.known ? resolved.name : (sanitized.nhan_vien || "Chưa gán");

    // spec hq-office-stats: gom theo chi cục; tờ không gán nhân viên (staffKey rỗng)
    // vẫn đếm số tờ/loại hình nhưng không tính vào topStaff.
    const officeCode = normalizeStr(sanitized.ma_hq || sanitized.customs_office_code || "").toUpperCase();

    if (!officeAcc.has(officeCode)) {
      officeAcc.set(officeCode, {
        decls: 0, loaiHinh: new Map(), staff: new Map(),
        imports: 0, exports: 0, kpi: 0, unassigned: 0, companies: new Map(), timeline: new Map(),
      });
    }
    const officeEntry = officeAcc.get(officeCode);
    officeEntry.decls += 1;
    if (exportFlag) officeEntry.exports += 1;
    else officeEntry.imports += 1;
    officeEntry.kpi += Number(kpiValue) || 0;
    if (!staffKey) officeEntry.unassigned += 1;
    const officeCompanyMst = normalizeStr(sanitized.mst);
    const officeCompanyName = normalizeStr(sanitized.cong_ty);
    const officeCompanyKey = officeCompanyMst || officeCompanyName;
    if (officeCompanyKey) {
      if (!officeEntry.companies.has(officeCompanyKey)) {
        officeEntry.companies.set(officeCompanyKey, { mst: officeCompanyMst, name: officeCompanyName, decls: 0 });
      }
      officeEntry.companies.get(officeCompanyKey).decls += 1;
    }
    const timelineKey = officeTimelineByDay ? String(date).slice(0, 10) : String(date).slice(0, 7);
    officeEntry.timeline.set(timelineKey, (officeEntry.timeline.get(timelineKey) || 0) + 1);

    if (sanitized.loai_hinh) {
      const loaiHinhCode = normalizeStr(sanitized.loai_hinh).toUpperCase();
      officeEntry.loaiHinh.set(loaiHinhCode, (officeEntry.loaiHinh.get(loaiHinhCode) || 0) + 1);
    }

    if (staffKey) {
      if (!officeEntry.staff.has(staffKey)) {
        officeEntry.staff.set(staffKey, { staffKey, staffName, decls: 0 });
      }
      officeEntry.staff.get(staffKey).decls += 1;
    }

    const rosterTeam = resolved.known ? resolved.team : "";

    let teamName = sanitized.team;

    if (rosterTeam && (!teamName || normalizeName(teamName) !== normalizeName(rosterTeam))) {

      teamName = rosterTeam;

    }

    const teamEntry = ensureTeam(teamName);



    const companyKey = sanitized.mst || sanitized.cong_ty;

    if (companyKey) {

      companyKeys.add(companyKey);

    }



    const hasCO = Boolean(sanitized.has_co);

    const coLineCount = Number(sanitized.co_line_count || 0) || 0;



    const detailRow = {

      date,

      displayDate: formatDisplayDate(date),

      so_tk: sanitized.so_tk,

      mst: sanitized.mst,

      cong_ty: sanitized.cong_ty,

      loai_hinh: sanitized.loai_hinh,
      ma_hq: officeCode,

      num_items: sanitized.num_items,

      licenses: Number.isFinite(normalizedLicenseCount) ? normalizedLicenseCount : 0,

      nhan_vien: staffName,

      team: teamEntry.name,

      isExport: exportFlag,

      kpi: kpiValue,

      hasCO,

      coLineCount,

      coLabel: hasCO ? (coLineCount > 0 ? `${coLineCount}` : "Có") : "Không",

      licenseCodes: licenseSnapshot.includedCodes,

      licenseExcludedCodes: licenseSnapshot.excludedCodes,

      licenseSourceCodes: licenseSnapshot.sourceCodes,

      licenseManualCount: licenseSnapshot.manualCount ?? sanitized.licenseManualCount ?? null,

    };



    preparedRows.push(detailRow);



    const staffEntry = ensureStaff(staffKey, staffName);

    staffEntry.teams.add(teamEntry.name);

    staffEntry.rows.push(detailRow);

    staffEntry.declRows += 1;

    if (resolved.countOnly) staffEntry.countOnlyDeclRows += 1;

    accumulate(staffEntry.stats, detailRow);



    teamEntry.rows.push(detailRow);

    accumulate(teamEntry.stats, detailRow);



    const memberEntry = ensureTeamMember(teamEntry, staffEntry.key, staffEntry.name);

    memberEntry.rows.push(detailRow);

    accumulate(memberEntry.stats, detailRow);



    accumulate(summaryStats, detailRow);

  }



  if (Array.isArray(adjustments) && adjustments.length) {

    const startMonth = start ? start.slice(0, 7) : null;
    const endMonth = end ? end.slice(0, 7) : null;
    const catalog = slipCatalog ? normalizeSlipCatalog(slipCatalog) : null;

    for (const adj of adjustments) {

      if (!serviceDateInRange(adj)) continue;
      if (adj.serviceDate) {
        // Kỳ so sánh cần cả phiếu thuộc khoảng trước, trước khi lọc lượt hiện tại.
        if (adj.status === "approved") {
          comparisonRows.push({ date: adj.serviceDate, kpi: Number(adj.totalPoints || 0), isAdjustment: true, adjustment: adj });
        }
        if ((start && adj.serviceDate < start) || (end && adj.serviceDate > end)) continue;
      }

      let label = KPI_ADJUSTMENT_CATEGORY_CONFIG[adj.category]?.label || normalizeStr(adj.category) || 'Điểm bổ sung';
      let catalogEnrichment = {};
      if (catalog) {
        const slipType = slipTypeByCategory(catalog, adj.category, adj.licenseCode);
        if (slipType) {
          label = slipFullLabel(catalog, slipType);
          const group = slipGroupOf(catalog, slipType.group);
          catalogEnrichment = {
            optionKey: slipType.key,
            groupKey: slipType.group,
            groupLabel: group?.name ?? slipType.group,
            fault: slipType.fault ?? null,
          };
        }
      }

      const entry = { ...adj, label, ...catalogEnrichment };

      adjustmentMeta.list.push(entry);

      if (adj.status === 'approved') {

        adjustmentMeta.approvedCount += 1;

      } else if (adj.status === 'pending') {

        adjustmentMeta.pendingCount += 1;

      } else if (adj.status === 'rejected') {

        adjustmentMeta.rejectedCount += 1;

      }

      if (adj.status !== 'approved') {

        continue;

      }

      const month = normalizeStr(adj.month);

      if (!month) continue;

      const candidateDateStr = adj.serviceDate || `${month}-01`;

      const candidateDate = new Date(candidateDateStr);

      if (Number.isNaN(candidateDate.getTime())) continue;

      const candidateMonth = candidateDateStr.slice(0, 7);
      if (startMonth && candidateMonth < startMonth) continue;
      if (endMonth && candidateMonth > endMonth) continue;



      const staffNameRaw = normalizeStr(adj.staffName) || 'Chưa gán';

      const resolved = resolveTeamMember(teamTimeline, staffNameRaw, adj.serviceDate || lastDayOfMonth(candidateMonth));

      const staffKey = resolved.known ? normalizeName(resolved.name) : normalizeName(staffNameRaw);

      const staffName = resolved.known ? resolved.name : staffNameRaw;

      const rosterTeam = resolved.known ? resolved.team : "";

      let teamName = normalizeStr(adj.teamName) || '';

      if (!teamName && rosterTeam) {

        teamName = rosterTeam;

      }

      const teamEntry = ensureTeam(teamName);

      const staffEntry = ensureStaff(staffKey, staffName);

      staffEntry.teams.add(teamEntry.name);

      const memberEntry = ensureTeamMember(teamEntry, staffEntry.key, staffEntry.name);



      const totalPoints = Number(adj.totalPoints || 0);

      const quantityValue = Number(adj.quantity || 0);

      const extraConfig = KPI_ADJUSTMENT_CATEGORY_CONFIG[adj.category]

        ? KPI_ADJUSTMENT_CATEGORY_CONFIG[adj.category].extraPointConfig

        : null;

      const extraQuantity = extraConfig ? Number.parseFloat(adj.extraQuantity ?? 0) || 0 : 0;

      let extraUnitPoints = extraConfig ? Number.parseFloat(adj.extraUnitPoints ?? NaN) : 0;

      if (extraConfig && !Number.isFinite(extraUnitPoints)) {

        extraUnitPoints = Number.isFinite(Number.parseFloat(extraConfig.defaultUnit))

          ? Number.parseFloat(extraConfig.defaultUnit)

          : 0;

      }

      const extraPoints = extraConfig

        ? roundAdjustmentPoint((extraQuantity || 0) * (extraUnitPoints || 0))

        : 0;

      const references = Array.isArray(adj.references)

        ? adj.references.map((ref) => normalizeStr(ref)).filter(Boolean)

        : [];

      const referenceLabel = references.length ? references.join(", ") : label;

      const detailRow = {

        date: candidateDateStr,

        displayDate: adj.serviceDate || `${month}`,

        so_tk: `Điểm bổ sung (${referenceLabel})`,

        mst: normalizeStr(adj.taxCode) || '',

        cong_ty: normalizeStr(adj.companyName) || '',

        loai_hinh: label,

        num_items: 0,

        licenses: 0,

        nhan_vien: staffName,

        team: teamEntry.name,

        isExport: false,

        kpi: totalPoints,

        bonusPoints: extraPoints,

        hasCO: false,

        coLineCount: 0,

        coLabel: 'Không',

        licenseCodes: [],

        licenseExcludedCodes: [],

        isAdjustment: true,

        adjustment: {

          id: adj.id,

          category: adj.category,

          label,

          quantity: adj.quantity,

          unitPoints: adj.unitPoints,

          extraQuantity,

          extraUnitPoints,

          extraPoints,

          references: Array.isArray(adj.references) ? adj.references : [],

          note: normalizeStr(adj.note),

          companyName: normalizeStr(adj.companyName),

          taxCode: normalizeStr(adj.taxCode),

          ...(adj.serviceDate ? {
            serviceDate: adj.serviceDate,
            customerId: normalizeStr(adj.customerId),
            customerName: normalizeStr(adj.customerName),
            customerTaxCode: normalizeStr(adj.customerTaxCode),
            customerKind: normalizeStr(adj.customerKind),
            ...(adj.beneficiaryTaxCode ? {
              beneficiaryTaxCode: normalizeStr(adj.beneficiaryTaxCode),
              beneficiaryName: normalizeStr(adj.beneficiaryName),
            } : {}),
          } : {}),

        },

      };



      preparedRows.push(detailRow);



      staffEntry.rows.push(detailRow);

      teamEntry.rows.push(detailRow);

      memberEntry.rows.push(detailRow);



      staffEntry.stats.kpi += totalPoints;

      teamEntry.stats.kpi += totalPoints;

      memberEntry.stats.kpi += totalPoints;

      summaryStats.kpi += totalPoints;



      addAdjustmentTotals(adjustmentMeta.totalsByCategory, adj.category, totalPoints, quantityValue);

      const staffSummary = ensureStaffAdjustmentEntry(

        adjustmentMeta.byStaff,

        staffEntry.key,

        staffEntry.name,

        teamEntry.name

      );

      if (staffSummary) {

        addAdjustmentTotals(staffSummary.totals, adj.category, totalPoints, quantityValue);

      }

      const teamSummary = ensureTeamAdjustmentEntry(adjustmentMeta.byTeam, teamEntry.key, teamEntry.name);

      if (teamSummary) {

        addAdjustmentTotals(teamSummary.totals, adj.category, totalPoints, quantityValue);

      }



      adjustmentMeta.totalPoints += totalPoints;

      adjustmentMeta.appliedCount += 1;

      adjustmentMeta.applied.push({ ...detailRow, staffKey: staffEntry.key });


    }

  }



  // Seed roster information (members & teams without dữ liệu)

  if (Array.isArray(sanitizedRoster.teams)) {

    for (const team of sanitizedRoster.teams) {

      const teamEntry = ensureTeam(team?.name);

      if (Array.isArray(team?.members)) {

        for (const member of team.members) {

          const memberName = normalizeStr(member?.name);

          const memberKey = normalizeName(memberName);

          const staffEntry = ensureStaff(memberKey, memberName);

          staffEntry.teams.add(teamEntry.name);

          ensureTeamMember(teamEntry, staffEntry.key, staffEntry.name);

        }

      }

    }

  }



  const sortedRows = preparedRows.sort((a, b) => {

    if (a.date !== b.date) return b.date.localeCompare(a.date);

    return a.so_tk.localeCompare(b.so_tk, undefined, { numeric: true, sensitivity: "base" });

  });



  const staffList = Array.from(staffMap.values()).map((entry) => {

    const sorted = entry.rows.slice().sort((a, b) => {

      if (a.date !== b.date) return b.date.localeCompare(a.date);

      return a.so_tk.localeCompare(b.so_tk, undefined, { numeric: true, sensitivity: "base" });

    });

    const adjustmentEntry = adjustmentMeta.byStaff.get(entry.key);

    const out = {

      key: entry.key,

      name: entry.name,

      teamNames: Array.from(entry.teams).filter(Boolean),

      teamLabel: entry.teams.size

        ? Array.from(entry.teams).filter(Boolean).join(", ")

        : "Chưa gán tổ đội",

      stats: finalizeStats(entry.stats),

      rows: sorted,

      adjustmentSummary: cloneAdjustmentTotals(adjustmentEntry?.totals),

    };

    // countOnly chỉ xuất hiện khi MỌI tờ khai trong kỳ đều count-only (design 4.1);
    // vắng mặt key để output không có nhóm quản lý giữ nguyên byte-identical.
    if (entry.declRows > 0 && entry.countOnlyDeclRows === entry.declRows) {

      out.countOnly = true;

    } else if (entry.declRows === 0 && resolveTeamMember(teamTimeline, entry.name, end).countOnly) {

      // cng-5md3: quản lý không truyền tờ nào trong kỳ vẫn không xếp hạng —
      // resolve theo ngày cuối kỳ: cuối kỳ đang ở nhóm quản lý thì countOnly.
      out.countOnly = true;

    }

    return out;

  }).sort((a, b) => {

    if ((b.stats.kpi || 0) !== (a.stats.kpi || 0)) {

      return (b.stats.kpi || 0) - (a.stats.kpi || 0);

    }

    if ((b.stats.decls || 0) !== (a.stats.decls || 0)) {

      return (b.stats.decls || 0) - (a.stats.decls || 0);

    }

    return a.name.localeCompare(b.name, "vi", { sensitivity: "base" });

  });



  const staffKeys = staffList.map((s) => s.key).join("|");



  const teamList = Array.from(teamMap.values()).map((entry) => {

    const sortedRows = entry.rows.slice().sort((a, b) => {

      if (a.date !== b.date) return b.date.localeCompare(a.date);

      return a.so_tk.localeCompare(b.so_tk, undefined, { numeric: true, sensitivity: "base" });

    });

    const adjustmentEntry = adjustmentMeta.byTeam.get(entry.key);

    const members = Array.from(entry.members.values()).map((member) => ({

      key: member.key,

      name: member.name,

      stats: finalizeStats(member.stats),

      rows: member.rows.slice().sort((a, b) => {

        if (a.date !== b.date) return b.date.localeCompare(a.date);

        return a.so_tk.localeCompare(b.so_tk, undefined, { numeric: true, sensitivity: "base" });

      }),

    })).sort((a, b) => {

      if ((b.stats.kpi || 0) !== (a.stats.kpi || 0)) {

        return (b.stats.kpi || 0) - (a.stats.kpi || 0);

      }

      if ((b.stats.decls || 0) !== (a.stats.decls || 0)) {

        return (b.stats.decls || 0) - (a.stats.decls || 0);

      }

      return a.name.localeCompare(b.name, "vi", { sensitivity: "base" });

    });



    const out = {

      key: entry.key,

      name: entry.name,

      stats: finalizeStats(entry.stats),

      rows: sortedRows,

      members,

      memberNames: members.map((m) => m.name),

      adjustmentSummary: cloneAdjustmentTotals(adjustmentEntry?.totals),

    };

    // Nhóm quản lý (design 4.1): tra kind theo normalizeName(tên tổ) trên teams + formerTeams;
    // vắng mặt key khi không phải nhóm quản lý để output giữ nguyên byte-identical.
    if (teamTimeline && teamTimeline.kindLookup && teamTimeline.kindLookup.byName.get(normalizeName(entry.name)) === true) {

      out.countOnly = true;

    }

    return out;

  }).sort((a, b) => {

    if ((b.stats.kpi || 0) !== (a.stats.kpi || 0)) {

      return (b.stats.kpi || 0) - (a.stats.kpi || 0);

    }

    if ((b.stats.decls || 0) !== (a.stats.decls || 0)) {

      return (b.stats.decls || 0) - (a.stats.decls || 0);

    }

    return a.name.localeCompare(b.name, "vi", { sensitivity: "base" });

  });



  const teamKeys = teamList.map((t) => t.key).join("|");



  const summaryFinal = finalizeStats(summaryStats);

  summaryFinal.adjustmentTotals = cloneAdjustmentTotals(adjustmentMeta.totalsByCategory);
  const serviceCount = adjustmentMeta.applied.filter(row => row.adjustment?.serviceDate).length;
  if (serviceCount > 0) summaryFinal.serviceCount = serviceCount;

  const summaryLicenseList = summaryFinal.licenseCodes || [];

  const summaryLicenseSummary = summaryLicenseList.join(", ");



  const timelineByMonth = new Map();

  const teamTimelineByMonth = new Map();



  const registerTimeline = (row) => {

    const monthKey = row.date ? row.date.slice(0, 7) : "";

    if (!monthKey) return;

    if (!timelineByMonth.has(monthKey)) {

      timelineByMonth.set(monthKey, { key: monthKey, label: formatMonthLabel(monthKey), stats: createStats() });

    }

    accumulate(timelineByMonth.get(monthKey).stats, row);



    if (!teamTimelineByMonth.has(monthKey)) {

      teamTimelineByMonth.set(monthKey, new Map());

    }

    const monthTeamMap = teamTimelineByMonth.get(monthKey);

    const teamName = row.team || "Chưa gán tổ đội";

    if (!monthTeamMap.has(teamName)) {

      monthTeamMap.set(teamName, createStats());

    }

    accumulate(monthTeamMap.get(teamName), row);

  };



  preparedRows.forEach(registerTimeline);



  const sortedTimeline = Array.from(timelineByMonth.values()).sort((a, b) => a.key.localeCompare(b.key));

  const filledTimeline = [];
  if (sortedTimeline.length >= 2) {
    const firstKey = sortedTimeline[0].key;
    const lastKey = sortedTimeline[sortedTimeline.length - 1].key;
    const dataByMonth = new Map(sortedTimeline.map((entry) => [entry.key, entry]));
    let current = firstKey;
    while (current <= lastKey) {
      filledTimeline.push(
        dataByMonth.get(current) || { key: current, label: formatMonthLabel(current), stats: createStats() },
      );
      const [y, m] = current.split('-').map(Number);
      const nextDate = new Date(y, m, 1);
      current = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}`;
    }
  } else {
    filledTimeline.push(...sortedTimeline);
  }

  const recentTimeline = filledTimeline.slice(-6);

  const trendSeries = recentTimeline.map((entry) => {

    // Cung ky nam truoc: tra cuu thang year-1 trong timeline day du; thang khong co
    // du lieu that (chi co trong filledTimeline) thi null — net dut se ngat tai do.
    const [yearPart, monthPart] = entry.key.split("-");
    const prevKey = `${Number(yearPart) - 1}-${monthPart}`;
    const prevStats = timelineByMonth.get(prevKey)?.stats || null;

    return {

      period: entry.label,

      kpi: Math.round(entry.stats.kpi * 10) / 10,

      decls: entry.stats.decls,

      items: entry.stats.items,

      licenses: entry.stats.licenses,

      kpiPrev: prevStats ? Math.round(prevStats.kpi * 10) / 10 : null,

      declsPrev: prevStats ? prevStats.decls : null,

    };

  });



  const topTeamNames = teamList.slice(0, 3).map((team) => team.name);

  const teamTrendSeries = recentTimeline.map((entry) => {

    const monthTeams = teamTimelineByMonth.get(entry.key) || new Map();

    const row = { period: entry.label };

    for (const teamName of topTeamNames) {

      const stats = monthTeams.get(teamName);

      row[teamName] = stats ? Math.round(stats.kpi * 10) / 10 : 0;

    }

    row.Tổng = Math.round(entry.stats.kpi * 10) / 10;

    return row;

  });



  const computeStatsInRange = (fromISO, toISO) => {

    const fromTs = fromISO ? new Date(fromISO).getTime() : Number.NEGATIVE_INFINITY;

    const toTs = toISO ? new Date(toISO).getTime() : Number.POSITIVE_INFINITY;

    const stats = createStats();

    for (const row of comparisonRows) {

      const ts = row.date ? new Date(row.date).getTime() : Number.NaN;

      if (Number.isNaN(ts)) continue;

      if (ts < fromTs || ts > toTs) continue;

      accumulate(stats, row);

    }

    return finalizeStats(stats);

  };



  let comparison = null;

  if (start && end) {

    const startDate = new Date(start);

    const endDate = new Date(end);

    if (!Number.isNaN(startDate) && !Number.isNaN(endDate)) {

      const { prevFromISO, prevToISO } = previousPeriodRange(start, end);

      const currentStats = finalizeStats(summaryStats);

      const previousStats = computeStatsInRange(prevFromISO, prevToISO);

      comparison = {

        current: currentStats,

        previous: previousStats,

        delta: {

          kpi: Math.round((currentStats.kpi - previousStats.kpi) * 10) / 10,

          kpiPercent:

            previousStats.kpi > 0

              ? Math.round(((currentStats.kpi - previousStats.kpi) / previousStats.kpi) * 1000) / 10

              : null,

          decls: currentStats.decls - previousStats.decls,

        },

      };

    }

  }



  const staffAdjustmentSummaries = Array.from(adjustmentMeta.byStaff.values()).map((entry) => ({

    key: entry.key,

    name: entry.name,

    teams: Array.from(entry.teamNames || []),

    totals: cloneAdjustmentTotals(entry.totals),

  }));

  const teamAdjustmentSummaries = Array.from(adjustmentMeta.byTeam.values()).map((entry) => ({

    key: entry.key,

    name: entry.name,

    totals: cloneAdjustmentTotals(entry.totals),

  }));

  adjustmentMeta.staffSummaries = staffAdjustmentSummaries;

  adjustmentMeta.teamSummaries = teamAdjustmentSummaries;

  adjustmentMeta.totalsByCategory = cloneAdjustmentTotals(adjustmentMeta.totalsByCategory);

  delete adjustmentMeta.byStaff;

  delete adjustmentMeta.byTeam;



  let rulePeriodsInRange = 0;

  for (const period of timelinePeriods(timeline)) {

    const periodStart = period.from || "";

    const periodEnd = period.to || "";

    if (start && periodEnd && periodEnd < start) continue;

    if (end && periodStart && periodStart > end) continue;

    rulePeriodsInRange += 1;

  }



  // spec hq-office-stats design 3: offices xếp decls giảm dần; hoà thì mã tăng dần,
  // mã rỗng (chưa rõ chi cục) luôn đứng CUỐI trong nhóm hoà — không bao giờ đứng đầu.
  const officeItems = [...officeAcc.entries()].map(([maHq, entry]) => {
    const loaiHinh = [...entry.loaiHinh.entries()]

      .map(([code, decls]) => ({ code, decls }))

      .sort((a, b) => (b.decls !== a.decls ? b.decls - a.decls : a.code.localeCompare(b.code)));

    const staffRanking = [...entry.staff.values()].sort((a, b) => {
      if (b.decls !== a.decls) return b.decls - a.decls;
      return a.staffName.localeCompare(b.staffName, "vi") || a.staffKey.localeCompare(b.staffKey);
    });

    const topCompanies = [...entry.companies.values()]
      .sort((a, b) => (b.decls !== a.decls ? b.decls - a.decls : a.name.localeCompare(b.name, "vi")))
      .slice(0, 5);

    return {
      maHq,
      decls: entry.decls,
      share: 0,
      loaiHinh,
      topStaff: staffRanking.length > 0 ? staffRanking[0] : null,
      staff: staffRanking,
      imports: entry.imports,
      exports: entry.exports,
      kpi: entry.kpi,
      unassigned: entry.unassigned,
      companyCount: entry.companies.size,
      topCompanies,
      timeline: [...entry.timeline.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([key, decls]) => ({ key, decls })),
      prevDecls: officePrevAcc.get(maHq) || 0,
    };
  });
  const officesPreviousOnly = [...officePrevAcc.entries()]
    .filter(([maHq]) => !officeAcc.has(maHq))
    .map(([maHq, decls]) => ({ maHq, decls }))
    .sort((a, b) => (b.decls !== a.decls ? b.decls - a.decls : a.maHq.localeCompare(b.maHq)));

  const officeTotalDecls = officeItems.reduce((sum, office) => sum + office.decls, 0);

  for (const office of officeItems) {
    office.share = officeTotalDecls > 0 ? office.decls / officeTotalDecls : 0;
  }

  officeItems.sort((a, b) => {
    if (b.decls !== a.decls) return b.decls - a.decls;
    if (a.maHq === "") return 1;
    if (b.maHq === "") return -1;
    return a.maHq.localeCompare(b.maHq);
  });



  return {

    rows: sortedRows,

    offices: officeItems,
    officesPreviousOnly,
    officesTimelineUnit: officeTimelineByDay ? "day" : "month",

    unknownTypeCodes: listUnclassifiedTypeCodes(typeCodeItems, { timeline, fallbackRules: effectiveRules }),

    summary: {

      ...summaryFinal,

      companyCount: companyKeys.size,

      licenseSummary: summaryLicenseSummary || "—",

    },

    staff: {

      list: staffList,

      byKey: new Map(staffList.map((item) => [item.key, item])),

      keysHash: staffKeys,

    },

    teams: {

      list: teamList,

      byKey: new Map(teamList.map((item) => [item.key, item])),

      keysHash: teamKeys,

    },

    range: { from: start || "", to: end || "" },

    rules: effectiveRules,

    ruleMode: timeline.length ? "timeline" : "single",

    rulePeriodsInRange,

    trend: {

      series: trendSeries,

      teamSeries: teamTrendSeries,

      comparison,

      topTeams: topTeamNames,

    },

    adjustments: adjustmentMeta,

  };

}



export function aggregateByCompany(rows, options = {}) {

  const {

    includeStaff = false,

    includeTeam = false,

  } = options;



  if (!Array.isArray(rows) || rows.length === 0) {

    return [];

  }



  const map = new Map();



  for (const row of rows) {

    if (!row || (row.isAdjustment && row.adjustment?.serviceDate)) continue;

    const mst = normalizeStr(row.mst) || "";

    const company = normalizeStr(row.cong_ty) || "";

    const staffName = includeStaff ? normalizeStr(row.nhan_vien) || "Chưa gán" : "";

    const teamName = includeTeam ? normalizeStr(row.team) || "Chưa gán tổ đội" : "";



    const keyParts = [mst, company];

    if (includeTeam) keyParts.push(teamName);

    if (includeStaff) keyParts.push(staffName);

    const key = keyParts.join("|#|");



    if (!map.has(key)) {

      map.set(key, {

        mst: mst || row.mst || "",

        cong_ty: company || row.cong_ty || "",

        staff: includeStaff ? (row.nhan_vien || "Chưa gán") : undefined,

        team: includeTeam ? (row.team || "Chưa gán tổ đội") : undefined,

        decls: 0,

        items: 0,

        licenses: 0,

        kpi: 0,

        loai_hinh: new Set(),

        modes: new Set(),

        co: 0,

        coLines: 0,

        licenseCodes: new Set(),

        licenseExcluded: new Set(),

      });

    }



    const entry = map.get(key);

    entry.decls += 1;

    entry.items += Number(row.num_items || 0);

    entry.licenses += Number(row.licenses || 0);

    entry.kpi += Number(row.kpi || 0);



    if (row.loai_hinh) {

      entry.loai_hinh.add(row.loai_hinh);

    }

    if (row.isExport === true) {

      entry.modes.add("Xuất");

    } else if (row.isExport === false) {

      entry.modes.add("Nhập");

    }



    if (row.hasCO) {

      entry.co += 1;

    }

    const coLines = Number(row.coLineCount || row.co_line_count || 0);

    if (Number.isFinite(coLines)) {

      entry.coLines += coLines;

    }



    if (entry.licenseCodes instanceof Set) {

      const codes = Array.isArray(row.licenseCodes) ? row.licenseCodes : [];

      for (const code of codes) {

        const normalized = normalizeStr(code).toUpperCase();

        if (normalized) {

          entry.licenseCodes.add(normalized);

        }

      }

    }



    if (entry.licenseExcluded instanceof Set) {

      const excluded = Array.isArray(row.licenseExcludedCodes) ? row.licenseExcludedCodes : [];

      for (const code of excluded) {

        const normalized = normalizeStr(code).toUpperCase();

        if (normalized) {

          entry.licenseExcluded.add(normalized);

        }

      }

    }

  }



  return Array.from(map.values()).map((entry) => {

    const licenseCodes = Array.from(entry.licenseCodes || []);

    const licenseExcluded = Array.from(entry.licenseExcluded || []);

    const licenseSummary = licenseCodes.join(", ");

    const excludedSummary = licenseExcluded.join(", ");

    const tooltipParts = [];

    if (licenseSummary) {

      tooltipParts.push(`Áp dụng: ${licenseSummary}`);

    }

    if (licenseExcluded.length) {

      tooltipParts.push(`Loại trừ: ${excludedSummary}`);

    }

    return {

      mst: entry.mst,

      cong_ty: entry.cong_ty,

      staff: entry.staff,

      team: entry.team,

      decls: entry.decls,

      items: entry.items,

      licenses: entry.licenses,

      kpi: Math.round(entry.kpi * 10) / 10,

      loai_hinh: Array.from(entry.loai_hinh).join(", ") || "—",

      modes: Array.from(entry.modes).join(", ") || "—",

      co: entry.co,

      coLines: entry.coLines,

      licenseCodes,

      licenseExcluded,

      licenseSummary: licenseSummary || "—",

      licenseTooltip: tooltipParts.join("\n") || "—",

    };

  }).sort((a, b) => {

    if (b.kpi !== a.kpi) return b.kpi - a.kpi;

    if (b.decls !== a.decls) return b.decls - a.decls;

    return (a.cong_ty || "").localeCompare(b.cong_ty || "", "vi", { sensitivity: "base" });

  });

}



export default {

  QUICK_RANGE_OPTIONS,

  computeQuickRange,

  buildReportData,

  aggregateByCompany,

};



