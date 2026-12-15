import { describe, expect, it, vi } from 'vitest';

import { buildLogSources, resolveActorName } from '../../server-v4/src/modules/admin/logSources/index.ts';

// admin-area-upgrade B2 (design 6.2): moi nguon mot file trong logSources/.
// Test mapper dung row co shape giong writer that (da probe tren test stack 2026-12-15).
function createFakePool(handler) {
  const calls = [];
  const query = vi.fn(async (sql, params) => {
    calls.push([sql, params]);
    return handler ? handler(sql, params) : { rows: [], rowCount: 0 };
  });
  return { calls, query };
}

function sourceById(sources, id) {
  const source = sources.find((entry) => entry.id === id);
  if (!source) {
    throw new Error(`thiếu nguồn ${id}`);
  }
  return source;
}

function sysRow(overrides) {
  return {
    id: 10,
    occurred_at: new Date('2026-12-14T17:58:24.609Z'),
    area: 'auth',
    action: 'login.ok',
    actor_username: 'admin',
    subject: 'admin',
    summary: 'Đăng nhập',
    payload: {},
    ...overrides,
  };
}

const NAMES = new Map([['admin', 'Quản trị viên']]);

describe('admin logSources — sys (design 6.2)', () => {
  it('row auth/login.ok: area accounts, label Tài khoản, summary luu san, khong subject', async () => {
    const pool = createFakePool(() => ({ rows: [sysRow({})], rowCount: 1 }));
    const sys = sourceById(buildLogSources({ pool }), 'sys');

    const items = await sys.fetchPage({ before: null, limit: 5, filters: { accountNames: NAMES } });

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: 'sys:10',
      at: '2026-12-14T17:58:24.609Z',
      actor: 'admin',
      actorName: 'Quản trị viên',
      area: 'accounts',
      areaLabel: 'Tài khoản',
      summary: 'Đăng nhập',
      subject: null,
    });
  });

  it('row area account co subject: subject Tài khoản {subject} voi href toi trang tai khoan', async () => {
    const pool = createFakePool(() => ({
      rows: [sysRow({ area: 'account', action: 'account.lock', subject: 'Nhanvien', summary: 'Khóa tài khoản Nhanvien' })],
      rowCount: 1,
    }));
    const sys = sourceById(buildLogSources({ pool }), 'sys');

    const items = await sys.fetchPage({ before: null, limit: 5, filters: {} });

    expect(items[0].subject).toEqual({
      label: 'Tài khoản Nhanvien',
      href: '?tab=admin&view=accounts&account=Nhanvien',
    });
  });

  it('row area backup -> area backup Sao lưu; row area access -> area access Truy cập', async () => {
    const pool = createFakePool(() => ({
      rows: [
        sysRow({ id: 11, area: 'backup', summary: 'Sao lưu xong' }),
        sysRow({ id: 12, area: 'access', action: 'machine.blocked', summary: 'Chặn máy' }),
      ],
      rowCount: 2,
    }));
    const sys = sourceById(buildLogSources({ pool }), 'sys');

    const items = await sys.fetchPage({ before: null, limit: 5, filters: {} });

    expect(items[0]).toMatchObject({ area: 'backup', areaLabel: 'Sao lưu' });
    expect(items[1]).toMatchObject({ area: 'access', areaLabel: 'Truy cập' });
  });

  it('khong co accountManage (mac dinh): cau SQL loai row area auth va access', async () => {
    const pool = createFakePool(() => ({ rows: [], rowCount: 0 }));
    const sys = sourceById(buildLogSources({ pool }), 'sys');

    await sys.fetchPage({ before: null, limit: 5, filters: {} });

    const [sql] = pool.calls[0];
    expect(sql).toMatch(/NOT IN \('auth', 'access'\)|area <> 'auth'|area = 'account'|area IN \('account', 'backup'\)/);
  });

  it('khong co accountManage: cau SQL loai ca su kien account/session.revoked (tom tat mang ten may, L10)', async () => {
    const pool = createFakePool(() => ({ rows: [], rowCount: 0 }));
    const sys = sourceById(buildLogSources({ pool }), 'sys');

    await sys.fetchPage({ before: null, limit: 5, filters: {} });

    expect(pool.calls[0][0]).toMatch(/action\s*(<>|!=|NOT IN)\s*\(?'session\.revoked'/);
  });

  it('co accountManage: su kien session.revoked khong bi loai', async () => {
    const pool = createFakePool(() => ({ rows: [], rowCount: 0 }));
    const sys = sourceById(buildLogSources({ pool }), 'sys');

    await sys.fetchPage({ before: null, limit: 5, filters: { includeAuthAccess: true } });

    expect(pool.calls[0][0]).not.toMatch(/session\.revoked/);
  });

  it('co accountManage: cau SQL khong loai row nao theo area', async () => {
    const pool = createFakePool(() => ({ rows: [], rowCount: 0 }));
    const sys = sourceById(buildLogSources({ pool }), 'sys');

    await sys.fetchPage({ before: null, limit: 5, filters: { includeAuthAccess: true } });

    const [sql] = pool.calls[0];
    expect(sql).not.toMatch(/NOT IN \('auth', 'access'\)/);
    expect(sql).not.toMatch(/area IN \('account', 'backup'\)/);
  });

  it('moi nhat truoc, toi da limit, cursor before dua vao cau SQL', async () => {
    const pool = createFakePool(() => ({ rows: [], rowCount: 0 }));
    const sys = sourceById(buildLogSources({ pool }), 'sys');

    await sys.fetchPage({
      before: { at: '2026-12-14T17:58:24.609Z', id: 'sys:42' },
      limit: 7,
      filters: { includeAuthAccess: true },
    });

    const [sql, params] = pool.calls[0];
    expect(sql).toMatch(/ORDER BY occurred_at DESC/);
    expect(sql).toMatch(/LIMIT/);
    expect(params).toContain(7);
    expect(params).toContain('2026-12-14T17:58:24.609Z');
    // cursor cung nguon sys: so sanh tie-break theo id text cua chinh row do
    expect(params).toContain('42');
  });
});

