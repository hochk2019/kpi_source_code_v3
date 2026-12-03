import { describe, expect, it } from 'vitest';

import { planCreate, planDelete, planRestore, planSave } from '../../server-v4/src/modules/kpi-rules/kpiRuleSetMutations.ts';

// v4-save-paths 6.4: luật ghi bộ quy tắc KPI dưới dạng hàm thuần (không đụng store).
const NOW = '2026-11-24T03:10:00.000Z';
const set = (id, name, extra = {}) => ({ id, name, version: 3, updatedAt: '2026-11-01T00:00:00.000Z', groups: { g: { tiers: [{ from: 1, to: 5, add: 2 }] } }, license: {}, bonuses: {}, ...extra });
const collection = () => ({ version: 2, activeId: 'rule-v2', sets: [set('rule-v2', 'Rule v2'), set('rule-x', 'Rule X')] });
const caught = (run) => {
  try {
    run();
  } catch (error) {
    return { status: error.statusCode, code: error.code, message: error.message };
  }
  return null;
};

describe('planCreate', () => {
  it('bộ mới kế thừa số phiên bản của bản gốc rồi +1, đặt thời điểm cập nhật', () => {
    const { ruleSet } = planCreate(collection(), set('rule-new', 'Bộ mới', { version: 3 }), NOW);
    expect(ruleSet).toMatchObject({ id: 'rule-new', version: 4, updatedAt: NOW, groups: { g: { tiers: [{ from: 1, to: 5, add: 2 }] } } });
    expect(planCreate(collection(), set('rule-new2', 'Bộ mới', { version: undefined }), NOW).ruleSet.version).toBe(1);
  });

  it('trùng mã: 409 rule_set_exists', () => {
    expect(caught(() => planCreate(collection(), set('rule-x', 'Trùng'), NOW))).toEqual({
      status: 409, code: 'rule_set_exists', message: 'Mã bộ quy tắc đã tồn tại. Vui lòng tải lại trang.',
    });
  });
});

describe('planSave', () => {
  it('phiên bản = phiên bản đang lưu + 1, không lấy số client gửi', () => {
    const { ruleSet, stored } = planSave(collection(), 'rule-v2', { ruleSet: set('rule-v2', 'Rule v2 sửa', { version: 99, applyFrom: '2099-12-31' }), expectedVersion: 3 }, NOW);
    expect(ruleSet).toMatchObject({ id: 'rule-v2', name: 'Rule v2 sửa', version: 4, updatedAt: NOW, applyFrom: '2099-12-31' });
    expect(stored.name).toBe('Rule v2');
  });

  it('mã trong nội dung khác đường dẫn: 400', () => {
    expect(caught(() => planSave(collection(), 'rule-v2', { ruleSet: set('rule-x', 'Rule X') }, NOW))).toEqual({
      status: 400, code: 'invalid_request', message: 'Mã bộ quy tắc không khớp đường dẫn.',
    });
  });

  it('không có bộ quy tắc: 404', () => {
    expect(caught(() => planSave(collection(), 'khong-co', { ruleSet: set('khong-co', 'X') }, NOW))).toMatchObject({ status: 404, code: 'not_found' });
  });

  it('người khác đã sửa trước: 409 kèm tên bộ', () => {
    expect(caught(() => planSave(collection(), 'rule-v2', { ruleSet: set('rule-v2', 'Rule v2'), expectedVersion: 2 }, NOW))).toEqual({
      status: 409, code: 'version_conflict', message: 'Bộ quy tắc "Rule v2" đã được chỉnh sửa bởi người khác. Vui lòng tải lại và thử lại.',
    });
  });

  it('bộ chưa có phiên bản coi là 0', () => {
    const base = { version: 2, activeId: 'a', sets: [set('a', 'A', { version: undefined })] };
    expect(planSave(base, 'a', { ruleSet: set('a', 'A'), expectedVersion: 0 }, NOW).ruleSet.version).toBe(1);
  });
});

describe('planDelete', () => {
  it('xóa bộ không phải mặc định: được phép, không ném lỗi', () => {
    expect(planDelete(collection(), 'rule-x', 3)).toBeUndefined();
  });

  // spec kpi-date-effective-scoring T9: xóa bộ đang áp dụng bị chặn — phải đặt bộ khác làm mặc định trước.
  it('xóa bộ mặc định: 409 active_rule_set', () => {
    expect(caught(() => planDelete(collection(), 'rule-v2'))).toEqual({
      status: 409, code: 'active_rule_set', message: 'Hãy đặt bộ khác làm mặc định trước khi xóa bộ đang áp dụng.',
    });
  });

  it('không xóa bộ cuối cùng', () => {
    expect(caught(() => planDelete({ version: 2, activeId: 'rule-v2', sets: [set('rule-v2', 'Rule v2')] }, 'rule-v2'))).toEqual({
      status: 409, code: 'last_rule_set', message: 'Không thể xóa bộ quy tắc cuối cùng.',
    });
  });

  it('không có: 404; lệch phiên bản: 409', () => {
    expect(caught(() => planDelete(collection(), 'khong-co'))).toMatchObject({ status: 404 });
    expect(caught(() => planDelete(collection(), 'rule-x', 1))).toMatchObject({ status: 409, code: 'version_conflict' });
  });
});

describe('planRestore', () => {
  it('giữ nguyên nội dung và phiên bản theo file', () => {
    const restored = planRestore({ activeId: 'rule-x', sets: [set('rule-v2', 'Rule v2', { version: 7 }), set('rule-x', 'Rule X')] });
    expect(restored).toMatchObject({ version: 2, activeId: 'rule-x' });
    expect(restored.sets.map((entry) => [entry.id, entry.version])).toEqual([['rule-v2', 7], ['rule-x', 3]]);
  });

  it('bộ mặc định không có trong file: dùng bộ đầu tiên', () => {
    expect(planRestore({ activeId: 'khong-co', sets: [set('rule-v2', 'Rule v2'), set('rule-x', 'Rule X')] }).activeId).toBe('rule-v2');
  });

  it('hai bộ trùng mã: 400', () => {
    expect(caught(() => planRestore({ activeId: 'rule-v2', sets: [set('rule-v2', 'A'), set('rule-v2', 'B')] }))).toEqual({
      status: 400, code: 'duplicate_rule_id', message: 'File sao lưu có hai bộ quy tắc trùng mã "rule-v2".',
    });
  });
});
