import { describe, expect, it, vi } from 'vitest';
import { MstCommercialRoles, type MstRoleStore } from '../../server-v4/src/modules/mst-roles/mstCommercialRoles.js';
import { createPostgresMstRoleStore } from '../../server-v4/src/modules/mst-roles/postgresMstRoleStore.js';

const mst = '0999000021';
const agencyTaxCode = '0110161401';
const editor = { username: 'ops', permissions: { mstEdit: true } };
const admin = { username: 'admin', permissions: { accountManage: true } };
const viewer = { username: 'viewer', permissions: {} };
const today = '2026-12-27';
const change = {
  role: 'via_agency', agencyTaxCode, opensDeclarations: true, handlesServices: true,
  effectiveFrom: today, expectedRevision: null,
};

function fixture() {
  const rows: Awaited<ReturnType<MstRoleStore['history']>> = [];
  const profiles = [
    { taxCode: '0110161402', name: 'JNB', customerName: null, agencyId: 'jnb', agencyName: 'JNB', opensDeclarations: false, handlesServices: true, serviceRegistered: false },
    { taxCode: mst, name: 'Khách mẫu', customerName: 'Khách mẫu', agencyId: null, agencyName: null, opensDeclarations: true, handlesServices: false, serviceRegistered: false },
    { taxCode: agencyTaxCode, name: 'FCL', customerName: null, agencyId: 'fcl', agencyName: 'FCL', opensDeclarations: false, handlesServices: true, serviceRegistered: false },
  ];
  const store: MstRoleStore = {
    insertPartner: vi.fn(async (taxCode, name) => {
      profiles.push({ taxCode, name, customerName: name, agencyId: null, agencyName: null,
        opensDeclarations: false, handlesServices: true, serviceRegistered: true });
      return true;
    }),
    profile: vi.fn(async taxCode => profiles.find(p => p.taxCode === taxCode) ?? null),
    history: vi.fn(async taxCode => rows.filter(r => r.taxCode === taxCode).slice().reverse()),
    agencies: vi.fn(async () => [{ taxCode: agencyTaxCode, name: 'FCL' }]),
    agencyInUse: vi.fn(async () => false),
    clientsOn: vi.fn(async () => [{ taxCode: mst, name: 'Khách mẫu', effectiveFrom: today }]),
    hqAgencies: vi.fn(async taxCode => taxCode === mst ? ['HQ cũ'] : []),
    append: vi.fn(async (taxCode, input, username) => {
      rows.push({ ...input, taxCode, revision: String(rows.length + 1), changedBy: username, changedAt: '2026-12-26T19:30:00.000Z' });
    }),
    transaction: async run => run(store),
  };
  return { store, roles: new MstCommercialRoles(store, () => new Date('2026-12-26T19:30:00Z')) };
}

describe('new service partner', () => {
  const taxCode = '0999000025';
  const partner = { taxCode, name: '  Công ty   mẫu  ', role: 'agency', opensDeclarations: false, handlesServices: true };

  it.each(['agency', 'direct'])('registers one %s identity and its effective role on the Vietnamese business date', async role => {
    const { roles, store } = fixture();
    const saved = await roles.createPartner(editor, { ...partner, taxCode: '0999.000-025', role });
    expect(saved).toMatchObject({ taxCode, name: 'Công ty mẫu', current: {
      revision: '1', role, agencyTaxCode: null, agencyName: null, effectiveFrom: today, changedBy: 'ops',
      opensDeclarations: false, handlesServices: true,
    } });
    expect(store.insertPartner).toHaveBeenCalledWith(taxCode, 'Công ty mẫu', 'ops', undefined);
    expect((await roles.suggestion(taxCode, today)).payer).toMatchObject({
      id: 'mst:' + taxCode, kind: role === 'agency' ? 'agency' : 'service',
    });
    await expect(roles.createPartner(editor, partner)).rejects.toMatchObject({ status: 409, code: 'duplicate_partner' });
    expect(store.append).toHaveBeenCalledTimes(1);
  });

  it('requires role permissions and a valid new partner scope', async () => {
    const { roles, store } = fixture();
    await expect(roles.createPartner(viewer, partner)).rejects.toMatchObject({ status: 403 });
    for (const overrides of [
      { taxCode: '9999999999998' }, { name: ' ' }, { name: 'a'.repeat(251) }, { role: 'via_agency' },
      { role: 'direct', opensDeclarations: true }, { handlesServices: false }, { effectiveFrom: today },
    ]) await expect(roles.createPartner(admin, { ...partner, ...overrides })).rejects.toMatchObject({ status: 400 });
    for (const code of [mst, agencyTaxCode]) {
      await expect(roles.createPartner(admin, { ...partner, taxCode: code })).rejects.toMatchObject({ status: 409 });
    }
    expect(store.insertPartner).not.toHaveBeenCalled();
    vi.mocked(store.insertPartner).mockResolvedValueOnce(false);
    await expect(roles.createPartner(admin, partner)).rejects.toMatchObject({ status: 409 });
    expect(store.append).not.toHaveBeenCalled();
  });

  it('rolls the identity back if saving the commercial role fails', async () => {
    const commands: string[] = [];
    const query = vi.fn(async (sql: string) => {
      commands.push(sql);
      if (sql.includes('INSERT INTO mst_commercial_roles')) throw new Error('role insert failed');
      return { rowCount: sql.includes('INSERT INTO service_customers') ? 1 : 0, rows: [] };
    });
    const store = createPostgresMstRoleStore({ query } as unknown as Parameters<typeof createPostgresMstRoleStore>[0]);
    await expect(new MstCommercialRoles(store).createPartner(editor, partner)).rejects.toThrow('role insert failed');
    expect(commands[0]).toBe('BEGIN');
    expect(commands.filter(sql => sql.includes('INSERT INTO'))).toEqual([
      expect.stringContaining('INSERT INTO service_customers'), expect.stringContaining('INSERT INTO mst_commercial_roles'),
    ]);
    expect(commands.at(-1)).toBe('ROLLBACK');
  });
});

