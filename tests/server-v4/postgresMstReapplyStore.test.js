import { describe, expect, it } from 'vitest';

import { PostgresMstReapplyStore } from '../../server-v4/src/modules/mst-assignments/postgresMstReapplyStore.ts';

// mst-assignment-periods C1 (design 4.7): re-apply preview/apply qua fake pool —
// apply khóa bảng MST, đọc lại mọi thứ trong transaction, classify lại, lệch expectedWillChange thì
// 409 reapply_stale và không ghi gì; khớp thì UPDATE đúng các id willChange + một event mst_reapply mỗi id.
const NOW = '2026-11-28T03:10:00.000Z';
const LOCK = "SELECT pg_advisory_xact_lock(hashtext('mst_assignments'))";

// Giai đoạn P2 của MST 0999000011: 2026-07-01..'' nhập "Lê Thị Mai" tổ "Tổ 2" (theo phép chiếu của bộ đọc).
const PERIOD_ROWS = [
  {
    id: 'p-2',
    mst: '0999000011',
    company: 'Công ty A',
    person_import: 'Lê Thị Mai',
    person_export: '',
    team: 'Tổ 2',
    effective_from: '2026-07-01',
    effective_to: '',
    status: 'Đã gán nhân viên',
  },
];
const MEMBER_ROWS = [{ id: 'm-mai', full_name: 'Lê Thị Mai', team_id: 't-2', team_name: 'Tổ 2' }];

const candidateRow = (overrides = {}) => ({
  id: 'd-1',
  declaration_no: '10512345678',
  branch_code: '01',
  tax_code: '0999000011',
  declared_at: '2026-07-20',
  is_export: false,
  staff: 'Nguyễn Thị Hương',
  team: 'Tổ 1',
  reviewed: false,
  staff_edited_by_hand: false,
  ...overrides,
});

// d-1 willChange (đổi cả người lẫn tổ); d-2 unchanged; d-3 willChange nhưng tổ đã đúng;
// d-4 reviewed; d-5 sửa tay; d-6 xuất khẩu không có người xuất.
const CANDIDATE_ROWS = [
  candidateRow(),
  candidateRow({ id: 'd-2', staff: 'lê thị mai', team: 'Tổ 2' }),
  candidateRow({ id: 'd-3', staff: 'Người Khác', team: 'Tổ 2' }),
  candidateRow({ id: 'd-4', reviewed: true }),
  candidateRow({ id: 'd-5', staff_edited_by_hand: true }),
  candidateRow({ id: 'd-6', is_export: true, staff: 'Ai đó' }),
];

function createPool({ periodRows = PERIOD_ROWS, candidateRows = CANDIDATE_ROWS, updateRowCount = null } = {}) {
  const log = [];
  const query = async (sql, params) => {
    log.push({ sql: `${sql}`, params });
    if (/^SELECT .* FROM mst_assignments ma/.test(sql)) return { rows: periodRows.map((row) => ({ ...row })) };
    if (/^SELECT tm\.id/.test(sql)) return { rows: MEMBER_ROWS.map((row) => ({ ...row })) };
    if (/^SELECT d\.id::text AS id/.test(sql)) return { rows: candidateRows.map((row) => ({ ...row })) };
    if (/^UPDATE declarations d SET/.test(sql)) {
      const ids = Array.isArray(params?.[0]) ? params[0] : [];
      const kept = updateRowCount === null ? ids : ids.slice(0, updateRowCount);
      return { rows: kept.map((id) => ({ id })), rowCount: kept.length };
    }
    return { rows: [], rowCount: 1 };
  };
  return { log, query, connect: async () => ({ query, release() {} }) };
}

const heads = (pool) => pool.log.map(({ sql }) => sql.trim().split(/\s+/).slice(0, 3).join(' '));
const find = (pool, pattern) => pool.log.find(({ sql }) => pattern.test(sql));

