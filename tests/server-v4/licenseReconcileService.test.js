import { describe, expect, it, vi } from 'vitest';

import { createImportLicenseRules } from '../../server-v4/src/modules/declarations/importLicenseRules.ts';
import { LicenseReconcileService } from '../../server-v4/src/modules/declarations/licenseReconcileService.ts';

// kpi-reconcile-and-rules B2 (design 4.3): service đối chiếu giấy phép với store giả —
// đọc ứng viên theo trang 500, phân lớp từng trang, cộng dồn; apply so expectedWillChange trước khi ghi;
// reconcileKeys / reconcileForRuleChange không bao giờ ném lỗi (R3.2).
const NOW = '2026-12-03T03:10:00.000Z';
// Bộ quy tắc thử: loại trừ mã ZZT1 ở mọi đại lý. Dấu của nó là "r@2".
const RULE_SET = {
  id: 'r',
  name: 'Bộ quy tắc thử',
  updatedAt: '2',
  applyFrom: '2026-11-01',
  license: { defaultPoints: 1, codePoints: [], exclude: { codes: ['ZZT1'], agencies: [] } },
};
const RULES = { ruleSet: RULE_SET, stamp: 'r@2', applyFrom: '2026-11-01' };

const candidate = (index, overrides = {}) => ({
  id: `d-${`${index}`.padStart(4, '0')}`,
  key: `9990000${`${index}`.padStart(5, '0')}_`,
  declaration_no: `9990000${`${index}`.padStart(5, '0')}`,
  declared_at: '2026-11-05',
  tax_code: '0999000021',
  agency_text: '',
  reviewed: false,
  license_count: 2,
  source_codes: ['ZZT1', 'ZZT2'],
  excluded_codes: [],
  rule_stamp: '',
  ...overrides,
});

// Bốn kiểu tờ khai, tính tay với bộ quy tắc trên:
const willChange = (index, overrides = {}) => candidate(index, overrides); // chưa loại trừ ZZT1 -> đổi (2 -> 1)
const willStamp = (index) => candidate(index, { excluded_codes: ['ZZT1'], license_count: 1 }); // đúng rồi, thiếu dấu
const alreadyCurrent = (index) => candidate(index, { excluded_codes: ['ZZT1'], license_count: 1, rule_stamp: 'r@2' });
const noSource = (index) => candidate(index, { source_codes: [], license_count: 0 });

/** Store giả: phân trang keyset trên danh sách đã sắp theo id, ghi lại mọi lời gọi. */
function createStore(candidates, { applyChanges } = {}) {
  const sorted = [...candidates].sort((a, b) => (a.id < b.id ? -1 : 1));
  return {
    readCandidates: vi.fn(async (_scope, page) => sorted.filter((row) => row.id > page.afterId).slice(0, page.limit)),
    applyChanges: vi.fn(applyChanges ?? (async (input) => ({ changed: input.changes.length, stamped: input.stamps.length }))),
    markManual: vi.fn(async (ids) => ids.length),
  };
}

const createService = (store, rules = RULES) =>
  new LicenseReconcileService(store, { load: vi.fn(async () => rules) }, () => NOW);

const RANGE = { kind: 'range', from: null, to: null };

