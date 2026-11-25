import { vi } from 'vitest';

// Kho quy tắc KPI giả trong bộ nhớ cho test máy chủ (spec v4-save-paths-data-loss-fix, task 6.7).
// Cùng luật với store thật: các thao tác áp trên bản nháp, chỉ ghi khi `work` chạy xong; lỗi thì không đổi gì.
const clone = (value) => JSON.parse(JSON.stringify(value));

export function createMemoryKpiRulesStore(initial, { withHistory = true } = {}) {
  const state = { collection: clone(initial), history: [] };
  const calls = { insertRuleSet: 0, updateRuleSet: 0, deleteRuleSet: 0, setActive: 0, replaceAll: 0, appendHistory: 0 };

  const store = {
    state,
    calls,
    writeRuleCollection: vi.fn(async (next) => {
      state.collection = clone(next);
      return clone(state.collection);
    }),
    runInTransaction: vi.fn(async (work) => {
      let draft = clone(state.collection);
      const pendingHistory = [];
      const uow = {
        collection: clone(state.collection),
        async insertRuleSet(ruleSet) { calls.insertRuleSet += 1; draft.sets.push(clone(ruleSet)); },
        async updateRuleSet(ruleSet) { calls.updateRuleSet += 1; draft.sets = draft.sets.map((entry) => (entry.id === ruleSet.id ? clone(ruleSet) : entry)); },
        async deleteRuleSet(ruleId) { calls.deleteRuleSet += 1; draft.sets = draft.sets.filter((entry) => entry.id !== ruleId); },
        async setActive(ruleId) { calls.setActive += 1; draft.activeId = ruleId; },
        async replaceAll(next) { calls.replaceAll += 1; draft = clone(next); },
        async appendHistory(entry) { calls.appendHistory += 1; pendingHistory.push(clone(entry)); },
        async readCollection() { return clone(draft); },
      };
      const result = await work(uow);
      state.collection = draft;
      for (const entry of pendingHistory) {
        state.history.unshift({ ...entry, id: String(state.history.length + 1), savedAt: '2026-11-24T03:10:00.000Z' });
      }
      return result;
    }),
  };
  if (withHistory) {
    store.listHistory = vi.fn(async ({ limit, ruleId }) =>
      state.history.filter((entry) => !ruleId || entry.ruleId === ruleId).slice(0, limit).map(clone));
  }
  return store;
}