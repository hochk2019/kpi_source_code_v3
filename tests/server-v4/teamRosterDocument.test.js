import { describe, expect, it } from 'vitest';

import { normalizeTeamRoster } from '../../server-v4/src/modules/teams/teamRosterDocument.ts';

describe('normalizeTeamRoster (team-roster-upgrade 5.1)', () => {
  it('giu cac truong mo rong hop le cua design muc 2', () => {
    const out = normalizeTeamRoster({
      version: 1,
      revision: 12,
      teams: [
        {
          id: 'team-to-1',
          name: 'Tổ 1',
          leadMemberId: 'huong',
          members: [{ id: 'huong', name: 'Nguyễn Thị Hương', aliases: ['Huong NT'], notes: 'x' }],
        },
      ],
      departed: [{ id: 'bao', name: 'Bảo', leftOn: '2026-10-01', lastTeamId: 'team-to-1', aliases: ['Bao KV'] }],
      formerTeams: [{ id: 'team-to-9', name: 'Tổ cũ' }],
      memberships: [{ memberId: 'huong', teamId: 'team-to-1', from: null, to: '2026-11-30' }],
    });

    expect(out.revision).toBe(12);
    expect(out.teams[0].leadMemberId).toBe('huong');
    expect(out.teams[0].members[0].aliases).toEqual(['Huong NT']);
    expect(out.departed).toEqual([
      { id: 'bao', name: 'Bảo', leftOn: '2026-10-01', lastTeamId: 'team-to-1', aliases: ['Bao KV'] },
    ]);
    expect(out.formerTeams).toEqual([{ id: 'team-to-9', name: 'Tổ cũ' }]);
    expect(out.memberships).toEqual([{ memberId: 'huong', teamId: 'team-to-1', from: null, to: '2026-11-30' }]);
  });

  it('tai lieu cua hom nay ra dung cac khoa cua hom nay', () => {
    const out = normalizeTeamRoster({
      version: 1,
      teams: [{ id: 'team-a', name: 'Tổ A', members: [{ id: 'm1', name: 'Nguyễn A' }] }],
    });

    expect(Object.keys(out)).toEqual(['version', 'teams']);
    expect(Object.keys(out.teams[0])).toEqual(['id', 'name', 'members']);
    expect(out.teams[0].members[0]).toEqual({ id: 'm1', name: 'Nguyễn A' });
  });

  it('membership co ngay khong ton tai bi bo', () => {
    const out = normalizeTeamRoster({
      version: 1,
      teams: [{ id: 'team-a', name: 'Tổ A', members: [{ id: 'm1', name: 'Nguyễn A' }] }],
      memberships: [
        { memberId: 'm1', teamId: 'team-a', from: '2026-02-30', to: null },
        { memberId: 'm1', teamId: 'team-a', from: '2026-02-01', to: null },
        { memberId: '', teamId: 'team-a', from: null, to: null },
      ],
    });

    expect(out.memberships).toEqual([{ memberId: 'm1', teamId: 'team-a', from: '2026-02-01', to: null }]);
  });

  it('revision am hoac khong nguyen bi bo, revision 0 duoc giu', () => {
    const base = { version: 1, teams: [{ id: 'team-a', name: 'Tổ A', members: [{ id: 'm1', name: 'Nguyễn A' }] }] };
    expect('revision' in normalizeTeamRoster({ ...base, revision: -1 })).toBe(false);
    expect('revision' in normalizeTeamRoster({ ...base, revision: 1.5 })).toBe(false);
    expect(normalizeTeamRoster({ ...base, revision: 0 }).revision).toBe(0);
  });

  it('aliases: bo trong, bo trung ten chinh, bo trung nhau theo khoa', () => {
    const out = normalizeTeamRoster({
      version: 1,
      teams: [
        {
          id: 'team-a', name: 'Tổ A',
          members: [{ id: 'm1', name: 'Trần Văn Minh', aliases: ['Minh TV', 'minh tv', '', 'Trần Văn Minh'] }],
        },
      ],
    });

    expect(out.teams[0].members[0].aliases).toEqual(['Minh TV']);
  });

  it('khong them khoa aliases khi mang trong, khong them leadMemberId khi trong', () => {
    const out = normalizeTeamRoster({
      version: 1,
      teams: [
        { id: 'team-a', name: 'Tổ A', leadMemberId: '  ', members: [{ id: 'm1', name: 'Nguyễn A', aliases: [] }] },
      ],
    });

    expect('leadMemberId' in out.teams[0]).toBe(false);
    expect('aliases' in out.teams[0].members[0]).toBe(false);
  });
});

describe('normalizeTeamRoster — kind nhóm quản lý (manager-dates 3.2)', () => {
  it('giữ kind management trên teams và formerTeams, team thường không có key kind', () => {
    const out = normalizeTeamRoster({
      version: 1,
      teams: [
        { id: 'team-ban-quan-ly', name: 'Ban quản lý', kind: 'management', members: [] },
        { id: 'team-to-1', name: 'Tổ 1', members: [] },
      ],
      formerTeams: [
        { id: 't9', name: 'Quản lý cũ', kind: 'management' },
        { id: 't8', name: 'Tổ cũ' },
      ],
    });
    expect(out.teams[0].kind).toBe('management');
    expect('kind' in out.teams[1]).toBe(false);
    expect(out.formerTeams[0]).toEqual({ id: 't9', name: 'Quản lý cũ', kind: 'management' });
    expect('kind' in out.formerTeams[1]).toBe(false);
  });
});
