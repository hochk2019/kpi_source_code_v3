import { afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

import { ADMIN_ROLE, DEFAULT_ROLE, MANAGER_ROLE, getPermissionTemplate } from '../../packages/domain/src/accountRoles.js';
import { ecusOperatorsModule } from '../../server-v4/src/modules/ecus-operators/ecus-operators.module.ts';
import { buildEcusOperatorsRouter } from '../../server-v4/src/modules/ecus-operators/ecusOperatorsRoutes.ts';
import { PUBLIC_VIEWER_ENV } from '../../server-v4/src/modules/auth/publicViewer.ts';

const NOW = new Date('2026-12-07T10:00:00+07:00');

function account(username, role, permissionOverrides) {
  return {
    username,
    passwordHash: 'unused',
    role,
    name: username,
    permissions: permissionOverrides ? { ...getPermissionTemplate(role), ...permissionOverrides } : getPermissionTemplate(role),
    memberId: null,
    memberName: null,
    teamId: null,
    teamName: null,
    updatedAt: '2026-03-14T00:00:00.000Z',
  };
}

function createAuthStore() {
  const accounts = [account('manager', MANAGER_ROLE), account('staff', DEFAULT_ROLE), account('admin', ADMIN_ROLE), account('overrider', MANAGER_ROLE, { dataOverride: true })];
  return {
    listAccounts: async () => JSON.parse(JSON.stringify(accounts)),
    saveAccounts: async () => {},
    readSession: async (token) =>
      token?.startsWith('session-') ? { token, username: token.slice(8), createdAt: Date.now(), expiresAt: Date.now() + 60_000 } : null,
    createSession: async () => null,
    deleteSession: async () => {},
    deleteSessionsForUser: async () => {},
  };
}

const ROSTER = {
  version: 1,
  teams: [
    {
      id: 't1',
      name: 'Tổ 1',
      members: [
        { id: 'm1', name: 'Nguyễn Văn Học' },
        { id: 'm2', name: 'Đặng Thu Hà', aliases: ['Hà bé'] },
        { id: 'm3', name: 'Lê Thị Thanh' },
      ],
    },
  ],
};

function createStore({
  machines = [],
  owners = [],
  stats = [],
  replaceError = null,
  settleCandidates = [],
  splitCandidates = [],
  modes = [],
  byStaff = [],
} = {}) {
  const state = { machines: structuredClone(machines), owners: structuredClone(owners) };
  let nextId = 100;
  return {
    state,
    upsertFacts: vi.fn(async (rows) => rows.length),
    ensureMachines: vi.fn(async () => []),
    readMachines: vi.fn(async () => structuredClone(state)),
    readMachineStats: vi.fn(async () => structuredClone(stats)),
    replaceMachine: vi.fn(async (input) => {
      if (replaceError) {
        throw replaceError;
      }
      state.machines = state.machines.filter((m) => m.pcName !== input.pcName);
      state.machines.push({ pcName: input.pcName, kind: input.kind, note: input.note });
      state.owners = state.owners.filter((o) => o.pcName !== input.pcName);
      for (const owner of input.owners) {
        state.owners.push({ id: String((nextId += 1)), pcName: input.pcName, ...owner });
      }
    }),
    markExternal: vi.fn(async (pcNames) => {
      for (const pc of pcNames) {
        state.machines = state.machines.filter((m) => m.pcName !== pc);
        state.machines.push({ pcName: pc, kind: 'external', note: '' });
      }
      state.owners = state.owners.filter((o) => !pcNames.includes(o.pcName));
      return pcNames.length;
    }),
    readMstSummary: vi.fn(async () => ({ total: 15, byMachine: [{ pc: 'MRHOC', declarations: 12 }, { pc: 'NEWPC', declarations: 1 }] })),
    readSettleCandidates: vi.fn(async () => structuredClone(settleCandidates)),
    applySettlement: vi.fn(async ({ changes }) => changes.length),
    readSplitCandidates: vi.fn(async () => structuredClone(splitCandidates)),
    readMstModes: vi.fn(async () => [...modes]),
    putMstMode: vi.fn(async () => {}),
    deleteMstMode: vi.fn(async () => {}),
    readMstByStaff: vi.fn(async () => structuredClone(byStaff)),
  };
}

function createApp({ store = createStore(), runner = { fetchOperators: vi.fn(async () => []) }, withStore = true } = {}) {
  const app = express();
  app.use(express.json());
  app.use(
    '/api/v4/ecus-operators',
    buildEcusOperatorsRouter(ecusOperatorsModule, {
      ...(withStore ? { store } : {}),
      runner,
      authStore: createAuthStore(),
      teamsReader: { readTeamRoster: async () => structuredClone(ROSTER) },
      now: () => NOW,
    }),
  );
  return { app, store, runner };
}

const BASE = '/api/v4/ecus-operators';
const as = (user) => ({ Cookie: `kpi_session=session-${user}` });

afterEach(() => {
  delete process.env[PUBLIC_VIEWER_ENV];
});

describe('GET /machines (design 5.3)', () => {
  it('khach chi-xem: 200, du lieu chi doc', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const { app } = createApp({ store: createStore({ machines: [{ pcName: 'PG3-PC', kind: 'external', note: '' }] }) });
    const res = await request(app).get(`${BASE}/machines`);
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.machines).toHaveLength(1);
  });

  it('chua dang nhap, khong bat che do khach: 401', async () => {
    const { app } = createApp();
    const res = await request(app).get(`${BASE}/machines`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('auth_required');
  });

  it('may cho quy doi MRHOC, Tổ đội co mot "Nguyễn Văn Học": goi y staff', async () => {
    const { app, store } = createApp({ store: createStore({ machines: [{ pcName: 'MRHOC', kind: 'pending', note: '' }] }) });
    const res = await request(app).get(`${BASE}/machines`).set(as('staff'));
    expect(res.status).toBe(200);
    expect(res.body.machines[0].suggestion).toEqual({ kind: 'staff', staffName: 'Nguyễn Văn Học' });
    expect(store.readMachineStats).toHaveBeenCalledWith('2026-09-08');
  });

  it('may cho quy doi HABE, "Đặng Thu Hà" co ten goi khac "Hà bé": goi y "Đặng Thu Hà" (T17)', async () => {
    const { app } = createApp({ store: createStore({ machines: [{ pcName: 'HABE', kind: 'pending', note: '' }] }) });
    const res = await request(app).get(`${BASE}/machines`).set(as('staff'));
    expect(res.body.machines[0].suggestion).toEqual({ kind: 'staff', staffName: 'Đặng Thu Hà' });
  });

  it('may cho quy doi chi XML va 1 MST, khong trung ten: goi y external', async () => {
    const { app } = createApp({
      store: createStore({
        machines: [{ pcName: 'ZQ7-KHACH', kind: 'pending', note: '' }],
        stats: [{ pc: 'ZQ7-KHACH', declarations: 4, lastTransmitAt: '2026-11-27 09:00:00', xmlOnly: true, distinctTaxCodes: 1 }],
      }),
    });
    const res = await request(app).get(`${BASE}/machines`).set(as('staff'));
    expect(res.body.machines[0]).toMatchObject({
      pcName: 'ZQ7-KHACH',
      declarations90: 4,
      lastTransmitAt: '2026-11-27 09:00:00',
      suggestion: { kind: 'external', staffName: '' },
    });
  });

  it('may da quy doi: khong goi y; currentOwner theo hom nay', async () => {
    const { app } = createApp({
      store: createStore({
        machines: [{ pcName: 'MRHOC', kind: 'staff', note: '' }],
        owners: [
          { id: '1', pcName: 'MRHOC', staffName: 'Lê Thị Thanh', effectiveFrom: '', effectiveTo: '2026-11-30' },
          { id: '2', pcName: 'MRHOC', staffName: 'Nguyễn Văn Học', effectiveFrom: '2026-12-01', effectiveTo: '' },
        ],
      }),
    });
    const res = await request(app).get(`${BASE}/machines`).set(as('staff'));
    expect(res.body.machines[0].suggestion).toEqual({ kind: '', staffName: '' });
    expect(res.body.machines[0].currentOwner).toBe('Nguyễn Văn Học');
    expect(res.body.machines[0].owners).toHaveLength(2);
  });
});