describe('admin logSources — resolveActorName (design 6.2)', () => {
  it('actor ecus-bridge-service → actorName Hệ thống', () => {
    expect(resolveActorName('ecus-bridge-service', new Map())).toBe('Hệ thống');
  });

  it('actor system, rong hoac null → Hệ thống', () => {
    expect(resolveActorName('system', new Map())).toBe('Hệ thống');
    expect(resolveActorName('', new Map())).toBe('Hệ thống');
    expect(resolveActorName(null, new Map())).toBe('Hệ thống');
  });

  it('actor co ten hien thi trong tai khoan → ten hien thi', () => {
    expect(resolveActorName('admin', new Map([['admin', 'Quản trị viên']]))).toBe('Quản trị viên');
  });

  it('actor khong co trong tai khoan → chinh username', () => {
    expect(resolveActorName('da.nghi', new Map())).toBe('da.nghi');
  });
});

// ——— decl source (design 6.2) ———
function declRow(overrides) {
  return {
    id: 5,
    declaration_id: 'decl-abc',
    event_type: 'manual_patch',
    payload: { key: '10883473161_', changes: [{ field: 'nhan_vien', before: 'A', after: 'B' }] },
    actor_username: 'admin',
    occurred_at: new Date('2026-12-10T03:00:00.000Z'),
    declaration_no: '10883473161',
    ...overrides,
  };
}