describe('LicenseReconcileService.preview', () => {
  it('1.200 ứng viên: đọc 3 trang nối tiếp theo id cuối trang trước, các con số cộng lại đủ 1.200, mẫu tối đa 200', async () => {
    // Mỗi kiểu 300 tờ, xen kẽ theo số thứ tự.
    const makers = [willChange, willStamp, alreadyCurrent, noSource];
    const candidates = Array.from({ length: 1200 }, (_, index) => makers[index % 4](index + 1));
    const store = createStore(candidates);

    const result = await createService(store).preview(RANGE, { mode: 'period' });

    expect(store.readCandidates).toHaveBeenCalledTimes(3);
    expect(store.readCandidates.mock.calls.map(([scope, page]) => [scope, page])).toEqual([
      [RANGE, { afterId: '', limit: 500 }],
      [RANGE, { afterId: 'd-0500', limit: 500 }],
      [RANGE, { afterId: 'd-1000', limit: 500 }],
    ]);
    expect(result.summary).toEqual({
      checked: 1200,
      changed: 300,
      stamped: 300,
      skippedNoSource: 300,
      skippedReviewed: 0,
      skippedManual: 0,
      skippedBeforeApplyFrom: 0,
      alreadyCurrent: 300,
      ruleStamp: 'r@2',
      ruleSetName: 'Bộ quy tắc thử',
      failed: null,
      licenseImpact: expect.objectContaining({ pending: 0, after: 900 }),
    });
    expect(result.willChange).toBe(300);
    expect(result.sample).toHaveLength(200);
    expect(result.sample[0]).toMatchObject({ id: 'd-0001', beforeExcluded: [], afterExcluded: ['ZZT1'], beforeCount: 2, afterCount: 1 });
    expect(store.applyChanges).not.toHaveBeenCalled();
  });

  it('trang cuối vừa đủ 500 dòng: đọc thêm một trang rỗng rồi dừng', async () => {
    const store = createStore(Array.from({ length: 500 }, (_, index) => noSource(index + 1)));
    const result = await createService(store).preview(RANGE, { mode: 'period' });

    expect(store.readCandidates).toHaveBeenCalledTimes(2);
    expect(result.summary.checked).toBe(500);
  });

  it('tờ đã rà soát và tờ sửa tay được đếm riêng; includeManual đưa tờ sửa tay vào diện đổi', async () => {
    const candidates = [willChange(1, { reviewed: true }), willChange(2, { rule_stamp: 'manual' }), willChange(3)];

    const skipped = await createService(createStore(candidates)).preview(RANGE, { mode: 'period' });
    expect(skipped.summary).toMatchObject({ checked: 3, changed: 1, skippedReviewed: 1, skippedManual: 1 });

    const included = await createService(createStore(candidates)).preview(RANGE, { mode: 'period', includeManual: true });
    expect(included.summary).toMatchObject({ checked: 3, changed: 2, skippedReviewed: 1, skippedManual: 0 });
    expect(included.sample.find((change) => change.id === 'd-0002').overrodeManual).toBe(true);
  });

  it('chưa có bộ quy tắc: ném 409 no_rule_set, không đọc ứng viên', async () => {
    const store = createStore([willChange(1)]);

    await expect(createService(store, null).preview(RANGE, { mode: 'period' })).rejects.toMatchObject({
      statusCode: 409,
      code: 'no_rule_set',
      message: 'Chưa có bộ quy tắc KPI đang áp dụng. Hãy lưu một bộ quy tắc trước.',
    });
    expect(store.readCandidates).not.toHaveBeenCalled();
  });
});

describe('LicenseReconcileService.apply', () => {
  it('expectedWillChange 5 mà kế hoạch có 6 tờ đổi: ném 409 preview_stale, không ghi gì', async () => {
    const store = createStore(Array.from({ length: 6 }, (_, index) => willChange(index + 1)));

    await expect(
      createService(store).apply(RANGE, { mode: 'period', expectedWillChange: 5, actor: 'admin' }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'preview_stale',
      message: 'Dữ liệu đã thay đổi kể từ lúc xem trước. Hãy xem trước lại rồi đối chiếu.',
    });
    expect(store.applyChanges).not.toHaveBeenCalled();
  });

  it('expectedWillChange khớp: ghi từng trang với dấu, mode, người thực hiện và thời điểm; tổng kết lấy từ số dòng store ghi được', async () => {
    const makers = [willChange, willStamp, alreadyCurrent];
    const candidates = Array.from({ length: 600 }, (_, index) => makers[index % 3](index + 1));
    const store = createStore(candidates);

    const summary = await createService(store).apply(RANGE, { mode: 'period', expectedWillChange: 200, actor: 'admin' });

    // Trang 1 (500 dòng: 167 đổi, 167 ghi dấu), trang 2 (100 dòng: 33 đổi, 33 ghi dấu).
    expect(store.applyChanges).toHaveBeenCalledTimes(2);
    const [firstBatch] = store.applyChanges.mock.calls[0];
    expect(firstBatch).toMatchObject({ ruleStamp: 'r@2', mode: 'period', actor: 'admin', now: NOW });
    expect(firstBatch.changes).toHaveLength(167);
    expect(firstBatch.stamps).toHaveLength(167);
    expect(firstBatch.changes[0]).toMatchObject({ id: 'd-0001', afterExcluded: ['ZZT1'], afterCount: 1, stampOnly: false });
    expect(firstBatch.stamps[0]).toMatchObject({ id: 'd-0002', stampOnly: true });
    expect(store.applyChanges.mock.calls[1][0].changes).toHaveLength(33);

    expect(summary).toEqual({
      checked: 600,
      changed: 200,
      stamped: 200,
      skippedNoSource: 0,
      skippedReviewed: 0,
      skippedManual: 0,
      skippedBeforeApplyFrom: 0,
      alreadyCurrent: 200,
      ruleStamp: 'r@2',
      ruleSetName: 'Bộ quy tắc thử',
      failed: null,
    });
  });

  it('không có expectedWillChange: chỉ một lượt đọc, ghi luôn', async () => {
    const store = createStore([willChange(1), willStamp(2)]);
    const summary = await createService(store).apply(RANGE, { mode: 'period', actor: 'admin' });

    expect(store.readCandidates).toHaveBeenCalledTimes(1);
    expect(store.applyChanges).toHaveBeenCalledTimes(1);
    expect(summary).toMatchObject({ checked: 2, changed: 1, stamped: 1 });
  });

  it('trang không có gì để ghi thì không gọi applyChanges', async () => {
    const store = createStore([alreadyCurrent(1), noSource(2)]);
    const summary = await createService(store).apply(RANGE, { mode: 'period', expectedWillChange: 0, actor: 'admin' });

    expect(store.applyChanges).not.toHaveBeenCalled();
    expect(summary).toMatchObject({ checked: 2, changed: 0, stamped: 0, alreadyCurrent: 1, skippedNoSource: 1 });
  });

  it('mode backfill: ghi cả tờ đã rà soát, nhưng không bao giờ ghi đè tờ sửa tay dù có yêu cầu includeManual', async () => {
    const store = createStore([willChange(1, { reviewed: true }), willChange(2, { rule_stamp: 'manual' })]);
    const summary = await createService(store).apply(RANGE, { mode: 'backfill', includeManual: true, actor: 'admin' });

    expect(summary).toMatchObject({ checked: 2, changed: 1, skippedReviewed: 0, skippedManual: 1 });
    expect(store.applyChanges.mock.calls[0][0]).toMatchObject({ mode: 'backfill' });
    expect(store.applyChanges.mock.calls[0][0].changes.map((change) => change.id)).toEqual(['d-0001']);
  });

  it('chưa có bộ quy tắc: ném 409 no_rule_set, không ghi gì', async () => {
    const store = createStore([willChange(1)]);

    await expect(createService(store, null).apply(RANGE, { mode: 'period', actor: 'admin' })).rejects.toMatchObject({
      statusCode: 409,
      code: 'no_rule_set',
    });
    expect(store.applyChanges).not.toHaveBeenCalled();
  });
});