describe('commercial role for an MST', () => {
  it('uses a commercial agency without a customs catalog id as the primary or extra payer', async () => {
    const { roles } = fixture();
    await roles.save(mst, editor, { ...change, role: 'agency', agencyTaxCode: null, opensDeclarations: false });
    const expected = { id: 'mst:' + mst, name: 'Khách mẫu', kind: 'agency' };
    expect((await roles.suggestion(mst, today)).payer).toMatchObject(expected);
    await roles.save('0110161402', editor, { ...change, agencyTaxCode: mst });
    expect((await roles.suggestion('0110161402', today)).payer).toMatchObject(expected);
    await roles.save('0110161402', editor, { ...change, expectedRevision: '2', additionalAgencyTaxCodes: [mst] });
    expect((await roles.suggestion('0110161402', today)).alternativePayers).toMatchObject([expected]);
  });

  it('follows dated work scope even when the customer has historical assignments or an HQ label', async () => {
    const { roles } = fixture();
    const direct = { ...change, role: 'direct', agencyTaxCode: null, opensDeclarations: false };
    await roles.save(mst, editor, direct);
    await roles.save(mst, editor, { ...direct, opensDeclarations: true, expectedRevision: '1', effectiveFrom: '2027-01-01' });
    expect((await roles.suggestion(mst, today)).payer).toMatchObject({ kind: 'service', id: 'mst:' + mst });
    expect((await roles.suggestion(mst, '2027-01-01')).payer).toMatchObject({ kind: 'company' });
    await roles.save(agencyTaxCode, editor, direct);
    expect((await roles.suggestion(agencyTaxCode, today)).payer).toMatchObject({ kind: 'service', id: 'mst:' + agencyTaxCode, name: 'FCL' });
    expect((await roles.read(agencyTaxCode, viewer)).isAgency).toBe(false);
  });

  it('keeps one default, another agency and a direct payer in the same period', async () => {
    const { roles, store } = fixture();
    const multi = { ...change, additionalAgencyTaxCodes: ['0110161402'], allowDirect: true };
    const saved = await roles.save(mst, editor, multi);
    expect(saved.current).toMatchObject({ allowDirect: true, additionalAgencies: [{ taxCode: '0110161402', name: 'JNB' }] });
    await roles.save(mst, editor, multi);
    expect(store.append).toHaveBeenCalledTimes(1);
    expect(await roles.suggestion(mst, today)).toMatchObject({
      payer: { name: 'FCL' }, alternativePayers: [{ name: 'JNB' }, { taxCode: mst, kind: 'company' }],
    });
    for (const code of [agencyTaxCode, mst, '0999000029']) {
      await expect(roles.save(mst, editor, { ...multi, expectedRevision: '1', additionalAgencyTaxCodes: [code] })).rejects.toMatchObject({ status: 400 });
    }
    await roles.save(mst, editor, { ...change, expectedRevision: '1', effectiveFrom: '2027-01-01' });
    expect((await roles.suggestion(mst, today)).payer?.name).toBe('FCL');
    expect(store.append).toHaveBeenCalledTimes(2);
  });
  it('leaves legacy profiles unclassified and exposes current scopes as suggestions', async () => {
    const { roles } = fixture();
    const result = await roles.read(mst, viewer);
    expect(result).toMatchObject({ today, canManage: false, current: null, defaults: { opensDeclarations: true, handlesServices: false } });
    await expect(roles.read('0999000029', viewer)).rejects.toMatchObject({ status: 404 });
  });

  it('keeps the current role until the effective date and uses an agency payer on that date', async () => {
    const { roles } = fixture();
    const planned = { ...change, effectiveFrom: '2026-12-30' };
    const saved = await roles.save(mst, editor, planned);
    expect(saved.current).toBeNull();
    expect(saved.history[0]).toMatchObject({ revision: '1', changedBy: 'ops', agencyTaxCode, agencyName: 'FCL' });
    await expect(roles.suggestion(mst, '2026-12-29')).resolves.toEqual({ beneficiary: { taxCode: mst, name: 'Khách mẫu' }, payer: null });
    await expect(roles.suggestion(mst, '2026-12-30')).resolves.toMatchObject({
      beneficiary: { taxCode: mst, name: 'Khách mẫu' },
      payer: { id: 'agency:fcl', name: 'FCL', taxCode: agencyTaxCode, kind: 'agency', service: false },
    });
  });

  it('rejects missing editing permission, invalid dates, scopes, and self-agency', async () => {
    const { roles, store } = fixture();
    await expect(roles.save(mst, viewer, change)).rejects.toMatchObject({ status: 403 });
    for (const payload of [
      { ...change, effectiveFrom: '2026-12-26' },
      { ...change, effectiveFrom: '2027-02-29' },
      { ...change, opensDeclarations: false, handlesServices: false },
      { ...change, agencyTaxCode: mst },
      { ...change, agencyTaxCode: null },
    ]) await expect(roles.save(mst, editor, payload)).rejects.toMatchObject({ status: 400 });
    expect(store.append).not.toHaveBeenCalled();
  });

  it('retains same-day history, handles a repeat, and rejects a stale conflicting change', async () => {
    const { roles, store } = fixture();
    await roles.save(mst, editor, change);
    await roles.save(mst, editor, change);
    expect(store.append).toHaveBeenCalledTimes(1);
    const direct = { ...change, role: 'direct', agencyTaxCode: null };
    await expect(roles.save(mst, admin, direct)).rejects.toMatchObject({ status: 409, code: 'stale_role' });
    const saved = await roles.save(mst, admin, { ...direct, expectedRevision: '1' });
    expect(saved.history.map(h => h.revision)).toEqual(['2', '1']);
    expect(saved.current).toMatchObject({ role: 'direct', revision: '2' });
    await expect(roles.suggestion(mst, today)).resolves.toMatchObject({ payer: { id: 'mst:' + mst, kind: 'company' } });
  });

  it('guards links to an inactive agency and agencies with dependent customers', async () => {
    const { roles, store } = fixture();
    vi.mocked(store.agencyInUse).mockResolvedValueOnce(true);
    const direct = { ...change, role: 'direct', agencyTaxCode: null };
    await expect(roles.save(agencyTaxCode, admin, direct)).rejects.toMatchObject({ status: 409, code: 'agency_in_use' });
    await roles.save(agencyTaxCode, admin, direct);
    await expect(roles.save(mst, editor, change)).rejects.toMatchObject({ status: 400, code: 'invalid_agency' });
  });

  it('requests agencies on the chosen effective day', async () => {
    const { roles, store } = fixture();
    await expect(roles.agenciesOn('2026-12-30')).resolves.toEqual({ agencies: [{ taxCode: agencyTaxCode, name: 'FCL' }] });
    expect(store.agencies).toHaveBeenCalledWith('2026-12-30');
    await expect(roles.agenciesOn('2026-02-31')).rejects.toMatchObject({ code: 'invalid_role_date' });
  });

  it('reads the same named profile, separate KPI agencies, and dated clients', async () => {
    const { roles, store } = fixture();
    await expect(roles.read(mst, viewer)).resolves.toMatchObject({ name: 'Khách mẫu', isAgency: false, hqAgencies: ['HQ cũ'] });
    await expect(roles.read(agencyTaxCode, viewer)).resolves.toMatchObject({ name: 'FCL', isAgency: true, hqAgencies: [] });
    await expect(roles.clientsOn(agencyTaxCode, today)).resolves.toEqual({ items: [{ taxCode: mst, name: 'Khách mẫu', effectiveFrom: today }] });
    expect(store.clientsOn).toHaveBeenCalledWith(agencyTaxCode, today);
    await expect(roles.clientsOn(agencyTaxCode, '2026-12-32')).rejects.toMatchObject({ code: 'invalid_role_date' });
  });
});