describe('admin logSources — decl (design 6.2)', () => {
  it('manual_patch, payload key 10883473161_ → Sửa tay tờ khai 10883473161, subject co href toi trang nhap', async () => {
    const pool = createFakePool(() => ({ rows: [declRow({})], rowCount: 1 }));
    const decl = sourceById(buildLogSources({ pool }), 'decl');

    const items = await decl.fetchPage({ before: null, limit: 5, filters: {} });

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: 'decl:5',
      area: 'declarations',
      areaLabel: 'Tờ khai',
      summary: 'Sửa tay tờ khai 10883473161',
      actor: 'admin',
    });
    expect(items[0].subject).toEqual({
      label: 'Tờ khai 10883473161',
      href: '?tab=import&importTab=list&range=all&q=10883473161',
    });
  });

  it('delete.hard, payload so_tk 99900000001 → Xóa vĩnh viễn tờ khai 99900000001, subject href null', async () => {
    const pool = createFakePool(() => ({
      rows: [declRow({
        event_type: 'delete.hard',
        payload: { key: '99900000001_HCM', mst: '0101', type: 'A11', nhanh: 'HCM', so_tk: '99900000001', reason: 'sai', ten_dn: 'CT' },
      })],
      rowCount: 1,
    }));
    const decl = sourceById(buildLogSources({ pool }), 'decl');

    const items = await decl.fetchPage({ before: null, limit: 5, filters: {} });

    expect(items[0].summary).toBe('Xóa vĩnh viễn tờ khai 99900000001');
    expect(items[0].subject).toEqual({ label: 'Tờ khai 99900000001', href: null });
  });

  it('delete.soft, restore, mst_reapply: dung mau cau cua design', async () => {
    const pool = createFakePool(() => ({
      rows: [
        declRow({ id: 6, event_type: 'delete.soft', payload: { key: '111_HCM', so_tk: '111' } }),
        declRow({ id: 7, event_type: 'restore', payload: { key: '222_HCM', so_tk: '222' } }),
        declRow({ id: 8, event_type: 'mst_reapply', payload: { key: '333_HCM', mst: '0101', source: 'x', changes: [] } }),
      ],
      rowCount: 3,
    }));
    const decl = sourceById(buildLogSources({ pool }), 'decl');

    const items = await decl.fetchPage({ before: null, limit: 5, filters: {} });

    expect(items[0].summary).toBe('Xóa tờ khai 111');
    expect(items[1].summary).toBe('Khôi phục tờ khai 222');
    expect(items[2].summary).toBe('Áp dụng lại gán MST cho tờ khai 333');
  });

  it('operator_auto/operator_decision khong co key trong payload: lay so tu join declarations', async () => {
    const pool = createFakePool(() => ({
      rows: [
        declRow({
          id: 9,
          event_type: 'operator_auto',
          declaration_no: '10556677889',
          payload: { choice: 'x', decision: 'y', afterTeam: 'Tổ 1', afterStaff: 'Nguyễn Văn A', beforeTeam: '', beforeStaff: '' },
        }),
        declRow({
          id: 10,
          event_type: 'operator_decision',
          declaration_no: '10556677889',
          payload: { choice: 'x', decision: 'y', afterTeam: 'Tổ 1', afterStaff: 'Trần Thị B', beforeTeam: '', beforeStaff: '' },
        }),
      ],
      rowCount: 2,
    }));
    const decl = sourceById(buildLogSources({ pool }), 'decl');

    const items = await decl.fetchPage({ before: null, limit: 5, filters: {} });

    expect(items[0].summary).toBe('Tự chuyển tờ khai cho Nguyễn Văn A theo người khai ECUS');
    expect(items[1].summary).toBe('Chốt người phụ trách tờ khai: Trần Thị B');
    expect(items[0].subject).toEqual({
      label: 'Tờ khai 10556677889',
      href: '?tab=import&importTab=list&range=all&q=10556677889',
    });
  });

  it('cau SQL join declarations de lay declaration_no', async () => {
    const pool = createFakePool(() => ({ rows: [], rowCount: 0 }));
    const decl = sourceById(buildLogSources({ pool }), 'decl');

    await decl.fetchPage({ before: null, limit: 5, filters: {} });

    const [sql] = pool.calls[0];
    expect(sql).toMatch(/LEFT JOIN declarations/);
    expect(sql).toMatch(/declaration_no/);
  });

  it('event_type la: fallback Thay đổi tờ khai', async () => {
    const pool = createFakePool(() => ({
      rows: [declRow({ event_type: 'license_reconcile', payload: { key: '444_HCM' } })],
      rowCount: 1,
    }));
    const decl = sourceById(buildLogSources({ pool }), 'decl');

    const items = await decl.fetchPage({ before: null, limit: 5, filters: {} });

    expect(items[0].summary).toBe('Thay đổi tờ khai');
  });
});