describe('PUT /machines/:pcName', () => {
  it('kind shared kem owners: 200, owners bi bo', async () => {
    const { app, store } = createApp();
    const res = await request(app)
      .put(`${BASE}/machines/MRONE`)
      .set(as('manager'))
      .send({ kind: 'shared', owners: [{ staffName: 'Nguyễn Văn Học', effectiveFrom: '', effectiveTo: '' }] });
    expect(res.status).toBe(200);
    expect(store.replaceMachine).toHaveBeenCalledWith(expect.objectContaining({ pcName: 'MRONE', kind: 'shared', owners: [], actor: 'manager' }));
    expect(res.body.machine).toMatchObject({ pcName: 'MRONE', kind: 'shared', owners: [] });
  });

  it('khong co quyen Gán MST: 403', async () => {
    const { app, store } = createApp();
    const res = await request(app).put(`${BASE}/machines/MRONE`).set(as('staff')).send({ kind: 'shared' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('forbidden');
    expect(store.replaceMachine).not.toHaveBeenCalled();
  });

  it('chua dang nhap: 401', async () => {
    const { app } = createApp();
    const res = await request(app).put(`${BASE}/machines/MRONE`).send({ kind: 'shared' });
    expect(res.status).toBe(401);
  });

  it('nguoi phu trach trung ngay: 409 machine_owner_overlap, cau neu may va hai khoang dd/mm/yyyy', async () => {
    const { app, store } = createApp();
    const res = await request(app)
      .put(`${BASE}/machines/MRHOC`)
      .set(as('manager'))
      .send({
        kind: 'staff',
        owners: [
          { staffName: 'Nguyễn Văn Học', effectiveFrom: '2026-01-01', effectiveTo: '2026-06-30' },
          { staffName: 'Lê Thị Thanh', effectiveFrom: '2026-06-01', effectiveTo: '' },
        ],
      });
    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({
      code: 'machine_owner_overlap',
      message: 'Máy MRHOC có hai người phụ trách trùng ngày: 01/01/2026–30/06/2026 và 01/06/2026–….',
    });
    expect(store.replaceMachine).not.toHaveBeenCalled();
  });

  it('store tu choi voi code 23P01: 409 machine_owner_overlap', async () => {
    const error = Object.assign(new Error('machine_owner_overlap MRHOC'), { code: '23P01' });
    const { app } = createApp({ store: createStore({ replaceError: error }) });
    const res = await request(app)
      .put(`${BASE}/machines/MRHOC`)
      .set(as('manager'))
      .send({ kind: 'staff', owners: [{ staffName: 'Nguyễn Văn Học', effectiveFrom: '', effectiveTo: '' }] });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('machine_owner_overlap');
  });

  it('ten khong co trong Tổ đội: 400 unknown_staff', async () => {
    const { app } = createApp();
    const res = await request(app)
      .put(`${BASE}/machines/MRX`)
      .set(as('manager'))
      .send({ kind: 'staff', owners: [{ staffName: 'Người Lạ', effectiveFrom: '', effectiveTo: '' }] });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('unknown_staff');
  });
});

describe('POST /machines/mark-external', () => {
  it('2 may: ca hai thanh external, nguoi phu trach bi bo', async () => {
    const { app, store } = createApp({
      store: createStore({
        machines: [
          { pcName: 'PG3-PC', kind: 'pending', note: '' },
          { pcName: 'MRHOC', kind: 'staff', note: '' },
        ],
        owners: [{ id: '1', pcName: 'MRHOC', staffName: 'Nguyễn Văn Học', effectiveFrom: '', effectiveTo: '' }],
      }),
    });
    const res = await request(app).post(`${BASE}/machines/mark-external`).set(as('manager')).send({ pcNames: ['pg3-pc', 'MRHOC'] });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, updated: 2 });
    expect(store.markExternal).toHaveBeenCalledWith(['PG3-PC', 'MRHOC'], 'manager');
    expect(store.state.machines.every((m) => m.kind === 'external')).toBe(true);
    expect(store.state.owners).toEqual([]);
  });

  it('hon 500 may: 400', async () => {
    const { app } = createApp();
    const pcNames = Array.from({ length: 501 }, (_, i) => `PC${i}`);
    const res = await request(app).post(`${BASE}/machines/mark-external`).set(as('manager')).send({ pcNames });
    expect(res.status).toBe(400);
  });

  it('khong co quyen: 403', async () => {
    const { app } = createApp();
    const res = await request(app).post(`${BASE}/machines/mark-external`).set(as('staff')).send({ pcNames: ['PG3-PC'] });
    expect(res.status).toBe(403);
  });
});

