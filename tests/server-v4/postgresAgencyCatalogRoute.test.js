import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import {
  DEFAULT_ROLE,
  MANAGER_ROLE,
  getPermissionTemplate,
} from '../../packages/domain/src/accountRoles.js';
import { buildV4App } from '../../server-v4/src/index.ts';
import { AgencyCommercialClientsError } from '../../server-v4/src/modules/hq-agencies/agencyCatalogStore.ts';
import { hqAgenciesModule } from '../../server-v4/src/modules/hq-agencies/hq-agencies.module.ts';

const TEST_CSRF_TOKEN = 'test-csrf-token';

describe('server-v4 agency catalog route', () => {
  it('GET /catalog trả item seed từ binding với needsReview và usageCount', async () => {
    const catalogStore = createCatalogStore([catalogItem({ usageCount: 1 })]);
    const app = buildCatalogApp({ catalogStore });

    const response = await request(app).get('/api/v4/hq-agencies/catalog');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      items: [expect.objectContaining({
        label: 'FCL',
        shortName: 'FCL',
        taxCode: '',
        fullName: '',
        needsReview: true,
        usageCount: 1,
      })],
    });
    expect(response.body.data.items[0]).not.toHaveProperty('labelNormalized');
  });

  it('cho guest đọc catalog, chặn write chưa đăng nhập hoặc thiếu quyền, cho manager tạo hợp lệ', async () => {
    const catalogStore = createCatalogStore([]);
    const authStore = createAuthStore();
    const app = buildCatalogApp({ catalogStore, authStore });

    const guestResponse = await request(app).get('/api/v4/hq-agencies/catalog');
    expect(guestResponse.status).toBe(200);

    const unauthenticated = await request(app)
      .post('/api/v4/hq-agencies/catalog')
      .send(validInput());
    expect(unauthenticated.status).toBe(401);
    expect(unauthenticated.body.error).toMatchObject({ code: 'auth_required' });

    const forbidden = await request(app)
      .post('/api/v4/hq-agencies/catalog')
      .set(sessionHeaders('session-staff'))
      .send(validInput());
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error).toMatchObject({ code: 'forbidden' });

    const created = await request(app)
      .post('/api/v4/hq-agencies/catalog')
      .set(sessionHeaders('session-manager'))
      .send(validInput());
    expect(created.status).toBe(201);
    expect(created.body.data.item).toMatchObject({
      taxCode: '0999000021',
      fullName: 'Công ty TNHH ZZ-TEST Một Việt Nam',
      shortName: '',
      label: 'ZZ-TEST Một',
      needsReview: false,
    });
  });

  it('trả đúng lỗi validate MST, fullName và separator trong label', async () => {
    const app = buildCatalogApp({
      catalogStore: createCatalogStore([]),
      authStore: createAuthStore(),
    });

    const invalidTaxCode = await postCatalog(app, { ...validInput(), taxCode: '123' });
    expect(invalidTaxCode.status).toBe(400);
    expect(invalidTaxCode.body.error).toMatchObject({
      code: 'invalid_request',
      message: 'MST đại lý phải có 10 hoặc 13 chữ số.',
    });

    const emptyFullName = await postCatalog(app, { ...validInput(), fullName: ' ' });
    expect(emptyFullName.status).toBe(400);
    expect(emptyFullName.body.error).toMatchObject({
      code: 'invalid_request',
      message: 'Nhập tên đại lý.',
    });

    const separator = await postCatalog(app, { ...validInput(), shortName: 'ZZ-TEST A, B' });
    expect(separator.status).toBe(400);
    expect(separator.body.error).toMatchObject({
      code: 'invalid_request',
      message: 'Tên trên tờ khai không được chứa dấu phẩy, chấm phẩy hoặc gạch đứng.',
    });
  });

  it('trả 409 khi trùng label normalized hoặc trùng MST', async () => {
    const existing = catalogItem({
      id: 'agency-existing',
      taxCode: '0999000021',
      fullName: 'Công ty TNHH ZZ-TEST Gốc',
      shortName: 'ZZ-TEST ORIGINAL',
      label: 'ZZ-TEST ORIGINAL',
      labelNormalized: 'zz-test original',
      needsReview: false,
    });
    const app = buildCatalogApp({
      catalogStore: createCatalogStore([existing]),
      authStore: createAuthStore(),
    });

    const duplicateLabel = await postCatalog(app, {
      taxCode: '0999000022',
      fullName: 'Công ty TNHH ZZ-TEST Khác',
      shortName: ' zz-test original ',
    });
    expect(duplicateLabel.status).toBe(409);
    expect(duplicateLabel.body.error).toMatchObject({
      code: 'hq_agency_duplicate_label',
      message: 'Đã có đại lý dùng tên "zz-test original" trên tờ khai.',
    });

    const duplicateTaxCode = await postCatalog(app, {
      taxCode: '0999 0000 21',
      fullName: 'Công ty TNHH ZZ-TEST Khác',
      shortName: 'ZZ-TEST OTHER',
    });
    expect(duplicateTaxCode.status).toBe(409);
    expect(duplicateTaxCode.body.error).toMatchObject({
      code: 'hq_agency_duplicate_tax_code',
      message: 'MST 0999000021 đã thuộc đại lý ZZ-TEST ORIGINAL.',
    });
  });

  it('khoá đổi label khi đang dùng, giữ label khi shortName không đổi và tính lại label khi chưa gán', async () => {
    const used = catalogItem({
      id: '22222222-2222-4222-8222-222222222222',
      taxCode: '0999000021',
      fullName: 'Công ty TNHH ZZ-TEST Cũ',
      shortName: 'ZZ-TEST OLD',
      label: 'ZZ-TEST OLD',
      labelNormalized: 'zz-test old',
      usageCount: 2,
      needsReview: false,
    });
    const catalogStore = createCatalogStore([used]);
    const app = buildCatalogApp({ catalogStore, authStore: createAuthStore() });

    const locked = await putCatalog(app, '22222222-2222-4222-8222-222222222222', {
      taxCode: '0999000021',
      fullName: 'Công ty TNHH ZZ-TEST Cũ',
      shortName: 'ZZ-TEST NEW',
    });
    expect(locked.status).toBe(409);
    expect(locked.body.error).toMatchObject({
      code: 'hq_agency_label_locked',
      message: 'Đại lý đang gán cho 2 MST nên không đổi được tên trên tờ khai.',
    });

    const unchangedShortName = await putCatalog(app, '22222222-2222-4222-8222-222222222222', {
      taxCode: '0999000021',
      fullName: 'Công ty Cổ phần ZZ-TEST Đổi tên Việt Nam',
      shortName: 'ZZ-TEST OLD',
    });
    expect(unchangedShortName.status).toBe(200);
    expect(unchangedShortName.body.data.item).toMatchObject({
      fullName: 'Công ty Cổ phần ZZ-TEST Đổi tên Việt Nam',
      label: 'ZZ-TEST OLD',
    });

    await catalogStore.updateItem('22222222-2222-4222-8222-222222222222', { ...catalogStore.items.get('22222222-2222-4222-8222-222222222222'), usageCount: 0 }, 'manager');
    const unassigned = await putCatalog(app, '22222222-2222-4222-8222-222222222222', {
      taxCode: '0999000021',
      fullName: 'Công ty TNHH ZZ-TEST FC Logistics Việt Nam',
      shortName: '',
    });
    expect(unassigned.status).toBe(200);
    expect(unassigned.body.data.item.label).toBe('ZZ-TEST FC Logistics');
  });

  it('chặn xoá đại lý đang dùng, trả 404 cho id lạ và xoá được đại lý chưa gán', async () => {
    const catalogStore = createCatalogStore([
      catalogItem({ id: '22222222-2222-4222-8222-222222222222', usageCount: 2, needsReview: false, taxCode: '0999000021', fullName: 'Công ty TNHH ZZ-TEST' }),
      catalogItem({ id: '33333333-3333-4333-8333-333333333333', label: 'ZZ-TEST FREE', shortName: 'ZZ-TEST FREE', labelNormalized: 'zz-test free', needsReview: false, taxCode: '0999000022', fullName: 'Công ty TNHH ZZ-TEST Free' }),
    ]);
    const app = buildCatalogApp({ catalogStore, authStore: createAuthStore() });

    const inUse = await deleteCatalog(app, '22222222-2222-4222-8222-222222222222');
    expect(inUse.status).toBe(409);
    expect(inUse.body.error).toMatchObject({
      code: 'hq_agency_in_use',
      message: 'Đại lý đang gán cho 2 MST. Gỡ đại lý khỏi các MST đó rồi mới xóa được.',
      details: { usageCount: 2 },
    });

    expect((await putCatalog(app, 'missing', validInput())).status).toBe(404);
    expect((await deleteCatalog(app, 'missing')).status).toBe(404);

    const deleted = await deleteCatalog(app, '33333333-3333-4333-8333-333333333333');
    expect(deleted.status).toBe(200);
    expect(deleted.body.data).toEqual({ ok: true });
    expect(catalogStore.items.has('33333333-3333-4333-8333-333333333333')).toBe(false);
  });

  it('id không phải UUID trả 404 mà không truy vấn store', async () => {
    const catalogStore = createCatalogStore([]);
    const app = buildCatalogApp({ catalogStore, authStore: createAuthStore() });

    expect((await putCatalog(app, 'abc', validInput())).status).toBe(404);
    expect((await deleteCatalog(app, 'abc')).status).toBe(404);
    expect(catalogStore.getItemById).not.toHaveBeenCalled();
    expect(catalogStore.updateItem).not.toHaveBeenCalled();
    expect(catalogStore.deleteItem).not.toHaveBeenCalled();
  });

  it('khi đại lý bị gán giữa kiểm tra và xoá, trả 409 với usageCount mới', async () => {
    const item = catalogItem({ id: '11111111-1111-4111-8111-111111111111', usageCount: 0 });
    const usedItem = { ...item, usageCount: 1 };
    const catalogStore = {
      listItems: vi.fn(async () => [item]),
      getItemById: vi.fn()
        .mockResolvedValueOnce(item)
        .mockResolvedValueOnce(usedItem),
      createItem: vi.fn(),
      updateItem: vi.fn(),
      deleteItem: vi.fn(async () => false),
      findByNormalizedLabels: vi.fn(async () => []),
    };
    const app = buildCatalogApp({ catalogStore, authStore: createAuthStore() });

    const response = await deleteCatalog(app, item.id);

    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({
      code: 'hq_agency_in_use',
      message: 'Đại lý đang gán cho 1 MST. Gỡ đại lý khỏi các MST đó rồi mới xóa được.',
      details: { usageCount: 1 },
    });
    expect(catalogStore.getItemById).toHaveBeenCalledTimes(2);
  });

  it('trả 409 và chỉ ra khách cần sửa trước khi đổi MST hoặc xóa đại lý', async () => {
    const id = '22222222-2222-4222-8222-222222222222';
    const item = catalogItem({ id, taxCode: '0999000021', usageCount: 0 });
    const clients = [{ taxCode: '0999000030', name: 'Khách thử', effectiveFrom: '2027-01-02' }];
    const conflict = new AgencyCommercialClientsError(item.taxCode, clients);
    const catalogStore = {
      ...createCatalogStore([item]),
      updateItem: vi.fn().mockRejectedValue(conflict),
      deleteItem: vi.fn().mockRejectedValue(conflict),
    };
    const app = buildCatalogApp({ catalogStore, authStore: createAuthStore() });
    const edited = await putCatalog(app, id, { ...validInput(), taxCode: '0999000022' });
    const deleted = await deleteCatalog(app, id);
    for (const response of [edited, deleted]) {
      expect(response.status).toBe(409);
      expect(response.body.error).toMatchObject({
        code: 'hq_agency_commercial_clients',
        message: expect.stringContaining('Khách thử (0999000030)'),
        details: { agencyTaxCode: item.taxCode, clients },
      });
    }
  });

  it('SQLite mode trả 501 not_supported cho cả bốn route catalog', async () => {
    const app = buildV4App({
      modules: [hqAgenciesModule],
      persistence: {
        mode: 'sqlite-dual-write',
        sourceKind: 'dual-write',
        hqAgenciesReader: { readBindings: async () => [], readHistoryEntries: async () => [] },
        hqAgenciesStore: { upsertBinding: async (binding) => binding, mergeBinding: async (binding) => binding, deleteBinding: async () => {} },
        authStore: createAuthStore(),
        dispose: async () => {},
      },
    });

    const expected = {
      code: 'not_supported',
      message: 'Danh mục đại lý chỉ dùng được khi máy chủ chạy PostgreSQL.',
    };
    const responses = [
      await request(app).get('/api/v4/hq-agencies/catalog'),
      await postCatalog(app, validInput()),
      await putCatalog(app, 'agency-1', validInput()),
      await deleteCatalog(app, 'agency-1'),
    ];
    for (const response of responses) {
      expect(response.status).toBe(501);
      expect(response.body.error).toMatchObject(expected);
    }
  });

  it('validate binding theo catalog, lưu spelling catalog, không ghi một phần khi có tên lạ và cho phép danh sách rỗng', async () => {
    const runtime = createHqRuntimeStub();
    const catalogStore = createCatalogStore([
      catalogItem(),
      catalogItem({
        id: 'agency-gb',
        shortName: 'G&B',
        label: 'G&B',
        labelNormalized: 'g&b',
      }),
      catalogItem({
        id: 'agency-canonical',
        taxCode: '0999000021',
        fullName: 'Công ty TNHH ZZ-TEST Catalog',
        shortName: 'ZZ-TEST Canonical',
        label: 'ZZ-TEST Canonical',
        labelNormalized: 'zz-test canonical',
        needsReview: false,
      }),
    ]);
    const app = buildCatalogApp({
      catalogStore,
      authStore: createAuthStore(),
      hqReader: runtime.reader,
      hqStore: runtime.store,
    });

    const created = await request(app)
      .post('/api/v4/hq-agencies')
      .set(sessionHeaders('session-manager'))
      .send({ mst: '0999000022', company: 'Công ty khách ZZ-TEST', agents: [' zz-test canonical '] });
    expect(created.status).toBe(201);
    expect(created.body.data.binding.agents).toEqual(['ZZ-TEST Canonical']);
    expect(runtime.store.upsertBinding).toHaveBeenCalledTimes(1);

    const unknown = await request(app)
      .post('/api/v4/hq-agencies')
      .set(sessionHeaders('session-manager'))
      .send({ mst: '0999000023', company: 'Công ty khách ZZ-TEST', agents: ['ZZ-TEST Unknown'] });
    expect(unknown.status).toBe(409);
    expect(unknown.body.error).toMatchObject({
      code: 'hq_agency_unknown',
      message: 'Đại lý "ZZ-TEST Unknown" chưa có trong danh mục Đại lý HQ.',
      details: { unknown: ['ZZ-TEST Unknown'] },
    });
    expect(runtime.store.upsertBinding).toHaveBeenCalledTimes(1);
    expect(runtime.bindings.has('0999000023')).toBe(false);

    const duplicated = await request(app)
      .post('/api/v4/hq-agencies')
      .set(sessionHeaders('session-manager'))
      .send({ mst: '0999000024', company: 'Công ty khách ZZ-TEST', agents: ['fcl', 'FCL', 'G&B'] });
    expect(duplicated.status).toBe(201);
    expect(duplicated.body.data.binding.agents).toEqual(['FCL', 'G&B']);
    expect(runtime.bindings.get('0999000024').agents).toEqual(['FCL', 'G&B']);

    const cleared = await request(app)
      .post('/api/v4/hq-agencies')
      .set(sessionHeaders('session-manager'))
      .send({ mst: '0999000022', company: 'Công ty khách ZZ-TEST', agents: [] });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.binding.agents).toEqual([]);
  });
});

