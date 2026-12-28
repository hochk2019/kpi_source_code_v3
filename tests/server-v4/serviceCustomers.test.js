import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildKpiAdjustmentsRouter } from '../../server-v4/src/modules/kpi-adjustments/kpiAdjustmentsRoutes.ts';
import { createDefaultAdjustmentSettings } from '../../server-v4/src/modules/kpi-adjustments/kpiAdjustmentsStore.ts';
import { PostgresKpiAdjustmentsStore } from '../../server-v4/src/modules/kpi-adjustments/postgresKpiAdjustmentsStore.ts';
import { PostgresAdjustmentAsyncReader } from '../../server-v4/src/modules/kpi-adjustments/postgresAdjustmentAsyncReader.ts';
import { allMigrations } from '../../server-v4/src/migration/files/index.ts';
import { LEAD, STAFF_HA, ROSTER, actor } from './helpers/slipFixtures.js';
import { slipCatalogStoreStub } from './helpers/slipCatalogStoreStub.js';
import { sameServiceSlip } from '../../server-v4/src/modules/kpi-adjustments/serviceCustomers.ts';

const customer = { id: 'mst:0123456789001', name: 'Khách mẫu', kind: 'service', taxCode: '0123456789001', service: true };
const agency = { id: 'agency:10', name: 'Đại lý A', kind: 'agency', taxCode: '0111111111', service: false };
const company = { id: 'mst:0123456789', name: 'Khách chính', kind: 'company', taxCode: '0123456789', service: false };
const unlisted = { id: 'unlisted:b', name: 'B', kind: 'unlisted', taxCode: '', service: false };
const serviceDate = '2026-12-02';
const intent = { month: '2026-12', optionKey: 'support_fixed', quantity: 2, customerId: customer.id, serviceDate };
const manager = actor('mst', { mstEdit: true });

function fixtures(roster = ROSTER) {
  const rows = new Map();
  const catalog = [customer, company, agency, unlisted];
  const store = {
    ...slipCatalogStoreStub(() => [...rows.values()]),
    readSettings: async () => createDefaultAdjustmentSettings(),
    readAdjustmentById: async id => rows.get(id),
    createAdjustment: async row => { rows.set(row.id, row); return row; },
    updateAdjustment: async row => { rows.set(row.id, row); return row; },
    readCustomers: vi.fn(async () => catalog),
    insertServiceCustomer: vi.fn(async () => true),
  };
  const auth = {
    listAccounts: async () => [STAFF_HA, LEAD, manager],
    readSession: async username => ({ username, expiresAt: Date.now() + 60_000 }),
  };
  const reader = { readAdjustmentRows: async () => [...rows.values()] };
  const readDeclarationRows = vi.fn(async () => [
    { so_tk: '123456789012', mst: '0123456789', cong_ty: 'Khách chính' },
    { so_tk: '123456789022', mst: '1123456789', cong_ty: 'Khách khác' },
  ]);
  const app = express();
  app.use(express.json(), buildKpiAdjustmentsRouter({}, reader, store, auth, {
    teamsReader: { readTeamRoster: async () => roster },
    declarationsReader: { readDeclarationRows },
  }));
  const send = (method, path, account = STAFF_HA) => request(app)[method](path).set('Cookie', 'kpi_session=' + account.username);
  return { app, send, rows, store, catalog, readDeclarationRows };
}