describe('GET /mst-summary', () => {
  it('90 ngay: total, byMachine kem nguoi phu trach hien tai', async () => {
    const { app, store } = createApp({
      store: createStore({
        machines: [{ pcName: 'MRHOC', kind: 'staff', note: '' }],
        owners: [{ id: '1', pcName: 'MRHOC', staffName: 'Nguyễn Văn Học', effectiveFrom: '', effectiveTo: '' }],
      }),
    });
    const res = await request(app).get(`${BASE}/mst-summary`).query({ mst: '2300861878' }).set(as('staff'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      ok: true,
      since: '2026-09-08',
      total: 15,
      byMachine: [
        { pc: 'MRHOC', staffName: 'Nguyễn Văn Học', declarations: 12 },
        { pc: 'NEWPC', staffName: '', declarations: 1 },
      ],
      mode: 'assignee',
      byStaff: [],
      suggestSplit: { suggest: false, people: [] },
    });
    expect(store.readMstSummary).toHaveBeenCalledWith('2300861878', '2026-09-08');
  });

  it('thieu mst: 400', async () => {
    const { app } = createApp();
    const res = await request(app).get(`${BASE}/mst-summary`).set(as('staff'));
    expect(res.status).toBe(400);
  });
});

describe('POST /refetch', () => {
  it('8 ngay: 400, khong goi ECUS', async () => {
    const { app, runner } = createApp();
    const res = await request(app).post(`${BASE}/refetch`).set(as('admin')).send({ from: '2026-12-01', to: '2026-12-08' });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Khoảng ngày lấy thông tin máy tối đa 7 ngày.');
    expect(runner.fetchOperators).not.toHaveBeenCalled();
  });

  it('7 ngay, runner tra 1 dong: 200 voi operators', async () => {
    const runner = {
      fetchOperators: vi.fn(async () => [{ so_tk: '10881952746', official_pc: 'mrhoc', official_at: '2026-12-02 09:00:00', is_import_xml: 0 }]),
    };
    const { app, store } = createApp({ runner });
    const res = await request(app).post(`${BASE}/refetch`).set(as('admin')).send({ from: '2026-12-01', to: '2026-12-07' });
    expect(res.status).toBe(200);
    expect(res.body.operators).toEqual({ fetched: 1, stored: 1, machinesAdded: 0, failed: '' });
    expect(runner.fetchOperators).toHaveBeenCalledTimes(1);
    expect(store.ensureMachines).toHaveBeenCalledWith(['MRHOC'], 'admin', expect.any(String));
  });

  it('runner nem loi: 502 ecus_unavailable', async () => {
    const runner = { fetchOperators: vi.fn(async () => { throw new Error('timeout'); }) };
    const { app } = createApp({ runner });
    const res = await request(app).post(`${BASE}/refetch`).set(as('admin')).send({ from: '2026-12-01', to: '2026-12-02' });
    expect(res.status).toBe(502);
    expect(res.body.error).toEqual({
      code: 'ecus_unavailable',
      message: 'Không đọc được ECUS: timeout. Kiểm tra kết nối ở Tờ khai › Cài đặt › ECUS.',
    });
  });

  it('P6: refetch với dataOverride (không accountManage) được phép', async () => {
    const { app } = createApp();
    const res = await request(app).post(`${BASE}/refetch`).set(as('overrider')).send({ from: '2026-12-01', to: '2026-12-02' });
    expect(res.status).toBe(200);
  });

  it('quan ly khong co accountManage: 403', async () => {
    const { app } = createApp();
    const res = await request(app).post(`${BASE}/refetch`).set(as('manager')).send({ from: '2026-12-01', to: '2026-12-02' });
    expect(res.status).toBe(403);
  });
});

