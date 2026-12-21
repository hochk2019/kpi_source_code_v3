import { afterEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

import { DEFAULT_ROLE, MANAGER_ROLE, getPermissionTemplate } from '../../packages/domain/src/accountRoles.js';
import { ecusOperatorsModule } from '../../server-v4/src/modules/ecus-operators/ecus-operators.module.ts';
import { buildEcusOperatorsRouter } from '../../server-v4/src/modules/ecus-operators/ecusOperatorsRoutes.ts';
import { createEcusOperatorsService } from '../../server-v4/src/modules/ecus-operators/ecusOperatorsService.ts';
import { PUBLIC_VIEWER_ENV } from '../../server-v4/src/modules/auth/publicViewer.ts';

// Spec agency-machine-triage L2–L4, F6.
const NOW = new Date('2026-12-21T10:00:00+07:00');
const BASE = '/api/v4/ecus-operators';
const as = (user) => ({ Cookie: `kpi_session=session-${user}` });
const ROSTER = { version: 1, teams: [{ id: 't1', name: 'Tổ 1', members: [{ id: 'm1', name: 'Ngô Thúy Hương', aliases: ['Hương'] }, { id: 'm2', name: 'Nguyễn Văn Học' }] }] };

function account(username, role) {
  return { username, passwordHash: 'x', role, name: username, permissions: getPermissionTemplate(role), memberId: null, memberName: null, teamId: null, teamName: null, updatedAt: '' };
}
function authStore() {
  const accounts = [account('manager', MANAGER_ROLE), account('staff', DEFAULT_ROLE)];
  return {
    listAccounts: async () => structuredClone(accounts),
    saveAccounts: async () => {},
    readSession: async (token) => (token?.startsWith('session-') ? { token, username: token.slice(8), createdAt: Date.now(), expiresAt: Date.now() + 60_000 } : null),
    createSession: async () => null,
    deleteSession: async () => {},
    deleteSessionsForUser: async () => {},
  };
}

const ev = (pc, over = {}) => ({
  pc, declarations: 10, taxCodes: 1, xmlPct: 100, localPct: 0, lastDate: '2026-12-15',
  companies: [{ mst: '0100000001', company: 'CÔNG TY KIMSEN', personImport: 'Nguyễn Văn Học', declarations: 10 }],
  staff: [{ name: 'Nguyễn Văn Học', declarations: 10 }], agencies: [], ...over,
});

function createStore() {
  const state = {
    machines: [
      { pcName: 'MAYCHU', kind: 'pending', note: '' },
      { pcName: 'MSHUONG', kind: 'pending', note: '' },
      { pcName: 'EMPTY-PC', kind: 'pending', note: '' },
      { pcName: 'MRHOC', kind: 'staff', note: '' },
    ],
    owners: [],
    settings: { autoExternal: true, updatedAt: '', updatedBy: '' },
  };
  return {
    state,
    upsertFacts: vi.fn(async (rows) => rows.length),
    ensureMachines: vi.fn(async () => ['MAYCHU']),
    readMachines: vi.fn(async () => structuredClone({ machines: state.machines, owners: state.owners })),
    readMachineStats: vi.fn(async () => [{ pc: 'MSHUONG', declarations: 10, lastTransmitAt: '', xmlOnly: true, distinctTaxCodes: 1 }]),
    replaceMachine: vi.fn(async () => {}),
    markExternal: vi.fn(async (names) => names.length),
    readMstSummary: vi.fn(async () => ({ total: 0, byMachine: [] })),
    readSettleCandidates: vi.fn(async () => []),
    applySettlement: vi.fn(async ({ changes }) => changes.length),
    readSplitCandidates: vi.fn(async () => []),
    readMstModes: vi.fn(async () => []),
    putMstMode: vi.fn(async () => {}),
    deleteMstMode: vi.fn(async () => {}),
    readMstByStaff: vi.fn(async () => []),
    readMachineEvidence: vi.fn(async () => [ev('MAYCHU', { agencies: [{ label: 'KORNET', declarations: 9 }] }), ev('MSHUONG')]),
    readOwnerGaps: vi.fn(async () => [{ pc: 'MRHOC', owner: 'Nguyễn Văn Học', ownerFrom: '2026-01-01', declarations: 393, firstDate: '2025-11-01', lastDate: '2025-12-31', topName: 'Nguyễn Văn Học', topDeclarations: 388 }]),
    markExternalItems: vi.fn(async (items) => items.length),
    readTriageSettings: vi.fn(async () => structuredClone(state.settings)),
    writeTriageSettings: vi.fn(async (settings) => { state.settings = settings; return settings; }),
  };
}

function createApp(store = createStore()) {
  const app = express();
  app.use(express.json());
  app.use(BASE, buildEcusOperatorsRouter(ecusOperatorsModule, {
    store, runner: { fetchOperators: vi.fn(async () => []) }, authStore: authStore(),
    teamsReader: { readTeamRoster: async () => structuredClone(ROSTER) }, now: () => NOW,
  }));
  return { app, store };
}

afterEach(() => { delete process.env[PUBLIC_VIEWER_ENV]; });

describe('GET /machines/triage', () => {
  it('nhóm máy chờ theo bằng chứng, gồm cả máy chưa có tờ; khoảng trống người phụ trách; cấu hình', async () => {
    const { app, store } = createApp();
    const res = await request(app).get(`${BASE}/machines/triage`).set(as('staff'));
    expect(res.status).toBe(200);
    expect(store.readMachineEvidence).toHaveBeenCalledWith('2025-11-16');
    expect(res.body.machines.map((m) => [m.pc, m.bucket, m.autoExternal])).toEqual([
      ['MAYCHU', 'agency', true],
      ['MSHUONG', 'name', false],
      ['EMPTY-PC', 'empty', false],
    ]);
    expect(res.body.machines[0].proposal).toEqual({ kind: 'external', staffName: '', note: 'Máy của đại lý KORNET' });
    expect(res.body.gaps).toEqual([expect.objectContaining({ pc: 'MRHOC', fix: 'extend', topPct: 99 })]);
    expect(res.body.settings).toMatchObject({ autoExternal: true });
  });

  it('khách chưa đăng nhập: chỉ đọc được khi bật chế độ khách', async () => {
    const { app } = createApp();
    expect((await request(app).get(`${BASE}/machines/triage`)).status).toBe(401);
    process.env[PUBLIC_VIEWER_ENV] = '1';
    expect((await request(app).get(`${BASE}/machines/triage`)).status).toBe(200);
  });
});

describe('PUT /machines/triage-settings và POST /machines/mark-external (items)', () => {
  it('cần quyền sửa MST; lưu bật/tắt kèm người sửa', async () => {
    const { app, store } = createApp();
    expect((await request(app).put(`${BASE}/machines/triage-settings`).set(as('staff')).send({ autoExternal: false })).status).toBe(403);
    const res = await request(app).put(`${BASE}/machines/triage-settings`).set(as('manager')).send({ autoExternal: false });
    expect(res.status).toBe(200);
    expect(res.body.settings).toMatchObject({ autoExternal: false, updatedBy: 'manager' });
    expect(store.state.settings.autoExternal).toBe(false);
    expect((await request(app).put(`${BASE}/machines/triage-settings`).set(as('manager')).send({})).status).toBe(400);
  });

  it('đánh dấu máy ngoài kèm ghi chú từng máy, bỏ trùng', async () => {
    const { app, store } = createApp();
    const res = await request(app).post(`${BASE}/machines/mark-external`).set(as('manager'))
      .send({ items: [{ pcName: 'maychu', note: ' Máy của đại lý KORNET ' }, { pcName: 'MAYCHU', note: 'x' }, { pcName: 'XNK' }] });
    expect(res.status).toBe(200);
    expect(store.markExternalItems).toHaveBeenCalledWith([{ pcName: 'MAYCHU', note: 'Máy của đại lý KORNET' }, { pcName: 'XNK', note: '' }], 'manager');
  });
});

describe('F6 và quy tắc tự phân loại (T4)', () => {
  it('máy tên giống nhân viên nhưng chỉ truyền file XML của 1 doanh nghiệp: gợi ý máy ngoài', async () => {
    const { app } = createApp();
    const res = await request(app).get(`${BASE}/machines`).set(as('staff'));
    expect(res.body.machines.find((m) => m.pcName === 'MSHUONG').suggestion).toEqual({ kind: 'external', staffName: '' });
  });

  it('khi lấy thông tin người truyền: máy mới có bằng chứng máy đại lý tự thành máy ngoài (bật); tắt thì không', async () => {
    const store = createStore();
    const service = createEcusOperatorsService({
      store, runner: { fetchOperators: vi.fn(async () => [{ so_tk: '108000000001', official_pc: 'MAYCHU', official_at: '2026-12-20 09:00:00', is_import_xml: 1 }]) }, now: () => NOW.toISOString(),
      split: { readRoster: async () => ({ members: [{ name: 'Ngô Thúy Hương', aliases: ['Hương'] }], names: ['Ngô Thúy Hương'] }) },
    });
    const result = await service.recordRange({ from: '2026-12-20', to: '2026-12-20' }, 'auto-sync');
    expect(result.autoExternal).toBe(1);
    expect(store.markExternalItems).toHaveBeenCalledWith([{ pcName: 'MAYCHU', note: 'Máy của đại lý KORNET' }], 'auto-sync');

    store.state.settings.autoExternal = false;
    store.markExternalItems.mockClear();
    const off = await service.recordRange({ from: '2026-12-20', to: '2026-12-20' }, 'auto-sync');
    expect(off.autoExternal).toBe(0);
    expect(store.markExternalItems).not.toHaveBeenCalled();
  });
});