function validInput() {
  return {
    taxCode: '0999000021',
    fullName: 'Công ty TNHH ZZ-TEST Một Việt Nam',
    shortName: '',
  };
}

function postCatalog(app, body) {
  return request(app)
    .post('/api/v4/hq-agencies/catalog')
    .set(sessionHeaders('session-manager'))
    .send(body);
}

function putCatalog(app, id, body) {
  return request(app)
    .put(`/api/v4/hq-agencies/catalog/${id}`)
    .set(sessionHeaders('session-manager'))
    .send(body);
}

function deleteCatalog(app, id) {
  return request(app)
    .delete(`/api/v4/hq-agencies/catalog/${id}`)
    .set(sessionHeaders('session-manager'));
}

function catalogItem(overrides = {}) {
  return {
    id: 'agency-1',
    taxCode: '',
    fullName: '',
    shortName: 'FCL',
    label: 'FCL',
    labelNormalized: 'fcl',
    usageCount: 0,
    needsReview: true,
    updatedAt: '2026-11-30T00:00:00.000Z',
    ...overrides,
  };
}

function createCatalogStore(initialItems = []) {
  const items = new Map(initialItems.map((item) => [item.id, { ...item }]));
  return {
    items,
    listItems: vi.fn(async () => Array.from(items.values()).map((item) => ({ ...item }))),
    getItemById: vi.fn(async (id) => (items.has(id) ? { ...items.get(id) } : null)),
    createItem: vi.fn(async (values) => {
      const item = catalogItem({
        ...values,
        id: `agency-${items.size + 1}`,
        usageCount: 0,
        needsReview: !values.taxCode || !values.fullName,
      });
      items.set(item.id, item);
      return { ...item };
    }),
    updateItem: vi.fn(async (id, values) => {
      const current = items.get(id);
      if (!current) return null;
      const next = { ...current, ...values, needsReview: !values.taxCode || !values.fullName };
      items.set(id, next);
      return { ...next };
    }),
    deleteItem: vi.fn(async (id) => items.delete(id)),
    findByNormalizedLabels: vi.fn(async (labels) => Array.from(items.values())
      .filter((item) => labels.includes(item.labelNormalized))
      .map((item) => ({ id: item.id, label: item.label, labelNormalized: item.labelNormalized }))),
  };
}

