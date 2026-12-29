import { describe, expect, it, vi } from 'vitest';
import { payerKey, readPayerRoles, resolvePayer, type PayerRole } from '../../server-v4/src/modules/mst-roles/payerResolution.js';

const fcl = { name: 'FCL', taxCode: '0110161401' };
const old = { name: 'ABC', taxCode: '', legacyKey: 'hq:link-82' };
const role: PayerRole = {
  mst: '2300944637', day: '2026-12-01', source: 'legacy', revision: 'legacy',
  candidates: [fcl], direct: false, opens: true,
};
describe('bên thuê theo vai trò và liên kết HQ', () => {
  it('dừng liên kết HQ đúng ngày đại lý đổi vai trò và nhận lại nếu đại lý hoạt động trở lại', async () => {
    const history = [
      { day: '2026-12-28', eligible: true }, { day: '2026-12-17', eligible: false },
    ];
    const query = vi.fn(async () => ({ rows: [
      { ...role, candidates: [{ ...fcl, history }] },
    ] }));
    const rows = await readPayerRoles({ query }, [role.mst]);
    const on = (day: string) => resolvePayer(rows.find(r => r.day <= day), '');
    expect(rows.map(r => r.day)).toEqual(['2026-12-28', '2026-12-17', '2026-12-01']);
    expect(on('2026-12-16')?.state).toBe('agency');
    expect(on('2026-12-17')).toBeNull();
    expect(on('2026-12-27')).toBeNull();
    expect(on('2026-12-28')?.candidates).toEqual([fcl]);
  });
  it('không tự gán đại lý còn lại và không tạo giai đoạn HQ sau vai trò của khách', async () => {
    const history = [{ day: '2026-12-25', eligible: true }, { day: '2026-11-17', eligible: false }];
    const query = vi.fn(async () => ({ rows: [
      { ...role, source: 'role', day: '2026-12-25', direct: true, candidates: [] },
      { ...role, candidates: [{ ...fcl, history }, old] },
    ] }));
    const rows = await readPayerRoles({ query }, [role.mst]);
    expect(rows.map(r => r.day)).toEqual(['2026-12-25', '2026-12-01']);
    expect(resolvePayer(rows[0], '')?.state).toBe('direct');
    expect(resolvePayer(rows[1], '')).toMatchObject({ state: 'pending', candidates: [old] });
    expect(resolvePayer(rows[1], 'ABC')?.state).toBe('pending');
  });
  it('nhận một liên kết HQ, lưu tên mâu thuẫn để đối chiếu', () => {
    expect(resolvePayer(role, '')).toMatchObject({ source: 'legacy', state: 'agency', payerTaxCode: fcl.taxCode });
    expect(resolvePayer(role, ' fcl ')).toMatchObject({ state: 'agency' });
    expect(resolvePayer(role, ' JNB ')).toMatchObject({ state: 'pending', rawAgency: 'JNB', payerTaxCode: null });
  });
  it('nhiều liên kết cũ luôn chờ xác nhận, kể cả khi một tên khớp', () => {
    const multi = { ...role, candidates: [fcl, old] };
    expect(resolvePayer(multi, 'FCL')).toMatchObject({ state: 'pending', candidates: [fcl, old] });
    expect(resolvePayer(multi, '')).toMatchObject({ state: 'pending' });
    expect(resolvePayer({ ...multi, source: 'role' }, 'FCL')).toMatchObject({ state: 'agency', source: 'role' });
  });
  it('dùng định danh HQ riêng khi chưa có mã số thuế', () => {
    expect(payerKey(old)).toBe('hq:link-82');
    expect(payerKey(fcl)).toBe('0110161401');
    expect(resolvePayer({ ...role, candidates: [old] }, '')).toMatchObject({
      state: 'agency', payerTaxCode: null, payerLegacyKey: 'hq:link-82',
    });
  });
  it('không nhận liên kết với chính mình, không tạo MST giả cho tên cũ', async () => {
    const query = vi.fn(async () => ({ rows: [
      { ...role, candidates: [{ ...fcl, taxCode: role.mst }] },
      { ...role, mst: '0999000022', candidates: [{ ...old, taxCode: '9999999999998' }, fcl] },
    ] }));
    expect(await readPayerRoles({ query }, [])).toEqual([]);
    const rows = await readPayerRoles({ query }, [role.mst, '0999000022']);
    expect(query).toHaveBeenCalledTimes(1);
    expect(rows).toHaveLength(1);
    expect(rows[0].candidates).toEqual([old, fcl]);
  });
});