describe('Khách dịch vụ và phiếu điểm', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-15T00:00:00.000Z'));
  });
  afterEach(() => { vi.useRealTimers(); });

  it('đổi ngày trên phiếu cũ không chuyển sang MST mới dùng lại mã đại lý', async () => {
    const { send, catalog } = fixtures();
    const created = await send('post', '/').send({ ...intent, customerId: agency.id }).expect(201);
    catalog[2] = { ...agency, taxCode: '2345678901', name: 'Đại lý khác' };
    const edit = () => send('patch', '/' + created.body.data.id).send({ serviceDate: '2026-12-05', expectedVersion: 1 });
    await edit().expect(400);
    catalog.push({ ...agency, kind: 'company', id: 'mst:' + agency.taxCode });
    const result = await edit().expect(200);
    expect(result.body.data).toMatchObject({ customerId: 'mst:' + agency.taxCode, customerTaxCode: agency.taxCode });
  });

  it('không tạo lại phiếu cũ qua mã khác của cùng một MST', () => {
    const first = { ...intent, customerId: agency.id, customerTaxCode: agency.taxCode };
    expect(sameServiceSlip(first, { ...first, customerId: 'mst:' + agency.taxCode })).toBe(true);
    expect(sameServiceSlip(first, { ...first, customerId: customer.id, customerTaxCode: customer.taxCode })).toBe(false);
  });

  it('dùng vai trò đúng ngày của đại lý chỉ dịch vụ trên danh sách, phiếu và Excel', async () => {
    const { send, catalog, rows } = fixtures();
    catalog[1] = { ...company, opensDeclarations: true, roleHistory: [
      { role: 'agency', effectiveFrom: '2026-12-10', opensDeclarations: false, handlesServices: true },
      { role: 'direct', effectiveFrom: '2026-12-10', opensDeclarations: true, handlesServices: true },
    ] };
    catalog[0] = { ...customer, roleHistory: [
      { role: 'via_agency', effectiveFrom: '2026-12-10', agencyTaxCodes: [company.taxCode, agency.taxCode],
        opensDeclarations: false, handlesServices: true },
    ] };
    await send('get', '/customers?date=2026-02-30').expect(400);
    const early = await send('get', '/customers?date=2026-12-09').expect(200);
    expect(early.body.data.items[1].kind).toBe('company');
    const today = await send('get', '/customers').expect(200);
    expect(today.body.data.items[1]).toMatchObject({ id: company.id, kind: 'agency', opensDeclarations: false });
    expect(today.body.data.items[0].agencyTaxCodes).toEqual([company.taxCode, agency.taxCode]);
    expect(today.body.data.items[0]).not.toHaveProperty('roleHistory');
    const created = await send('post', '/').send({ ...intent, customerId: company.id, serviceDate: '2026-12-11' }).expect(201);
    expect(created.body.data.customerKind).toBe('agency');
    const first = { row: 2, staff: 'Hà bé', type: 'support_fixed', month: '12/2026', quantity: '3', customerId: company.taxCode, serviceDate };
    const result = await send('post', '/import/commit').send({ rows: [first, { ...first, row: 3, serviceDate: '2026-12-10' }] }).expect(200);
    expect(result.body.data.created).toBe(2);
    expect([...rows.values()].map(row => row.customerKind)).toEqual(['agency', 'company', 'agency']);
  });

  it('giữ mã đại lý cũ, nhận cả mã MST cũ và dùng tên công ty cho bên được phục vụ', async () => {
    const { send, catalog } = fixtures();
    catalog[2] = { ...agency, agencyId: '10', companyName: 'Tên doanh nghiệp', roleHistory: [
      { role: 'direct', effectiveFrom: '2026-12-10', opensDeclarations: false, handlesServices: true },
    ] };
    const early = await send('post', '/').send({ ...intent, customerId: 'mst:' + agency.taxCode,
      beneficiaryTaxCode: agency.taxCode }).expect(201);
    expect(early.body.data).toMatchObject({ customerId: agency.id, beneficiaryName: 'Tên doanh nghiệp' });
    const later = await send('post', '/').send({ ...intent, customerId: agency.id, serviceDate: '2026-12-11' }).expect(201);
    expect(later.body.data).toMatchObject({ customerId: 'mst:' + agency.taxCode, customerKind: 'service' });
    await send('post', '/').send({ ...intent, customerId: 'agency:missing' }).expect(400);
  });

  it('chỉ đọc sau đăng nhập, quyền tạo theo Gán MST, chuẩn hóa mã chi nhánh', async () => {
    const { app, send, store } = fixtures();
    await request(app).get('/customers').expect(401);
    const result = await send('get', '/customers').expect(200);
    expect(result.body.data).toMatchObject({ items: [customer, company, agency, unlisted], canManage: false });
    const payload = { taxCode: '0123456789-002', name: 'Chi nhánh' };
    await send('post', '/customers').send(payload).expect(403);
    await send('post', '/customers', manager).send({ taxCode: customer.taxCode, name: 'Tên khác' }).expect(409);
    await send('post', '/customers', manager).send({ taxCode: '9999999999998', name: 'Không MST' }).expect(400);
    await send('post', '/customers', manager).send({ taxCode: '0123456789', name: 'Tên khác' }).expect(409);
    expect(store.insertServiceCustomer).not.toHaveBeenCalled();
    const created = await send('post', '/customers', manager).send(payload).expect(200);
    expect(created.body.data.item).toMatchObject({ name: payload.name, taxCode: '0123456789002', service: true });
    expect(store.insertServiceCustomer).toHaveBeenCalledWith('0123456789002', payload.name, 'mst');
    store.insertServiceCustomer.mockResolvedValue(false);
    await send('post', '/customers', manager).send(payload).expect(409);
  });

  it('chụp tên từ danh mục, tách doanh nghiệp khai báo, giữ nguyên khi đổi tên, duyệt và bỏ liên kết có chủ đích', async () => {
    const { send, catalog } = fixtures();
    const create = await send('post', '/').send({
      ...intent, customerId: agency.id, customerName: 'Giả', references: ['123456789012'],
    }).expect(201);
    const saved = create.body.data;
    const expected = { customerId: agency.id, customerKind: 'agency', customerName: agency.name, customerTaxCode: agency.taxCode,
      serviceDate, companyName: company.name, taxCode: company.taxCode };
    expect(saved).toMatchObject({ ...expected, status: 'pending' });
    catalog.splice(2, 1, { ...agency, name: 'Tên mới' });
    await send('patch', '/' + saved.id).send({ note: 'Bổ sung', expectedVersion: 1 }).expect(200);
    await send('post', '/' + saved.id + '/status', LEAD).send({ status: 'approved', expectedVersion: 2 }).expect(200);
    const page = await send('get', '/page?month=2026-12', LEAD).expect(200);
    expect(page.body.data.items[0]).toMatchObject({ ...expected, status: 'approved' });
    await send('patch', '/' + saved.id, LEAD).send({ customerId: '', serviceDate: '', expectedVersion: 3 }).expect(200);
    const after = await send('get', '/page?month=2026-12', LEAD).expect(200);
    expect(after.body.data.items[0].customerId).toBeFalsy();
    expect(after.body.data.items[0].serviceDate).toBeFalsy();
  });

  it('không gắn tờ giả hay tạo phiếu trùng khi làm dịch vụ ngoài', async () => {
    const { send, readDeclarationRows } = fixtures();
    const create = await send('post', '/').send(intent).expect(201);
    expect(create.body.data).toMatchObject({ customerName: customer.name, references: [], serviceDate, quantity: 2 });
    expect(create.body.data.companyName).toBeFalsy();
    await send('post', '/').send(intent).expect(409);
    expect(readDeclarationRows).not.toHaveBeenCalled();
  });

  it('lưu doanh nghiệp được phục vụ riêng với bên thuê, giữ tên lúc lập và giữ điểm', async () => {
    const { send, catalog } = fixtures();
    catalog.push({ ...agency, id: 'agency:11', taxCode: company.taxCode, name: 'Tên trong danh mục đại lý' });
    const payload = { ...intent, customerId: agency.id, beneficiaryTaxCode: company.taxCode, beneficiaryName: 'Tên tự nhập' };
    const saved = (await send('post', '/').send(payload).expect(201)).body.data;
    expect(saved).toMatchObject({ customerName: agency.name, beneficiaryTaxCode: company.taxCode, beneficiaryName: company.name, references: [] });
    await send('post', '/').send(payload).expect(409);
    const other = (await send('post', '/').send({ ...payload, beneficiaryTaxCode: customer.taxCode }).expect(201)).body.data;
    expect(other.totalPoints).toBe(saved.totalPoints);
    catalog[1] = { ...company, name: 'Tên sửa sau khi lập' };
    const edited = (await send('patch', '/' + saved.id).send({ note: 'Bổ sung' }).expect(200)).body.data;
    expect(edited).toMatchObject({ beneficiaryName: company.name, totalPoints: saved.totalPoints });
    const cleared = (await send('patch', '/' + edited.id).send({ beneficiaryTaxCode: '' }).expect(200)).body.data;
    expect(cleared.beneficiaryTaxCode).toBeFalsy();
    expect(cleared.customerId).toBe(agency.id);
  });

  it('không nhận hồ sơ doanh nghiệp không có trong danh mục hoặc không có bên thuê', async () => {
    const { send } = fixtures();
    await send('post', '/').send({ ...intent, beneficiaryTaxCode: '0999000029' }).expect(400);
    await send('post', '/').send({ ...intent, customerId: '', serviceDate: '', beneficiaryTaxCode: company.taxCode }).expect(400);
  });

  it('chọn đúng tổ tại ngày thực hiện khi người làm đổi tổ trong tháng', async () => {
    const roster = structuredClone(ROSTER);
    roster.memberships[0].to = '2026-12-10';
    roster.memberships[1].from = '2026-12-11';
    const { send } = fixtures(roster);
    const created = await send('post', '/').send(intent).expect(201);
    expect(created.body.data.teamName).toBe('Team 2');
    const updated = await send('patch', '/' + created.body.data.id).send({ serviceDate: '2026-12-12' }).expect(200);
    expect(updated.body.data.teamName).toBe('Team 1');
  });

  it('giữ riêng bên thuê khi tờ liên quan thuộc nhiều MST', async () => {
    const { send } = fixtures();
    const created = await send('post', '/').send({ ...intent, references: ['123456789012', '123456789022'] }).expect(201);
    expect(created.body.data).toMatchObject({
      customerName: customer.name, companyName: 'Khách chính / Khách khác', taxCode: '',
    });
  });

  it.each([
    { customerId: 'missing' }, { customerId: unlisted.id }, { customerId: '' }, { serviceDate: '' },
    { serviceDate: '2026-11-30', month: '2026-11' }, { serviceDate: '2026-12-32' },
    { serviceDate: '2026-11-30' }, { serviceDate: '2026-12-16' }, { optionKey: 'teamwork', grade: 2 },
  ])('từ chối trường không hợp lệ %o', async patch => {
    const { send, rows } = fixtures();
    await send('post', '/').send({ ...intent, ...patch }).expect(400);
    expect(rows.size).toBe(0);
  });

  it('xem trước và ghi Excel cùng quy tắc, nhận cả mã số thuế có gạch, không nhập lặp dòng dịch vụ', async () => {
    const { send, rows, readDeclarationRows } = fixtures();
    const first = { row: 2, staff: 'Hà bé', type: 'support_fixed', month: '12/2026', quantity: '2', customerId: '0123456789-001', serviceDate };
    const payload = { rows: [first, { ...first, row: 3, customerId: unlisted.id }, { ...first, row: 4 }] };
    const preview = await send('post', '/import/preview').send(payload).expect(200);
    expect(preview.body.data).toMatchObject({ valid: 1, invalid: 2 });
    expect(rows.size).toBe(0);
    const commit = await send('post', '/import/commit').send(payload).expect(200);
    expect(commit.body.data.created).toBe(1);
    expect([...rows.values()][0]).toMatchObject({ customerName: customer.name, serviceDate });
    const retry = await send('post', '/import/commit').send(payload).expect(200);
    expect(retry.body.data.created).toBe(0);
    expect(readDeclarationRows).not.toHaveBeenCalled();
  });
});

