export interface RuleTimelineEntry {
  /** BIGSERIAL dạng chuỗi; 'draft' cho mốc xem trước của trình duyệt. */
  id: string;
  /** 'yyyy-mm-dd', hoặc null cho mốc gốc (từ đầu). */
  effectiveFrom: string | null;
  ruleSetId: string;
  ruleVersion: number;
  ruleName: string;
  action: string;
  actor: string;
  savedAt: string;
  rules: Record<string, unknown>;
}

export interface RuleTimelinePeriod<E extends RuleTimelineEntry = RuleTimelineEntry> {
  from: string | null;
  to: string | null;
  entry: E;
}

export function isYmd(value: unknown): value is string;

export function vietnamYmd(now: Date): string;

export function normalizeRuleTimeline<E extends RuleTimelineEntry = RuleTimelineEntry>(input: unknown): E[];

export function resolveRuleEntry<E extends RuleTimelineEntry>(timeline: readonly E[], ymd: unknown): E | null;

export function resolveRuleForDate<E extends RuleTimelineEntry, F>(
  timeline: readonly E[],
  ymd: unknown,
  fallbackRule: F,
): E['rules'] | F;

export function rulesWithLaterCodes<E extends RuleTimelineEntry>(timeline: readonly E[], entry: E): E['rules'];

export function planSupersede(timeline: readonly RuleTimelineEntry[], effectiveFrom: unknown): string[];

export function applyPlannedEntry<E extends RuleTimelineEntry>(timeline: readonly E[], entry: E): E[];

export function ruleTimelineKey(timeline: readonly RuleTimelineEntry[]): string;

export function timelinePeriods<E extends RuleTimelineEntry>(timeline: readonly E[]): RuleTimelinePeriod<E>[];
