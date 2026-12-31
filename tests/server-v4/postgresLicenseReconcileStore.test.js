import { describe, expect, it } from 'vitest';

import { PostgresLicenseReconcileStore } from '../../server-v4/src/modules/declarations/postgresLicenseReconcileStore.ts';

// kpi-reconcile-and-rules B2 (design 4.2): store đối chiếu giấy phép qua fake pool —
// readCandidates phân trang theo id (keyset), applyChanges ghi trong MỘT transaction:
// UPDATE declarations (có chốt chặn reviewed/deleted, RETURNING id) -> UPDATE cờ loại trừ của mã
// -> một event license_reconcile cho mỗi tờ khai thực sự đổi; lỗi giữa chừng thì ROLLBACK.
const NOW = '2026-12-03T03:10:00.000Z';
const STAMP = 'r@2';

const candidateRow = (overrides = {}) => ({
  id: 'd-1',
  key: '999000000011_',
  declaration_no: '999000000011',
  declaration_no_raw: '9990000000110',
  payer_decision: { state: 'agency', payerTaxCode: '0103440965' },
  staff_name_snapshot: 'An',
  team_name_snapshot: 'Tổ 1',
  row_version: '123',
  declared_at: '2026-11-05',
  tax_code: '0999000021',
  agency_text: 'Đại lý A',
  reviewed: false,
  license_count: 2,
  source_codes: ['ZZT1', 'ZZT2'],
  excluded_codes: [],
  rule_stamp: '',
  ...overrides,
});

const change = (overrides = {}) => ({
  id: 'd-1',
  key: '999000000011_',
  declaration_no: '999000000011',
  declared_at: '2026-11-05',
  beforeExcluded: [],
  agencyText: 'Đại lý A',
  rowVersion: '123',
  afterExcluded: ['ZZT1'],
  beforeCount: 2,
  afterCount: 1,
  stampOnly: false,
  overrodeManual: false,
  ...overrides,
});

// d-1: đổi cả mã loại trừ lẫn số giấy phép; d-2: mã loại trừ đã đúng, chỉ số giấy phép sai (1 -> 0);
// d-3: chỉ cần ghi dấu.
const CHANGES = [
  change(),
  change({
    id: 'd-2',
    key: '999000000012_01',
    declaration_no: '999000000012',
    beforeExcluded: ['ZZT1'],
    afterExcluded: ['ZZT1'],
    beforeCount: 1,
    afterCount: 0,
  }),
];
const STAMPS = [
  change({
    id: 'd-3',
    key: '999000000013_',
    declaration_no: '999000000013',
    beforeExcluded: ['ZZT1'],
    afterExcluded: ['ZZT1'],
    beforeCount: 1,
    afterCount: 1,
    stampOnly: true,
  }),
];

function createPool({ candidateRows = [], updatedIds = null, failOn = null } = {}) {
  const log = [];
  const query = async (sql, params) => {
    log.push({ sql: `${sql}`, params });
    if (failOn && failOn.test(sql)) throw new Error('boom');
    if (/^SELECT d\.id::text AS id/.test(sql)) return { rows: candidateRows.map((row) => ({ ...row })) };
    if (/^UPDATE declarations d SET license_count/.test(sql)) {
      const ids = updatedIds ?? params[0];
      return { rows: ids.map((id) => ({ id })), rowCount: ids.length };
    }
    if (/^UPDATE declarations SET license_rule_stamp/.test(sql)) return { rows: [], rowCount: params[0].length };
    return { rows: [], rowCount: 1 };
  };
  return { log, query, connect: async () => ({ query, release() {} }) };
}

const heads = (pool) => pool.log.map(({ sql }) => sql.trim().split(/\s+/).slice(0, 3).join(' '));
const find = (pool, pattern) => pool.log.find(({ sql }) => pattern.test(sql));
const applyInput = (overrides = {}) => ({
  changes: CHANGES,
  stamps: STAMPS,
  ruleStamp: STAMP,
  mode: 'period',
  actor: 'admin',
  now: NOW,
  ...overrides,
});