describe('Lưu PostgreSQL', () => {
  it('tải danh mục không đọc bảng tờ khai và chặn trùng MST đồng thời ở cơ sở dữ liệu', async () => {
    const pool = { query: vi.fn().mockResolvedValueOnce({ rows: [customer] }).mockResolvedValueOnce({ rowCount: 0 }) };
    const store = new PostgresKpiAdjustmentsStore(pool);
    expect(await store.readCustomers()).toEqual([customer]);
    expect(pool.query.mock.calls[0][0]).not.toMatch(/\b(?:from|join)\s+declarations\b/i);
    expect(pool.query.mock.calls[0][0]).toContain('mst_commercial_roles');
    expect(await store.insertServiceCustomer(customer.taxCode, customer.name, 'actor')).toBe(false);
    expect(pool.query.mock.calls[1][0]).toContain('ON CONFLICT (tax_code) DO NOTHING');
  });

  it('đọc và cập nhật không mất thông tin khách, lưu ngày theo ngày lịch', async () => {
    const migration = allMigrations.find(m => m.version === 35);
    expect(migration.up).toContain('service_customers');
    expect(migration.up).toContain('service_date DATE');
    const record = { id: 'test', category: 'support_fixed', month: '2026-12', customer_id: customer.id, customer_name: customer.name,
      customer_kind: customer.kind, customer_tax_code: customer.taxCode, service_date: serviceDate,
      beneficiary_tax_code: company.taxCode, beneficiary_name: company.name };
    const pool = { query: vi.fn(async () => ({ rows: [record], rowCount: 1 })) };
    const store = new PostgresKpiAdjustmentsStore(pool);
    const loaded = await store.readAdjustmentById('test');
    expect(loaded).toMatchObject({ customerName: customer.name, serviceDate, beneficiaryTaxCode: company.taxCode, beneficiaryName: company.name });
    await store.updateAdjustment(loaded);
      expect(pool.query.mock.calls.find(([sql]) => sql.startsWith('INSERT INTO kpi_adjustments'))[1].slice(30))
        .toEqual([customer.id, customer.name, customer.taxCode, customer.kind, serviceDate, company.taxCode, company.name]);
    const reader = new PostgresAdjustmentAsyncReader({}, pool);
    expect((await reader.readAdjustmentRows())[0]).toMatchObject({ customerName: customer.name, serviceDate, beneficiaryTaxCode: company.taxCode, beneficiaryName: company.name });
  });

  it('soát trùng phiếu dịch vụ dưới khóa trước khi ghi', async () => {
    const row = { id:'previous', category:'support_fixed', month:'2026-12', status:'pending', customer_id: customer.id,
      service_date: serviceDate, quantity:2, staff_name:'Đặng Thu Hà', note:'Hồ sơ 1' };
    const pool = { query: vi.fn(async sql => ({ rows:sql.includes('month_start=$1::date AND category=$2') ? [row] : [], rowCount:1 })) };
    const store = new PostgresKpiAdjustmentsStore(pool);
    await expect(store.createAdjustment({ id:'new', category:row.category, month:row.month, status:row.status,
      customerId:customer.id, serviceDate, quantity:2, staffName:row.staff_name, references:[], note:row.note }))
      .rejects.toMatchObject({ code:'duplicate_service' });
    const sql = pool.query.mock.calls.map(([stmt])=>stmt);
    expect(sql.some(stmt=>stmt.startsWith('LOCK TABLE kpi_adjustments'))).toBe(true);
    expect(sql.at(-1)).toBe('ROLLBACK');
  });
});