describe('LicenseReconcileService.reconcileKeys', () => {
  it('đối chiếu đúng các khóa vừa nhập với mode import', async () => {
    const store = createStore([willChange(1), willStamp(2)]);
    const keys = ['99900000001_', '99900000002_'];
    const summary = await createService(store).reconcileKeys(keys, { mode: 'import', actor: 'staff' });

    expect(store.readCandidates.mock.calls[0][0]).toEqual({ kind: 'keys', keys });
    expect(store.applyChanges.mock.calls[0][0]).toMatchObject({ mode: 'import', actor: 'staff', ruleStamp: 'r@2', now: NOW });
    expect(summary).toMatchObject({ checked: 2, changed: 1, stamped: 1, failed: null });
  });

  it('store ném lỗi: không ném ra ngoài, trả tổng kết có failed là một câu tiếng Việt', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = createStore([willChange(1)], {
      applyChanges: async () => {
        throw new Error('connection reset');
      },
    });

    const summary = await createService(store).reconcileKeys(['99900000001_'], { mode: 'import', actor: 'staff' });

    expect(summary.failed).toBe('Máy chủ gặp lỗi khi đối chiếu giấy phép.');
    expect(summary).toMatchObject({ changed: 0, stamped: 0, ruleStamp: 'r@2' });
    consoleError.mockRestore();
  });

  it('chưa đọc được bộ quy tắc: không ném, failed là câu của R3.5, không đụng store', async () => {
    const store = createStore([willChange(1)]);
    const summary = await createService(store, null).reconcileKeys(['99900000001_'], { mode: 'import', actor: 'staff' });

    expect(summary).toEqual({
      checked: 0,
      changed: 0,
      stamped: 0,
      skippedNoSource: 0,
      skippedReviewed: 0,
      skippedManual: 0,
      skippedBeforeApplyFrom: 0,
      alreadyCurrent: 0,
      ruleStamp: '',
      ruleSetName: '',
      failed: 'Chưa đọc được bộ quy tắc KPI nên chưa đối chiếu giấy phép.',
    });
    expect(store.readCandidates).not.toHaveBeenCalled();
  });

  it('bộ đọc quy tắc ném lỗi: cũng trả câu của R3.5 thay vì ném', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = createStore([willChange(1)]);
    const service = new LicenseReconcileService(
      store,
      {
        load: async () => {
          throw new Error('db down');
        },
      },
      () => NOW,
    );

    const summary = await service.reconcileKeys(['99900000001_'], { mode: 'import', actor: 'staff' });
    expect(summary.failed).toBe('Chưa đọc được bộ quy tắc KPI nên chưa đối chiếu giấy phép.');
    consoleError.mockRestore();
  });
});