describe('che do SQLite (khong co pool)', () => {
  it.each([
    ['get', '/machines'],
    ['put', '/machines/MRHOC'],
    ['post', '/machines/mark-external'],
    ['get', '/mst-summary?mst=1'],
    ['post', '/refetch'],
  ])('%s %s: 501 not_supported', async (method, path) => {
    const { app } = createApp({ withStore: false });
    const res = await request(app)[method](`${BASE}${path}`).set(as('admin')).send({});
    expect(res.status).toBe(501);
    expect(res.body.error.code).toBe('not_supported');
  });
});

// ---------------------------------------------------------------------------------------------
// C2: POST /settle/preview, POST /settle (design 5.3)

const MISMATCH_FACTS = {
  isImportXml: false,
  officialPc: 'MRHOC',
  officialAt: '2026-12-01 17:13:12',
  officialLocal: true,
  provisionalPc: '',
  provisionalAt: '',
  draftPc: '',
  draftFields: 0,
  draftLastAt: '',
};

function settleStore(extra = []) {
  return createStore({
    machines: [{ pcName: 'MRHOC', kind: 'staff', note: '' }],
    owners: [{ id: '1', pcName: 'MRHOC', staffName: 'Nguyễn Văn Học', effectiveFrom: '', effectiveTo: '' }],
    settleCandidates: [
      {
        id: 'd1',
        key: '10887527550_HCM',
        taxCode: '0999000031',
        declaredAt: '2026-12-01',
        staff: 'Lê Thị Thanh',
        team: 'Tổ 1',
        reviewed: false,
        facts: MISMATCH_FACTS,
        decision: null,
      },
      {
        id: 'd2',
        key: '10887527551_HCM',
        taxCode: '0999000031',
        declaredAt: '2026-12-01',
        staff: 'Lê Thị Thanh',
        team: 'Tổ 1',
        reviewed: true,
        facts: MISMATCH_FACTS,
        decision: null,
      },
      ...extra,
    ],
  });
}

