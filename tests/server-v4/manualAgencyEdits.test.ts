import { describe, expect, it, vi } from 'vitest';
import { applyAgencyEdit, listManualAgencies, previewAgencyEdit } from '../../server-v4/src/modules/mst-roles/manualAgencyEdits.js';
import type { PgTransactionPool } from '../../server-v4/src/persistence/postgresTransaction.js';

const actor = { username: 'ops', permissions: { importEdit: true } };
const agency = { id: 'jnb', tax_code: '0107332632', label: 'JNB', name: 'JNB' };
const newAgency = { id: null, tax_code: '0312345678001', label: 'Công ty mới', name: 'Đại lý mới' };
const legacy = { id: 'old', tax_code: '', label: 'PNS', name: 'PNS' };
const row = {
  id: 'd1', number: '12345678901', branch: '0', day: '2026-12-27', company: 'Công ty thử', agency: '',
  decision: { state: 'pending' }, codes: ['ZB02'], included: ['ZB02'], stamp: 'old',
  license_count: 1, version: '1', reviewed: false, customs_channel: 'vang',
};
const ruleSet = {
  id: 'new', groups: {},
  bonuses: { channel: { enabled: true, vang: 1.5 } },
  license: { defaultPoints: 2, codePoints: [{ code: 'ZB02', points: 5 }], exclude: {
    codes: [], agencies: [{ agency: 'JNB', codes: ['ZB02'] }],
  } },
};
const rules = { load: async () => ({ stamp: 'new', ruleSet }) };
const context = { rules, teams: { readTeamRoster: async () => ({}) } };
const body = { ids: ['12345678901_0'], agencyKey: 'mst:0107332632', mode: 'single' };

function setup(rows: unknown[] = [row], entries: unknown[] = [agency, newAgency, legacy]) {
  const query = vi.fn(async (sql: string, _params?: unknown[]) => ({ rows:
    sql.includes('SELECT d.id') ? rows : sql.includes('WITH applicable') ? entries : [],
  }));
  return { db: { query } as unknown as PgTransactionPool, query };
}

