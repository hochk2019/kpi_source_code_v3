import type { RuleTimelineEntry } from './ruleTimeline.js';

export interface UnclassifiedTypeCode {
  code: string;
  count: number;
  firstDate: string;
  lastDate: string;
}

export function listUnclassifiedTypeCodes(
  items: ReadonlyArray<{ code: unknown; date: unknown; count?: number }> | null | undefined,
  options?: { timeline?: readonly RuleTimelineEntry[]; fallbackRules?: unknown },
): UnclassifiedTypeCode[];