describe('PostgresMstReapplyStore.previewReapply', () => {
  it('đọc giai đoạn, roster và ứng viên rồi trả đủ sáu con số cùng samples, không cần transaction', async () => {
    const pool = createPool();
    const plan = await new PostgresMstReapplyStore(pool).previewReapply({ msts: ['0999000011'], from: null, to: null });

    expect(plan).toMatchObject({ total: 6, willChange: 2, unchanged: 1, skippedNoAssignee: 1, skippedReviewed: 1, skippedManual: 1 });
    expect(plan.changes.map((change) => change.id)).toEqual(['d-1', 'd-3']);
    expect(plan.samples).toHaveLength(2);
    expect(plan.samples[0]).toEqual({
      so_tk: '10512345678',
      date: '2026-07-20',
      isExport: false,
      currentStaff: 'Nguyễn Thị Hương',
      nextStaff: 'Lê Thị Mai',
      currentTeam: 'Tổ 1',
      nextTeam: 'Tổ 2',
      editedByHand: false,
    });
    expect(heads(pool)).toEqual(['SELECT ma.id AS', 'SELECT tm.id, tm.full_name,', 'SELECT d.id::text AS']);
  });

  it('câu ứng viên lọc theo danh sách MST, khoảng ngày và cờ sửa tay từ sự kiện manual_patch', async () => {
    const pool = createPool();
    await new PostgresMstReapplyStore(pool).previewReapply({ msts: ['0999000011'], from: '2026-07-01', to: '2026-07-31' });

    const candidates = find(pool, /^SELECT d\.id::text AS id/);
    expect(candidates.sql).toContain('d.tax_code = ANY($1::text[])');
    expect(candidates.sql).toContain('($2::date IS NULL OR d.declared_at >= $2::date)');
    expect(candidates.sql).toContain('($3::date IS NULL OR d.declared_at <= $3::date)');
    expect(candidates.sql).toContain('d.deleted_at IS NULL');
    expect(candidates.sql).toContain("e.event_type = 'manual_patch'");
    expect(candidates.sql).toContain('[{"field":"nhan_vien"}]');
    expect(candidates.params).toEqual([['0999000011'], '2026-07-01', '2026-07-31']);
  });
});