describe('đại lý trên tờ khai', () => {
  it('gộp theo MST chuẩn hóa và giữ nhãn HQ cho KPI, giữ cả mục HQ chưa có MST', async () => {
    const { db } = setup([], [{ ...newAgency, id: 'branch', tax_code: '0312345678-001', label: 'HQ cũ' }, newAgency, legacy]);
    const { items } = await listManualAgencies(db, actor);
    expect(items).toEqual(expect.arrayContaining([
      { key: 'mst:0312345678001', taxCode: '0312345678001', name: 'Đại lý mới', label: 'HQ cũ' },
      { key: 'hq:old', name: 'PNS', label: 'PNS' },
    ]));
    expect(items).toHaveLength(2);
  });

  it('giữ tên gốc khi gán doanh nghiệp có vai trò đại lý nhưng chưa có tên HQ', async () => {
    const { db, query } = setup([row], [newAgency]);
    const input = { ...body, agencyKey: 'mst:0312345678001' };
    const preview = await previewAgencyEdit(db, actor, input, context);
    expect(preview.items[0].afterAgency).toBe('Công ty mới');
    await applyAgencyEdit(db, actor, { ...input, token: preview.token }, context);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('UPDATE declarations'), expect.arrayContaining(['Công ty mới']));
  });

  it('xem đủ điểm trước khi ghi, đối chiếu giấy phép và lưu đúng MST của đại lý', async () => {
    const { db, query } = setup();
    const preview = await previewAgencyEdit(db, actor, body, context);
    expect(preview).toMatchObject({ before: 6.5, after: 1.5, delta: -5, items: [{ beforeAgency: 'Chờ xác nhận', afterAgency: 'JNB' }] });
    expect(query.mock.calls.find(([sql]) => sql.includes('FROM declarations d'))?.[0]).toContain('d.customs_channel');
    expect(query.mock.calls.some(([sql]) => sql.startsWith('UPDATE'))).toBe(false);
    await expect(applyAgencyEdit(db, actor, { ...body, token: preview.token }, context)).resolves.toMatchObject({ changed: 1, delta: -5 });
    const update = query.mock.calls.find(([sql]) => sql.includes('UPDATE declarations'));
    expect(update?.[1]?.slice(0, 2)).toEqual(['d1', 'JNB']);
    expect(JSON.parse(String(update?.[1]?.[2]))).toMatchObject({ payerTaxCode: '0107332632', decidedBy: 'ops' });
    expect(query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO declaration_events'), expect.arrayContaining(['ops']));
    expect(query).toHaveBeenLastCalledWith('COMMIT');
  });

  it('xác nhận khách trực tiếp cho tờ cũ bằng lựa chọn riêng, có lưu người xác nhận',async()=>{
    const {db,query} = setup([{...row,day:'2026-04-01',agency:'Tên cũ'}]);
    const direct = {...body,agencyKey:'direct'};
    const preview = await previewAgencyEdit(db,actor,direct,context);
    expect(preview.items[0].afterAgency).toBe('Trực tiếp');
    await applyAgencyEdit(db,actor,{...direct,token:preview.token},context);
    const update = query.mock.calls.find(([sql])=>sql.includes('UPDATE declarations'));
    expect(update?.[1]?.[1]).toBe('');
    expect(JSON.parse(String(update?.[1]?.[2]))).toMatchObject({state:'direct',payerTaxCode:null,decidedBy:'ops'});
  });

  it('giữ số giấy phép sửa tay và lưu bỏ gán khác với trực tiếp', async () => {
    const { db, query } = setup([{ ...row, agency: 'JNB', decision: { state: 'agency' }, stamp: 'manual', license_count: 5 }]);
    const clear = { ...body, agencyKey: null };
    const preview = await previewAgencyEdit(db, actor, clear, context);
    expect(preview.items[0]).toMatchObject({ beforeAgency: 'JNB', afterAgency: 'Chưa gán' });
    await applyAgencyEdit(db, actor, { ...clear, token: preview.token }, context);
    const update = query.mock.calls.find(([sql]) => sql.includes('UPDATE declarations'));
    expect(update?.[1]?.[3]).toBe(5);
    expect(JSON.parse(String(update?.[1]?.[2]))).toMatchObject({ state: 'unassigned', payerTaxCode: null });
  });

  it('bỏ qua tờ đã rà soát trong lô thường và từ chối bản xem trước cũ', async () => {
    const second = { ...row, id: 'd2', number: '12345678902', reviewed: true };
    const input = { ...body, ids: [...body.ids, '12345678902_0'], mode: 'bulk' };
    const { db } = setup([row, second]);
    const preview = await previewAgencyEdit(db, actor, input, context);
    expect(preview).toMatchObject({ skippedReviewed: 1, changed: 1, delta: -5 });
    const altered = setup([{ ...row, version: '2' }, second]);
    await expect(applyAgencyEdit(altered.db, actor, { ...input, token: preview.token }, context)).rejects.toMatchObject({ status: 409 });
    expect(altered.query).toHaveBeenLastCalledWith('ROLLBACK');
    await expect(previewAgencyEdit(db, { username: 'guest', permissions: {} }, input, context)).rejects.toMatchObject({ status: 403 });
  });

  it('tờ của tổ chỉ đếm số lượng vẫn có KPI bằng 0 và đối chiếu giấy phép', async () => {
    const { db } = setup([{ ...row, staff_name_snapshot: 'Lan' }]);
    const teams = { readTeamRoster: async () => ({
      teams: [{ id: 'm', kind: 'management', name: 'Quản lý', members: [{ id: 'l', name: 'Lan' }] }],
    }) };
    const preview = await previewAgencyEdit(db, actor, body, { rules, teams });
    expect(preview).toMatchObject({ before: 0, after: 0, delta: 0,
      items: [{ countOnly: true, beforeLicenses: 1, afterLicenses: 0 }],
    });
  });
});
