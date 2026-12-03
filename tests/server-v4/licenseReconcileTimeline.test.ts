import { describe, expect, it, vi } from 'vitest';

import { createImportLicenseRules } from '../../server-v4/src/modules/declarations/importLicenseRules.ts';
import { LicenseReconcileService } from '../../server-v4/src/modules/declarations/licenseReconcileService.ts';

// kpi-date-effective-scoring B3 (design 5.4, bảng test của tasks.md): đối chiếu giấy phép dùng
// quy tắc của ngày tờ khai cho import/keys/period/backfill và đóng dấu mỗi tờ bằng dấu của
// snapshot áp dụng cho tờ đó. Lịch thử: mốc gốc loại trừ ZZT2, mốc từ 2026-12-10 không loại trừ gì;
// mọi tờ khai có mã nguồn ZZT1, ZZT2. Bộ đang áp dụng là bộ mới.
const NOW = '2026-12-20T03:10:00.000Z';

const BASE_SNAPSHOT = {
  id: 'base',
  name: 'Bộ gốc',
  updatedAt: '2026-11-01T00:00:00.000Z',
  license: { defaultPoints: 1, codePoints: [], exclude: { codes: ['ZZT2'], agencies: [] } },
};
const NEW_SNAPSHOT = {
  id: 'new',
  name: 'Bộ mới',
  updatedAt: '2026-12-10T02:00:00.000Z',
  license: { defaultPoints: 1, codePoints: [], exclude: { codes: [], agencies: [] } },
};
const BASE_STAMP = 'base@2026-11-01T00:00:00.000Z';
const NEW_STAMP = 'new@2026-12-10T02:00:00.000Z';

const BASE_ENTRY = {
  id: '1',
  effectiveFrom: null,
  ruleSetId: 'base',
  ruleVersion: 1,
  ruleName: 'Bộ gốc',
  action: 'baseline',
  actor: 'admin',
  savedAt: '2026-11-01T00:00:00.000Z',
  rules: BASE_SNAPSHOT,
};
const NEW_ENTRY = {
  id: '2',
  effectiveFrom: '2026-12-10',
  ruleSetId: 'new',
  ruleVersion: 2,
  ruleName: 'Bộ mới',
  action: 'save',
  actor: 'admin',
  savedAt: '2026-12-10T02:00:00.000Z',
  rules: NEW_SNAPSHOT,
};

const TIMELINE = [
  { entry: BASE_ENTRY, ruleSet: BASE_SNAPSHOT, stamp: BASE_STAMP },
  { entry: NEW_ENTRY, ruleSet: NEW_SNAPSHOT, stamp: NEW_STAMP },
];

// Bộ đang áp dụng là bộ mới (mốc từ 10/12), kèm lịch hai mốc.
const RULES = { ruleSet: NEW_SNAPSHOT, stamp: NEW_STAMP, applyFrom: '2026-12-10', timeline: TIMELINE };
// Không có lịch: hệ thống như trước khi có tính năng.
const RULES_NO_TIMELINE = { ruleSet: NEW_SNAPSHOT, stamp: NEW_STAMP, applyFrom: '2026-12-10', timeline: [] };

const candidate = (id: string, declaredAt: string, overrides: Record<string, unknown> = {}) => ({
  id,
  key: `9990000${id}_`,
  declaration_no: `9990000${id}`,
  declared_at: declaredAt,
  tax_code: '0999000021',
  agency_text: '',
  reviewed: false,
  license_count: 2,
  source_codes: ['ZZT1', 'ZZT2'],
  excluded_codes: [],
  rule_stamp: '',
  ...overrides,
});

/** Store giả theo đúng mẫu của licenseReconcileService.test.js: keyset trên id, ghi lại mọi lời gọi. */
function createStore(candidates: Array<ReturnType<typeof candidate>>) {
  const sorted = [...candidates].sort((a, b) => (a.id < b.id ? -1 : 1));
  return {
    readCandidates: vi.fn(async (_scope: unknown, page: { afterId: string; limit: number }) =>
      sorted.filter((row) => row.id > page.afterId).slice(0, page.limit),
    ),
    applyChanges: vi.fn(async (input: { changes: unknown[]; stamps: unknown[] }) => ({
      changed: input.changes.length,
      stamped: input.stamps.length,
    })),
    markManual: vi.fn(async (ids: string[]) => ids.length),
  };
}

const createService = (store: ReturnType<typeof createStore>, rules: unknown = RULES) =>
  new LicenseReconcileService(store, { load: vi.fn(async () => rules) }, () => NOW);