describe('POST /settle/preview va /settle (C2)', () => {
  const KEYS = ['10887527550_HCM', '10887527551_HCM'];

  it('preview actual: so to se doi, bo qua da ra soat, mau co nguoi va to moi', async () => {
    const { app, store } = createApp({ store: settleStore() });
    const res = await request(app).post(`${BASE}/settle/preview`).set(as('manager')).send({ keys: KEYS, choice: 'actual' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, willChange: 1, skippedReviewed: 1, skippedNotMismatch: 0, skippedNotSettled: 0 });
    expect(res.body.sample[0]).toMatchObject({ key: '10887527550_HCM', afterStaff: 'Nguyễn Văn Học', afterTeam: 'Tổ 1' });
    expect(store.readSettleCandidates).toHaveBeenCalledWith(KEYS);
    expect(store.applySettlement).not.toHaveBeenCalled();
  });

  it('settle voi expectedWillChange khac ke hoach: 409 preview_stale, khong ghi gi', async () => {
    const { app, store } = createApp({ store: settleStore() });
    const res = await request(app).post(`${BASE}/settle`).set(as('manager')).send({ keys: KEYS, choice: 'actual', expectedWillChange: 2 });
    expect(res.status).toBe(409);
    expect(res.body.error).toEqual({ code: 'preview_stale', message: 'Dữ liệu đã thay đổi kể từ lúc xem trước. Hãy xem trước lại.' });
    expect(store.applySettlement).not.toHaveBeenCalled();
  });

  it('settle actual khop so xem truoc: 200 changed, ghi bang applySettlement', async () => {
    const { app, store } = createApp({ store: settleStore() });
    const res = await request(app).post(`${BASE}/settle`).set(as('manager')).send({ keys: KEYS, choice: 'actual', expectedWillChange: 1 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, changed: 1 });
    const { changes, actor } = store.applySettlement.mock.calls[0][0];
    expect(actor).toBe('manager');
    expect(changes).toEqual([
      expect.objectContaining({ id: 'd1', decision: 'actual', writeStaff: true, beforeStaff: 'Lê Thị Thanh', afterStaff: 'Nguyễn Văn Học' }),
    ]);
  });

  it('settle clear tren to da chot actual: tra lai staff_before, xoa quyet dinh', async () => {
    const decided = {
      id: 'd3',
      key: '10887527552_HCM',
      taxCode: '0999000031',
      declaredAt: '2026-12-01',
      staff: 'Nguyễn Văn Học',
      team: 'Tổ 2',
      reviewed: false,
      facts: MISMATCH_FACTS,
      decision: { decision: 'actual', staffBefore: 'Lê Thị Thanh', teamBefore: 'Tổ 1', staffAfter: 'Nguyễn Văn Học', teamAfter: 'Tổ 2' },
    };
    const { app, store } = createApp({ store: settleStore([decided]) });
    const res = await request(app)
      .post(`${BASE}/settle`)
      .set(as('manager'))
      .send({ keys: ['10887527552_HCM'], choice: 'clear', expectedWillChange: 1 });
    expect(res.status).toBe(200);
    expect(store.applySettlement.mock.calls[0][0].changes).toEqual([
      expect.objectContaining({ id: 'd3', decision: null, writeStaff: true, afterStaff: 'Lê Thị Thanh', afterTeam: 'Tổ 1' }),
    ]);
  });

  it('nguoi khong co quyen sua to khai: 403', async () => {
    const { app, store } = createApp({ store: settleStore() });
    const preview = await request(app).post(`${BASE}/settle/preview`).set(as('staff')).send({ keys: KEYS, choice: 'actual' });
    const apply = await request(app).post(`${BASE}/settle`).set(as('staff')).send({ keys: KEYS, choice: 'actual', expectedWillChange: 1 });
    expect(preview.status).toBe(403);
    expect(apply.status).toBe(403);
    expect(store.applySettlement).not.toHaveBeenCalled();
  });

  it('chua dang nhap: 401', async () => {
    const { app } = createApp({ store: settleStore() });
    const res = await request(app).post(`${BASE}/settle/preview`).send({ keys: KEYS, choice: 'actual' });
    expect(res.status).toBe(401);
  });

  it('choice la hoac hon 5.000 key: 400', async () => {
    const { app } = createApp({ store: settleStore() });
    const bad = await request(app).post(`${BASE}/settle/preview`).set(as('manager')).send({ keys: KEYS, choice: 'maybe' });
    const tooMany = await request(app)
      .post(`${BASE}/settle/preview`)
      .set(as('manager'))
      .send({ keys: Array.from({ length: 5001 }, (_, i) => `K${i}_HCM`), choice: 'actual' });
    expect(bad.status).toBe(400);
    expect(tooMany.status).toBe(400);
  });

  it('che do SQLite: 501', async () => {
    const { app } = createApp({ withStore: false });
    const res = await request(app).post(`${BASE}/settle/preview`).set(as('manager')).send({ keys: KEYS, choice: 'actual' });
    expect(res.status).toBe(501);
  });
});

