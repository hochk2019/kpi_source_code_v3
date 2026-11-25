import { describe, expect, it } from 'vitest';

import {
  createRuleSetBodySchema,
  restoreCollectionBodySchema,
  ruleHistoryQuerySchema,
  ruleSetPayloadSchema,
  saveRuleSetBodySchema,
} from '../../server-v4/src/modules/kpi-rules/kpiRuleSetSchemas.ts';

// v4-save-paths 6.2 (KT-03): máy chủ chỉ kiểm khung ngoài của bộ quy tắc, giữ nguyên văn nội dung.
const ruleSet = (overrides = {}) => ({
  id: 'rule-v2', name: 'Rule v2', applyFrom: '2099-12-31', version: 3,
  groups: { group1: { key: 'group1', tiers: [{ from: 1, to: 5, add: 2 }], la: 'giữ' } },
  license: { defaultPoints: 0.3 }, bonuses: { co: { enabled: true } }, foo: 1, ...overrides,
});
const firstMessage = (schema, value) => schema.safeParse(value).error?.issues[0]?.message;

describe('kpiRuleSetSchemas', () => {
  it('giữ nguyên bậc điểm {from,to,add} và trường lạ', () => {
    const parsed = ruleSetPayloadSchema.parse(ruleSet());
    expect(parsed.groups.group1.tiers).toEqual([{ from: 1, to: 5, add: 2 }]);
    expect(parsed.groups.group1.la).toBe('giữ');
    expect(parsed.foo).toBe(1);
    expect(parsed.license).toEqual({ defaultPoints: 0.3 });
  });

  it('báo lỗi tiếng Việt cho tên rỗng, mã rỗng và ngày sai dạng', () => {
    expect(firstMessage(ruleSetPayloadSchema, ruleSet({ name: '' }))).toBe('Tên bộ quy tắc KPI không được để trống.');
    expect(firstMessage(ruleSetPayloadSchema, ruleSet({ id: ' ' }))).toBe('Thiếu mã bộ quy tắc.');
    expect(firstMessage(ruleSetPayloadSchema, ruleSet({ applyFrom: '31/12/2099' }))).toBe('Ngày áp dụng phải theo dạng yyyy-mm-dd.');
  });

  it('ngày áp dụng rỗng hoặc thiếu là hợp lệ', () => {
    expect(ruleSetPayloadSchema.safeParse(ruleSet({ applyFrom: '' })).success).toBe(true);
    const { applyFrom, ...withoutDate } = ruleSet();
    void applyFrom;
    expect(ruleSetPayloadSchema.safeParse(withoutDate).success).toBe(true);
  });

  it('lệnh lưu mặc định action = save, nhận expectedVersion dạng chuỗi số', () => {
    const parsed = saveRuleSetBodySchema.parse({ ruleSet: ruleSet(), expectedVersion: '3' });
    expect(parsed.action).toBe('save');
    expect(parsed.expectedVersion).toBe(3);
    expect(saveRuleSetBodySchema.safeParse({ ruleSet: ruleSet(), action: 'xoa' }).success).toBe(false);
    expect(createRuleSetBodySchema.parse({ ruleSet: ruleSet(), setAsDefault: true }).setAsDefault).toBe(true);
  });

  it('khôi phục toàn bộ: cần bộ mặc định và ít nhất một bộ', () => {
    expect(firstMessage(restoreCollectionBodySchema, { collection: { activeId: 'rule-v2', sets: [] } })).toBe('File sao lưu không có bộ quy tắc nào.');
    expect(firstMessage(restoreCollectionBodySchema, { collection: { activeId: '', sets: [ruleSet()] } })).toBe('File sao lưu thiếu bộ quy tắc mặc định.');
    expect(restoreCollectionBodySchema.safeParse({ collection: { version: 2, activeId: 'rule-v2', sets: [ruleSet()] } }).success).toBe(true);
  });

  it('truy vấn lịch sử mặc định 20 bản', () => {
    expect(ruleHistoryQuerySchema.parse({}).limit).toBe(20);
    expect(ruleHistoryQuerySchema.parse({ limit: '5', ruleId: ' rule-v2 ' })).toEqual({ limit: 5, ruleId: 'rule-v2' });
    expect(ruleHistoryQuerySchema.safeParse({ limit: 0 }).success).toBe(false);
  });
});
