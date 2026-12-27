import { describe, expect, it, vi } from 'vitest';
import { confirmPayers, listPendingPayers, resolvePayer } from '../../server-v4/src/modules/mst-roles/declarationPayers.js';

const actor = { username: 'ops', permissions: { importEdit: true } };
const decision = { state: 'pending', revision: '1', direct: true, candidates: [
  { taxCode: '0110161401', name: 'FCL' }, { taxCode: '0110161402', name: 'JNB' },
] };
const row = { id: 'a', decision, day: '2026-12-27', codes: ['ZB02'], stamp: 'old', count: 1, agency: '' };
const rules = { load: async () => ({ stamp: 'new', ruleSet: {
  id: 'new', license: { exclude: { codes: [], agencies: [{ agency: 'JNB', codes: ['ZB02'] }] } },
} }) };
const input = { ids: ['a'], payerTaxCode: '0110161402' };
function setup(rows = [row]) {
  const query = vi.fn(async (sql: string) => ({ rows: sql.includes('FOR UPDATE') ? rows : [] }));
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
  it('checks every candidate, rejects changed rows and rolls back the whole batch', async () => {
    for (const body of [{ ...input, ids: ['a', 'b'] }, { ...input, payerTaxCode: '9999999999' }]) {
      const db = setup();
      await expect(confirmPayers(db, actor, body, rules)).rejects.toMatchObject({ status: 409 });
      expect(db.query).toHaveBeenLastCalledWith('ROLLBACK');
    }
  });
  it('reconciles source codes for the selected agency only, retains manual counts, and permits direct', async () => {
    for (const [code, stamp, count] of [['0110161402','old',0], ['0110161401','old',1], [null,'old',1], ['0110161402','manual',5]] as const) {
      const db = setup([{ ...row, stamp, count: 5 }]);
      await expect(confirmPayers(db, actor, { ...input, payerTaxCode: code }, rules)).resolves.toEqual({ changed: 1 });
      expect(db.query).toHaveBeenCalledWith(expect.stringContaining('UPDATE declarations SET'), expect.arrayContaining([count]));
      expect(db.query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO declaration_events'), expect.arrayContaining(['ops']));
      expect(db.query).toHaveBeenLastCalledWith('COMMIT');
    }
  });
});
