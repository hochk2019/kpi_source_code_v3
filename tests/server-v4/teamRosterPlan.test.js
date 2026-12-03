// Tests cho server-v4/src/modules/teams/teamRosterPlan.ts — spec team-roster-upgrade, design mục 4.
// Bảng 34 hàng của mục 4.4: mỗi hàng một test, fixture S với today '2026-12-03'.

import { describe, expect, it } from 'vitest';

import { applyTeamCommand, TeamPlanError, toRosterDocument } from '../../server-v4/src/modules/teams/teamRosterPlan.ts';

const makeS = () => ({
  teams: [
    { id: 'team-to-1', name: 'Tổ 1', active: true, leadMemberId: 'huong' },
    { id: 'team-to-2', name: 'Tổ 2', active: true, leadMemberId: null },
  ],
  members: [
    { id: 'huong', name: 'Nguyễn Thị Hương', notes: '', aliases: ['Huong NT'], active: true, teamId: 'team-to-1', leftOn: null },
    { id: 'minh', name: 'Trần Văn Minh', notes: '', aliases: [], active: true, teamId: 'team-to-1', leftOn: null },
    { id: 'tuan', name: 'Tuấn', notes: '', aliases: [], active: true, teamId: 'team-to-2', leftOn: null },
    { id: 'bao', name: 'Bảo', notes: '', aliases: [], active: false, teamId: 'team-to-1', leftOn: '2026-10-01' },
  ],
  memberships: [
    { memberId: 'huong', teamId: 'team-to-1', from: null, to: null },
    { memberId: 'minh', teamId: 'team-to-1', from: null, to: null },
    { memberId: 'tuan', teamId: 'team-to-2', from: '2026-06-01', to: null },
    { memberId: 'bao', teamId: 'team-to-1', from: null, to: '2026-09-30' },
  ],
});

const CTX = { today: '2026-12-03' };

const run = (state, command) => applyTeamCommand(state, command, CTX);

