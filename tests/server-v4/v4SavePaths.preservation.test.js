/*
 * Property 2: Preservation - Đường ghi Tổ đội, ghim, đường đọc và quy tắc điểm KPI ở máy chủ giữ nguyên (mức máy chủ).
 * **Validates: Requirements 3.1, 3.2, 3.5, 3.6**
 *
 * Pool giả trả dòng theo cột của câu SQL hiện tại; persistence giả chỉ có phần nhánh đang dùng.
 * Mọi hằng "quan sát" lấy từ lần chạy trên mã chưa sửa (HEAD e3e5e05).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import { ADMIN_ROLE, DEFAULT_ROLE, TEAM_LEAD_ROLE, getPermissionTemplate } from '../../packages/domain/src/accountRoles.js';
import { writeSharedSyncValue } from '../../server-v4/src/app/shared-sync/sharedSyncStorage.ts';
import { buildV4App } from '../../server-v4/src/index.ts';
import { kpiAdjustmentsModule } from '../../server-v4/src/modules/kpi-adjustments/kpi-adjustments.module.ts';
import { PostgresAdjustmentAsyncReader } from '../../server-v4/src/modules/kpi-adjustments/postgresAdjustmentAsyncReader.ts';
import { PostgresKpiRulesAsyncReader } from '../../server-v4/src/modules/kpi-rules/postgresKpiRulesAsyncReader.ts';
import { PostgresMstAssignmentAsyncReader } from '../../server-v4/src/modules/mst-assignments/postgresMstAssignmentAsyncReader.ts';
import { LEGACY_BUSINESS_HOT_PATH_KEYS } from '../../server-v4/src/persistence/businessSnapshotReader.ts';
import { slipCatalogStoreStub } from './helpers/slipCatalogStoreStub.js';

const clone = (value) => (value === null || value === undefined ? value : JSON.parse(JSON.stringify(value)));
// date-effective A2: collection gio mang kem timeline; mock tra [] cho bang kpi_rule_timeline.
const poolReturning = (rows) => ({ query: vi.fn(async (sql) => ({ rows: /kpi_rule_timeline/.test(sql) ? [] : clone(rows) })) });
const fallbackReader = () => ({
  getSourceKind: () => 'dual-write',
  getHotPathKeys: () => LEGACY_BUSINESS_HOT_PATH_KEYS,
  getLegacyDbFile: () => ':memory:',
  readAdjustmentRows: vi.fn(async () => []),
  readRuleCollection: vi.fn(async () => null),
  readMstAssignmentRows: vi.fn(async () => []),
});

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('PR-S shared-sync vẫn ghi Tổ đội và ghim (mức máy chủ)', () => {
  it('PR-S1 team_roster_v1 ghi qua teamsStore đúng một lần, trả roster đã chuẩn hóa (3.2)', async () => {
    const roster = {
      version: 1,
      teams: [
        { id: 'team-1', name: ' Team 1 ', members: [{ id: 'team-1-phuong', name: 'Phương' }, { name: 'Hạnh', notes: ' Ca sáng ' }] },
        { name: 'Team 2', members: [{ id: 'team-2-tuan', name: 'Tuấn' }, { name: '  ' }] },
      ],
    };
    const teamsStore = {
      writeRoster: vi.fn(async (next) => clone(next)),
      writeRosterWithSync: vi.fn(async (next) => ({ roster: clone(next), mstSync: { status: 'synced', updatedRows: 0, historyCount: 0 } })),
    };

    const result = await writeSharedSyncValue({ teamsStore }, 'team_roster_v1', JSON.stringify(roster));

    // Quan sát (HEAD e3e5e05): gọi writeRoster 1 lần (writeRosterWithSync 0 lần); tên và ghi chú được cắt khoảng trắng,
    // thành viên tên rỗng bị bỏ, thiếu mã thì sinh mã từ tên, thành viên xếp theo tên.
    const OBSERVED_ROSTER = {
      version: 1,
      teams: [
        { id: 'team-1', name: 'Team 1', members: [{ id: 'team-1-hanh', name: 'Hạnh', notes: 'Ca sáng' }, { id: 'team-1-phuong', name: 'Phương' }] },
        { id: 'team-team-2', name: 'Team 2', members: [{ id: 'team-2-tuan', name: 'Tuấn' }] },
      ],
    };
    expect(teamsStore.writeRoster.mock.calls.length + teamsStore.writeRosterWithSync.mock.calls.length).toBe(1);
    expect((teamsStore.writeRoster.mock.calls[0] ?? teamsStore.writeRosterWithSync.mock.calls[0])[0]).toEqual(OBSERVED_ROSTER);
    expect(result).toEqual(OBSERVED_ROSTER);
  });

  it('PR-S2 kpi_command_center_pins_v1 lọc ghim rỗng rồi ghi vào projections (3.2)', async () => {
    const projections = { writeValue: vi.fn(async () => undefined), readValue: vi.fn(async () => null) };

    const result = await writeSharedSyncValue({ projections }, 'kpi_command_center_pins_v1', ['report', '', '  ', 42, 'kpi']);

    // Quan sát (HEAD e3e5e05): bỏ phần tử không phải chuỗi hoặc chỉ có khoảng trắng; ghi { pins } một lần.
    expect(result).toEqual(['report', 'kpi']);
    expect(projections.writeValue.mock.calls).toEqual([['kpi_command_center_pins_v1', { pins: ['report', 'kpi'] }]]);
  });
});

describe('PR-S đường đọc Postgres giữ định dạng (mức máy chủ)', () => {
  it('PR-S3 readAdjustmentRows giữ các trường phiếu đang có (3.1, Property 7)', async () => {
    const rows = [
      {
        id: 'adj-1', month: '2026-11', category: 'support_misc', mode: 'dynamic', license_code: '', staff_name: ' Lan ',
        team_name: 'Team 1', tax_code: '0101234567', company_name: 'Công ty A', quantity: '2', unit_points: '1.25',
        extra_quantity: null, extra_unit_points: null, total_points: '2.50', references: ['10012345678', ' '], note: 'Ghi chú gốc',
        status: 'approved', created_at: '2026-11-24T02:00:00.000Z', updated_at: '2026-11-24T03:10:00.000Z',
        approved_at: '2026-11-24T03:10:00.000Z', rejected_at: null,
        history_jsonb: [{ action: 'create', actor: 'nv.lan', detail: 'Ghi chú gốc', timestamp: '2026-11-24T02:00:00.000Z' }],
      },
      {
        id: 'adj-2', month: '2026-10', category: 'tax_refund_customer', mode: '', license_code: '', staff_name: 'Phương',
        team_name: 'Team 2', tax_code: '', company_name: '', quantity: 1, unit_points: 2, extra_quantity: '3',
        extra_unit_points: '0.5', total_points: 3.5, references: '["10099999999"]', note: '', status: 'pending',
        created_at: '2026-10-02T01:00:00.000Z', updated_at: '2026-10-02T01:00:00.000Z', approved_at: null, rejected_at: null,
        history_jsonb: '[]',
      },
    ];

    const result = await new PostgresAdjustmentAsyncReader(fallbackReader(), poolReturning(rows)).readAdjustmentRows();

    // Quan sát (HEAD e3e5e05): số dạng chuỗi thành số, null thành 0 hoặc '', chuỗi được cắt, mảng chuỗi JSON được đọc.
    // So bằng toMatchObject: mã đã sửa được thêm trường mới (createdBy, version...), không được đổi trường cũ.
    expect(result).toMatchObject([
      {
        id: 'adj-1', month: '2026-11', category: 'support_misc', mode: 'dynamic', licenseCode: '', staffName: 'Lan', teamName: 'Team 1',
        taxCode: '0101234567', companyName: 'Công ty A', quantity: 2, unitPoints: 1.25, extraQuantity: 0, extraUnitPoints: 0,
        totalPoints: 2.5, references: ['10012345678'], note: 'Ghi chú gốc', status: 'approved', createdAt: '2026-11-24T02:00:00.000Z',
        updatedAt: '2026-11-24T03:10:00.000Z', approvedAt: '2026-11-24T03:10:00.000Z', rejectedAt: '',
        history: [{ action: 'create', actor: 'nv.lan', detail: 'Ghi chú gốc', timestamp: '2026-11-24T02:00:00.000Z' }],
      },
      {
        id: 'adj-2', month: '2026-10', category: 'tax_refund_customer', mode: '', licenseCode: '', staffName: 'Phương', teamName: 'Team 2',
        taxCode: '', companyName: '', quantity: 1, unitPoints: 2, extraQuantity: 3, extraUnitPoints: 0.5, totalPoints: 3.5,
        references: ['10099999999'], note: '', status: 'pending', createdAt: '2026-10-02T01:00:00.000Z',
        updatedAt: '2026-10-02T01:00:00.000Z', approvedAt: '', rejectedAt: '', history: [],
      },
    ]);
  });

  it('PR-S4 readRuleCollection giữ nội dung bộ quy tắc, ngày áp dụng đúng phần yyyy-mm-dd (3.1, Property 7)', async () => {
    const rows = [
      {
        id: '00000000-0000-0000-0000-000000000001', name: 'Rule v2', is_active: false, created_at: '2026-11-01T00:00:00.000Z', activated_at: null,
        rules_jsonb: { id: 'rule-v2', name: 'Rule v2', applyFrom: '2099-12-31', version: 4, groups: { group1: { base: 0.2, tiers: [{ from: 1, to: 5, add: 0.1 }] } }, license: { defaultPoints: 0.3 } },
      },
      {
        id: '00000000-0000-0000-0000-000000000002', name: 'Rule X', is_active: true, created_at: '2026-11-02T00:00:00.000Z', activated_at: '2026-11-03T00:00:00.000Z',
        rules_jsonb: { id: 'rule-x', name: 'Rule X', applyFrom: '2026-12-01', updatedAt: '2026-11-05T08:00:00.000Z', bonuses: { co: { enabled: true, points: 0.3 } } },
      },
    ];

    const collection = await new PostgresKpiRulesAsyncReader(fallbackReader(), poolReturning(rows)).readRuleCollection();

    // Quan sát (HEAD e3e5e05): applyFrom trả dạng ISO '2099-12-31T00:00:00.000Z' (lỗi 2.7 sẽ đổi thành 'yyyy-mm-dd',
    // nên chỉ so phần ngày); updatedAt lấy từ rules_jsonb.updatedAt, thiếu thì activated_at rồi created_at; bộ có
    // is_active = true là bộ mặc định; phần còn lại của rules_jsonb giữ nguyên văn.
    const { sets, ...rest } = collection;
    expect(rest).toEqual({ version: 2, activeId: 'rule-x', timeline: [] });
    expect(sets.map((set) => set.applyFrom.slice(0, 10))).toEqual(['2099-12-31', '2026-12-01']);
    expect(sets.map(({ applyFrom: _applyFrom, ...set }) => set)).toMatchObject([
      { id: 'rule-v2', name: 'Rule v2', version: 4, groups: { group1: { base: 0.2, tiers: [{ from: 1, to: 5, add: 0.1 }] } }, license: { defaultPoints: 0.3 }, updatedAt: '2026-11-01T00:00:00.000Z' },
      { id: 'rule-x', name: 'Rule X', updatedAt: '2026-11-05T08:00:00.000Z', bonuses: { co: { enabled: true, points: 0.3 } } },
    ]);
  });

  it('PR-S5 readMstAssignmentRows trả đủ 8 trường như hiện tại (3.1, Property 7)', async () => {
    const rows = [
      { mst: '0101234567', company: ' Công ty A ', person_import: 'Phương', person_export: 'Hạnh', team: 'Team 1', effective_from: '2026-01-01', effective_to: '', status: 'Đã gán nhân viên' },
      { mst: '0107654321', company: 'Công ty B', person_import: '', person_export: null, team: '', effective_from: '2026-02-01', effective_to: '2026-12-31', status: 'Chưa gán nhân viên' },
    ];

    const result = await new PostgresMstAssignmentAsyncReader(fallbackReader(), poolReturning(rows)).readMstAssignmentRows();

    // Quan sát (HEAD e3e5e05): đúng 8 trường, chuỗi được cắt khoảng trắng, null thành ''.
    expect(result).toEqual([
      { mst: '0101234567', company: 'Công ty A', person_import: 'Phương', person_export: 'Hạnh', team: 'Team 1', effective_from: '2026-01-01', effective_to: '', status: 'Đã gán nhân viên' },
      { mst: '0107654321', company: 'Công ty B', person_import: '', person_export: '', team: '', effective_from: '2026-02-01', effective_to: '2026-12-31', status: 'Chưa gán nhân viên' },
    ]);
  });
});

describe('PR-S Điểm KPI +/- qua route (mức máy chủ)', () => {
  const SESSIONS = { 'session-staff': 'staff', 'session-admin': 'admin' };
  const ACCOUNTS = [
    { username: 'staff', role: DEFAULT_ROLE, name: 'Staff User', memberName: 'Staff User' },
    { username: 'tp.minh', role: TEAM_LEAD_ROLE, name: 'Trưởng phòng Minh' },
    { username: 'admin', role: ADMIN_ROLE, name: 'Admin User' },
  ].map((account) => ({
    ...account, passwordHash: 'unused', permissions: getPermissionTemplate(account.role),
    memberId: null, memberName: account.memberName ?? null, teamId: null, teamName: null, updatedAt: '2026-11-01T00:00:00.000Z',
  }));

  // kpi-adjustments-upgrade A3: ghi phieu can trang Tong doi (chon to, ten goi khac) va to khai.
  const PRS_ROSTER = {
    version: 1,
    teams: [ { id: 't-blue', name: 'Blue Team', members: [ { id: 'm-staff', name: 'Staff User' } ] } ],
    memberships: [ { memberId: 'm-staff', teamId: 't-blue', from: null, to: null } ],
  };

  function createApp({ autoApprove }) {
    const records = new Map();
    let settings = { categories: {}, updatedAt: null, updatedBy: null, autoApprove };
    const store = {
      readAdjustmentById: vi.fn(async (id) => clone(records.get(id) ?? null)),
      createAdjustment: vi.fn(async (record) => (records.set(record.id, clone(record)), clone(record))),
      updateAdjustment: vi.fn(async (record) => (records.set(record.id, clone(record)), clone(record))),
      readSettings: vi.fn(async () => clone(settings)),
      writeSettings: vi.fn(async (next) => ((settings = clone(next)), clone(settings))),
      ...slipCatalogStoreStub(() => [...records.values()]),
    };
    const authStore = {
      listAccounts: async () => clone(ACCOUNTS),
      saveAccounts: async () => {},
      readSession: async (token) => (SESSIONS[token] ? { token, username: SESSIONS[token], createdAt: Date.now(), expiresAt: Date.now() + 60_000 } : null),
      createSession: async (username) => ({ token: `session-${username}`, username, createdAt: Date.now(), expiresAt: Date.now() + 60_000 }),
      deleteSession: async () => {},
      deleteSessionsForUser: async () => {},
    };
    const app = buildV4App({
      modules: [kpiAdjustmentsModule],
      persistence: {
        mode: 'postgres', sourceKind: 'relational-store',
        adjustmentsReader: { readAdjustmentRows: async () => [] }, adjustmentsStore: store, authStore,
        teamsReader: { readTeamRoster: async () => PRS_ROSTER },
        declarationsReader: { readDeclarationRows: async () => [] },
        dispose: async () => {},
      },
    });
    const post = (session, body) =>
      request(app).post('/api/v4/kpi-adjustments')
        .set({ Cookie: `kpi_session=${session}; kpi_csrf=csrf-t`, 'X-CSRF-Token': 'csrf-t' })
        .send(body);
    return { post, store };
  }

  it('PR-S6 duyệt tự động bật: phiếu của nhân viên được duyệt, người duyệt là người bật (3.5)', async () => {
    const { post, store } = createApp({ autoApprove: { enabled: true, note: null, updatedAt: '2026-11-20T00:00:00.000Z', updatedBy: 'tp.minh' } });

    const response = await post('session-staff', { category: 'support_misc', month: '2026-11', staffName: 'Staff User', quantity: 1, note: 'Hỗ trợ xếp hàng' });

    // kpi-adjustments-upgrade A3: unitPoints client gửi bị bỏ qua, máy chủ tính 1 x 0,1 = 0,1;
    // phần còn lại giữ nguyên: approved, approvedBy 'tp.minh', chi tiết "Duyệt tự động".
    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({ status: 'approved', approvedBy: 'tp.minh', createdBy: 'staff', totalPoints: 0.1 });
    const autoEntry = response.body.data.history.find((entry) => entry.action === 'status.approved');
    expect(autoEntry).toMatchObject({ actor: 'tp.minh' });
    expect(autoEntry.detail.startsWith('Duyệt tự động')).toBe(true);
    expect(store.createAdjustment.mock.calls[0][0]).toMatchObject({ status: 'approved', approvedBy: 'tp.minh' });
  });

  it('PR-S7 giới hạn tổng điểm và quyền ghi đè tổng điểm (3.6)', async () => {
    const { post } = createApp({ autoApprove: { enabled: false, note: null, updatedAt: null, updatedBy: null } });

    const tooLarge = await post('session-staff', { category: 'support_misc', month: '2026-11', staffName: 'Staff User', quantity: 1, unitPoints: 10001, note: 'Hỗ trợ' });
    const overrideIgnored = await post('session-staff', { category: 'support_misc', month: '2026-11', staffName: 'Staff User', quantity: 2, totalPoints: 999, note: 'Hỗ trợ' });
    const adminOverride = await post('session-admin', { category: 'support_misc', month: '2026-11', staffName: 'Staff User', quantity: 2, totalPoints: 7, note: 'Hỗ trợ' });
    const adminTooLarge = await post('session-admin', { category: 'support_misc', month: '2026-11', staffName: 'Staff User', quantity: 1, totalPoints: -10001, note: 'Hỗ trợ' });

    // kpi-adjustments-upgrade A3: unitPoints client gửi bị bỏ qua — staff không thể tự đẩy điểm
    // qua giới hạn nữa, nên tooLarge giờ là phiếu hợp lệ với điểm danh mục (1 x 0,1).
    // totalPoints gửi lên chỉ được dùng khi có adjustOverridePoints: staff bị bỏ qua (2 x 0,1 = 0,2),
    // admin được nhận (7); ngoài -10000..10000 trả 400 invalid_total theo design 3.2 dòng 13.
    const LIMIT_ERROR = { code: 'invalid_total', message: 'Tổng điểm phải trong khoảng -10000 đến 10000.' };
    expect([tooLarge.status, tooLarge.body.data.totalPoints]).toEqual([201, 0.1]);
    expect([adminTooLarge.status, adminTooLarge.body.error]).toEqual([400, LIMIT_ERROR]);
    expect([overrideIgnored.status, overrideIgnored.body.data.totalPoints]).toEqual([201, 0.2]);
    expect([adminOverride.status, adminOverride.body.data.totalPoints]).toEqual([201, 7]);
  });
});
