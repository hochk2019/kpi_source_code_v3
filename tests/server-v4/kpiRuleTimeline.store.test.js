import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PostgresKpiRulesStore } from '../../server-v4/src/modules/kpi-rules/postgresKpiRulesStore.ts';
import { SqliteKpiRulesStore } from '../../server-v4/src/modules/kpi-rules/sqliteKpiRulesStore.ts';

// date-effective A2: store đọc/ghi bảng kpi_rule_timeline (migration 019).
// Kỳ vọng lấy từ design mục 2 và 4.1, không lấy từ code.
const set = (id, name, extra = {}) => ({ id, name, version: 3, groups: {}, license: {}, bonuses: {}, ...extra });
const ruleRow = (ruleSet, isActive = false) => ({
  id: `uuid-${ruleSet.id}`, rule_key: ruleSet.id, name: ruleSet.name, rules_jsonb: ruleSet, is_active: isActive,
  created_at: '2026-11-01T00:00:00.000Z', activated_at: null,
});
const RULE_ROWS = [ruleRow(set('rule-v2', 'Rule v2'), true)];

const timelineRow = (overrides = {}) => ({
  id: '5',
  effective_from: new Date(2026, 11, 10), // DATE của pg: Date ở nửa đêm giờ địa phương
  rule_key: 'rule-v2',
  rule_version: 3,
  rule_name: 'Rule v2',
  snapshot: set('rule-v2', 'Rule v2'),
  action: 'save',
  actor_username: 'admin',
  saved_at: new Date('2026-12-10T02:00:00.000Z'),
  ...overrides,
});

function createPool({ ruleRows = RULE_ROWS, timelineRows = [], fail = null } = {}) {
  const log = [];
  const query = vi.fn(async (sql, params) => {
    log.push([sql, params]);
    const failure = fail?.(sql, log);
    if (failure) throw failure;
    if (/^SELECT .* FROM kpi_rule_sets/.test(sql)) return { rows: ruleRows, rowCount: ruleRows.length };
    if (/^SELECT[\s\S]*FROM kpi_rule_timeline/.test(sql)) return { rows: timelineRows, rowCount: timelineRows.length };
    return { rows: [], rowCount: 1 };
  });
  const release = vi.fn();
  return { log, query, release, connect: vi.fn(async () => ({ query, release })) };
}

const findIndex = (pool, pattern) => pool.log.findIndex(([sql]) => pattern.test(sql));
const find = (pool, pattern) => pool.log.find(([sql]) => pattern.test(sql));
const entry = (overrides = {}) => ({
  effectiveFrom: '2026-12-10',
  ruleSetId: 'rule-v2',
  ruleVersion: 3,
  ruleName: 'Rule v2',
  action: 'save',
  actor: 'admin',
  rules: set('rule-v2', 'Rule v2'),
  ...overrides,
});

describe('PostgresKpiRulesStore.appendTimelineEntry', () => {
  it('có mốc bị thay: câu UPDATE superseded_at chạy TRƯỚC câu INSERT', async () => {
    const pool = createPool();
    await new PostgresKpiRulesStore(pool).runInTransaction(async (uow) => {
      await uow.appendTimelineEntry(entry(), ['5', '9']);
    });

    const updateIndex = findIndex(pool, /^UPDATE kpi_rule_timeline SET superseded_at = NOW\(\)/);
    const insertIndex = findIndex(pool, /^INSERT INTO kpi_rule_timeline/);
    expect(updateIndex).toBeGreaterThanOrEqual(0);
    expect(insertIndex).toBeGreaterThanOrEqual(0);
    expect(updateIndex).toBeLessThan(insertIndex);

    const update = find(pool, /^UPDATE kpi_rule_timeline SET superseded_at = NOW\(\)/);
    expect(update[0]).toContain('WHERE id = ANY($1::bigint[])');
    expect(update[1]).toEqual([['5', '9']]);

    const insert = find(pool, /^INSERT INTO kpi_rule_timeline/);
    expect(insert[0]).toContain('(effective_from, rule_key, rule_version, rule_name, snapshot, action, actor_username)');
    expect(insert[1]).toEqual([
      '2026-12-10', 'rule-v2', 3, 'Rule v2', JSON.stringify(set('rule-v2', 'Rule v2')), 'save', 'admin',
    ]);
  });

  it('không có mốc bị thay: chỉ INSERT, không gửi UPDATE', async () => {
    const pool = createPool();
    await new PostgresKpiRulesStore(pool).runInTransaction(async (uow) => {
      await uow.appendTimelineEntry(entry({ effectiveFrom: null, action: 'baseline' }), []);
    });

    expect(findIndex(pool, /^UPDATE kpi_rule_timeline/)).toBe(-1);
    const insert = find(pool, /^INSERT INTO kpi_rule_timeline/);
    expect(insert[1][0]).toBe(null);
    expect(insert[1][5]).toBe('baseline');
  });
});