const expectError = (state, command, code, statusCode, messageContains) => {
  let caught = null;
  try {
    run(state, command);
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(TeamPlanError);
  expect(caught.code).toBe(code);
  expect(caught.statusCode).toBe(statusCode);
  if (messageContains) expect(caught.message).toContain(messageContains);
};

const periodsOf = (state, memberId) =>
  state.memberships
    .filter((p) => p.memberId === memberId)
    .map(({ teamId, from, to }) => ({ teamId, from, to }));

describe('applyTeamCommand — tổ', () => {
  it('1. createTeam Tổ 3: id team-to-3, active, không lead, event team_created', () => {
    const result = run(makeS(), { type: 'createTeam', name: 'Tổ 3' });
    expect(result.state.teams[2]).toEqual({ id: 'team-to-3', name: 'Tổ 3', active: true, leadMemberId: null });
    expect(result.events).toEqual([{ type: 'team_created', payload: { teamId: 'team-to-3', name: 'Tổ 3' } }]);
    expect(result.effects).toEqual([]);
  });

  it('2. createTeam trùng tên (khác hoa thường, thừa khoảng trắng): team_name_taken', () => {
    expectError(makeS(), { type: 'createTeam', name: ' tổ  1 ' }, 'team_name_taken', 409, 'Đã có tổ tên Tổ 1.');
  });

  it('3. createTeam tên rỗng: invalid_name', () => {
    expectError(makeS(), { type: 'createTeam', name: '' }, 'invalid_name', 400, 'Tên không được để trống');
  });

  it('4. renameTeam team-to-1 thành Tổ A: đổi tên, event + effect renameTeam', () => {
    const result = run(makeS(), { type: 'renameTeam', teamId: 'team-to-1', name: 'Tổ A' });
    expect(result.state.teams[0].name).toBe('Tổ A');
    expect(result.events).toEqual([{ type: 'team_renamed', payload: { teamId: 'team-to-1', from: 'Tổ 1', to: 'Tổ A' } }]);
    expect(result.effects).toEqual([{ type: 'renameTeam', teamId: 'team-to-1', from: 'Tổ 1', to: 'Tổ A' }]);
  });

  it('5. renameTeam thành tên tổ khác: team_name_taken', () => {
    expectError(makeS(), { type: 'renameTeam', teamId: 'team-to-1', name: 'Tổ 2' }, 'team_name_taken', 409);
  });

  it('6. reorderTeams đảo thứ tự: event teams_reordered với tên theo thứ tự mới', () => {
    const result = run(makeS(), { type: 'reorderTeams', teamIds: ['team-to-2', 'team-to-1'] });
    expect(result.state.teams.map((t) => t.id)).toEqual(['team-to-2', 'team-to-1']);
    expect(result.events).toEqual([{ type: 'teams_reordered', payload: { order: ['Tổ 2', 'Tổ 1'] } }]);
  });

  it('7. reorderTeams thiếu tổ: invalid_order', () => {
    expectError(makeS(), { type: 'reorderTeams', teamIds: ['team-to-2'] }, 'invalid_order', 400);
  });

  it('8. removeTeam tổ còn người: team_not_empty với số người trong câu báo', () => {
    expectError(makeS(), { type: 'removeTeam', teamId: 'team-to-2' }, 'team_not_empty', 409, 'Tổ 2 còn 1 nhân viên');
  });

  it('9. setTeamLead team-to-2 tuan: đặt lead, event lead_changed', () => {
    const result = run(makeS(), { type: 'setTeamLead', teamId: 'team-to-2', memberId: 'tuan' });
    expect(result.state.teams[1].leadMemberId).toBe('tuan');
    expect(result.events).toEqual([
      { type: 'lead_changed', payload: { teamId: 'team-to-2', teamName: 'Tổ 2', from: '', to: 'Tuấn' } },
    ]);
  });

  it('10. setTeamLead người không ở tổ đó: lead_not_in_team', () => {
    expectError(makeS(), { type: 'setTeamLead', teamId: 'team-to-2', memberId: 'minh' }, 'lead_not_in_team', 409);
  });
});

describe('applyTeamCommand — thêm/sửa nhân viên', () => {
  it('11. addMember Lê Văn An: id team-to-2-le-van-an, period từ đầu, event member_added', () => {
    const result = run(makeS(), { type: 'addMember', teamId: 'team-to-2', name: 'Lê Văn An' });
    const added = result.state.members.find((m) => m.name === 'Lê Văn An');
    expect(added.id).toBe('team-to-2-le-van-an');
    expect(added.active).toBe(true);
    expect(added.teamId).toBe('team-to-2');
    expect(periodsOf(result.state, 'team-to-2-le-van-an')).toEqual([{ teamId: 'team-to-2', from: null, to: null }]);
    expect(result.events).toEqual([
      { type: 'member_added', payload: { memberId: 'team-to-2-le-van-an', name: 'Lê Văn An', teamId: 'team-to-2', teamName: 'Tổ 2' } },
    ]);
  });

  it('12. addMember trùng alias của người đang làm: member_name_taken', () => {
    expectError(makeS(), { type: 'addMember', teamId: 'team-to-2', name: 'huong nt' }, 'member_name_taken', 409);
  });

  it('13. addMember trùng tên người đã nghỉ: member_departed có ngày nghỉ', () => {
    expectError(makeS(), { type: 'addMember', teamId: 'team-to-2', name: 'bao' }, 'member_departed', 409, '01/10/2026');
  });

  it('14. updateMember đổi tên: tên cũ thành alias đầu tiên, effect renameMember, hai change', () => {
    const result = run(makeS(), { type: 'updateMember', memberId: 'minh', name: 'Trần Minh' });
    const minh = result.state.members.find((m) => m.id === 'minh');
    expect(minh.name).toBe('Trần Minh');
    expect(minh.aliases).toEqual(['Trần Văn Minh']);
    expect(result.effects).toEqual([{ type: 'renameMember', memberId: 'minh', to: 'Trần Minh' }]);
    expect(result.events).toEqual([
      {
        type: 'member_updated',
        payload: {
          memberId: 'minh',
          name: 'Trần Minh',
          changes: [
            { field: 'name', from: 'Trần Văn Minh', to: 'Trần Minh' },
            { field: 'aliases', from: '', to: 'Trần Văn Minh' },
          ],
        },
      },
    ]);
  });

  it('15. updateMember aliases: bỏ trùng theo khóa, bỏ trùng tên chính, bỏ rỗng', () => {
    const result = run(makeS(), { type: 'updateMember', memberId: 'minh', aliases: ['Minh TV', 'minh tv', 'Trần Văn Minh', ''] });
    const minh = result.state.members.find((m) => m.id === 'minh');
    expect(minh.aliases).toEqual(['Minh TV']);
  });

  it('16. updateMember đổi thành tên người đang làm khác: member_name_taken', () => {
    expectError(makeS(), { type: 'updateMember', memberId: 'minh', name: 'Tuấn' }, 'member_name_taken', 409);
  });
});

describe('applyTeamCommand — chuyển tổ', () => {
  const move = { type: 'moveMember', memberId: 'huong', toTeamId: 'team-to-2', from: '2026-12-01' };

  it('17. moveMember cơ bản: đóng period cũ, mở period mới, gỡ lead, hai event', () => {
    const result = run(makeS(), move);
    expect(periodsOf(result.state, 'huong')).toEqual([
      { teamId: 'team-to-1', from: null, to: '2026-11-30' },
      { teamId: 'team-to-2', from: '2026-12-01', to: null },
    ]);
    expect(result.state.members.find((m) => m.id === 'huong').teamId).toBe('team-to-2');
    expect(result.state.teams[0].leadMemberId).toBeNull();
    expect(result.events).toEqual([
      { type: 'lead_changed', payload: { teamId: 'team-to-1', teamName: 'Tổ 1', from: 'Nguyễn Thị Hương', to: '' } },
      { type: 'member_moved', payload: { memberId: 'huong', name: 'Nguyễn Thị Hương', fromTeam: 'Tổ 1', toTeam: 'Tổ 2', from: '2026-12-01' } },
    ]);
  });

  it('18. sau 17, chuyển lùi hơn: period mới nhất bị hủy, đóng lại theo ngày mới', () => {
    const after17 = run(makeS(), move).state;
    const result = run(after17, { type: 'moveMember', memberId: 'huong', toTeamId: 'team-to-2', from: '2026-11-15' });
    expect(periodsOf(result.state, 'huong')).toEqual([
      { teamId: 'team-to-1', from: null, to: '2026-11-14' },
      { teamId: 'team-to-2', from: '2026-11-15', to: null },
    ]);
  });

  it('19. sau 17, chuyển về tổ cũ sau đó một ngày: period giữa một ngày duy nhất', () => {
    const after17 = run(makeS(), move).state;
    const result = run(after17, { type: 'moveMember', memberId: 'huong', toTeamId: 'team-to-1', from: '2026-12-02' });
    expect(periodsOf(result.state, 'huong')).toEqual([
      { teamId: 'team-to-1', from: null, to: '2026-11-30' },
      { teamId: 'team-to-2', from: '2026-12-01', to: '2026-12-01' },
      { teamId: 'team-to-1', from: '2026-12-02', to: null },
    ]);
  });

  it('20. sau 17, chuyển về tổ cũ đúng ngày đã chuyển: gộp lại thành một period mở', () => {
    const after17 = run(makeS(), move).state;
    const result = run(after17, { type: 'moveMember', memberId: 'huong', toTeamId: 'team-to-1', from: '2026-12-01' });
    expect(periodsOf(result.state, 'huong')).toEqual([{ teamId: 'team-to-1', from: null, to: null }]);
  });

  it('21. moveMember sang đúng tổ đang ở: same_team', () => {
    expectError(makeS(), { type: 'moveMember', memberId: 'huong', toTeamId: 'team-to-1', from: '2026-12-01' }, 'same_team', 409);
  });

  it('22. moveMember ngày tương lai: date_in_future', () => {
    expectError(makeS(), { type: 'moveMember', memberId: 'huong', toTeamId: 'team-to-2', from: '2026-12-04' }, 'date_in_future', 400);
  });

  it('23. moveMember ngày không có thật: invalid_date', () => {
    expectError(makeS(), { type: 'moveMember', memberId: 'huong', toTeamId: 'team-to-2', from: '2026-02-30' }, 'invalid_date', 400);
  });

  it('24. moveMember người đã nghỉ: member_inactive', () => {
    expectError(makeS(), { type: 'moveMember', memberId: 'bao', toTeamId: 'team-to-2', from: '2026-12-01' }, 'member_inactive', 409);
  });

  it('25. moveMember có cập nhật tờ khai: thêm effect restampDeclarations đủ tên và alias', () => {
    const result = run(makeS(), { ...move, updateDeclarations: true, expectedDeclarations: 7 });
    expect(result.effects).toEqual([
      {
        type: 'restampDeclarations',
        memberId: 'huong',
        names: ['Nguyễn Thị Hương', 'Huong NT'],
        toTeam: 'Tổ 2',
        fromDate: '2026-12-01',
        expected: 7,
      },
    ]);
  });
});

describe('applyTeamCommand — nghỉ và đi làm lại', () => {
  it('26. leaveMember: đóng period đến trước ngày nghỉ, inactive, leftOn, event member_left', () => {
    const result = run(makeS(), { type: 'leaveMember', memberId: 'tuan', from: '2026-12-01' });
    expect(periodsOf(result.state, 'tuan')).toEqual([{ teamId: 'team-to-2', from: '2026-06-01', to: '2026-11-30' }]);
    const tuan = result.state.members.find((m) => m.id === 'tuan');
    expect(tuan.active).toBe(false);
    expect(tuan.leftOn).toBe('2026-12-01');
    expect(result.events).toEqual([
      { type: 'member_left', payload: { memberId: 'tuan', name: 'Tuấn', teamName: 'Tổ 2', from: '2026-12-01' } },
    ]);
  });

  it('27. leaveMember đúng ngày vào tổ: invalid_date có ngày vào', () => {
    expectError(makeS(), { type: 'leaveMember', memberId: 'tuan', from: '2026-06-01' }, 'invalid_date', 400, '01/06/2026');
  });

  it('28. leaveMember người đang là lead: gỡ lead, period đóng trước ngày nghỉ', () => {
    const result = run(makeS(), { type: 'leaveMember', memberId: 'huong', from: '2026-12-03' });
    expect(result.state.teams[0].leadMemberId).toBeNull();
    expect(periodsOf(result.state, 'huong')).toEqual([{ teamId: 'team-to-1', from: null, to: '2026-12-02' }]);
    expect(result.events[0].type).toBe('lead_changed');
    expect(result.events[1].type).toBe('member_left');
  });

  it('29. returnMember: active lại, mở period mới, event member_returned', () => {
    const result = run(makeS(), { type: 'returnMember', memberId: 'bao', teamId: 'team-to-2', from: '2026-12-01' });
    const bao = result.state.members.find((m) => m.id === 'bao');
    expect(bao.active).toBe(true);
    expect(bao.leftOn).toBeNull();
    expect(bao.teamId).toBe('team-to-2');
    expect(periodsOf(result.state, 'bao')).toEqual([
      { teamId: 'team-to-1', from: null, to: '2026-09-30' },
      { teamId: 'team-to-2', from: '2026-12-01', to: null },
    ]);
    expect(result.events).toEqual([
      { type: 'member_returned', payload: { memberId: 'bao', name: 'Bảo', teamName: 'Tổ 2', from: '2026-12-01' } },
    ]);
  });

  it('30. returnMember trước ngày nghỉ: invalid_date có ngày nghỉ', () => {
    expectError(makeS(), { type: 'returnMember', memberId: 'bao', teamId: 'team-to-2', from: '2026-09-15' }, 'invalid_date', 400, '01/10/2026');
  });

  it('31. returnMember người đang làm: member_active', () => {
    expectError(makeS(), { type: 'returnMember', memberId: 'huong', teamId: 'team-to-2', from: '2026-12-01' }, 'member_active', 409);
  });
});

describe('applyTeamCommand — xóa và lỗi chung', () => {
  it('32. removeMember người một period: xóa hẳn, effect guardUnused, event member_removed', () => {
    const result = run(makeS(), { type: 'removeMember', memberId: 'minh' });
    expect(result.state.members.find((m) => m.id === 'minh')).toBeUndefined();
    expect(result.state.memberships.filter((p) => p.memberId === 'minh')).toEqual([]);
    expect(result.effects).toEqual([{ type: 'guardUnused', memberId: 'minh', names: ['Trần Văn Minh'] }]);
    expect(result.events).toEqual([
      { type: 'member_removed', payload: { memberId: 'minh', name: 'Trần Văn Minh', teamName: 'Tổ 1' } },
    ]);
  });

  it('33. removeMember người hai period (sau khi đi làm lại): member_in_use', () => {
    const after29 = run(makeS(), { type: 'returnMember', memberId: 'bao', teamId: 'team-to-2', from: '2026-12-01' }).state;
    expectError(after29, { type: 'removeMember', memberId: 'bao' }, 'member_in_use', 409);
  });

  it('34. id không tồn tại: not_found', () => {
    expectError(makeS(), { type: 'renameTeam', teamId: 'team-x', name: 'Tổ A' }, 'not_found', 404);
    expectError(makeS(), { type: 'updateMember', memberId: 'nobody', name: 'A' }, 'not_found', 404);
    expectError(makeS(), { type: 'moveMember', memberId: 'huong', toTeamId: 'team-x', from: '2026-12-01' }, 'not_found', 404);
  });
});

describe('toRosterDocument', () => {
  it('fixture S revision 12: đúng hình dạng wire của mục 2', () => {
    const doc = toRosterDocument(makeS(), 12);
    expect(doc.version).toBe(1);
    expect(doc.revision).toBe(12);
    expect(doc.teams).toHaveLength(2);
    expect(doc.teams[0].leadMemberId).toBe('huong');
    expect(doc.teams[0].members.map((m) => m.name)).toEqual(['Nguyễn Thị Hương', 'Trần Văn Minh']);
    expect(doc.teams[0].members[0].aliases).toEqual(['Huong NT']);
    expect(doc.teams[1].leadMemberId).toBeUndefined();
    expect(doc.departed).toEqual([{ id: 'bao', name: 'Bảo', leftOn: '2026-10-01', lastTeamId: 'team-to-1' }]);
    expect('formerTeams' in doc).toBe(false);
    expect(doc.memberships).toEqual([
      { memberId: 'huong', teamId: 'team-to-1', from: null, to: null },
      { memberId: 'minh', teamId: 'team-to-1', from: null, to: null },
      { memberId: 'tuan', teamId: 'team-to-2', from: '2026-06-01', to: null },
      { memberId: 'bao', teamId: 'team-to-1', from: null, to: '2026-09-30' },
    ]);
  });
});

describe('bất biến đầu vào', () => {
  const deepFreeze = (value) => {
    if (value && typeof value === 'object') {
      Object.values(value).forEach(deepFreeze);
      Object.freeze(value);
    }
    return value;
  };

  it('applyTeamCommand không sửa state đầu vào (deep-freeze trước mọi lệnh)', () => {
    const commands = [
      { type: 'createTeam', name: 'Tổ 3' },
      { type: 'renameTeam', teamId: 'team-to-1', name: 'Tổ A' },
      { type: 'reorderTeams', teamIds: ['team-to-2', 'team-to-1'] },
      { type: 'setTeamLead', teamId: 'team-to-2', memberId: 'tuan' },
      { type: 'addMember', teamId: 'team-to-2', name: 'Lê Văn An' },
      { type: 'updateMember', memberId: 'minh', name: 'Trần Minh' },
      { type: 'moveMember', memberId: 'huong', toTeamId: 'team-to-2', from: '2026-12-01' },
      { type: 'leaveMember', memberId: 'tuan', from: '2026-12-01' },
      { type: 'returnMember', memberId: 'bao', teamId: 'team-to-2', from: '2026-12-01' },
      { type: 'removeMember', memberId: 'minh' },
    ];
    for (const command of commands) {
      run(deepFreeze(makeS()), command);
    }
  });
});