// ——— mst + agency sources (design 6.2) ———
function mstRow(overrides) {
  return {
    id: 20,
    assignment_id: 'asg-1',
    tax_code: '0107773186',
    event_type: 'create',
    payload: { to: '', mst: '0107773186', from: '', field: 'person_import', rowKey: 'rk' },
    actor_username: 'admin',
    occurred_at: new Date('2026-12-10T03:00:00.000Z'),
    ...overrides,
  };
}

describe('admin logSources — mst (design 6.2)', () => {
  it('create, field origin, to import:ecus → Tự thêm MST 0107773186 từ dữ liệu nhập', async () => {
    const pool = createFakePool(() => ({
      rows: [mstRow({ payload: { to: 'import:ecus', mst: '0107773186', from: '', field: 'origin', rowKey: 'rk' } })],
      rowCount: 1,
    }));
    const mst = sourceById(buildLogSources({ pool }), 'mst');

    const items = await mst.fetchPage({ before: null, limit: 5, filters: {} });

    expect(items[0]).toMatchObject({
      id: 'mst:20',
      area: 'mst',
      areaLabel: 'Gán MST',
      summary: 'Tự thêm MST 0107773186 từ dữ liệu nhập',
    });
    expect(items[0].subject).toEqual({ label: 'MST 0107773186', href: '?tab=mst-hq&q=0107773186' });
  });

  it('create thuong → Thêm MST; update field person_import → Đổi người phụ trách nhập của MST', async () => {
    const pool = createFakePool(() => ({
      rows: [
        mstRow({ id: 21, event_type: 'create', payload: { to: 'Nguyen A', mst: '0101', from: '', field: 'person_export', rowKey: 'rk' } }),
        mstRow({ id: 22, event_type: 'update', payload: { to: 'Nguyen B', mst: '0101', from: 'Nguyen A', field: 'person_import', rowKey: 'rk' } }),
      ],
      rowCount: 2,
    }));
    const mst = sourceById(buildLogSources({ pool }), 'mst');

    const items = await mst.fetchPage({ before: null, limit: 5, filters: {} });

    expect(items[0].summary).toBe('Thêm MST 0101');
    expect(items[1].summary).toBe('Đổi người phụ trách nhập của MST 0101');
  });

  it('update/delete cac field khac: person_export, team, company, field la → thông tin', async () => {
    const pool = createFakePool(() => ({
      rows: [
        mstRow({ id: 23, event_type: 'update', payload: { to: 'x', mst: '0101', from: 'y', field: 'person_export', rowKey: 'rk' } }),
        mstRow({ id: 24, event_type: 'update', payload: { to: 'x', mst: '0101', from: 'y', field: 'team', rowKey: 'rk' } }),
        mstRow({ id: 25, event_type: 'update', payload: { to: 'x', mst: '0101', from: 'y', field: 'company', rowKey: 'rk' } }),
        mstRow({ id: 26, event_type: 'update', payload: { to: 'x', mst: '0101', from: 'y', field: 'note', rowKey: 'rk' } }),
        mstRow({ id: 27, event_type: 'delete', payload: { to: '', mst: '0101', from: 'Nguyen A', field: 'person_import', rowKey: 'rk' } }),
      ],
      rowCount: 5,
    }));
    const mst = sourceById(buildLogSources({ pool }), 'mst');

    const items = await mst.fetchPage({ before: null, limit: 8, filters: {} });

    expect(items[0].summary).toBe('Đổi người phụ trách xuất của MST 0101');
    expect(items[1].summary).toBe('Đổi tổ của MST 0101');
    expect(items[2].summary).toBe('Đổi tên doanh nghiệp của MST 0101');
    expect(items[3].summary).toBe('Đổi thông tin của MST 0101');
    expect(items[4].summary).toBe('Bỏ người phụ trách nhập của MST 0101');
  });
});