function createHqRuntimeStub() {
  const bindings = new Map();
  return {
    bindings,
    reader: {
      readBindings: vi.fn(async () => Array.from(bindings.values()).map((entry) => clone(entry))),
      readHistoryEntries: vi.fn(async () => []),
    },
    store: {
      mergeBinding: vi.fn(async (binding) => {
        bindings.set(binding.mst, clone(binding));
        return clone(binding);
      }),
      upsertBinding: vi.fn(async (binding) => {
        bindings.set(binding.mst, clone(binding));
        return clone(binding);
      }),
      deleteBinding: vi.fn(async (mst) => {
        bindings.delete(mst);
      }),
    },
  };
}

function buildCatalogApp({ catalogStore, authStore, hqReader, hqStore } = {}) {
  return buildV4App({
    modules: [hqAgenciesModule],
    persistence: {
      mode: 'postgres',
      sourceKind: 'relational-store',
      hqAgenciesReader: hqReader ?? { readBindings: async () => [], readHistoryEntries: async () => [] },
      hqAgenciesStore: hqStore ?? { upsertBinding: async (binding) => binding, mergeBinding: async (binding) => binding, deleteBinding: async () => {} },
      agencyCatalogStore: catalogStore,
      authStore,
      dispose: async () => {},
    },
  });
}

