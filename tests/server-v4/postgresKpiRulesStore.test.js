import { describe, expect, it, vi } from 'vitest';

import { PostgresKpiRulesStore } from '../../server-v4/src/modules/kpi-rules/postgresKpiRulesStore.ts';

// v4-save-paths 6.5: ghi bộ quy tắc trong một giao dịch có khóa; lỗi giữa chừng thì hoàn tác toàn bộ.
const set = (id, name, extra = {}) => ({ id, name, version: 3, groups: { g: { tiers: [{ from: 1, to: 5, add: 2 }] } }, license: {}, bonuses: {}, ...extra });
const row = (ruleSet, isActive = false) => ({
  id: `uuid-${ruleSet.id}`, rule_key: ruleSet.id, name: ruleSet.name, rules_jsonb: ruleSet, is_active: isActive,
  created_at: '2026-11-01T00:00:00.000Z', activated_at: null,
});
const TWO_ROWS = [row(set('rule-v2', 'Rule v2'), true), row(set('rule-x', 'Rule X'))];

function createPool({ rows = TWO_ROWS, fail = null } = {}) {
  const log = [];
  const query = vi.fn(async (sql, params) => {
    log.push([sql, params]);
    const failure = fail?.(sql, log);
    if (failure) throw failure;
    if (/^SELECT .* FROM kpi_rule_sets/.test(sql)) return { rows, rowCount: rows.length };
    return { rows: [], rowCount: 1 };
  });
  const release = vi.fn();
  return { log, query, release, connect: vi.fn(async () => ({ query, release })) };
}
const heads = (pool) => pool.log.map(([sql]) => sql.replace(/\s+/g, ' ').slice(0, 44));
const find = (pool, pattern) => pool.log.find(([sql]) => pattern.test(sql));

