import { describe, expect, it } from 'vitest';
import {
  buildProductionRoster,
  createNameResolver,
  foldName,
  mapAccount,
  mapAdjustment,
  mapCustomsChannel,
  mapDeclarationHistory,
  mapDeclarationOverrides,
  mapMstHistoryEntry,
  mapMstRow,
  mapTeamName,
  normalizeMstPeriods,
  splitAliases,
} from '../../scripts/migrate-v3/mapping.mjs';

describe('normalizeMstPeriods', () => {
  const row = (mst, from, to) => ({ mst, company: '', person_import: '', person_export: '', team: '', effective_from: from, effective_to: to, status: '' });

  it('giai đoạn cũ dính hoặc chồng giai đoạn mới thì kết thúc trước ngày giai đoạn mới bắt đầu', () => {
    const { rows, adjusted } = normalizeMstPeriods([
      row('01', '2025-10-29', ''),
      row('01', '2025-10-02', '2025-10-29'),
      row('02', '', ''),
      row('02', '2026-01-01', ''),
      row('03', '2026-01-01', '2026-01-31'),
      row('03', '2026-02-01', ''),
    ]);
    expect(rows.filter((entry) => entry.mst === '01').map((entry) => [entry.effective_from, entry.effective_to])).toEqual([['2025-10-02', '2025-10-28'], ['2025-10-29', '']]);
    expect(rows.filter((entry) => entry.mst === '02').map((entry) => [entry.effective_from, entry.effective_to])).toEqual([['', '2025-12-31'], ['2026-01-01', '']]);
    expect(rows.filter((entry) => entry.mst === '03').map((entry) => [entry.effective_from, entry.effective_to])).toEqual([['2026-01-01', '2026-01-31'], ['2026-02-01', '']]);
    expect(adjusted).toEqual([
      { mst: '01', from: '2025-10-02', to: '2025-10-29', newTo: '2025-10-28' },
      { mst: '02', from: '', to: '', newTo: '2025-12-31' },
    ]);
  });
});

const TEAMS = [
  { id: 't1', legacyTeamId: 'team-to-1', name: 'Tổ 1', kind: 'team', sortOrder: 1, active: 1, leadMemberKey: 'team-to-1-minh' },
  { id: 't3', legacyTeamId: 'team-to-3', name: 'Tổ 3', kind: 'team', sortOrder: 3, active: 1, leadMemberKey: 'team-to-3-hoc' },
  { id: 'tx', legacyTeamId: 'team-quan-ly', name: 'Quản Lý', kind: 'team', sortOrder: 4, active: 0, leadMemberKey: '' },
];
const MEMBERS = [
  { id: 'm1', teamId: 't1', legacyMemberId: 'team-to-1-minh', fullName: 'Trần Văn Minh', aliases: [], leftOn: null, active: 1, sortOrder: 0 },
  { id: 'm2', teamId: 't1', legacyMemberId: 'team-to-1-ha', fullName: 'Đặng Thu Hà', aliases: ['Hà bé'], leftOn: null, active: 1, sortOrder: 1 },
  { id: 'm3', teamId: 't3', legacyMemberId: 'team-to-3-hoc', fullName: 'Nguyễn Văn Học', aliases: ['Mr Học, Học'], leftOn: null, active: 1, sortOrder: 0 },
  { id: 'm4', teamId: 't3', legacyMemberId: 'team-to-3-hung', fullName: 'Trần Quang Hưng', aliases: ['Quang Hưng'], leftOn: '2026-08-01', active: 0, sortOrder: 2 },
];
const NAME_MAP = { 'Học': 'Nguyễn Văn Học', 'Hưng': 'Trần Quang Hưng', 'Hà Bé': 'Đặng Thu Hà' };
const DEPARTED = [{ fullName: 'Hà My', teamName: 'Tổ 1', leftOn: '2026-06-01', legacyMemberId: 'team-to-1-ha-my' }];

const roster = () =>
  buildProductionRoster({
    testTeams: TEAMS.map((team) => ({ ...team })),
    testMembers: MEMBERS.map((member) => ({ ...member })),
    nameMap: NAME_MAP,
    departedExtras: DEPARTED,
  });

