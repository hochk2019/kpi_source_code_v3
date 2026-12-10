import { normalizeRuleTimeline } from '../../../../packages/domain/src/ruleTimeline.js';
import {
  listUnclassifiedTypeCodes,
  type UnclassifiedTypeCode,
} from '../../../../packages/domain/src/unclassifiedTypeCodes.js';
import type { KpiRulesAsyncReader } from './kpiRulesAsyncReader.js';

export type TypeCodeCount = { code: string; ymd: string; count: number };

export type TypeCodeCountsSource = { readTypeCodeCounts(): Promise<TypeCodeCount[]> };

export type UnknownTypeCodesResult = { items: UnclassifiedTypeCode[]; total: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export async function listUnknownTypeCodes(
  reader: Pick<KpiRulesAsyncReader, 'readRuleCollection'>,
  source: TypeCodeCountsSource | undefined,
): Promise<UnknownTypeCodesResult> {
  if (!source) return { items: [], total: 0 };
  const [collection, counts] = await Promise.all([reader.readRuleCollection(), source.readTypeCodeCounts()]);
  const sets = isRecord(collection) && Array.isArray(collection.sets) ? collection.sets.filter(isRecord) : [];
  const activeId = isRecord(collection) ? collection.activeId : undefined;
  const fallbackRules = sets.find((entry) => entry.id === activeId) ?? sets[0] ?? null;
  const timeline = normalizeRuleTimeline(isRecord(collection) ? collection.timeline : []);
  const items = listUnclassifiedTypeCodes(
    counts.map((entry) => ({ code: entry.code, date: entry.ymd, count: entry.count })),
    { timeline, fallbackRules },
  );
  return { items, total: items.reduce((sum, item) => sum + item.count, 0) };
}