describe('PostgresLicenseReconcileStore.readCandidates', () => {
  it('phạm vi khoảng ngày: một câu đọc, phân trang keyset theo id, chỉ tờ khai chưa xóa', async () => {
    const pool = createPool({ candidateRows: [candidateRow()] });
    const rows = await new PostgresLicenseReconcileStore(pool).readCandidates(
      { kind: 'range', from: '2026-11-01', to: '2026-11-30' },
      { afterId: 'd-0', limit: 500 },
    );

    expect(pool.log).toHaveLength(1);
    const { sql, params } = pool.log[0];
    expect(sql).toContain('d.deleted_at IS NULL');
    expect(sql).toContain('d.id::text > $1');
    expect(sql).toContain('ORDER BY d.id::text');
    expect(sql).toContain('LIMIT $2');
    expect(sql).toContain('($3::date IS NULL OR d.declared_at >= $3::date)');
    expect(sql).toContain('($4::date IS NULL OR d.declared_at <= $4::date)');
    expect(sql).toContain("d.declaration_no || '_' || COALESCE(d.branch_code, '') AS key");
    expect(sql).toContain('LEFT JOIN declaration_license_codes dlc ON dlc.declaration_id = d.id');
    expect(params).toEqual(['d-0', 500, '2026-11-01', '2026-11-30']);
    expect(rows).toEqual([candidateRow()]);
  });

  it('phạm vi khoảng ngày để trống: from/to là null (mọi tờ khai)', async () => {
    const pool = createPool();
    await new PostgresLicenseReconcileStore(pool).readCandidates({ kind: 'range', from: null, to: null }, { afterId: '', limit: 500 });

    expect(pool.log[0].params).toEqual(['', 500, null, null]);
  });

  it('phạm vi danh sách khóa: lọc trên đúng biểu thức khóa bằng ANY', async () => {
    const pool = createPool();
    await new PostgresLicenseReconcileStore(pool).readCandidates(
      { kind: 'keys', keys: ['999000000011_', '999000000012_01'] },
      { afterId: '', limit: 500 },
    );

    const { sql, params } = pool.log[0];
    expect(sql).toContain("(d.declaration_no || '_' || COALESCE(d.branch_code, '')) = ANY($3::text[])");
    expect(sql).not.toContain('$4');
    expect(params).toEqual(['', 500, ['999000000011_', '999000000012_01']]);
  });

  it('phạm vi "từ ngày" (đổi quy tắc, backfill): chỉ chặn dưới', async () => {
    const pool = createPool();
    await new PostgresLicenseReconcileStore(pool).readCandidates({ kind: 'from', from: '2026-11-01' }, { afterId: 'd-9', limit: 500 });

    const { sql, params } = pool.log[0];
    expect(sql).toContain('($3::date IS NULL OR d.declared_at >= $3::date)');
    expect(sql).not.toContain('$4');
    expect(params).toEqual(['d-9', 500, '2026-11-01']);
  });

  it('ép kiểu dòng đọc về: cờ reviewed dạng chữ, số giấy phép dạng chuỗi, mảng mã thiếu', async () => {
    const pool = createPool({
      candidateRows: [
        candidateRow({ reviewed: 't', license_count: '3', source_codes: null, excluded_codes: undefined, rule_stamp: null }),
      ],
    });
    const rows = await new PostgresLicenseReconcileStore(pool).readCandidates({ kind: 'range', from: null, to: null }, { afterId: '', limit: 500 });

    expect(rows[0]).toMatchObject({ reviewed: true, license_count: 3, source_codes: [], excluded_codes: [], rule_stamp: '' });
  });
});