// ---------------------------------------------------------------------------------------------
// C4: PUT /mst-mode, POST /split/preview, POST /split, GET /mst-summary mo rong (design 5.3, 6.4)

function splitFacts(pc) {
  return {
    isImportXml: false,
    officialPc: pc,
    officialAt: '2026-12-01 09:00:00',
    officialLocal: true,
    provisionalPc: '',
    provisionalAt: '',
    draftPc: '',
    draftFields: 0,
    draftLastAt: '',
  };
}

function splitStore() {
  return createStore({
    machines: [{ pcName: 'HABE', kind: 'staff', note: '' }],
    owners: [{ id: '1', pcName: 'HABE', staffName: 'Đặng Thu Hà', effectiveFrom: '', effectiveTo: '' }],
    splitCandidates: [
      { id: 's1', key: '999000000021_HCM', taxCode: '0999000031', declaredAt: '2026-12-01', staff: 'Lê Thị Thanh', team: 'Tổ 1', reviewed: false, facts: splitFacts('HABE'), decision: null },
      { id: 's2', key: '999000000022_HCM', taxCode: '0999000031', declaredAt: '2026-12-01', staff: 'Lê Thị Thanh', team: 'Tổ 1', reviewed: true, facts: splitFacts('HABE'), decision: null },
      { id: 's3', key: '999000000023_HCM', taxCode: '0999000031', declaredAt: '2026-12-01', staff: 'Lê Thị Thanh', team: 'Tổ 1', reviewed: false, facts: null, decision: null },
      {
        id: 's4', key: '999000000024_HCM', taxCode: '0999000031', declaredAt: '2026-12-01', staff: 'Lê Thị Thanh', team: 'Tổ 1', reviewed: false, facts: splitFacts('HABE'),
        decision: { decision: 'keep', staffBefore: 'Lê Thị Thanh', teamBefore: 'Tổ 1', staffAfter: 'Lê Thị Thanh', teamAfter: 'Tổ 1' },
      },
      { id: 's5', key: '999000000025_HCM', taxCode: '0999000031', declaredAt: '2026-12-01', staff: 'Đặng Thu Hà', team: 'Tổ 1', reviewed: false, facts: splitFacts('HABE'), decision: null },
    ],
  });
}

