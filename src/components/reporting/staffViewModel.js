// Pure helpers cho view "Theo nhân viên" (spec ui-refresh-2026 task 2.8a).
// Không import React — input truyền vào, output trả ra, không mutate.

import { normalizeName } from "@/lib/store.js";

export const STAFF_TABLE_SORT_KEYS = ["name", "team", "decls", "items", "kpi", "adjust", "total", "companies"];
export const COMPANY_TABLE_SORT_KEYS = ["cong_ty", "mst", "staff", "decls", "kpi", "isNew"];
export const STAFF_SORT_KEYS = Array.from(new Set([...STAFF_TABLE_SORT_KEYS, ...COMPANY_TABLE_SORT_KEYS]));

export const DEFAULT_STAFF_SORT = { key: "kpi", direction: "desc" };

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
  return Math.round(value * 10000) / 10000;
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

// Dựng rows phẳng cho bảng nhân viên. stats.kpi của read model đã gồm điểm
// cộng trừ, nên tách giống view Theo tổ đội: KPI = tổng - cộng trừ.
export function buildStaffRows(staffList) {
  const safeRows = Array.isArray(staffList) ? staffList : [];
  return safeRows.map((staff) => {
    const stats = staff?.stats && typeof staff.stats === "object" ? staff.stats : {};
    const total = finiteNumber(stats.kpi);
    const adjust = finiteNumber(staff?.adjustmentMetrics?.totalPoints);
    const facts = companyFactsForStaff(staff);
    const identities = [];
    const companyNames = [];

    for (const fact of facts) {
      uniquePush(identities, companyIdentity(fact.row));
      uniquePush(companyNames, companyDisplayName(fact.row));
    }

    const teamNames = Array.isArray(staff?.teamNames)
      ? staff.teamNames.map(text).filter(Boolean)
      : [];
    const team = text(staff?.teamLabel) || teamNames.join(", ");

    return {
      key: text(staff?.key),
      name: text(staff?.name),
      team,
      teamNames: teamNames.length ? teamNames : (team ? [team] : []),
      decls: finiteNumber(stats.decls),
      items: finiteNumber(stats.items),
      kpi: total - adjust,
      adjust,
      total,
      companies: identities.filter(Boolean).length,
      companyNames,
      // Nhân viên countOnly (quản lý chỉ đếm số tờ): bảng giữ dòng, ô điểm hiển thị "—".
      ...(staff?.countOnly ? { countOnly: true } : {}),
    };
  });
}

function staffMatchesTeam(staff, team) {
  const rawTeam = text(team);
  const needle = normalized(rawTeam);
  if (!needle || needle === "all") return true;

  const teamNames = Array.isArray(staff?.teamNames)
    ? staff.teamNames.map(text).filter(Boolean)
    : [];
  const teamLabel = text(staff?.teamLabel) || text(staff?.team);

  if (rawTeam === "__unassigned_team__") {
    return teamNames.length === 0 || normalized(teamLabel) === normalized("Chưa gán tổ đội");
  }

  const candidates = [staff?.teamKey, staff?.team, staff?.teamLabel, ...teamNames];
  return candidates.some((candidate) => {
    const value = text(candidate);
    return value === rawTeam || normalized(value) === needle;
  });
}

function staffMatchesQuery(staff, query) {
  const needle = normalized(text(query));
  if (!needle) return true;

  const candidates = [staff?.key, staff?.name];
  for (const fact of companyFactsForStaff(staff)) {
    candidates.push(fact.row?.mst, fact.row?.cong_ty);
  }

  return candidates.some((candidate) => normalized(candidate).includes(needle));
}

// rows là staff items của read model. q tìm tên nhân viên, MST và công ty;
// team nhận key tổ đội của read model (hoặc tên tổ tương đương).
export function filterStaffRows(rows, { q = "", team = "all" } = {}) {
  const safeRows = Array.isArray(rows) ? rows : [];
  return safeRows.filter((staff) => staffMatchesTeam(staff, team) && staffMatchesQuery(staff, q));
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

export function filterCompanyRows(rows, { q = "" } = {}) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const needle = normalized(text(q));
  if (!needle) return safeRows.slice();
  return safeRows.filter((row) => {
    const candidates = [row?.cong_ty, row?.mst, row?.staff];
    return candidates.some((candidate) => normalized(candidate).includes(needle));
  });
}

function metricValue(row, key, fallback) {
  const direct = numberOrNull(row?.[key]);
  return direct ?? fallback;
}

// totals của bảng staff, tính trên toàn bộ rows sau lọc (không chỉ trang hiện tại).
export function buildStaffTotals(rows) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const totals = safeRows.reduce(
    (sum, row) => {
      const total = metricValue(row, "total", finiteNumber(row?.stats?.kpi));
      const adjust = metricValue(row, "adjust", finiteNumber(row?.adjustmentMetrics?.totalPoints));
      const kpi = metricValue(row, "kpi", total - adjust);
      sum.decls += metricValue(row, "decls", finiteNumber(row?.stats?.decls));
      sum.items += metricValue(row, "items", finiteNumber(row?.stats?.items));
      sum.kpi += kpi;
      sum.adjust += adjust;
      sum.total += total;
      return sum;
    },
    { decls: 0, items: 0, kpi: 0, adjust: 0, total: 0 },
  );

  return {
    decls: totals.decls,
    items: totals.items,
    kpi: roundPoints(totals.kpi),
    adjust: roundPoints(totals.adjust),
    total: roundPoints(totals.total),
  };
}