describe('PostgresMstReapplyStore.applyReapply', () => {
  it('expectedWillChange lệch: 409 reapply_stale, ROLLBACK, không câu ghi nào', async () => {
    const pool = createPool();
    await expect(
      new PostgresMstReapplyStore(pool).applyReapply({ msts: ['0999000011'], from: null, to: null, expectedWillChange: 99, actor: 'admin', now: NOW }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: 'reapply_stale',
      message: 'Dữ liệu đã thay đổi từ lúc xem trước. Xem lại rồi áp dụng.',
    });

    expect(heads(pool)).toEqual(['BEGIN', LOCK, 'SELECT ma.id AS', 'SELECT tm.id, tm.full_name,', 'SELECT d.id::text AS', 'ROLLBACK']);
    expect(find(pool, /^UPDATE declarations/)).toBeUndefined();
    expect(find(pool, /^INSERT INTO declaration_events/)).toBeUndefined();
  });

  it('apply khớp: khóa rồi đọc lại trong transaction, UPDATE chỉ các id willChange, một event mst_reapply mỗi id', async () => {
    const pool = createPool();
    const result = await new PostgresMstReapplyStore(pool).applyReapply({
      msts: ['0999000011'],
      from: null,
      to: null,
      expectedWillChange: 2,
      actor: 'admin',
      now: NOW,
    });

    expect(heads(pool)).toEqual([
      'BEGIN',
      LOCK,
      'SELECT ma.id AS',
      'SELECT tm.id, tm.full_name,',
      'SELECT d.id::text AS',
      'SELECT id FROM',
      'UPDATE declarations d',
      'INSERT INTO declaration_events',
      'COMMIT',
    ]);

    // UPDATE chỉ hai id willChange, ghi đè người/tổ mới; phòng thủ lần hai: chỉ dòng chưa duyệt, chưa xóa.
    const update = find(pool, /^UPDATE declarations d SET/);
    expect(update.sql).toContain('d.reviewed = FALSE');
    expect(update.sql).toContain('d.deleted_at IS NULL');
    expect(update.sql).toContain('c.review_meta IS NOT NULL');
    expect(find(pool, /^SELECT id FROM declarations/).sql).toContain('FOR UPDATE');
    expect(update.params).toEqual([
      ['d-1', 'd-3'],
      ['Lê Thị Mai', 'Lê Thị Mai'],
      ['Tổ 2', 'Tổ 2'],
    ]);

    const events = find(pool, /^INSERT INTO declaration_events/);
    expect(events.sql).toContain("'mst_reapply'");
    expect(events.params[0]).toEqual(['d-1', 'd-3']);
    expect(events.params[2]).toBe('admin');
    expect(events.params[3]).toBe(NOW);

    // Payload đúng design 4.7: key theo mapImportedDeclaration, changes có nhan_vien; team chỉ khi khác.
    const firstPayload = JSON.parse(events.params[1][0]);
    expect(firstPayload).toEqual({
      key: '10512345678_01',
      source: 'mst_reapply',
      mst: '0999000011',
      changes: [
        { field: 'nhan_vien', before: 'Nguyễn Thị Hương', after: 'Lê Thị Mai' },
        { field: 'team', before: 'Tổ 1', after: 'Tổ 2' },
      ],
    });
    // d-3 đã ở đúng tổ: không có change team.
    const secondPayload = JSON.parse(events.params[1][1]);
    expect(secondPayload.changes).toEqual([{ field: 'nhan_vien', before: 'Người Khác', after: 'Lê Thị Mai' }]);

    expect(result).toEqual({ changed: 2 });
  });

  it('M05: cùng số tờ nhưng đích đổi thì 409 reapply_stale, không ghi gì', async () => {
    const preview = await new PostgresMstReapplyStore(createPool()).previewReapply({
      msts: ['0999000011'],
      from: null,
      to: null,
    });
    expect(typeof preview.changeFingerprint).toBe('string');
    expect(preview.changeFingerprint.length).toBeGreaterThan(0);
    const applyPool = createPool({
      periodRows: [{ ...PERIOD_ROWS[0], person_import: 'An' }],
    });

    await expect(
      new PostgresMstReapplyStore(applyPool).applyReapply({
        msts: ['0999000011'],
        from: null,
        to: null,
        expectedWillChange: preview.willChange,
        expectedChangeFingerprint: preview.changeFingerprint,
        actor: 'admin',
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: 'reapply_stale' });
    expect(find(applyPool, /^UPDATE declarations/)).toBeUndefined();
  });

  it('M05: nhật ký chỉ ghi tờ cơ sở dữ liệu xác nhận đã sửa', async () => {
    const pool = createPool({ updateRowCount: 1 });
    const preview = await new PostgresMstReapplyStore(createPool()).previewReapply({ msts: ['0999000011'], from: null, to: null });
    const result = await new PostgresMstReapplyStore(pool).applyReapply({
      msts: ['0999000011'],
      from: null,
      to: null,
      expectedWillChange: 2,
      expectedChangeFingerprint: preview.changeFingerprint,
      actor: 'admin',
      now: NOW,
    });

    const events = find(pool, /^INSERT INTO declaration_events/);
    expect(events.params[0]).toEqual(['d-1']);
    expect(result).toEqual({ changed: 1 });
  });

  it('không có gì để đổi (willChange = 0 và expectedWillChange = 0): không UPDATE, không event, changed = 0', async () => {
    const pool = createPool({ candidateRows: [candidateRow({ staff: 'Lê Thị Mai' })] });
    const result = await new PostgresMstReapplyStore(pool).applyReapply({
      msts: ['0999000011'],
      from: null,
      to: null,
      expectedWillChange: 0,
      actor: 'admin',
      now: NOW,
    });

    expect(result).toEqual({ changed: 0 });
    expect(find(pool, /^UPDATE declarations/)).toBeUndefined();
    expect(find(pool, /^INSERT INTO declaration_events/)).toBeUndefined();
    expect(heads(pool).at(-1)).toBe('COMMIT');
  });
});

describe('PostgresMstReapplyStore với includeManual (ghi đè tờ đã sửa tay)', () => {
  it('preview includeManual: d-5 (sửa tay) vào willChange, manualOverridden = 1; d-4 đã duyệt vẫn bị bỏ qua', async () => {
    const pool = createPool();
    const plan = await new PostgresMstReapplyStore(pool).previewReapply({
      msts: ['0999000011'],
      from: null,
      to: null,
      includeManual: true,
    });

    expect(plan).toMatchObject({ willChange: 3, skippedManual: 0, manualOverridden: 1, skippedReviewed: 1 });
  });

  it('apply includeManual: UPDATE cả id sửa tay, event của nó ghi overrodeManual; id đã duyệt không có trong lô', async () => {
    const pool = createPool();
    const result = await new PostgresMstReapplyStore(pool).applyReapply({
      msts: ['0999000011'],
      from: null,
      to: null,
      includeManual: true,
      expectedWillChange: 3,
      actor: 'admin',
      now: NOW,
    });

    const update = find(pool, /^UPDATE declarations d SET/);
    expect(update.params[0]).toEqual(['d-1', 'd-3', 'd-5']);
    expect(update.sql).toContain('d.reviewed = FALSE');

    const events = find(pool, /^INSERT INTO declaration_events/);
    const payloads = events.params[1].map((payload) => JSON.parse(payload));
    expect(payloads[0]).not.toHaveProperty('overrodeManual');
    expect(payloads[2]).toMatchObject({ source: 'mst_reapply', overrodeManual: true });
    expect(result).toEqual({ changed: 3 });
  });

  it('apply KHÔNG includeManual mà expectedWillChange tính cả tờ sửa tay: 409 reapply_stale, không ghi gì', async () => {
    const pool = createPool();
    await expect(
      new PostgresMstReapplyStore(pool).applyReapply({
        msts: ['0999000011'],
        from: null,
        to: null,
        expectedWillChange: 3,
        actor: 'admin',
        now: NOW,
      }),
    ).rejects.toMatchObject({ code: 'reapply_stale' });
    expect(find(pool, /^UPDATE declarations/)).toBeUndefined();
  });
});

describe('PostgresMstReapplyStore: to da chot nguoi lam (ecus-operator-attribution C3)', () => {
  it('cau ung vien doc co operator_decided tu declaration_operator_decisions (actual va auto)', async () => {
    const pool = createPool();
    await new PostgresMstReapplyStore(pool).previewReapply({ msts: ['0999000011'], from: null, to: null });
    const candidates = find(pool, /^SELECT d\.id::text AS id/);
    expect(candidates.sql).toContain('FROM declaration_operator_decisions x');
    expect(candidates.sql).toContain("x.decision IN ('actual', 'auto')");
    expect(candidates.sql).toContain('AS operator_decided');
  });

  it('ung vien operator_decided se doi: skippedOperatorDecision 1, khong vao changes', async () => {
    const pool = createPool({ candidateRows: [candidateRow({ operator_decided: true }), candidateRow({ id: 'd-9' })] });
    const plan = await new PostgresMstReapplyStore(pool).previewReapply({ msts: ['0999000011'], from: null, to: null });
    expect(plan.skippedOperatorDecision).toBe(1);
    expect(plan.changes.map((change) => change.id)).toEqual(['d-9']);
  });
});