describe('buildProductionRoster', () => {
  it('bỏ nhân viên giả, bỏ tổ rỗng đã tắt, bỏ trưởng tổ là người giả', () => {
    const { teams, members, warnings } = roster();
    expect(members.map((member) => member.fullName)).not.toContain('Trần Văn Minh');
    expect(teams.map((team) => team.name)).toEqual(['Tổ 1', 'Tổ 3']);
    expect(teams[0].leadMemberKey).toBe('');
    expect(warnings.join(' ')).toContain('Trưởng tổ Tổ 1');
  });

  it('tách alias gộp bằng dấu phẩy và thêm tên tắt v3 làm alias', () => {
    const { members } = roster();
    const hoc = members.find((member) => member.fullName === 'Nguyễn Văn Học');
    expect(hoc.aliases).toEqual(['Mr Học', 'Học']);
    const hung = members.find((member) => member.fullName === 'Trần Quang Hưng');
    expect(hung.aliases).toEqual(['Quang Hưng', 'Hưng']);
    const ha = members.find((member) => member.fullName === 'Đặng Thu Hà');
    expect(ha.aliases).toEqual(['Hà bé']);
  });

  it('thêm người v3 chưa có như người đã nghỉ; khoảng tổ kết thúc trước ngày nghỉ', () => {
    const { members, memberships } = roster();
    expect(members.find((member) => member.fullName === 'Hà My')).toMatchObject({ teamId: 't1', active: 0, leftOn: '2026-06-01' });
    expect(memberships.find((entry) => entry.legacyMemberId === 'team-to-3-hung')).toEqual({ legacyMemberId: 'team-to-3-hung', teamId: 't3', from: null, to: '2026-07-31' });
    expect(memberships.find((entry) => entry.legacyMemberId === 'team-to-3-hoc').to).toBeNull();
  });
});

describe('createNameResolver', () => {
  it('đổi tên tắt và tên gọi khác sang họ tên; không khớp thì giữ và đếm', () => {
    const resolve = createNameResolver(roster().members, NAME_MAP);
    expect(resolve('Học')).toBe('Nguyễn Văn Học');
    expect(resolve('Hà Bé')).toBe('Đặng Thu Hà');
    expect(resolve('hà bé')).toBe('Đặng Thu Hà');
    expect(resolve('  Hưng ')).toBe('Trần Quang Hưng');
    expect(resolve('Nguyễn Văn Học')).toBe('Nguyễn Văn Học');
    expect(resolve('Vô danh')).toBe('Vô danh');
    expect(resolve('')).toBe('');
    expect(resolve.unknown.get('Vô danh')).toBe(1);
  });
});

