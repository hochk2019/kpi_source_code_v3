import { ruleStampOf } from '../../../../packages/domain/src/licenseReconcile.js';
import type { KpiRuleSet } from '../kpi-rules/kpiRuleDefaults.js';
import type { KpiRulesAsyncReader } from '../kpi-rules/kpiRulesAsyncReader.js';
import type { LicenseReconcileRules } from './licenseReconcileService.js';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/**
 * Bộ quy tắc KPI đang áp dụng cho việc đối chiếu giấy phép (design 4.3): bộ có id trùng activeId,
 * không có thì bộ đầu tiên, không có bộ nào thì null. Bộ không có id không đóng dấu được nên cũng là null.
 */
export function createImportLicenseRules(reader: Pick<KpiRulesAsyncReader, 'readRuleCollection'>): LicenseReconcileRules {
  return {
    async load() {
      const collection = await reader.readRuleCollection();
      if (!isRecord(collection) || !Array.isArray(collection.sets)) {
        return null;
      }
      const sets = collection.sets.filter(isRecord);
      const picked = sets.find((entry) => entry.id === collection.activeId) ?? sets[0];
      const stamp = ruleStampOf(picked);
      if (!picked || !stamp) {
        return null;
      }
      return {
        ruleSet: picked as unknown as KpiRuleSet,
        stamp,
        applyFrom: typeof picked.applyFrom === 'string' ? picked.applyFrom : '',
      };
    },
  };
}