describe('PostgresKpiRulesStore.runInTransaction', () => {
  it('sửa một bộ: BEGIN, khóa, đọc, một câu UPDATE, COMMIT', async () => {
    const pool = createPool();
    const next = set('rule-v2', 'Rule v2 sửa', { version: 4, applyFrom: '2099-12-31' });

    const seen = await new PostgresKpiRulesStore(pool).runInTransaction(async (uow) => {
      await uow.updateRuleSet(next);
      return uow.collection;
    });

    expect(seen).toMatchObject({ version: 2, activeId: 'rule-v2' });
    expect(seen.sets.map((entry) => entry.id)).toEqual(['rule-v2', 'rule-x']);
    expect(heads(pool)).toEqual([
      'BEGIN',
      "SELECT pg_advisory_xact_lock(hashtext('kpi_r",
      'SELECT id::text AS id, version_no, rule_key,',
      'UPDATE kpi_rule_sets SET name = $2, rules_js',
      'COMMIT',
    ]);
    expect(find(pool, /^UPDATE kpi_rule_sets SET name/)[1]).toEqual(['rule-v2', 'Rule v2 sửa', JSON.stringify(next)]);
    expect(pool.release).toHaveBeenCalledTimes(1);
  });

  it('bảng rỗng: chèn bộ mặc định rule-v2 trước khi áp thay đổi', async () => {
    const pool = createPool({ rows: [] });
    const seen = await new PostgresKpiRulesStore(pool).runInTransaction(async (uow) => {
      await uow.setActive('rule-v2');
      return uow.collection;
    });

    expect(seen.activeId).toBe('rule-v2');
    const inserts = pool.log.filter(([sql]) => /^INSERT INTO kpi_rule_sets/.test(sql));
    expect(inserts).toHaveLength(1);
    expect(inserts[0][1].slice(1, 4)).toEqual([1, 'rule-v2', 'Rule v2']);
    expect(inserts[0][1][5]).toBe(true);
    const order = pool.log.map(([sql]) => sql);
    expect(order.indexOf(inserts[0][0])).toBeLessThan(order.findIndex((sql) => /is_active = \(rule_key = \$1\)/.test(sql)));
  });

  it('chèn, đặt mặc định, xóa, ghi lịch sử: mỗi thao tác một câu đúng mẫu', async () => {
    const pool = createPool();
    const added = set('rule-new', 'Bộ mới', { version: 1 });
    await new PostgresKpiRulesStore(pool).runInTransaction(async (uow) => {
      await uow.insertRuleSet(added);
      await uow.setActive('rule-x');
      await uow.deleteRuleSet('rule-v2');
      await uow.appendHistory({ ruleId: 'rule-x', version: 4, name: 'Rule X', action: 'save', actor: 'admin', rules: set('rule-x', 'Rule X') });
    });

    const insert = find(pool, /^INSERT INTO kpi_rule_sets/);
    expect(insert[0]).toContain('(SELECT COALESCE(MAX(version_no), 0) + 1 FROM kpi_rule_sets)');
    expect(insert[1].slice(1)).toEqual(['rule-new', 'Bộ mới', JSON.stringify(added)]);
    expect(find(pool, /SET is_active = \(rule_key = \$1\)/)[1]).toEqual(['rule-x']);
    expect(find(pool, /^DELETE FROM kpi_rule_sets WHERE rule_key = \$1/)[1]).toEqual(['rule-v2']);
    const history = find(pool, /^INSERT INTO kpi_rule_set_history/);
    expect(history[1]).toEqual(['rule-x', 4, 'Rule X', 'save', JSON.stringify(set('rule-x', 'Rule X')), 'admin']);
  });

  it('lỗi ở thao tác thứ hai: ROLLBACK, không COMMIT', async () => {
    const pool = createPool({ fail: (sql) => (/^DELETE FROM kpi_rule_sets WHERE/.test(sql) ? new Error('boom') : null) });
    await expect(new PostgresKpiRulesStore(pool).runInTransaction(async (uow) => {
      await uow.setActive('rule-x');
      await uow.deleteRuleSet('rule-v2');
    })).rejects.toThrow('boom');
    expect(heads(pool).at(-1)).toBe('ROLLBACK');
    expect(heads(pool)).not.toContain('COMMIT');
  });

  it('trùng mã bộ (23505): 409 rule_set_exists', async () => {
    const pool = createPool({ fail: (sql) => (/^INSERT INTO kpi_rule_sets/.test(sql) ? Object.assign(new Error('dup'), { code: '23505' }) : null) });
    await expect(new PostgresKpiRulesStore(pool).runInTransaction((uow) => uow.insertRuleSet(set('rule-x', 'Trùng')))).rejects.toMatchObject({
      statusCode: 409, code: 'rule_set_exists', message: 'Mã bộ quy tắc đã tồn tại. Vui lòng tải lại trang.',
    });
  });

  it('writeRuleCollection thay toàn bộ trong giao dịch, đánh số 1..n, không tạo bảng lúc chạy', async () => {
    const pool = createPool();
    const collection = { version: 2, activeId: 'rule-x', sets: [set('rule-v2', 'Rule v2'), set('rule-x', 'Rule X')] };
    const result = await new PostgresKpiRulesStore(pool).writeRuleCollection(collection);

    const sqls = pool.log.map(([sql]) => sql);
    expect(sqls.some((sql) => /CREATE TABLE/i.test(sql))).toBe(false);
    expect(sqls.indexOf('BEGIN')).toBeLessThan(sqls.indexOf('DELETE FROM kpi_rule_sets'));
    expect(sqls.indexOf('DELETE FROM kpi_rule_sets')).toBeLessThan(sqls.indexOf('COMMIT'));
    const inserts = pool.log.filter(([sql]) => /^INSERT INTO kpi_rule_sets/.test(sql));
    expect(inserts.map(([, params]) => [params[1], params[2], params[5]])).toEqual([[1, 'rule-v2', false], [2, 'rule-x', true]]);
    expect(result.sets).toHaveLength(2);
  });
});

describe('PostgresKpiRulesStore.listHistory', () => {
  it('đọc lịch sử mới nhất trước, có lọc theo bộ', async () => {
    const pool = createPool();
    pool.query.mockImplementationOnce(async (sql, params) => {
      pool.log.push([sql, params]);
      return { rows: [{ id: '42', rule_key: 'rule-v2', rule_version: 4, name: 'Rule v2', action: 'save', snapshot: set('rule-v2', 'Rule v2'), actor_username: 'admin', saved_at: new Date('2026-11-24T03:10:00.000Z') }] };
    });

    const history = await new PostgresKpiRulesStore(pool).listHistory({ limit: 20, ruleId: 'rule-v2' });

    expect(pool.log[0][0]).toContain('ORDER BY saved_at DESC, id DESC LIMIT $2');
    expect(pool.log[0][1]).toEqual(['rule-v2', 20]);
    expect(history).toEqual([{ id: '42', ruleId: 'rule-v2', version: 4, name: 'Rule v2', action: 'save', actor: 'admin', savedAt: '2026-11-24T03:10:00.000Z', rules: set('rule-v2', 'Rule v2') }]);
  });
});