describe('LicenseReconcileService.reconcileForRuleChange', () => {
  it('đọc từ ngày "Áp dụng từ" của bộ quy tắc với mode rule_change; tờ đã rà soát và tờ sửa tay giữ nguyên', async () => {
    const store = createStore([willChange(1), willChange(2, { reviewed: true }), willChange(3, { rule_stamp: 'manual' })]);
    const summary = await createService(store).reconcileForRuleChange({ actor: 'admin' });

    expect(store.readCandidates.mock.calls[0][0]).toEqual({ kind: 'from', from: '2026-11-01' });
    expect(store.applyChanges.mock.calls[0][0]).toMatchObject({ mode: 'rule_change', actor: 'admin' });
    expect(summary).toMatchObject({ checked: 3, changed: 1, skippedReviewed: 1, skippedManual: 1, failed: null });
  });

  it('bộ quy tắc không có ngày áp dụng: phạm vi là mọi tờ khai (from null)', async () => {
    const store = createStore([]);
    await createService(store, { ...RULES, applyFrom: '' }).reconcileForRuleChange({ actor: 'admin' });

    expect(store.readCandidates.mock.calls[0][0]).toEqual({ kind: 'from', from: null });
  });

  it('store ném lỗi hoặc chưa có bộ quy tắc: không ném, trả failed', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failingStore = createStore([willChange(1)], {
      applyChanges: async () => {
        throw new Error('boom');
      },
    });
    expect((await createService(failingStore).reconcileForRuleChange({ actor: 'admin' })).failed).toBe(
      'Máy chủ gặp lỗi khi đối chiếu giấy phép.',
    );
    expect((await createService(createStore([]), null).reconcileForRuleChange({ actor: 'admin' })).failed).toBe(
      'Chưa đọc được bộ quy tắc KPI nên chưa đối chiếu giấy phép.',
    );
    consoleError.mockRestore();
  });
});

describe('LicenseReconcileService.markManual', () => {
  it('chuyển cho store kèm thời điểm của đồng hồ được tiêm vào', async () => {
    const store = createStore([]);
    await createService(store).markManual(['d-0001', 'd-0002']);

    expect(store.markManual).toHaveBeenCalledWith(['d-0001', 'd-0002'], NOW);
  });
});

describe('createImportLicenseRules', () => {
  const reader = (collection) => ({ readRuleCollection: vi.fn(async () => collection) });
  const set = (id, overrides = {}) => ({ id, name: `Bộ ${id}`, updatedAt: '2026-12-01T03:00:00.000Z', applyFrom: '', ...overrides });

  it('chọn bộ có id trùng activeId; dấu là "<id>@<updatedAt>"; applyFrom lấy từ bộ đó', async () => {
    const active = set('rule-v2', { applyFrom: '2026-11-01' });
    const rules = await createImportLicenseRules(reader({ version: 2, activeId: 'rule-v2', sets: [set('rule-v1'), active] })).load();

    // B3 (spec kpi-date-effective-scoring): loader trả kèm timeline — rỗng khi collection không có.
    expect(rules).toEqual({ ruleSet: active, stamp: 'rule-v2@2026-12-01T03:00:00.000Z', applyFrom: '2026-11-01', timeline: [] });
  });

  it('activeId không khớp bộ nào: lấy bộ đầu tiên; applyFrom thiếu thì là chuỗi rỗng', async () => {
    const first = set('rule-v1', { applyFrom: undefined });
    const rules = await createImportLicenseRules(reader({ activeId: 'khong-co', sets: [first, set('rule-v2')] })).load();

    expect(rules.ruleSet).toBe(first);
    expect(rules.stamp).toBe('rule-v1@2026-12-01T03:00:00.000Z');
    expect(rules.applyFrom).toBe('');
  });

  it('không có bộ quy tắc nào (null, không phải object, sets rỗng): trả null', async () => {
    expect(await createImportLicenseRules(reader(null)).load()).toBeNull();
    expect(await createImportLicenseRules(reader({})).load()).toBeNull();
    expect(await createImportLicenseRules(reader({ activeId: 'x', sets: [] })).load()).toBeNull();
  });

  it('bộ quy tắc không có id (không đóng dấu được): trả null', async () => {
    expect(await createImportLicenseRules(reader({ sets: [{ name: 'Không id' }] })).load()).toBeNull();
  });
});