describe('ánh xạ trường', () => {
  const resolveName = createNameResolver(roster().members, NAME_MAP);

  it('foldName, splitAliases, mapTeamName, mapCustomsChannel', () => {
    expect(foldName(' Đặng  Thu Hà ')).toBe('dang thu ha');
    expect(splitAliases(['Mr Học, Học', 'học'])).toEqual(['Mr Học', 'Học']);
    expect(mapTeamName('Team 3')).toBe('Tổ 3');
    expect(mapTeamName('Thúy Hà')).toBe('Quản lý');
    expect(mapTeamName('Vô danh')).toBe('Vô danh');
    expect(mapCustomsChannel('Luồng Xanh')).toBe('xanh');
    expect(mapCustomsChannel('Luồng vàng')).toBe('vang');
    expect(mapCustomsChannel('Luồng đỏ')).toBe('do');
    expect(mapCustomsChannel('')).toBe('');
  });

  it('tờ khai: tên/tổ đổi, giấy phép nhập tay thắng, mã bị loại giữ cờ, phân luồng, đã rà soát/đã xoá', () => {
    const row = {
      nhan_vien: 'Học', team: 'Team 3', licenses: 1, licenseManualCount: 0,
      licenseSourceCodes: ['hdgc'], licenseExcludedCodes: ['HDGC'], licenseCodes: [],
      agency: '', dai_ly: '', agents: ['HANSOL', 'IUM'], co_line_count: '3', phan_luong: 'Luồng đỏ', ma_hq: '18a3',
      isExport: false, reviewed: true, reviewed_at: '2025-10-24T10:05:07.380Z', reviewed_by: 'admin',
      deleted_at: '2025-10-24T10:07:08.926Z', deleted_by: 'admin',
    };
    const { overrides, review, deleted } = mapDeclarationOverrides(row, { resolveName });
    expect(overrides).toMatchObject({
      staff_name_snapshot: 'Nguyễn Văn Học', team_name_snapshot: 'Tổ 3', agency_text: 'HANSOL, IUM',
      licenseSourceCodes: ['HDGC'], licenseExcludedCodes: ['HDGC'], licenseCodes: [], license_count: 0,
      co_line_count: 3, customs_channel: 'do', customs_office_code: '18A3', is_export: false,
    });
    expect(review).toEqual({ reviewedAt: '2025-10-24T10:05:07.380Z', reviewedBy: 'admin' });
    expect(deleted).toEqual({ at: '2025-10-24T10:07:08.926Z', by: 'admin' });
  });

  it('tờ khai không có số nhập tay thì dùng số giấy phép; không đặt is_export khi v3 không có', () => {
    const { overrides, review, deleted } = mapDeclarationOverrides({ nhan_vien: '', licenses: 2, licenseCodes: ['ZB02', 'ZB03'] }, { resolveName });
    expect(overrides.license_count).toBe(2);
    expect(overrides.licenseSourceCodes).toEqual(['ZB02', 'ZB03']);
    expect(overrides.licenseCodes).toEqual(['ZB02', 'ZB03']);
    expect('is_export' in overrides).toBe(false);
    expect(review).toBeNull();
    expect(deleted).toBeNull();
  });

  it('phân công MST và lịch sử MST đổi tên người', () => {
    expect(mapMstRow({ mst: '0100-100512', company: 'A', person_import: 'Học', person_export: 'Hưng', team: 'Team 3', effective_from: '2026-10-01', effective_to: '', status: 'x' }, { resolveName }))
      .toEqual({ mst: '0100100512', company: 'A', person_import: 'Nguyễn Văn Học', person_export: 'Trần Quang Hưng', team: 'Tổ 3', effective_from: '2026-10-01', effective_to: '', status: 'x' });
    const event = mapMstHistoryEntry({ mst: '01', field: 'person_import', from: '', to: 'Học', actor: 'admin', timestamp: '2026-12-07T02:20:09.197Z', rowKey: '01__2026-09-01__', type: 'create' }, { resolveName });
    expect(event).toMatchObject({ eventType: 'create', taxCode: '01', actor: 'admin', payload: { field: 'person_import', to: 'Nguyễn Văn Học', source: 'v3' } });
  });

  it('phiếu điểm: giữ số liệu, đổi tên/tổ, lấy người/ngày từ chối từ lịch sử', () => {
    const slip = {
      id: 'adj-1', category: 'co_correction', staffName: 'Học', teamName: 'Team 3', month: '2026-11', quantity: 18, unitPoints: 1.5, totalPoints: 27,
      references: ['1', ''], note: '', status: 'rejected', createdAt: '2026-12-15T02:25:43.268Z', createdBy: 'nv.hoc',
      history: [{ ts: '2026-12-15T03:00:00.000Z', actor: 'admin', action: 'status.rejected' }],
    };
    expect(mapAdjustment(slip, { resolveName })).toMatchObject({
      id: 'adj-1', month: '2026-11', staffName: 'Nguyễn Văn Học', teamName: 'Tổ 3', totalPoints: 27, references: ['1'],
      status: 'rejected', rejectedAt: '2026-12-15T03:00:00.000Z', rejectedBy: 'admin', updatedAt: '2026-12-15T02:25:43.268Z', version: 1,
    });
  });

  it('tài khoản: gắn đúng mã người và mã tổ mới', () => {
    const { members, teams } = roster();
    const out = mapAccount({ username: 'lead.hoc', memberName: 'Học', memberId: 'team-3-hoc', teamName: 'Team 3', teamId: 'team-3' }, { resolveName, members, teams });
    expect(out).toMatchObject({ memberName: 'Nguyễn Văn Học', memberId: 'team-to-3-hoc', teamName: 'Tổ 3', teamId: 'team-to-3' });
    expect(mapAccount({ username: 'admin' }, { resolveName, members, teams })).toEqual({ username: 'admin' });
  });

  it('lịch sử tờ khai: đổi tên trong thay đổi nhân viên/tổ', () => {
    const events = mapDeclarationHistory({ rows: { '1_': [{ ts: 't', actor: 'admin', changes: [{ field: 'nhan_vien', before: 'Học', after: '' }, { field: 'licenses', before: '1', after: '0' }] }] } }, { resolveName });
    expect(events).toEqual([{ key: '1_', actor: 'admin', occurredAt: 't', payload: { key: '1_', changes: [{ field: 'nhan_vien', before: 'Nguyễn Văn Học', after: '' }, { field: 'licenses', before: '1', after: '0' }], source: 'v3' } }]);
  });
});
