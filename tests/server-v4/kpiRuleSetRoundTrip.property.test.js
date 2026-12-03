import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { KpiRulesService } from '../../server-v4/src/modules/kpi-rules/kpiRulesService.ts';
import { PostgresKpiRulesStore } from '../../server-v4/src/modules/kpi-rules/postgresKpiRulesStore.ts';
import { buildRuleCollection } from '../../server-v4/src/modules/kpi-rules/postgresKpiRulesAsyncReader.ts';

// Property 3 (spec v4-save-paths-data-loss-fix, task 6.10): bộ quy tắc đọc lại nguyên văn; lệnh ghi lỗi giữa chừng
// thì dữ liệu sau lệnh bằng dữ liệu trước lệnh. Pool giả giữ các dòng trong bộ nhớ và hiểu các câu của store.
const MANAGER = { username: 'admin', role: 'admin', name: 'admin', permissions: { rulesEdit: true }, memberId: null, memberName: null, teamId: null, teamName: null };
const clone = (value) => JSON.parse(JSON.stringify(value));

function createMemoryPool() {
  const db = { rows: [], history: [] };
  let snapshot = null;
  let inTransaction = 0;
  const control = { failAt: 0 };

  const query = async (sql, params = []) => {
    if (sql === 'BEGIN') { snapshot = clone(db); inTransaction = 0; return { rows: [] }; }
    if (sql === 'COMMIT') { snapshot = null; return { rows: [] }; }
    if (sql === 'ROLLBACK') { Object.assign(db, snapshot ?? db); snapshot = null; return { rows: [] }; }
    inTransaction += 1;
    if (control.failAt && inTransaction === control.failAt) throw new Error(`lỗi giả ở câu thứ ${inTransaction}`);

    if (sql.startsWith('SELECT pg_advisory_xact_lock')) return { rows: [] };
    if (/^SELECT .* FROM kpi_rule_sets/.test(sql)) return { rows: clone(db.rows).sort((a, b) => a.version_no - b.version_no) };
    if (/^INSERT INTO kpi_rule_sets .*MAX\(version_no\)/.test(sql)) {
      const [id, key, name, json] = params;
      if (db.rows.some((row) => row.rule_key === key)) throw Object.assign(new Error('dup'), { code: '23505' });
      db.rows.push({ id, version_no: Math.max(0, ...db.rows.map((row) => row.version_no)) + 1, rule_key: key, name, rules_jsonb: JSON.parse(json), is_active: false, created_at: '2026-11-01T00:00:00.000Z', activated_at: null });
      return { rows: [] };
    }
    if (sql.startsWith('INSERT INTO kpi_rule_sets')) {
      const [id, versionNo, key, name, json, active] = params;
      db.rows.push({ id, version_no: versionNo, rule_key: key, name, rules_jsonb: JSON.parse(json), is_active: active, created_at: '2026-11-01T00:00:00.000Z', activated_at: null });
      return { rows: [] };
    }
    if (sql.startsWith('UPDATE kpi_rule_sets SET name')) {
      const [key, name, json] = params;
      db.rows = db.rows.map((row) => (row.rule_key === key ? { ...row, name, rules_jsonb: JSON.parse(json) } : row));
      return { rows: [] };
    }
    if (sql.startsWith('UPDATE kpi_rule_sets SET is_active')) {
      db.rows = db.rows.map((row) => ({ ...row, is_active: row.rule_key === params[0] }));
      return { rows: [] };
    }
    if (sql === 'DELETE FROM kpi_rule_sets') { db.rows = []; return { rows: [] }; }
    if (sql.startsWith('DELETE FROM kpi_rule_sets WHERE rule_key')) { db.rows = db.rows.filter((row) => row.rule_key !== params[0]); return { rows: [] }; }
    if (sql.startsWith('INSERT INTO kpi_rule_set_history')) { db.history.push(params.slice()); return { rows: [] }; }
    // date-effective A2: cac test round-trip chua dung timeline; bang timeline luon rong.
    if (/kpi_rule_timeline/.test(sql)) { return { rows: [] }; }
    throw new Error(`pool giả không hiểu câu: ${sql.slice(0, 60)}`);
  };
  return { db, control, query, connect: async () => ({ query, release() {} }) };
}

function createService(pool) {
  const store = new PostgresKpiRulesStore(pool);
  return new KpiRulesService({ getRuleCollection: async () => buildRuleCollection(pool.db.rows) }, store);
}