describe('PUT /mst-mode (C4)', () => {
  it('split: ghi dong che do; assignee: xoa dong; 200 tra mode', async () => {
    const { app, store } = createApp();
    const on = await request(app).put(`${BASE}/mst-mode`).set(as('manager')).send({ mst: '0999000031', mode: 'split' });
    expect(on.status).toBe(200);
    expect(on.body).toEqual({ ok: true, mode: 'split' });
    expect(store.putMstMode).toHaveBeenCalledWith('0999000031', 'manager', expect.any(String));
    const off = await request(app).put(`${BASE}/mst-mode`).set(as('manager')).send({ mst: '0999000031', mode: 'assignee' });
    expect(off.body).toEqual({ ok: true, mode: 'assignee' });
    expect(store.deleteMstMode).toHaveBeenCalledWith('0999000031');
  });

  it('khong co quyen Gán MST: 403; mode la: 400', async () => {
    const { app, store } = createApp();
    const denied = await request(app).put(`${BASE}/mst-mode`).set(as('staff')).send({ mst: '0999000031', mode: 'split' });
    const bad = await request(app).put(`${BASE}/mst-mode`).set(as('manager')).send({ mst: '0999000031', mode: 'half' });
    expect(denied.status).toBe(403);
    expect(bad.status).toBe(400);
    expect(store.putMstMode).not.toHaveBeenCalled();
  });
});