describe('PostgresLicenseReconcileStore.applyChanges', () => {
  it('2 tờ đổi + 1 tờ chỉ ghi dấu: một transaction, mỗi bước một câu lệnh, trả { changed: 2, stamped: 1 }', async () => {
    const pool = createPool();
    const result = await new PostgresLicenseReconcileStore(pool).applyChanges(applyInput());

    expect(heads(pool)).toEqual([
      'BEGIN',
      'UPDATE declarations d',
      'UPDATE declaration_license_codes c',
      'INSERT INTO declaration_events',
      'COMMIT',
    ]);

    // Bước ghi tờ khai: mọi id của lô (đổi + ghi dấu), số giấy phép mới, dấu và thời điểm;
    // chốt chặn lần hai sau classify: không đụng tờ đã rà soát hoặc đã xóa.
    const update = find(pool, /^UPDATE declarations d SET/);
    expect(update.sql).toContain('d.reviewed = FALSE');
    expect(update.sql).toContain('d.deleted_at IS NULL');
    expect(update.sql).toContain('license_rule_stamp = $3');
    expect(update.sql).toContain('license_reconciled_at = $4::timestamptz');
    expect(update.sql).toContain('RETURNING d.id::text AS id');
    expect(update.sql).toContain('d.xmin::text = u.row_version');
    expect(update.params).toEqual([['d-1', 'd-2', 'd-3'], [1, 0, 1], STAMP, NOW, false, ['Đại lý A', 'Đại lý A', 'Đại lý A'], ['123','123','123']]);

    // Bước ghi cờ loại trừ: chỉ các tờ đổi, mỗi id một mảng JSON mã loại trừ sau đối chiếu.
    const codes = find(pool, /^UPDATE declaration_license_codes c SET is_excluded/);
    expect(codes.params).toEqual([['d-1', 'd-2'], ['["ZZT1"]', '["ZZT1"]']]);

    // Một sự kiện license_reconcile cho mỗi tờ đổi (tờ chỉ ghi dấu không có sự kiện).
    const events = find(pool, /^INSERT INTO declaration_events/);
    expect(events.sql).toContain("'license_reconcile'");
    expect(events.params[0]).toEqual(['d-1', 'd-2']);
    expect(events.params[1]).toHaveLength(2);
    expect(events.params[2]).toBe('admin');
    expect(events.params[3]).toBe(NOW);

    // Payload đúng design mục 2.
    expect(JSON.parse(events.params[1][0])).toEqual({
      key: '999000000011_',
      source: 'license_reconcile',
      mode: 'period',
      ruleStamp: STAMP,
      changes: [
        { field: 'licenseExcludedCodes', before: [], after: ['ZZT1'] },
        { field: 'license_count', before: 2, after: 1 },
      ],
    });
    // d-2: mã loại trừ không đổi nên chỉ ghi thay đổi của số giấy phép.
    expect(JSON.parse(events.params[1][1]).changes).toEqual([{ field: 'license_count', before: 1, after: 0 }]);

    expect(result).toEqual({ changed: 2, stamped: 1 });
  });

  it('mode backfill: cho phép ghi cả tờ đã rà soát (tham số includeReviewed = true), mode ghi vào sự kiện', async () => {
    const pool = createPool();
    await new PostgresLicenseReconcileStore(pool).applyChanges(applyInput({ mode: 'backfill' }));

    expect(find(pool, /^UPDATE declarations d SET/).params[4]).toBe(true);
    expect(JSON.parse(find(pool, /^INSERT INTO declaration_events/).params[1][0]).mode).toBe('backfill');
  });

  it('tờ sửa tay bị ghi đè: sự kiện có overrodeManual; tờ thường thì không có khóa này', async () => {
    const pool = createPool();
    await new PostgresLicenseReconcileStore(pool).applyChanges(
      applyInput({ changes: [CHANGES[0], { ...CHANGES[1], overrodeManual: true }], stamps: [] }),
    );

    const payloads = find(pool, /^INSERT INTO declaration_events/).params[1].map((payload) => JSON.parse(payload));
    expect(payloads[0]).not.toHaveProperty('overrodeManual');
    expect(payloads[1].overrodeManual).toBe(true);
  });

  it('tờ khai vừa được rà soát sau lúc phân lớp (UPDATE không trả id đó): không đổi mã, không sự kiện cho tờ đó', async () => {
    const pool = createPool({ updatedIds: ['d-1', 'd-3'] });
    const result = await new PostgresLicenseReconcileStore(pool).applyChanges(applyInput());

    expect(find(pool, /^UPDATE declaration_license_codes c/).params).toEqual([['d-1'], ['["ZZT1"]']]);
    expect(find(pool, /^INSERT INTO declaration_events/).params[0]).toEqual(['d-1']);
    expect(result).toEqual({ changed: 1, stamped: 1 });
  });

  it('chặn kết quả giấy phép tính theo đại lý cũ nếu đại lý đổi trước lúc ghi', async () => {
    const pool = createPool({ updatedIds: [] });
    const result = await new PostgresLicenseReconcileStore(pool).applyChanges(applyInput({ changes: [CHANGES[0]], stamps: [] }));
    expect(find(pool, /^UPDATE declarations d SET/).sql).toContain('d.agency_text = u.agency_text');
    expect(find(pool, /^UPDATE declarations d SET/).params[5]).toEqual(['Đại lý A']);
    expect(heads(pool)).toEqual(['BEGIN', 'UPDATE declarations d', 'COMMIT']);
    expect(result).toEqual({ changed: 0, stamped: 0 });
  });

  it('chỉ có tờ ghi dấu: không câu ghi mã, không sự kiện', async () => {
    const pool = createPool();
    const result = await new PostgresLicenseReconcileStore(pool).applyChanges(applyInput({ changes: [] }));

    expect(heads(pool)).toEqual(['BEGIN', 'UPDATE declarations d', 'COMMIT']);
    expect(result).toEqual({ changed: 0, stamped: 1 });
  });

  it('lô rỗng: không mở transaction', async () => {
    const pool = createPool();
    const result = await new PostgresLicenseReconcileStore(pool).applyChanges(applyInput({ changes: [], stamps: [] }));

    expect(pool.log).toEqual([]);
    expect(result).toEqual({ changed: 0, stamped: 0 });
  });

  it('câu lệnh thứ hai lỗi: ROLLBACK và ném lỗi, không COMMIT', async () => {
    const pool = createPool({ failOn: /^UPDATE declaration_license_codes c/ });

    await expect(new PostgresLicenseReconcileStore(pool).applyChanges(applyInput())).rejects.toThrow('boom');
    expect(heads(pool)).toEqual(['BEGIN', 'UPDATE declarations d', 'UPDATE declaration_license_codes c', 'ROLLBACK']);
    expect(find(pool, /^INSERT INTO declaration_events/)).toBeUndefined();
  });
});

describe('PostgresLicenseReconcileStore.markManual', () => {
  it('ghi dấu manual và thời điểm cho đúng các id, bỏ qua tờ đã xóa, trả số dòng', async () => {
    const pool = createPool();
    const count = await new PostgresLicenseReconcileStore(pool).markManual(['d-1', 'd-2'], NOW);

    expect(pool.log).toHaveLength(1);
    expect(pool.log[0].sql).toContain("license_rule_stamp = 'manual'");
    expect(pool.log[0].sql).toContain('license_reconciled_at = $2::timestamptz');
    expect(pool.log[0].sql).toContain('id::text = ANY($1::text[])');
    expect(pool.log[0].sql).toContain('deleted_at IS NULL');
    expect(pool.log[0].params).toEqual([['d-1', 'd-2'], NOW]);
    expect(count).toBe(2);
  });

  it('danh sách rỗng: không câu lệnh nào', async () => {
    const pool = createPool();
    expect(await new PostgresLicenseReconcileStore(pool).markManual([], NOW)).toBe(0);
    expect(pool.log).toEqual([]);
  });
});
