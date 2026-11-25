export function createRulesPersistenceStore({
  getItem = () => null,
  updateCachedItem = () => { },
  safeParse = (_json, fallback) => fallback,
  createDefaultRuleCollection = () => ({}),
  rulesKey = "kpi_rules_v2",
} = {}) {
  return {
    getRules() {
      return safeParse(getItem(rulesKey), createDefaultRuleCollection());
    },

    // Chỉ cập nhật cache. Lệnh ghi bộ quy tắc lên máy chủ đi qua API v4 (src/lib/rulesMutations.js).
    setRules(value) {
      updateCachedItem(rulesKey, value);
    },
  };
}