describe('POST /split/preview va /split (C4)', () => {
  it('preview: 1 se doi, 1 da ra soat, 1 chua xac dinh, 1 chot tay, 1 da dung nguoi', async () => {
    const { app, store } = createApp({ store: splitStore() });
    const res = await request(app).post(`${BASE}/split/preview`).set(as('manager')).send({ mst: '0999000031' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      willChange: 1,
      skippedReviewed: 1,
      skippedKeep: 1,
      skippedManual: 0,
      skippedUnresolved: 1,
      alreadyOk: 1,
    });
    expect(res.body.sample[0]).toMatchObject({ id: 's1', afterStaff: 'Đặng Thu Hà', decision: 'auto' });
    expect(store.readSplitCandidates).toHaveBeenCalledWith({ mst: '0999000031', from: '', to: '' });
  });

  it('split voi so xem truoc cu: 409 preview_stale, khong ghi gi', async () => {
    const { app, store } = createApp({ store: splitStore() });
    const res = await request(app).post(`${BASE}/split`).set(as('manager')).send({ mst: '0999000031', expectedWillChange: 3 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('preview_stale');
    expect(store.applySettlement).not.toHaveBeenCalled();
  });

  it('split khop: ghi bang applySettlement voi su kien operator_auto, chi to se doi', async () => {
    const { app, store } = createApp({ store: splitStore() });
    const res = await request(app)
      .post(`${BASE}/split`)
      .set(as('manager'))
      .send({ mst: '0999000031', from: '2026-12-01', to: '2026-12-31', expectedWillChange: 1 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, changed: 1 });
    const call = store.applySettlement.mock.calls[0][0];
    expect(call.eventType).toBe('operator_auto');
    expect(call.changes.map((change) => change.id)).toEqual(['s1']);
    expect(store.readSplitCandidates).toHaveBeenCalledWith({ mst: '0999000031', from: '2026-12-01', to: '2026-12-31' });
  });

  it('khoang ngay qua 366 ngay: 400; khong co quyen sua to khai: 403', async () => {
    const { app } = createApp({ store: splitStore() });
    const long = await request(app).post(`${BASE}/split/preview`).set(as('manager')).send({ from: '2025-01-01', to: '2026-01-02' });
    const denied = await request(app).post(`${BASE}/split/preview`).set(as('staff')).send({ mst: '0999000031' });
    expect(long.status).toBe(400);
    expect(denied.status).toBe(403);
  });
});

describe('GET /mst-summary mo rong (C4, design 5.3)', () => {
  it('MST dang chia co 2 nguoi deu tren 20%: mode split, byStaff, suggestSplit', async () => {
    const { app } = createApp({
      store: createStore({
        modes: ['2300861878'],
        byStaff: [
          { staffName: 'Đặng Thu Hà', declarations: 9 },
          { staffName: 'Lê Thị Hồng Hạnh', declarations: 6 },
        ],
      }),
    });
    const res = await request(app).get(`${BASE}/mst-summary`).query({ mst: '2300861878' }).set(as('staff'));
    expect(res.body.mode).toBe('split');
    expect(res.body.byStaff).toHaveLength(2);
    expect(res.body.suggestSplit).toEqual({ suggest: true, people: ['Đặng Thu Hà', 'Lê Thị Hồng Hạnh'] });
  });
});

describe('GET /mst-modes (D4, R4A.5)', () => {
  it('trả danh sách MST đang chia; khách chỉ-xem đọc được', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const { app } = createApp({ store: createStore({ modes: ['0999000031', '2300861878'] }) });
    const res = await request(app).get(`${BASE}/mst-modes`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, taxCodes: ['0999000031', '2300861878'] });
  });

  it('SQLite: 501', async () => {
    const { app } = createApp({ withStore: false });
    const res = await request(app).get(`${BASE}/mst-modes`).set(as('staff'));
    expect(res.status).toBe(501);
  });
});