const leaf = fc.oneof(fc.string({ maxLength: 12 }), fc.integer({ min: -1000, max: 1000 }), fc.boolean());
const tier = fc.record({ from: fc.integer({ min: 0, max: 50 }), to: fc.integer({ min: 0, max: 500 }), add: fc.integer({ min: -20, max: 20 }) });
const group = fc.record({ key: fc.string({ minLength: 1, maxLength: 8 }), base: fc.integer({ min: 0, max: 10 }), tiers: fc.array(tier, { maxLength: 4 }) });
const applyFrom = fc.oneof(
  fc.constant(''),
  fc.date({ min: new Date('2000-01-01T00:00:00.000Z'), max: new Date('2099-12-31T00:00:00.000Z'), noInvalidDate: true }).map((date) => date.toISOString().slice(0, 10)),
);
const ruleSetArb = (id) => fc.record({
  name: fc.string({ minLength: 1, maxLength: 20 }).map((value) => value.trim()).filter(Boolean),
  description: fc.string({ maxLength: 40 }),
  applyFrom,
  groups: fc.dictionary(fc.constantFrom('group1', 'group2', 'group3'), group, { minKeys: 1, maxKeys: 3 }),
  license: fc.record({ defaultPoints: fc.integer({ min: 0, max: 5 }), exclude: fc.record({ codes: fc.array(fc.string({ maxLength: 4 }), { maxLength: 3 }) }) }),
  bonuses: fc.record({ co: fc.record({ enabled: fc.boolean(), points: fc.integer({ min: 0, max: 5 }) }) }),
  extras: fc.dictionary(fc.constantFrom('x_a', 'x_b', 'x_c'), leaf, { maxKeys: 3 }),
}).map(({ extras, ...rest }) => ({ id, ...rest, ...extras }));

describe('Property 3: bộ quy tắc KPI ghi trọn vẹn và đọc lại nguyên văn', () => {
  it('lưu rồi đọc lại: nội dung bằng đầu vào, chỉ phiên bản (+1) và thời điểm cập nhật do máy chủ đặt', async () => {
    await fc.assert(
      fc.asyncProperty(ruleSetArb('rule-v2'), ruleSetArb('rule-v2'), async (first, second) => {
        const pool = createMemoryPool();
        const service = createService(pool);

        // date-effective T8: rule-v2 là bộ đang áp dụng nên applyFrom do máy chủ đóng dấu theo effectiveFrom.
        const effectiveFrom = '2030-06-15';
        const saved1 = await service.saveRuleSet(MANAGER, 'rule-v2', { ruleSet: first, effectiveFrom });
        const saved2 = await service.saveRuleSet(MANAGER, 'rule-v2', { ruleSet: second, expectedVersion: saved1.ruleSet.version, effectiveFrom });

        const stored = buildRuleCollection(pool.db.rows).sets.find((entry) => entry.id === 'rule-v2');
        expect(saved2.ruleSet.version).toBe(saved1.ruleSet.version + 1);
        expect(stored).toEqual({ ...second, applyFrom: effectiveFrom, version: saved2.ruleSet.version, updatedAt: saved2.ruleSet.updatedAt });
        expect(saved2.collection.sets.find((entry) => entry.id === 'rule-v2')).toEqual(stored);
        expect(pool.db.history).toHaveLength(2);
      }),
      { numRuns: 100 },
    );
  });

  it('lệnh ghi lỗi ở câu bất kỳ trong giao dịch: dữ liệu và lịch sử không đổi', async () => {
    const op = fc.constantFrom('save', 'create', 'delete', 'activate', 'restore');
    await fc.assert(
      fc.asyncProperty(ruleSetArb('rule-v2'), ruleSetArb('rule-x'), ruleSetArb('rule-new'), op, fc.integer({ min: 1, max: 7 }), async (a, b, extra, kind, failAt) => {
        const pool = createMemoryPool();
        const service = createService(pool);
        await service.restoreCollection(MANAGER, { collection: { activeId: 'rule-v2', sets: [a, b] } });
        const before = JSON.stringify(pool.db);

        pool.control.failAt = failAt;
        const run = {
          save: () => service.saveRuleSet(MANAGER, 'rule-x', { ruleSet: { ...b, name: `${b.name} sửa` } }),
          create: () => service.createRuleSet(MANAGER, { ruleSet: extra, setAsDefault: true }),
          delete: () => service.deleteRuleSet(MANAGER, 'rule-x', {}),
          activate: () => service.activateRuleSet(MANAGER, 'rule-x'),
          restore: () => service.restoreCollection(MANAGER, { collection: { activeId: 'rule-new', sets: [extra] } }),
        }[kind];
        const outcome = await run().then(() => 'ok', () => 'failed');
        pool.control.failAt = 0;

        if (outcome === 'failed') {
          expect(JSON.stringify(pool.db)).toBe(before);
        } else {
          expect(JSON.stringify(pool.db)).not.toBe(before);
        }
      }),
      { numRuns: 100 },
    );
  });
});