// Đọc param sort=<column>:<asc|desc>; sai hoặc thiếu -> mặc định kpi:desc.
const UNASSIGNED_STAFF_KEY = "__unassigned_staff__";

function isRankedStaffRow(row) {
  return Boolean(row) && !row.countOnly && row.key !== UNASSIGNED_STAFF_KEY;
}

// design mục 9: hạng 1-based trong số người được xếp hạng (không count-only, không nhóm
// chưa gán) theo thứ tự mảng (thứ tự máy chủ); move lấy từ Map của buildRankMoves.
export function attachRanks(rows, moves) {
  const safeRows = Array.isArray(rows) ? rows : [];
  let position = 0;
  return safeRows.map((row) => {
    if (!isRankedStaffRow(row)) {
      return { ...row, rank: null, move: null };
    }
    position += 1;
    const move = moves instanceof Map ? moves.get(row.key) : null;
    return { ...row, rank: position, move: Number.isFinite(move) ? move : null };
  });
}

// design mục 9: vsTeam = phần trăm lệch của điểm kpi so với trung bình những người được
// xếp hạng cùng tên tổ đầu tiên; null khi tổ có dưới 2 người xếp hạng hoặc trung bình là 0.
export function attachTeamAverage(rows) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const teams = new Map();
  for (const row of safeRows) {
    if (!isRankedStaffRow(row)) continue;
    const teamName = Array.isArray(row?.teamNames) && row.teamNames.length ? row.teamNames[0] : text(row?.team);
    if (!teamName) continue;
    if (!teams.has(teamName)) teams.set(teamName, []);
    teams.get(teamName).push(finiteNumber(row?.kpi));
  }
  const means = new Map();
  for (const [teamName, values] of teams) {
    if (values.length < 2) continue;
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    if (mean !== 0) means.set(teamName, mean);
  }
  return safeRows.map((row) => {
    if (!isRankedStaffRow(row)) return { ...row, vsTeam: null };
    const teamName = Array.isArray(row?.teamNames) && row.teamNames.length ? row.teamNames[0] : text(row?.team);
    const mean = teamName ? means.get(teamName) : undefined;
    if (!Number.isFinite(mean)) return { ...row, vsTeam: null };
    return { ...row, vsTeam: Math.round(((finiteNumber(row?.kpi) - mean) / mean) * 1000) / 10 };
  });
}

// design mục 9: above = trên trung bình tổ, below = dưới, idle = chưa có tờ khai nhưng
// vẫn được xếp hạng (count-only không tính); giá trị khác trả về nguyên danh sách.
export function filterStaffByState(rows, show) {
  const safeRows = Array.isArray(rows) ? rows : [];
  if (show === "above") return safeRows.filter((row) => Number.isFinite(row?.vsTeam) && row.vsTeam > 0);
  if (show === "below") return safeRows.filter((row) => Number.isFinite(row?.vsTeam) && row.vsTeam < 0);
  if (show === "idle") return safeRows.filter((row) => finiteNumber(row?.decls) === 0 && row?.rank !== null && row?.rank !== undefined);
  return safeRows;
}

export function parseStaffSortParam(raw) {
  if (typeof raw === "string" && raw.includes(":")) {
    const [key, direction] = raw.split(":");
    if (STAFF_SORT_KEYS.includes(key) && (direction === "asc" || direction === "desc")) {
      return { key, direction };
    }
  }
  return { ...DEFAULT_STAFF_SORT };
}

// null khi là mặc định — giữ URL sạch.
export function serializeStaffSort(sort) {
  if (!sort || !STAFF_SORT_KEYS.includes(sort.key)) return null;
  const direction = sort.direction === "asc" ? "asc" : "desc";
  if (sort.key === DEFAULT_STAFF_SORT.key && direction === DEFAULT_STAFF_SORT.direction) return null;
  return `${sort.key}:${direction}`;
}

export function parseStaffQueryParam(raw) {
  return typeof raw === "string" ? text(raw) : "";
}

export function serializeStaffQuery(value) {
  const query = text(value);
  return query || null;
}

export function parseStaffTeamParam(raw) {
  return typeof raw === "string" && text(raw) ? text(raw) : "all";
}

export function serializeStaffTeam(value) {
  const team = text(value);
  return !team || team === "all" ? null : team;
}

export function parseStaffByParam(raw) {
  return raw === "company" ? "company" : "staff";
}

const STAFF_SHOW_VALUES = new Set(["above", "below", "idle"]);

// design mục 9: lọc nhanh theo trạng thái trong URL `show`; mặc định "all" (Tất cả),
// giá trị lạ quy về "all" và không bao giờ ghi vào URL.
export function parseStaffShowParam(raw) {
  return typeof raw === "string" && STAFF_SHOW_VALUES.has(raw) ? raw : "all";
}

export function serializeStaffShow(value) {
  return STAFF_SHOW_VALUES.has(value) ? value : null;
}

export function serializeStaffBy(value) {
  return value === "company" ? "company" : null;
}
