import { formatDisplayDate } from "../../packages/domain/src/format.js";
import { applyPlannedEntry, isYmd, planSupersede, vietnamYmd } from "../../packages/domain/src/ruleTimeline.js";
import { computeKPI, loadRules, loadRuleTimeline, rulesForRow } from "@/lib/rules.js";
import { getItem } from "@/lib/storageClient.js";
import { summarizeRuleImpact } from "@/components/rules-editor/model/ruleImpact.js";

function readRuleCollection() {
  try {
    return JSON.parse(getItem("kpi_rules_v2") || "{}");
  } catch {
    return { activeId: "", sets: [], timeline: [] };
  }
}

export function buildTimelineImpactResult(
  rows,
  { effectiveFrom, impactMode = "save", draftRule, collectionActiveId },
) {
  const today = vietnamYmd(new Date());
  const collection = readRuleCollection();
  const activeId = collectionActiveId || collection.activeId || "";
  const savedSnapshot =
    (collection.sets || []).find((entry) => entry.id === draftRule?.id) ||
    (collection.sets || []).find((entry) => entry.id === activeId) ||
    null;
  const draftId = typeof draftRule?.id === "string" ? draftRule.id.trim() : "";
  const targetSavedRule =
    impactMode === "setDefault" && draftId
      ? (collection.sets || []).find((entry) => entry.id === draftId) || null
      : null;
  const afterRules = impactMode === "setDefault" ? targetSavedRule || draftRule : draftRule;
  const baselineRules = impactMode === "setDefault" ? loadRules(activeId) : savedSnapshot;
  const timeline = loadRuleTimeline();
  const baseTimeline =
    timeline.length > 0
      ? timeline
      : baselineRules
        ? [{ id: "baseline-preview", effectiveFrom: null, rules: baselineRules, savedAt: "z" }]
        : [];
  const planned = applyPlannedEntry(baseTimeline, {
    id: "draft",
    effectiveFrom,
    rules: afterRules,
    savedAt: "z",
  });
  const before = (row) => rulesForRow(row, { timeline: baseTimeline, fallback: baselineRules, today });
  const after = (row) => rulesForRow(row, { timeline: planned, fallback: afterRules, today });
  const impact = summarizeRuleImpact(rows, before, after, computeKPI);

  const warnings = [];
  const supersededIds = planSupersede(baseTimeline, effectiveFrom);
  if (supersededIds.length > 0) {
    const earliest = baseTimeline
      .filter((entry) => supersededIds.includes(entry.id) && isYmd(entry.effectiveFrom))
      .map((entry) => entry.effectiveFrom)
      .sort()[0];
    if (earliest) {
      warnings.push(`Lần lưu này thay quy tắc đang áp dụng từ ${formatDisplayDate(earliest)}.`);
    }
  }
  if (effectiveFrom < today) {
    let changed = 0;
    for (const row of rows || []) {
      const beforePoint = computeKPI(row, before(row));
      const afterPoint = computeKPI(row, after(row));
      if (Math.round(afterPoint * 10) / 10 !== Math.round(beforePoint * 10) / 10) changed += 1;
    }
    if (changed > 0) {
      warnings.push(`Điểm KPI của ${changed} tờ khai từ ${formatDisplayDate(effectiveFrom)} đến nay sẽ thay đổi.`);
    }
  }
  if (effectiveFrom > today) {
    warnings.push(
      `Quy tắc mới bắt đầu tính từ ${formatDisplayDate(effectiveFrom)}; trước ngày đó giữ quy tắc hiện tại.`,
    );
  }

  return { impact, warnings };
}

export function createRuleEditorApiMock(rows = []) {
  return {
    fetchRuleEditorCatalog: async () => ({
      typeOptions: [],
      licenseOptions: [],
      agencyOptions: [],
      excludedDeclarationsCount: 0,
    }),
    fetchRuleEditorTestDeclarations: async () => rows,
    simulateRuleImpactOnServer: async ({ draftRule, baselineRuleId }) => {
      const collection = readRuleCollection();
      const baseline =
        (collection.sets || []).find((entry) => entry.id === baselineRuleId) ||
        (collection.sets || []).find((entry) => entry.id === collection.activeId) ||
        null;
      const timeline = loadRuleTimeline();
      const today = vietnamYmd(new Date());
      const savedRuleForRow = baseline
        ? (row) => rulesForRow(row, { timeline, fallback: baseline, today })
        : null;
      const summarize = (metaRule, resolveRow) => {
        if (!metaRule) return null;
        let total = 0;
        for (const row of rows) total += computeKPI(row, resolveRow(row));
        return {
          version: Number(metaRule.version) || 0,
          total,
          average: rows.length ? total / rows.length : 0,
          count: rows.length,
          name: metaRule.name || metaRule.id || "Bộ quy tắc",
        };
      };
      const preview = summarize(draftRule, () => draftRule);
      const baselineSummary = baseline
        ? summarize(baseline, savedRuleForRow || (() => baseline))
        : null;
      return {
        preview,
        baseline: baselineSummary,
        difference:
          baselineSummary && preview ? preview.total - baselineSummary.total : null,
      };
    },
    simulateRuleTimelineImpactOnServer: async (input) => buildTimelineImpactResult(rows, input),
  };
}