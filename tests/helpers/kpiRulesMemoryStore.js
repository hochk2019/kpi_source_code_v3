import { vi } from 'vitest';

// Kho quy tắc KPI giả trong bộ nhớ cho test máy chủ (spec v4-save-paths-data-loss-fix, task 6.7).
// Cùng luật với store thật: các thao tác áp trên bản nháp, chỉ ghi khi `work` chạy xong; lỗi thì không đổi gì.
// date-effective A2/A3: có thêm bảng lịch áp dụng trong bộ nhớ (readTimeline/appendTimelineEntry);
// readTimeline chỉ trả mốc hiệu lực (chưa bị thay), đúng hợp đồng của store Postgres.
const clone = (value) => JSON.parse(JSON.stringify(value));

export function createMemoryKpiRulesStore(initial, { withHistory = true, timelineError = null } = {}) {
  const state = { collection: clone(initial), history: [], timeline: [] };
  const calls = {
    insertRuleSet: 0, updateRuleSet: 0, deleteRuleSet: 0, setActive: 0, replaceAll: 0, appendHistory: 0,
    appendTimelineEntry: 0,
  };

  const store = {
    state,
    calls,
    writeRuleCollection: vi.fn(async (next) => {
      state.collection = clone(next);
      return clone(state.collection);
    }),
    runInTransaction: vi.fn(async (work) => {
      let draft = clone(state.collection);
      let draftTimeline = clone(state.timeline);
      const pendingHistory = [];
      const currentTimeline = () => draftTimeline.filter((entry) => !entry.supersededAt);
      const uow = {
        collection: clone(state.collection),
        async insertRuleSet(ruleSet) { calls.insertRuleSet += 1; draft.sets.push(clone(ruleSet)); },
        async updateRuleSet(ruleSet) { calls.updateRuleSet += 1; draft.sets = draft.sets.map((entry) => (entry.id === ruleSet.id ? clone(ruleSet) : entry)); },
        async deleteRuleSet(ruleId) { calls.deleteRuleSet += 1; draft.sets = draft.sets.filter((entry) => entry.id !== ruleId); },
        async setActive(ruleId) { calls.setActive += 1; draft.activeId = ruleId; },
        async replaceAll(next) { calls.replaceAll += 1; draft = clone(next); },
        async appendHistory(entry) { calls.appendHistory += 1; pendingHistory.push(clone(entry)); },
        async readTimeline() { return clone(currentTimeline()); },
        async appendTimelineEntry(entry, supersededIds) {
          calls.appendTimelineEntry += 1;
          if (timelineError) throw timelineError;
          draftTimeline = draftTimeline.map((row) => (
            supersededIds.includes(row.id) ? { ...row, supersededAt: '2026-12-04T03:00:00.000Z' } : row
          ));
          const id = String(Math.max(0, ...draftTimeline.map((row) => Number(row.id) || 0)) + 1);
          draftTimeline.push({ ...clone(entry), id, savedAt: '2026-12-04T03:00:00.000Z' });
        },
        async readCollection() { return { ...clone(draft), timeline: clone(currentTimeline()) }; },
      };
      const result = await work(uow);
      state.collection = draft;
      state.timeline = draftTimeline;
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