describe('PostgresKpiRulesStore.readTimeline', () => {
  it('map dòng về RuleTimelineEntry: ngày yyyy-mm-dd theo giờ địa phương, NULL thành null', async () => {
    const pool = createPool({
      timelineRows: [
        timelineRow(),
        timelineRow({ id: '1', effective_from: null, action: 'baseline', saved_at: new Date('2026-12-01T02:00:00.000Z') }),
      ],
    });
    const timeline = await new PostgresKpiRulesStore(pool).runInTransaction((uow) => uow.readTimeline());

    expect(find(pool, /^SELECT[\s\S]*FROM kpi_rule_timeline/)[0]).toContain('superseded_at IS NULL');
    const dated = timeline.find((item) => item.id === '5');
    const baseline = timeline.find((item) => item.id === '1');
    expect(dated).toMatchObject({
      effectiveFrom: '2026-12-10',
      ruleSetId: 'rule-v2',
      ruleVersion: 3,
      ruleName: 'Rule v2',
      action: 'save',
      actor: 'admin',
      savedAt: '2026-12-10T02:00:00.000Z',
    });
    expect(dated.rules).toEqual(set('rule-v2', 'Rule v2'));
    expect(baseline.effectiveFrom).toBe(null);
  });

  it('đi qua normalizeRuleTimeline: mốc gốc đứng trước; trùng ngày bắt đầu giữ mốc lưu sau', async () => {
    const pool = createPool({
      timelineRows: [
        timelineRow({ id: '5', saved_at: new Date('2026-12-10T03:00:00.000Z') }),
        timelineRow({ id: '1', effective_from: null, action: 'baseline', saved_at: new Date('2026-12-01T02:00:00.000Z') }),
        timelineRow({ id: '6', saved_at: new Date('2026-12-10T04:00:00.000Z') }),
      ],
    });
    const timeline = await new PostgresKpiRulesStore(pool).runInTransaction((uow) => uow.readTimeline());

    expect(timeline.map((item) => item.id)).toEqual(['1', '6']);
  });

  it('readCollection trả kèm timeline đã chuẩn hoá', async () => {
    const pool = createPool({ timelineRows: [timelineRow()] });
    const collection = await new PostgresKpiRulesStore(pool).runInTransaction((uow) => uow.readCollection());

    expect(collection.timeline).toHaveLength(1);
    expect(collection.timeline[0]).toMatchObject({ id: '5', effectiveFrom: '2026-12-10' });
    expect(collection.sets.map((item) => item.id)).toEqual(['rule-v2']);
  });

  it('snapshot dạng chuỗi JSON vẫn đọc được', async () => {
    const pool = createPool({
      timelineRows: [timelineRow({ snapshot: JSON.stringify(set('rule-v2', 'Rule v2')) })],
    });
    const timeline = await new PostgresKpiRulesStore(pool).runInTransaction((uow) => uow.readTimeline());

    expect(timeline[0].rules).toEqual(set('rule-v2', 'Rule v2'));
  });
});

describe('SqliteKpiRulesStore timeline (chế độ dự phòng: không có lịch áp dụng)', () => {
  const tempDirs = [];
  afterEach(() => {
    while (tempDirs.length) fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  });
  const createStore = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kpi-rules-timeline-'));
    tempDirs.push(dir);
    return new SqliteKpiRulesStore(path.join(dir, 'rules.sqlite'));
  };

  it('readTimeline trả [], appendTimelineEntry không làm gì, readCollection có timeline rỗng', async () => {
    const store = createStore();
    const result = await store.runInTransaction(async (uow) => {
      await uow.appendTimelineEntry(entry(), ['5']);
      const timeline = await uow.readTimeline();
      const collection = await uow.readCollection();
      return { timeline, collection };
    });

    expect(result.timeline).toEqual([]);
    expect(result.collection.timeline).toEqual([]);
  });
});