function sessionHeaders(sessionToken) {
  return {
    Cookie: `kpi_session=${sessionToken}; kpi_csrf=${TEST_CSRF_TOKEN}`,
    'X-CSRF-Token': TEST_CSRF_TOKEN,
  };
}

function createAuthStore() {
  const accounts = [
    createAccount({ username: 'manager', role: MANAGER_ROLE, name: 'Manager User' }),
    createAccount({ username: 'staff', role: DEFAULT_ROLE, name: 'Staff User' }),
  ];
  const sessions = new Map(['manager', 'staff'].map((username) => [`session-${username}`, {
    token: `session-${username}`,
    username,
    createdAt: Date.now(),
    expiresAt: Date.now() + 60_000,
  }]));
  return {
    async listAccounts() { return clone(accounts); },
    async saveAccounts() {},
    async readSession(token) { return clone(sessions.get(token) ?? null); },
    async createSession() { throw new Error('unused'); },
    async deleteSession() {},
    async deleteSessionsForUser() {},
  };
}

function createAccount({ username, role, name }) {
  return {
    username,
    passwordHash: 'unused-for-route-tests',
    role,
    name,
    permissions: getPermissionTemplate(role),
    memberId: null,
    memberName: null,
    teamId: null,
    teamName: null,
    updatedAt: '2026-03-14T00:00:00.000Z',
  };
}

