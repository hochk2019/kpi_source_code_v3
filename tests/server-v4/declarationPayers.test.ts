import { describe, expect, it, vi } from 'vitest';
import { confirmPayers, listPendingPayers, previewPayers, resolvePayer } from '../../server-v4/src/modules/mst-roles/declarationPayers.js';

const actor = { username: 'ops', permissions: { importEdit: true } };
const decision = { state: 'pending', revision: '1', direct: true, candidates: [
  { taxCode: '0110161401', name: 'FCL' }, { taxCode: '0110161402', name: 'JNB' },
] };
const row = { id: 'a', decision, day: '2026-12-27', codes: ['ZB02'], included: ['ZB02'], stamp: 'old', count: 1, agency: '', mst: '0999000028' };
const rules = { load: async () => ({ stamp: 'new', ruleSet: {
  id: 'new', groups: {}, license: { defaultPoints: 2, codePoints: [{ code: 'ZB02', points: 5 }], exclude: { codes: [], agencies: [{ agency: 'JNB', codes: ['ZB02'] }] } },
} }) };
const input = { ids: ['a'], payerTaxCode: '0110161402', mode: 'pending' };
function setup(rows = [row]) {
  const query = vi.fn(async (sql: string) => ({ rows: sql.includes('FROM mst_commercial_roles') ?
    [{ ...decision, opens: true, day: '2026-12-01', source: 'role', mst: row.mst }] :
    sql.includes('FROM declarations d') ? rows : [] }));
  return { query };
}
describe('xác nhận bên thuê', () => {
  it('does not confuse one agency plus direct work with an exclusive relationship', () => {
    const role = { ...decision, candidates: decision.candidates.slice(0, 1), day: row.day, opens: true, mst: '0999000028' };
    expect(resolvePayer(role, '')?.state).toBe('pending');
    expect(resolvePayer({ ...role, direct: false }, '')?.state).toBe('agency');
    expect(resolvePayer({ ...role, candidates: [] }, '')?.state).toBe('direct');
    expect(resolvePayer({ ...role, opens: false }, '')).toBeNull();
    expect(resolvePayer(role, 'JNB')?.state).toBe('pending');
  });
  it('requires declaration editing rights for both queries', async () => {
    const db = setup();
    const user = { username: 'guest', permissions: {} };
    await expect(listPendingPayers(db, user, {})).rejects.toMatchObject({ status: 403 });
    await expect(confirmPayers(db, user, input, rules)).rejects.toMatchObject({ status: 403 });
    expect(db.query).not.toHaveBeenCalled();
  });
  it('không trộn chi nhánh khi rà soát từ hồ sơ MST mẹ', async () => {
    const db = setup([]);
    await listPendingPayers(db, actor, { mode: 'review', q: '2300944637', exactMst: '2300944637' });
    expect(db.query.mock.calls.filter(([sql]) => sql.includes('d.tax_code=$1'))).toHaveLength(2);
  });
  it('checks every candidate, rejects changed rows and rolls back the whole batch', async () => {
    for (const body of [{ ...input, ids: ['a', 'b'] }, { ...input, payerTaxCode: '9999999999' }]) {
      const db = setup();
      await expect(confirmPayers(db, actor, { ...body, token: '0'.repeat(64) }, rules)).rejects.toMatchObject({ status: 409 });
      expect(db.query).toHaveBeenLastCalledWith('ROLLBACK');
    }
  });
  it('reconciles source codes for the selected agency only, retains manual counts, and permits direct', async () => {
    for (const [code, stamp, count] of [['0110161402','old',0], ['0110161401','old',1], [null,'old',1], ['0110161402','manual',5]] as const) {
      const db = setup([{ ...row, stamp, count: 5 }]);
      const body = { ...input, payerTaxCode: code };
      const preview = await previewPayers(db, actor, body, rules);
      expect(db.query.mock.calls.some(([sql]) => sql.includes('LOCK TABLE'))).toBe(false);
      await expect(confirmPayers(db, actor, { ...body, token: preview.token }, rules)).resolves.toEqual({ changed: 1 });
      expect(db.query).toHaveBeenCalledWith(expect.stringContaining('LOCK TABLE mst_commercial_roles'));
      expect(db.query).toHaveBeenCalledWith(expect.stringContaining('UPDATE declarations SET'), expect.arrayContaining([count]));
      expect(db.query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO declaration_events'), expect.arrayContaining(['ops']));
      expect(db.query).toHaveBeenLastCalledWith('COMMIT');
    }
  });
  it('previews real per-code points and refuses missing, stale or reused previews', async () => {
    const db = setup();
    const preview = await previewPayers(db, actor, input, rules);
    expect(preview).toMatchObject({ before: 5, after: 0, delta: -5 });
    expect(db.query.mock.calls.some(([sql]) => sql.includes('UPDATE declarations'))).toBe(false);
    await expect(confirmPayers(db, actor, input, rules)).rejects.toMatchObject({ status: 400 });
    await expect(confirmPayers(db, actor, { ...input, payerTaxCode: null, token: preview.token }, rules)).rejects.toMatchObject({ status: 409 });
    const changed = setup([{ ...row, stamp: 'changed' }]);
    await expect(confirmPayers(changed, actor, { ...input, token: preview.token }, rules)).rejects.toMatchObject({ status: 409 });
    expect(changed.query).toHaveBeenLastCalledWith('ROLLBACK');
  });
  it('giữ điểm phân luồng khi xem trước và xác nhận bên thuê', async () => {
    const db = setup([{ ...row, customs_channel: 'vang' }] as typeof row[]);
    const channelRules = { load: async () => {
      const active = await rules.load();
      return { ...active, ruleSet: { ...active.ruleSet, bonuses: { channel: { enabled: true, vang: 1.5 } } } };
    } };
    const preview = await previewPayers(db, actor, input, channelRules);
    expect(preview).toMatchObject({ before: 6.5, after: 1.5, delta: -5 });
    expect(db.query.mock.calls.find(([sql]) => sql.includes('FROM declarations d'))?.[0]).toContain('d.customs_channel');
  });
  it('rà soát cả khi liên kết cũ thêm đại lý thứ hai, loại tờ nguồn vẫn khớp vai trò mới', async () => {
    const auto = { ...decision, state: 'agency', payerTaxCode: '0110161401', revision: 'legacy', rawAgency: 'FCL' };
    const existing = { ...row, agency: 'FCL', decision: auto };
    const db = setup([existing]);
    const body = { ...input, mode: 'review' };
    await expect(previewPayers(db, actor, body, rules)).rejects.toMatchObject({ status: 409 });
    const multi = { ...decision, direct: false, source: 'legacy', mst: row.mst, day: '2026-12-01', revision: 'legacy', opens: true };
    const legacy = { query: async (sql: string) => ({ rows: sql.includes('FROM mst_commercial_roles') ? [multi] : [existing] }) };
    await expect(previewPayers(legacy as never, actor, body, rules)).resolves.toMatchObject({ delta: -5 });
    await listPendingPayers(db, actor, { mode: 'review' });
    const periodArgs = db.query.mock.calls.find(([sql]) => sql.includes('jsonb_to_recordset'))?.[1];
    expect(JSON.parse(periodArgs[2])[0].matched.FCL).toEqual({ key: '0110161401', label: 'FCL' });
  });
});
