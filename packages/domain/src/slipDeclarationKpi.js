// Điểm KPI tờ khai tham chiếu trên phiếu huỷ do lỗi nhân viên (spec ecus-import-overhaul §11.2).
import { computeKPI, DEFAULT_RULES } from "./reportingKpiComputation.js";
import { resolveRuleForDate } from "./ruleTimeline.js";
import { roundSlipPoint } from "./slipPoints.js";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function declarationDate(row) {
  if (!row || typeof row !== "object") return "";
  for (const key of ["date", "declared_at", "ngay_dk", "registration_date"]) {
    const text = String(row[key] ?? "").trim().slice(0, 10);
    if (DATE_RE.test(text)) return text;
  }
  return "";
}

/** Điểm KPI một tờ khai theo quy tắc ngày tờ (2 chữ số như phiếu điểm). */
export function kpiPointsForDeclarationRow(row, ruleTimeline, fallbackRules = DEFAULT_RULES) {
  const rules = resolveRuleForDate(Array.isArray(ruleTimeline) ? ruleTimeline : [], declarationDate(row), fallbackRules);
  const raw = computeKPI(row, rules);
  return roundSlipPoint(raw);
}