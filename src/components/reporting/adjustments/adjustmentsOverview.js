// Tab Điểm cộng trừ ý tưởng B (spec adjustments-tab-redo, design mục 1): một hàm thuần dựng
// dải số, nhận định trong kỳ và danh sách nhân viên kèm chi tiết. Chỉ phiếu trong kỳ (tháng của
// phiếu); chỉ phiếu đã duyệt vào điểm và lỗi, phiếu chờ/từ chối chỉ đếm.
import { normalizeName } from "@/lib/store.js";
import { rankStaff } from "../overview/overviewMath.js";
import {
  buildAdjustmentKeyNumbers,
  buildErrorRates,
  buildFaultCompanies,
  faultOf,
  filterAdjustmentsInRange,
} from "./adjustmentsStats.js";

const UNASSIGNED_STAFF_KEY = "__unassigned_staff__";
const DAY_MS = 24 * 60 * 60 * 1000;
const LONG_RANGE_DAYS = 62;
const WORST_RATE_MIN_DECLS = 20;

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;
const round1 = (value) => Math.round((Number(value) || 0) * 10) / 10;
const toList = (value) => (Array.isArray(value) ? value : []);
const pointsOf = (slip) => Number(slip?.totalPoints) || 0;
const pointFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const rateFormat = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const intFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const signed = (value) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${pointFormat.format(Math.abs(value))}`;
const percent = (ratio) => `${intFormat.format(Math.round((Number(ratio) || 0) * 100))}%`;
const pad2 = (value) => String(value).padStart(2, "0");

function localDateKey(value) {
  const ts = Date.parse(String(value || ""));
  if (!Number.isFinite(ts)) return "";
  const date = new Date(ts);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function rangeDays(range) {
  const from = Date.parse(`${range?.from}T00:00:00Z`);
  const to = Date.parse(`${range?.to}T00:00:00Z`);
  return Number.isFinite(from) && Number.isFinite(to) ? Math.round((to - from) / DAY_MS) + 1 : 0;
}

function groupTypes(slips) {
  const types = new Map();
  for (const slip of slips) {
    const key = String(slip.optionKey || slip.category || "khac");
    const entry = types.get(key) || { key, label: slip.label || slip.category || "Khác", group: slip.groupLabel || "", points: 0, count: 0, quantity: 0 };
    entry.points += pointsOf(slip);
    entry.count += 1;
    entry.quantity += Number(slip.quantity) || 0;
    types.set(key, entry);
  }
  return [...types.values()]
    .map((entry) => ({ ...entry, points: round2(entry.points) }))
    .sort((a, b) => Math.abs(b.points) - Math.abs(a.points) || b.count - a.count);
}

function buildRanks(staffList) {
  const staff = toList(staffList).filter((person) => person && person.key !== UNASSIGNED_STAFF_KEY);
  const adjOf = (person) => Number(person.adjustmentMetrics?.totalPoints) || 0;
  const pure = staff.map((person) => ({ ...person, stats: { ...person.stats, kpi: round2((Number(person.stats?.kpi) || 0) - adjOf(person)) } }));
  const rankOf = (rows) => new Map(rankStaff(rows, { metric: "kpi", count: "all" }).map((person, index) => [person.key, index + 1]));
  return { pure: rankOf(pure), final: rankOf(staff) };
}

function buildInsights({ approved, inRange, people, avgErrRate, strip, now }) {
  const insights = [];
  const plusTypes = groupTypes(approved.filter((slip) => pointsOf(slip) > 0));
  if (plusTypes.length && strip.positive > 0) {
    const top = plusTypes[0];
    insights.push({ kind: "topPlus", text: `${top.label} mang lại nhiều điểm cộng nhất: ${signed(top.points)} điểm (${percent(top.points / strip.positive)} điểm cộng).` });
  }
  const staffFaults = approved.filter((slip) => faultOf(slip) === "staff");
  if (staffFaults.length) {
    const quantity = staffFaults.reduce((sum, slip) => sum + (Number(slip.quantity) || 0), 0);
    const points = round2(staffFaults.reduce((sum, slip) => sum + pointsOf(slip), 0));
    const share = strip.negative > 0 && points < 0 ? `, ${percent(Math.abs(points) / strip.negative)} điểm trừ` : "";
    const avg = avgErrRate === null ? "" : ` Mức chung ${rateFormat.format(avgErrRate)} lỗi / 100 tờ.`;
    insights.push({ kind: "staffFault", text: `Lỗi nhân viên làm ${intFormat.format(quantity)} tờ khai phải sửa, huỷ hoặc hoàn thuế (${signed(points)} điểm${share}).${avg}` });
  }
  const worst = people
    .filter((person) => person.decls >= WORST_RATE_MIN_DECLS && person.staffErrors > 0 && avgErrRate !== null && person.errRate > avgErrRate)
    .sort((a, b) => b.errRate - a.errRate || b.staffErrors - a.staffErrors)[0];
  if (worst) {
    insights.push({
      kind: "worstRate",
      staffKey: worst.key,
      text: `${worst.name} có tỉ lệ lỗi cao nhất: ${intFormat.format(worst.staffErrors)} tờ lỗi trên ${intFormat.format(worst.decls)} tờ (${rateFormat.format(worst.errRate)} / 100 tờ, gấp ${rateFormat.format(worst.errRate / avgErrRate)} lần mức chung).`,
    });
  }
  const movers = people.filter((person) => person.move).sort((a, b) => Math.abs(b.move) - Math.abs(a.move));
  if (movers.length) {
    const top = movers[0];
    insights.push({ kind: "rankMoves", text: `Điểm cộng trừ làm ${intFormat.format(movers.length)} người đổi hạng; nhiều nhất ${top.name} ${top.move > 0 ? "lên" : "xuống"} ${intFormat.format(Math.abs(top.move))} bậc.` });
  }
  const company = buildFaultCompanies(approved).find((entry) => entry.key !== "__none__");
  if (company) {
    insights.push({ kind: "faultCompany", taxCode: company.taxCode, name: company.name, text: `Khách hàng gây sửa, huỷ nhiều nhất: ${company.name} (${intFormat.format(company.errors)} tờ khai).` });
  }
  const pending = inRange.filter((slip) => slip.status === "pending");
  if (pending.length) {
    const oldest = Math.min(...pending.map((slip) => Date.parse(String(slip.createdAt || ""))).filter(Number.isFinite));
    const wait = Number.isFinite(oldest) ? `, phiếu lâu nhất đã chờ ${intFormat.format(Math.max(0, Math.floor((now - oldest) / DAY_MS)))} ngày` : "";
    insights.push({ kind: "pending", text: `${intFormat.format(pending.length)} phiếu chờ duyệt${wait}.` });
  }
  return insights;
}

export function buildAdjustmentsOverview({ list, staffList, range, summaryKpi = 0, now = Date.now() } = {}) {
  const inRange = filterAdjustmentsInRange(list, range);
  const approved = inRange.filter((slip) => slip?.status === "approved");
  const strip = {
    ...buildAdjustmentKeyNumbers({ list: inRange, summaryKpi }),
    positiveCount: approved.filter((slip) => pointsOf(slip) > 0).length,
    negativeCount: approved.filter((slip) => pointsOf(slip) < 0).length,
  };
  const avgErrRate = buildErrorRates({ list: inRange, rows: staffList, by: "staff" }).total.staffRate;
  const timelineUnit = rangeDays(range) > LONG_RANGE_DAYS ? "month" : "day";
  const ranks = buildRanks(staffList);
  let outsideCount = 0;

  const entries = new Map();
  for (const row of toList(staffList)) {
    if (!row || row.key === UNASSIGNED_STAFF_KEY) continue;
    entries.set(normalizeName(row.name || ""), { row, slips: [] });
  }
  for (const slip of inRange) {
    const nameKey = normalizeName(slip.staffName || "");
    const entry = entries.get(nameKey) || { row: null, name: slip.staffName || "Chưa gán", team: slip.teamName || "", slips: [] };
    entry.slips.push(slip);
    entries.set(nameKey, entry);
  }

  const people = [];
  for (const [nameKey, entry] of entries) {
    const decls = Number(entry.row?.stats?.decls) || 0;
    if (!decls && !entry.slips.length) continue;
    const mine = entry.slips.filter((slip) => slip.status === "approved");
    const plus = round2(mine.filter((slip) => pointsOf(slip) > 0).reduce((sum, slip) => sum + pointsOf(slip), 0));
    const minus = round2(Math.abs(mine.filter((slip) => pointsOf(slip) < 0).reduce((sum, slip) => sum + pointsOf(slip), 0)));
    const staffErrors = mine.filter((slip) => faultOf(slip) === "staff").reduce((sum, slip) => sum + (Number(slip.quantity) || 0), 0);
    const buckets = new Map();
    let personOutside = 0;
    for (const slip of mine) {
      const key = timelineUnit === "month" ? String(slip.month || "").slice(0, 7) : slip.serviceDate || localDateKey(slip.createdAt);
      const inside = timelineUnit === "month" ? Boolean(key) : key >= String(range?.from || "") && key <= String(range?.to || "9999");
      if (!key || !inside) {
        personOutside += 1;
        continue;
      }
      buckets.set(key, round2((buckets.get(key) || 0) + pointsOf(slip)));
    }
    outsideCount += personOutside;
    const key = entry.row?.key || `__slip__${nameKey}`;
    const pureRank = entry.row ? ranks.pure.get(key) : undefined;
    const rank = entry.row ? ranks.final.get(key) : undefined;
    people.push({
      key,
      name: entry.row?.name || entry.name,
      team: entry.row?.teamLabel || entry.row?.team || entry.team || entry.slips[0]?.teamName || "",
      inStaffList: Boolean(entry.row),
      decls,
      plus,
      minus,
      net: round2(plus - minus),
      approvedCount: mine.length,
      pendingCount: entry.slips.filter((slip) => slip.status === "pending").length,
      rejectedCount: entry.slips.filter((slip) => slip.status === "rejected").length,
      staffErrors,
      errRate: decls ? round1((staffErrors / decls) * 100) : null,
      rank: rank ?? null,
      move: pureRank && rank ? pureRank - rank : 0,
      types: groupTypes(mine),
      slips: [...entry.slips].sort((a, b) => String(b.serviceDate || b.createdAt || "").localeCompare(String(a.serviceDate || a.createdAt || ""))),
      outsideCount: personOutside,
      timeline: [...buckets.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([bucket, points]) => ({ key: bucket, points })),
    });
  }
  people.sort((a, b) => b.net - a.net || b.decls - a.decls || String(a.name).localeCompare(String(b.name), "vi"));

  return {
    strip,
    insights: buildInsights({ approved, inRange, people, avgErrRate, strip, now }),
    people,
    avgErrRate,
    timelineUnit,
    outsideCount,
  };
}