describe('B3: đối chiếu theo quy tắc của ngày tờ khai', () => {
  it('import: tờ 20/11 theo mốc gốc (loại trừ ZZT2, dấu base), tờ 15/12 theo mốc mới (không loại trừ, dấu new); ghi hai lô theo hai dấu', async () => {
    const store = createStore([
      candidate('a1', '2026-11-20'),
      candidate('a2', '2026-12-15', { excluded_codes: ['ZZT2'], license_count: 1 }),
    ]);

    const summary = await createService(store).reconcileKeys(['9990000a1_', '9990000a2_'], { mode: 'import', actor: 'staff' });

    expect(summary).toMatchObject({ checked: 2, changed: 2, failed: null });
    // Hai tờ thuộc hai thời kỳ quy tắc phải được ghi thành hai lô, mỗi lô một dấu.
    expect(store.applyChanges).toHaveBeenCalledTimes(2);
    const batches = store.applyChanges.mock.calls.map(([input]) => input);
    const baseBatch = batches.find((input) => input.ruleStamp === BASE_STAMP);
    const newBatch = batches.find((input) => input.ruleStamp === NEW_STAMP);
    expect(baseBatch).toBeDefined();
    expect(newBatch).toBeDefined();
    // Tờ 20/11: mốc gốc loại trừ ZZT2 -> còn 1 giấy phép, dấu của snapshot gốc.
    expect(baseBatch.changes).toHaveLength(1);
    expect(baseBatch.changes[0]).toMatchObject({ id: 'a1', afterExcluded: ['ZZT2'], afterCount: 1, ruleStamp: BASE_STAMP });
    // Tờ 15/12: mốc mới không loại trừ -> đủ 2 giấy phép, dấu của snapshot mới.
    expect(newBatch.changes).toHaveLength(1);
    expect(newBatch.changes[0]).toMatchObject({ id: 'a2', afterExcluded: [], afterCount: 2, ruleStamp: NEW_STAMP });
  });

  it('period: tờ 20/11 cũng theo mốc gốc — xem trước cho thấy loại trừ ZZT2 và dấu base', async () => {
    const store = createStore([candidate('p1', '2026-11-20')]);

    const result = await createService(store).preview({ kind: 'range', from: null, to: null }, { mode: 'period' });

    expect(result.summary).toMatchObject({ checked: 1, changed: 1 });
    expect(result.sample[0]).toMatchObject({ id: 'p1', afterExcluded: ['ZZT2'], afterCount: 1, ruleStamp: BASE_STAMP });
  });

  it('backfill: tờ 15/12 theo mốc mới — gỡ loại trừ ZZT2, ghi dấu new', async () => {
    const store = createStore([candidate('b1', '2026-12-15', { excluded_codes: ['ZZT2'], license_count: 1 })]);

    const summary = await createService(store).apply(
      { kind: 'range', from: null, to: null },
      { mode: 'backfill', actor: 'admin' },
    );

    expect(summary).toMatchObject({ checked: 1, changed: 1 });
    const [batch] = store.applyChanges.mock.calls[0];
    expect(batch.ruleStamp).toBe(NEW_STAMP);
    expect(batch.changes[0]).toMatchObject({ id: 'b1', afterExcluded: [], afterCount: 2, ruleStamp: NEW_STAMP });
  });

  it('tờ đã đúng theo quy tắc ngày của nó và mang dấu của mốc đó: alreadyCurrent dù dấu khác bộ đang áp dụng', async () => {
    const store = createStore([
      // Đúng theo mốc gốc và đã mang dấu gốc: không đụng vào, dù bộ đang áp dụng là bộ mới.
      candidate('c1', '2026-11-20', { excluded_codes: ['ZZT2'], license_count: 1, rule_stamp: BASE_STAMP }),
      // Đúng theo mốc gốc nhưng dấu cũ khác: chỉ ghi lại dấu — thành dấu của mốc gốc, không phải dấu bộ đang áp dụng.
      candidate('c2', '2026-11-20', { excluded_codes: ['ZZT2'], license_count: 1, rule_stamp: NEW_STAMP }),
    ]);

    const summary = await createService(store).apply(
      { kind: 'range', from: null, to: null },
      { mode: 'period', actor: 'admin' },
    );

    expect(summary).toMatchObject({ checked: 2, changed: 0, stamped: 1, alreadyCurrent: 1 });
    const [batch] = store.applyChanges.mock.calls[0];
    expect(batch.ruleStamp).toBe(BASE_STAMP);
    expect(batch.changes).toHaveLength(0);
    expect(batch.stamps[0]).toMatchObject({ id: 'c2', stampOnly: true, ruleStamp: BASE_STAMP });
  });

  it('rule_change: không dùng lịch — tờ trước ngày áp dụng bị bỏ qua, tờ từ ngày áp dụng theo bộ ĐANG ÁP DỤNG', async () => {
    // Bộ đang áp dụng khác nội dung mốc trong lịch (loại trừ ZZT1 thay vì không loại trừ gì),
    // để phân biệt được rule_change dùng bộ đang áp dụng chứ không phải lịch.
    const activeRules = {
      ...NEW_SNAPSHOT,
      license: { defaultPoints: 1, codePoints: [], exclude: { codes: ['ZZT1'], agencies: [] } },
    };
    const rules = { ruleSet: activeRules, stamp: NEW_STAMP, applyFrom: '2026-12-10', timeline: TIMELINE };
    const store = createStore([candidate('r1', '2026-11-20'), candidate('r2', '2026-12-15')]);

    const summary = await createService(store, rules).reconcileForRuleChange({ actor: 'admin' });

    // Tờ 20/11 trước ngày áp dụng: bỏ qua, không đổi gì. Tờ 15/12: theo bộ đang áp dụng — loại trừ ZZT1.
    expect(summary).toMatchObject({ checked: 2, changed: 1, skippedBeforeApplyFrom: 1, failed: null });
    const written = store.applyChanges.mock.calls.flatMap(([input]) => input.changes);
    expect(written).toHaveLength(1);
    expect(written[0]).toMatchObject({ id: 'r2', afterExcluded: ['ZZT1'], ruleStamp: NEW_STAMP });
  });

  it('lịch rỗng: mọi tờ theo bộ đang áp dụng như hiện nay — một lô ghi duy nhất dù hai tờ khác ngày', async () => {
    const store = createStore([
      candidate('e1', '2026-11-20', { excluded_codes: ['ZZT2'], license_count: 1 }),
      candidate('e2', '2026-12-15', { excluded_codes: ['ZZT2'], license_count: 1 }),
    ]);

    const summary = await createService(store, RULES_NO_TIMELINE).reconcileKeys(['9990000e1_', '9990000e2_'], {
      mode: 'import',
      actor: 'staff',
    });

    expect(summary).toMatchObject({ checked: 2, changed: 2, failed: null });
    expect(store.applyChanges).toHaveBeenCalledTimes(1);
    const [batch] = store.applyChanges.mock.calls[0];
    expect(batch.ruleStamp).toBe(NEW_STAMP);
    // Cả hai tờ đều theo bộ mới: không loại trừ mã nào.
    expect(batch.changes.map((change) => change.afterExcluded)).toEqual([[], []]);
  });

  it('tờ không có ngày: theo bộ đang áp dụng (dự phòng an toàn)', async () => {
    const store = createStore([candidate('n1', '', { excluded_codes: ['ZZT2'], license_count: 1 })]);

    const summary = await createService(store).reconcileKeys(['9990000n1_'], { mode: 'import', actor: 'staff' });

    expect(summary).toMatchObject({ checked: 1, changed: 1 });
    const [batch] = store.applyChanges.mock.calls[0];
    expect(batch.ruleStamp).toBe(NEW_STAMP);
    expect(batch.changes[0]).toMatchObject({ afterExcluded: [], ruleStamp: NEW_STAMP });
  });
});

