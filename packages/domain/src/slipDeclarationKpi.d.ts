import type { RuleTimelineEntry } from "./ruleTimeline.js";

export function kpiPointsForDeclarationRow(
  row: Record<string, unknown>,
  ruleTimeline: readonly RuleTimelineEntry[],
  fallbackRules?: unknown,
): number;