function clone(value) {
  return value === null || value === undefined ? null : JSON.parse(JSON.stringify(value));
}

describe('server-v4 agency overview + bổ sung nhanh (spec agency-machine-triage L1, L4)', () => {
  it('GET /catalog/overview: khách đọc được, gộp danh mục và tên đang gán, có ngày hôm nay', async () => {
    const catalogStore = createCatalogStore([catalogItem({ usageCount: 1 })]);
    catalogStore.readOverviewFacts = vi.fn(async () => ({
      bindings: [{ taxCode: '0100000001', company: 'Công ty A', agents: ['FCL', 'KORNET'] }],
      staff: [{ taxCode: '0100000001', personImport: 'Nguyễn Văn Học', personExport: '', company: '' }],
      stats: [{ taxCode: '0100000001', company: 'CÔNG TY A', m0: 3, m1: 1, d90: 9, lastDate: '2026-12-18', lastAgencyText: 'FCL' }],
      machines: [],
    }));
    const app = buildCatalogApp({ catalogStore });

    const response = await request(app).get('/api/v4/hq-agencies/catalog/overview');

    expect(response.status).toBe(200);
    expect(catalogStore.readOverviewFacts).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/));
    expect(response.body.data.agencies.map((a) => [a.label, a.inCatalog, a.companies.length])).toEqual([['FCL', true, 1], ['KORNET', false, 1]]);
    expect(response.body.data.agencies[0].companies[0]).toMatchObject({ mst: '0100000001', personImport: 'Nguyễn Văn Học', d90: 9, otherAgencies: ['KORNET'] });
    expect(response.body.data.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('GET /catalog/overview: kho không hỗ trợ (SQLite) trả 501', async () => {
    const app = buildCatalogApp({ catalogStore: createCatalogStore([]) });
    const response = await request(app).get('/api/v4/hq-agencies/catalog/overview');
    expect(response.status).toBe(501);
  });

  it('POST /catalog/seed-in-use: cần quyền; không gửi tên = mọi tên đang gán; gửi tên thì kiểm tên hợp lệ', async () => {
    const catalogStore = createCatalogStore([]);
    catalogStore.seedLabels = vi.fn(async (labels) => (labels ? labels.length : 31));
    const app = buildCatalogApp({ catalogStore, authStore: createAuthStore() });

    const guest = await request(app).post('/api/v4/hq-agencies/catalog/seed-in-use').send({});
    expect(guest.status).toBe(401);
    const staff = await request(app).post('/api/v4/hq-agencies/catalog/seed-in-use').set(sessionHeaders('session-staff')).send({});
    expect(staff.status).toBe(403);

    const all = await request(app).post('/api/v4/hq-agencies/catalog/seed-in-use').set(sessionHeaders('session-manager')).send({});
    expect(all.status).toBe(200);
    expect(all.body.data).toEqual({ added: 31 });
    expect(catalogStore.seedLabels).toHaveBeenLastCalledWith(null, 'manager');

    const some = await request(app).post('/api/v4/hq-agencies/catalog/seed-in-use').set(sessionHeaders('session-manager')).send({ labels: [' FEG ', 'TCLine'] });
    expect(some.body.data).toEqual({ added: 2 });
    expect(catalogStore.seedLabels).toHaveBeenLastCalledWith(['FEG', 'TCLine'], 'manager');

    const bad = await request(app).post('/api/v4/hq-agencies/catalog/seed-in-use').set(sessionHeaders('session-manager')).send({ labels: ['HANSOL, IUM'] });
    expect(bad.status).toBe(400);
  });
});
