import { normalizeRuleTimeline } from '../../../../packages/domain/src/ruleTimeline.js';
import {
  listUnclassifiedTypeCodes,
  type UnclassifiedTypeCode,
} from '../../../../packages/domain/src/unclassifiedTypeCodes.js';
import type { DeclarationImportCommitEntry } from './declarationsStore.js';
import type { ImportLicenseRulesLookup } from './declarationsImportPlan.js';

function normalizeStr(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Liệt kê loại hình chưa có trong quy tắc KPI của các tờ khai vừa ghi nhập (spec unknown-type-codes
 * R2.3): dùng đúng bộ quy tắc mà việc nhập đã nạp. Mọi lỗi bị nuốt thành danh sách rỗng — việc
 * phân loại không bao giờ được làm hỏng chính việc nhập (design 3).
 */
export async function resolveUnknownTypeCodesAfterCommit(input: {
  licenseRules?: ImportLicenseRulesLookup;
  entries: readonly DeclarationImportCommitEntry[];
}): Promise<UnclassifiedTypeCode[]> {
  if (!input.licenseRules) return [];
  try {
    const loaded = await input.licenseRules.load();
    if (!loaded?.ruleSet) return [];
    const items: Array<{ code: string; date: string }> = [];
    for (const entry of input.entries) {
      const code = normalizeStr(entry.nextRecord?.loai_hinh);
      if (!code) continue;
      items.push({ code, date: normalizeStr(entry.nextRecord?.date) });
    }
    if (items.length === 0) return [];
    const timeline = normalizeRuleTimeline(
      Array.isArray(loaded.timeline) ? loaded.timeline.map((point) => point.entry) : [],
    );
    return listUnclassifiedTypeCodes(items, { timeline, fallbackRules: loaded.ruleSet });
  } catch (error) {
    console.error('[unknown-type-codes] import classification failed', error instanceof Error ? error.message : error);
    return [];
  }
}
