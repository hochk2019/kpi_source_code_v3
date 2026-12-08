// insights.js — khối "Nhận định trong kỳ" (spec report-page-upgrade design 6.3). Thuần, tối đa 5 nhận định.
import { percentChange } from "@/components/reporting/overview/overviewMath.js";

const UNASSIGNED_STAFF_KEY = "__unassigned_staff__";
const MAX_INSIGHTS = 5;

const intFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const toNumber = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
const shareOf = (part, total) => (total > 0 ? Math.round((part / total) * 1000) / 10 : 0);

function teamChanges(teams, previous) {
  const before = new Map(
    (Array.isArray(previous?.teams) ? previous.teams : []).filter((item) => item?.key).map((item) => [item.key, toNumber(item.kpi)]),
  );
  return (Array.isArray(teams) ? teams : [])
    .filter((team) => team && !team.countOnly && before.get(team.key) > 0)
    .map((team) => ({ name: team.name, change: percentChange(toNumber(team.stats?.kpi), before.get(team.key)) }))
    .filter((item) => item.change !== null);
}

/**
 * buildInsights({ summary, previous, teams, staff, companyInsights, suffix }) -> Insight[]
 * Insight = { id, tone: "up" | "down" | "warn" | "info", text, target? }. Các luật chạy theo thứ tự của bảng
 * design 6.3, mỗi luật tối đa một nhận định, dừng ở năm.
 */
export function buildInsights({ summary, previous, teams, staff, companyInsights, suffix = "" } = {}) {
  const insights = [];
  const add = (item) => {
    if (insights.length < MAX_INSIGHTS) insights.push(item);
  };

  const decls = toNumber(summary?.decls);
  const previousDecls = previous?.summary ? toNumber(previous.summary.decls) : null;
  const declsChange = previousDecls === null ? null : percentChange(decls, previousDecls);
  if (declsChange !== null && Math.abs(declsChange) >= 5) {
    const up = declsChange > 0;
    add({
      id: "decls-change",
      tone: up ? "up" : "down",
      text: `Tờ khai ${up ? "tăng" : "giảm"} ${oneDecimal.format(Math.abs(declsChange))}% ${suffix} (${intFormat.format(decls)} so với ${intFormat.format(previousDecls)}).`,
    });
  }

  const changes = teamChanges(teams, previous);
  const best = changes.reduce((top, item) => (item.change > (top?.change ?? -Infinity) ? item : top), null);
  if (best && best.change >= 10) {
    add({
      id: "team-up",
      tone: "up",
      text: `${best.name} tăng ${oneDecimal.format(best.change)}% điểm KPI ${suffix}, mạnh nhất trong các tổ.`,
      target: { view: "teams" },
    });
  }
  const worst = changes.reduce((low, item) => (item.change < (low?.change ?? Infinity) ? item : low), null);
  if (worst && worst.change <= -10) {
    add({
      id: "team-down",
      tone: "down",
      text: `${worst.name} giảm ${oneDecimal.format(Math.abs(worst.change))}% điểm KPI ${suffix}.`,
      target: { view: "teams" },
    });
  }

  const ranked = (Array.isArray(staff) ? staff : []).filter(
    (person) => person && !person.countOnly && person.key !== UNASSIGNED_STAFF_KEY,
  );
  const idle = ranked.filter((person) => toNumber(person.stats?.decls) === 0).length;
  if (idle >= 1) {
    add({
      id: "idle-staff",
      tone: "warn",
      text: `${intFormat.format(idle)} nhân viên chưa có tờ khai trong kỳ.`,
      target: { view: "staff", sort: "decls:asc" },
    });
  }

  const topCompany = Array.isArray(companyInsights?.companies) ? companyInsights.companies[0] : null;
  if (topCompany && shareOf(toNumber(topCompany.decls), decls) >= 15) {
    add({
      id: "top-company",
      tone: "info",
      text: `${topCompany.name} chiếm ${oneDecimal.format(shareOf(toNumber(topCompany.decls), decls))}% số tờ khai của kỳ.`,
      target: { view: "companies" },
    });
  }

  const newCompanies = toNumber(companyInsights?.newCompanyCount);
  if (newCompanies >= 1) {
    add({
      id: "new-companies",
      tone: "info",
      text: `${intFormat.format(newCompanies)} doanh nghiệp mới trong kỳ.`,
      target: { view: "companies", new: "1" },
    });
  }

  const leader = ranked.reduce(
    (top, person) => (toNumber(person.stats?.kpi) > (top ? toNumber(top.stats?.kpi) : 0) ? person : top),
    null,
  );
  if (leader) {
    add({
      id: "leader",
      tone: "info",
      text: `${leader.name} dẫn đầu với ${intFormat.format(toNumber(leader.stats?.decls))} tờ khai, ${oneDecimal.format(toNumber(leader.stats?.kpi))} điểm KPI.`,
      target: { view: "staff" },
    });
  }

  return insights;
}