describe('admin logSources — agency (design 6.2)', () => {
  it('create/delete deu → Đổi đại lý hải quan của MST {tax_code} (tax_code lay tu cot row)', async () => {
    const pool = createFakePool(() => ({
      rows: [
        {
          id: 30,
          binding_id: 'b-1',
          tax_code: '0201234567',
          event_type: 'create',
          payload: { to: 'SG', from: '', field: 'agency' },
          actor_username: 'admin',
          occurred_at: new Date('2026-12-10T03:00:00.000Z'),
        },
      ],
      rowCount: 1,
    }));
    const agency = sourceById(buildLogSources({ pool }), 'agency');

    const items = await agency.fetchPage({ before: null, limit: 5, filters: {} });

    expect(items[0]).toMatchObject({
      id: 'agency:30',
      area: 'mst',
      areaLabel: 'Gán MST',
      summary: 'Đổi đại lý hải quan của MST 0201234567',
    });
    expect(items[0].subject).toEqual({ label: 'MST 0201234567', href: '?tab=mst-hq&q=0201234567' });
  });
});

// ——— team + rule sources (design 6.2) ———
function teamRow(overrides) {
  return {
    id: 40,
    event_type: 'member_moved',
    payload: { memberId: 'm-1', name: 'Nguyễn Thị Hằng', fromTeam: 'Tổ 1', toTeam: 'Tổ 2', from: '2026-12-01' },
    actor_username: 'admin',
    occurred_at: new Date('2026-12-10T03:00:00.000Z'),
    ...overrides,
  };
}

describe('admin logSources — team (design 6.2)', () => {
  it('member_moved → Chuyển Nguyễn Thị Hằng từ Tổ 1 sang Tổ 2, subject ten nguoi', async () => {
    const pool = createFakePool(() => ({ rows: [teamRow({})], rowCount: 1 }));
    const team = sourceById(buildLogSources({ pool }), 'team');

    const items = await team.fetchPage({ before: null, limit: 5, filters: {} });

    expect(items[0]).toMatchObject({
      id: 'team:40',
      area: 'teams',
      areaLabel: 'Tổ đội',
      summary: 'Chuyển Nguyễn Thị Hằng từ Tổ 1 sang Tổ 2',
    });
    expect(items[0].subject).toEqual({ label: 'Nguyễn Thị Hằng', href: '?tab=teams' });
  });

  it('member_added/left/removed/updated theo mau', async () => {
    const pool = createFakePool(() => ({
      rows: [
        teamRow({ id: 41, event_type: 'member_added', payload: { memberId: 'm-2', name: 'Trần A', teamId: 't-1', teamName: 'Tổ 3' } }),
        teamRow({ id: 42, event_type: 'member_left', payload: { memberId: 'm-2', name: 'Trần A', teamName: 'Tổ 3', from: '2026-12-01' } }),
        teamRow({ id: 43, event_type: 'member_removed', payload: { memberId: 'm-2', name: 'Trần A', teamName: 'Tổ 3' } }),
        teamRow({ id: 44, event_type: 'member_updated', payload: { memberId: 'm-2', name: 'Trần A', changes: [{ field: 'name', from: 'a', to: 'b' }] } }),
      ],
      rowCount: 4,
    }));
    const team = sourceById(buildLogSources({ pool }), 'team');

    const items = await team.fetchPage({ before: null, limit: 8, filters: {} });

    expect(items[0].summary).toBe('Thêm Trần A vào Tổ 3');
    expect(items[1].summary).toBe('Cho Trần A nghỉ');
    expect(items[2].summary).toBe('Xóa Trần A khỏi Tổ 3');
    expect(items[3].summary).toBe('Sửa thông tin Trần A');
  });

  it('lead_changed/team_created/team_removed va fallback', async () => {
    const pool = createFakePool(() => ({
      rows: [
        teamRow({ id: 45, event_type: 'lead_changed', payload: { teamId: 't-1', teamName: 'Tổ 5', from: 'A', to: 'B' } }),
        teamRow({ id: 46, event_type: 'team_created', payload: { teamId: 't-6', name: 'Tổ 6', kind: 'main' } }),
        teamRow({ id: 47, event_type: 'team_removed', payload: { teamId: 't-6', name: 'Tổ 6' } }),
        teamRow({ id: 48, event_type: 'something_else', payload: {} }),
      ],
      rowCount: 4,
    }));
    const team = sourceById(buildLogSources({ pool }), 'team');

    const items = await team.fetchPage({ before: null, limit: 8, filters: {} });

    expect(items[0].summary).toBe('Đổi trưởng tổ Tổ 5');
    expect(items[0].subject).toEqual({ label: 'Tổ 5', href: '?tab=teams' });
    expect(items[1].summary).toBe('Tạo tổ Tổ 6');
    expect(items[2].summary).toBe('Xóa tổ Tổ 6');
    expect(items[3].summary).toBe('Thay đổi tổ đội');
  });
});

