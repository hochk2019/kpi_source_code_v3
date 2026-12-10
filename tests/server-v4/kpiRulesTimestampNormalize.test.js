import { describe, expect, it } from 'vitest';

import { buildRuleCollection } from '../../server-v4/src/modules/kpi-rules/postgresKpiRulesAsyncReader.ts';

// cng-2d6: driver pg trả cột TIMESTAMPTZ là đối tượng Date, không phải chuỗi.
// normalizeTimestamp cũ chỉ nhận string nên timestamp đọc ra thành chuỗi rỗng.
describe('buildRuleCollection — timestamp từ driver pg (Date object)', () => {
  const baseRow = {
    rule_key: 'rule-1',
    name: 'Bo quy tac 1',
    rules_jsonb: JSON.stringify({ id: 'rule-1', groups: {}, applyFrom: '2026-01-01' }),
    is_active: true,
  };

  it('giữ activated_at dạng Date thành chuỗi ISO', () => {
    const activated = new Date('2026-01-15T08:30:00.000Z');
    const collection = buildRuleCollection([{ ...baseRow, activated_at: activated }]);
    expect(collection).toBeTruthy();
    const updatedAt = collection.sets[0]?.updatedAt;
    expect(updatedAt).toBe('2026-01-15T08:30:00.000Z');
  });

  it('giữ created_at dạng Date khi không có activated_at', () => {
    const created = new Date('2026-02-01T00:00:00.000Z');
    const collection = buildRuleCollection([{ ...baseRow, created_at: created }]);
    const updatedAt = collection.sets[0]?.updatedAt;
    expect(updatedAt).toBe('2026-02-01T00:00:00.000Z');
  });

  it('chuỗi ISO sẵn có vẫn giữ nguyên hành vi cũ', () => {
    const collection = buildRuleCollection([{ ...baseRow, activated_at: '2026-03-01T10:00:00.000Z' }]);
    expect(collection.sets[0]?.updatedAt).toBe('2026-03-01T10:00:00.000Z');
  });
});