describe('B3: loader createImportLicenseRules điền lịch từ collection', () => {
  const reader = (collection: unknown) => ({ readRuleCollection: vi.fn(async () => collection) });

  it('collection có timeline: mỗi mốc thành { entry, ruleSet là snapshot, stamp là <id>@<updatedAt> của snapshot }', async () => {
    const collection = {
      version: 2,
      activeId: 'new',
      sets: [NEW_SNAPSHOT],
      timeline: [BASE_ENTRY, NEW_ENTRY],
    };

    const rules = await createImportLicenseRules(reader(collection)).load();

    expect(rules).not.toBeNull();
    expect(rules.timeline).toEqual([
      { entry: BASE_ENTRY, ruleSet: BASE_SNAPSHOT, stamp: BASE_STAMP },
      { entry: NEW_ENTRY, ruleSet: NEW_SNAPSHOT, stamp: NEW_STAMP },
    ]);
  });

  it('collection không có timeline (SQLite): timeline rỗng — đối chiếu như hiện nay', async () => {
    const rules = await createImportLicenseRules(
      reader({ version: 2, activeId: 'new', sets: [NEW_SNAPSHOT] }),
    ).load();

    expect(rules.timeline).toEqual([]);
  });

  it('mốc có snapshot không đọc được stamp (không id): vẫn giữ mốc, stamp là chuỗi rỗng', async () => {
    const brokenEntry = { ...BASE_ENTRY, id: '9', rules: { name: 'Không id' } };
    const rules = await createImportLicenseRules(
      reader({ version: 2, activeId: 'new', sets: [NEW_SNAPSHOT], timeline: [brokenEntry] }),
    ).load();

    expect(rules.timeline).toEqual([{ entry: brokenEntry, ruleSet: brokenEntry.rules, stamp: '' }]);
  });
});