describe('admin logSources — rule (design 6.2)', () => {
  it('save, name Rule v2, version 80 → Lưu bộ quy tắc Rule v2, phiên bản 80', async () => {
    const pool = createFakePool(() => ({
      rows: [
        {
          id: 50,
          rule_key: 'kpi-rules',
          rule_version: 80,
          name: 'Rule v2',
          action: 'save',
          actor_username: 'admin',
          saved_at: new Date('2026-12-10T03:00:00.000Z'),
        },
      ],
      rowCount: 1,
    }));
    const rule = sourceById(buildLogSources({ pool }), 'rule');

    const items = await rule.fetchPage({ before: null, limit: 5, filters: {} });

    expect(items[0]).toMatchObject({
      id: 'rule:50',
      area: 'rules',
      areaLabel: 'Quy tắc KPI',
      summary: 'Lưu bộ quy tắc Rule v2, phiên bản 80',
      at: '2026-12-10T03:00:00.000Z',
    });
    expect(items[0].subject).toEqual({ label: 'Bộ quy tắc Rule v2', href: '?tab=rules' });
  });

  it('restore va restore_collection theo mau', async () => {
    const pool = createFakePool(() => ({
      rows: [
        { id: 51, rule_key: 'kpi-rules', rule_version: 79, name: 'Rule v2', action: 'restore', actor_username: 'admin', saved_at: new Date('2026-12-10T03:00:00.000Z') },
        { id: 52, rule_key: 'kpi-rules', rule_version: 1, name: 'Rule v2', action: 'restore_collection', actor_username: 'admin', saved_at: new Date('2026-12-10T03:00:00.000Z') },
      ],
      rowCount: 2,
    }));
    const rule = sourceById(buildLogSources({ pool }), 'rule');

    const items = await rule.fetchPage({ before: null, limit: 5, filters: {} });

    expect(items[0].summary).toBe('Khôi phục bộ quy tắc Rule v2 về phiên bản 79');
    expect(items[1].summary).toBe('Khôi phục toàn bộ bộ quy tắc');
  });
});

// ——— job + export + slip sources (design 6.2) ———
describe('admin logSources — job (design 6.2)', () => {
  it('file completed → Nhập file tk-12.xlsx: thêm 42, cập nhật 6; subject Lịch sử nhập', async () => {
    const pool = createFakePool(() => ({
      rows: [
        {
          id: 'job-1',
          status: 'completed',
          actor: 'admin',
          source: 'file',
          file_name: 'tk-12.xlsx',
          range_from: '2026-12-01',
          range_to: '2026-12-31',
          finished_at: new Date('2026-12-10T03:00:00.000Z'),
          updated_at: new Date('2026-12-10T03:00:00.000Z'),
          result_jsonb: { imported: 42, updated: 6, skipped: 1 },
          error_jsonb: null,
        },
      ],
      rowCount: 1,
    }));
    const job = sourceById(buildLogSources({ pool }), 'job');

    const items = await job.fetchPage({ before: null, limit: 5, filters: {} });

    expect(items[0]).toMatchObject({
      id: 'job:job-1',
      area: 'import',
      areaLabel: 'Nhập dữ liệu',
      summary: 'Nhập file tk-12.xlsx: thêm 42, cập nhật 6',
      actor: 'admin',
    });
    expect(items[0].subject).toEqual({ label: 'Lịch sử nhập', href: '?tab=import&importTab=history' });
  });

  it('ECUS failed → Đồng bộ ECUS lỗi; file failed co ten file; chi lay completed/failed', async () => {
    const pool = createFakePool(() => ({
      rows: [
        {
          id: 'job-2',
          status: 'failed',
          actor: 'ecus-bridge-service',
          source: 'ecus',
          file_name: '',
          range_from: '',
          range_to: '',
          finished_at: null,
          updated_at: new Date('2026-12-10T04:00:00.000Z'),
          result_jsonb: null,
          error_jsonb: { message: 'timeout' },
        },
      ],
      rowCount: 1,
    }));
    const job = sourceById(buildLogSources({ pool }), 'job');

    const items = await job.fetchPage({ before: null, limit: 5, filters: {} });

    expect(items[0].summary).toBe('Đồng bộ ECUS lỗi');
    // finished_at null -> dung updated_at
    expect(items[0].at).toBe('2026-12-10T04:00:00.000Z');
    // actor he thong
    expect(items[0].actorName).toBe('Hệ thống');

    const [sql] = pool.calls[0];
    expect(sql).toMatch(/status IN \('completed', 'failed'\)/);
  });

  it('ECUS completed → Đồng bộ ECUS: thêm X, cập nhật Y', async () => {
    const pool = createFakePool(() => ({
      rows: [
        {
          id: 'job-3',
          status: 'completed',
          actor: 'admin',
          source: 'ecus',
          file_name: '',
          range_from: '',
          range_to: '',
          finished_at: new Date('2026-12-10T05:00:00.000Z'),
          updated_at: new Date('2026-12-10T05:00:00.000Z'),
          result_jsonb: { imported: 3, updated: 10 },
          error_jsonb: null,
        },
      ],
      rowCount: 1,
    }));
    const job = sourceById(buildLogSources({ pool }), 'job');

    const items = await job.fetchPage({ before: null, limit: 5, filters: {} });

    expect(items[0].summary).toBe('Đồng bộ ECUS: thêm 3, cập nhật 10');
  });
});

describe('admin logSources — export (design 6.2)', () => {
  function exportProjection(entries) {
    return {
      rows: [
        {
          projection_key: 'kpi_reporting_export_audit_v1',
          payload: { views: 1, entries, version: 1 },
        },
      ],
      rowCount: 1,
    };
  }

  it('entry filename bao-cao.xlsx → Xuất Excel bao-cao.xlsx, subject Báo cáo KPI', async () => {
    const pool = createFakePool((sql) => (/reporting_projections/.test(sql) ? exportProjection([
      {
        id: 'exp-1',
        createdAt: '2026-12-10T03:00:00.000Z',
        issuedAt: '2026-12-10T03:00:01.000Z',
        username: 'demo.creator',
        displayName: 'Demo',
        role: 'staff',
        reportKind: 'kpi',
        filename: 'bao-cao.xlsx',
        signature: 'sig',
        shortSignature: '5EC36BB9D7F37226',
        filterSummary: '',
        filters: {},
        ipAddress: '127.0.0.1',
        requestId: 'r1',
        userAgent: 'Mozilla',
      },
    ]) : { rows: [], rowCount: 0 }));
    const exportSource = sourceById(buildLogSources({ pool }), 'export');

    const items = await exportSource.fetchPage({ before: null, limit: 5, filters: {} });

    expect(items[0]).toMatchObject({
      id: 'export:exp-1',
      area: 'export',
      areaLabel: 'Xuất báo cáo',
      summary: 'Xuất Excel bao-cao.xlsx',
      actor: 'demo.creator',
      at: '2026-12-10T03:00:00.000Z',
    });
    expect(items[0].subject).toEqual({ label: 'Báo cáo KPI', href: '?tab=reports' });
  });

  it('moi nhat truoc, toi da limit, loc cursor trong bo nho', async () => {
    const entries = [
      { id: 'e1', createdAt: '2026-12-10T01:00:00.000Z', username: 'a', filename: 'a.xlsx' },
      { id: 'e2', createdAt: '2026-12-10T03:00:00.000Z', username: 'a', filename: 'b.xlsx' },
      { id: 'e3', createdAt: '2026-12-10T02:00:00.000Z', username: 'a', filename: 'c.xlsx' },
    ];
    const pool = createFakePool((sql) => (/reporting_projections/.test(sql) ? exportProjection(entries) : { rows: [], rowCount: 0 }));
    const exportSource = sourceById(buildLogSources({ pool }), 'export');

    const page1 = await exportSource.fetchPage({ before: null, limit: 2, filters: {} });
    expect(page1.map((item) => item.id)).toEqual(['export:e2', 'export:e3']);

    const page2 = await exportSource.fetchPage({
      before: { at: '2026-12-10T02:00:00.000Z', id: 'export:e3' },
      limit: 2,
      filters: {},
    });
    expect(page2.map((item) => item.id)).toEqual(['export:e1']);
  });
});

describe('admin logSources — slip (design 6.2)', () => {
  function adjustmentRow(history, overrides) {
    return {
      rows: [
        {
          id: 'adj-1',
          month_start: new Date('2026-09-30T17:00:00.000Z'),
          staff_name_snapshot: 'Ngô Thùy Hương',
          history_jsonb: history,
          ...overrides,
        },
      ],
      rowCount: 1,
    };
  }

  it('status.approved → Duyệt phiếu điểm của Ngô Thùy Hương; id slip:<adjustment id>:<history id>', async () => {
    const pool = createFakePool((sql) => (/kpi_adjustments/.test(sql)
      ? adjustmentRow([{ id: 'h-1', ts: '2026-12-10T03:00:00.000Z', actor: 'admin', action: 'status.approved', detail: '' }])
      : { rows: [], rowCount: 0 }));
    const slip = sourceById(buildLogSources({ pool }), 'slip');

    const items = await slip.fetchPage({ before: null, limit: 5, filters: {} });

    expect(items[0]).toMatchObject({
      id: 'slip:adj-1:h-1',
      area: 'adjustments',
      areaLabel: 'Điểm cộng trừ',
      summary: 'Duyệt phiếu điểm của Ngô Thùy Hương',
      actor: 'admin',
    });
  });

  it('subject Phiếu điểm tháng theo gio VN tu month_start UTC', async () => {
    const pool = createFakePool((sql) => (/kpi_adjustments/.test(sql)
      ? adjustmentRow([{ id: 'h-1', ts: '2026-12-10T03:00:00.000Z', actor: 'admin', action: 'create', detail: '' }])
      : { rows: [], rowCount: 0 }));
    const slip = sourceById(buildLogSources({ pool }), 'slip');

    const items = await slip.fetchPage({ before: null, limit: 5, filters: {} });

    // month_start 2026-09-30T17:00Z = 2026-10-01 00:00 gio VN -> thang 10/2026
    expect(items[0].subject).toEqual({ label: 'Phiếu điểm tháng 10/2026', href: '?tab=adjustments&month=2026-10' });
    expect(items[0].summary).toBe('Tạo phiếu điểm cho Ngô Thùy Hương');
  });

  it('update/delete/status.rejected/status.pending theo mau; nhieu phan tu lich su thanh nhieu muc', async () => {
    const pool = createFakePool((sql) => (/kpi_adjustments/.test(sql)
      ? adjustmentRow([
        { id: 'h-1', ts: '2026-12-10T01:00:00.000Z', actor: 'a', action: 'update', detail: '' },
        { id: 'h-2', ts: '2026-12-10T02:00:00.000Z', actor: 'a', action: 'delete', detail: '' },
        { id: 'h-3', ts: '2026-12-10T03:00:00.000Z', actor: 'a', action: 'status.rejected', detail: '' },
        { id: 'h-4', ts: '2026-12-10T04:00:00.000Z', actor: 'a', action: 'status.pending', detail: '' },
      ])
      : { rows: [], rowCount: 0 }));
    const slip = sourceById(buildLogSources({ pool }), 'slip');

    const items = await slip.fetchPage({ before: null, limit: 6, filters: {} });

    expect(items).toHaveLength(4);
    expect(items.map((item) => item.summary)).toEqual([
      'Chuyển phiếu điểm của Ngô Thùy Hương về chờ duyệt',
      'Từ chối phiếu điểm của Ngô Thùy Hương',
      'Xóa phiếu điểm của Ngô Thùy Hương',
      'Sửa phiếu điểm của Ngô Thùy Hương',
    ]);
  });
});
