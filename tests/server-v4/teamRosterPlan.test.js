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
    expect(result.events).toEqual([{ type: 'team_created', payload: { teamId: 'team-to-3', name: 'Tổ 3', kind: 'team' } }]);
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

  it('M04: đổi tên bị chặn khi tổ đã ngừng vẫn giữ cùng tên', () => {
    const state = makeS();
    state.teams.push({ id: 'team-x-old', name: 'Tổ 1', active: false, leadMemberId: null });
    expectError(state, { type: 'renameTeam', teamId: 'team-to-1', name: 'Tổ Y' }, 'team_rename_ambiguous', 409);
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
      { type: 'changePeriodStart', memberId: 'tuan', from: '2026-06-01', newFrom: '2026-05-15' },
      { type: 'changeLeaveDate', memberId: 'bao', leftOn: '2026-10-01', newLeftOn: '2026-09-15' },
    ];
    for (const command of commands) {
      run(deepFreeze(makeS()), command);
    }
  });
});

// Spec team-roster-manager-dates, design muc 2.5: fixture D, today '2026-12-10'.
const makeD = () => ({
  teams: [
    { id: 't1', name: 'Tổ 1', active: true, leadMemberId: null },
    { id: 't2', name: 'Tổ 2', active: true, leadMemberId: null },
  ],
  members: [
    { id: 'huong', name: 'Nguyễn Thị Hương', notes: '', aliases: ['Huong NT'], active: true, teamId: 't2', leftOn: null },
    { id: 'tuan', name: 'Tuấn', notes: '', aliases: [], active: true, teamId: 't1', leftOn: null },
    { id: 'lan', name: 'Lan', notes: '', aliases: [], active: true, teamId: 't2', leftOn: null },
    { id: 'bao', name: 'Bảo', notes: '', aliases: [], active: false, teamId: 't1', leftOn: '2026-10-01' },
  ],
  memberships: [
    { memberId: 'huong', teamId: 't1', from: null, to: '2026-11-30' },
    { memberId: 'huong', teamId: 't2', from: '2026-12-01', to: null },
    { memberId: 'tuan', teamId: 't1', from: null, to: '2026-05-31' },
    { memberId: 'tuan', teamId: 't2', from: '2026-06-01', to: '2026-08-31' },
    { memberId: 'tuan', teamId: 't1', from: '2026-09-01', to: null },
    { memberId: 'lan', teamId: 't1', from: '2026-02-01', to: '2026-03-31' },
    { memberId: 'lan', teamId: 't2', from: '2026-08-01', to: null },
    { memberId: 'bao', teamId: 't1', from: null, to: '2026-09-30' },
  ],
});

const CTX_D = { today: '2026-12-10' };
const runD = (state, command) => applyTeamCommand(state, command, CTX_D);
const expectErrorD = (state, command, code, statusCode, messageContains) => {
  let caught = null;
  try {
    runD(state, command);
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(TeamPlanError);
  expect(caught.code).toBe(code);
  expect(caught.statusCode).toBe(statusCode);
  if (messageContains) expect(caught.message).toContain(messageContains);
};
const periodsOfD = (state, memberId) =>
  state.memberships
    .filter((p) => p.memberId === memberId)
    .map(({ teamId, from, to }) => ({ teamId, from, to }));
const startCmd = (memberId, from, newFrom, extra = {}) => ({ type: 'changePeriodStart', memberId, from, newFrom, ...extra });
const leaveCmd = (memberId, leftOn, newLeftOn) => ({ type: 'changeLeaveDate', memberId, leftOn, newLeftOn });

describe('changePeriodStart — sửa ngày bắt đầu giai đoạn (design 2.5)', () => {
  it('1. move về sớm hơn 12-01 → 11-20: hai giai đoạn nối nhau, event kind move, không effect', () => {
    const result = runD(makeD(), startCmd('huong', '2026-12-01', '2026-11-20'));
    expect(periodsOfD(result.state, 'huong')).toEqual([
      { teamId: 't1', from: null, to: '2026-11-19' },
      { teamId: 't2', from: '2026-11-20', to: null },
    ]);
    expect(result.events).toEqual([
      {
        type: 'period_date_changed',
        payload: { memberId: 'huong', name: 'Nguyễn Thị Hương', kind: 'move', team: 'Tổ 2', fromTeam: 'Tổ 1', oldDate: '2026-12-01', newDate: '2026-11-20' },
      },
    ]);
    expect(result.effects).toEqual([]);
  });

  it('2. như 1 + updateDeclarations: effect restamp Tổ 2 cho khoảng 11-20..11-30', () => {
    const result = runD(makeD(), startCmd('huong', '2026-12-01', '2026-11-20', { updateDeclarations: true, expectedDeclarations: 3 }));
    expect(result.effects).toEqual([
      {
        type: 'restampDeclarations',
        memberId: 'huong',
        names: ['Nguyễn Thị Hương', 'Huong NT'],
        toTeam: 'Tổ 2',
        fromDate: '2026-11-20',
        toDate: '2026-11-30',
        expected: 3,
      },
    ]);
  });

  it('3. move về muộn hơn 12-01 → 12-05 + updateDeclarations: effect restamp Tổ 1 cho 12-01..12-04', () => {
    const result = runD(makeD(), startCmd('huong', '2026-12-01', '2026-12-05', { updateDeclarations: true, expectedDeclarations: 2 }));
    expect(periodsOfD(result.state, 'huong')).toEqual([
      { teamId: 't1', from: null, to: '2026-12-04' },
      { teamId: 't2', from: '2026-12-05', to: null },
    ]);
    expect(result.effects).toEqual([
      {
        type: 'restampDeclarations',
        memberId: 'huong',
        names: ['Nguyễn Thị Hương', 'Huong NT'],
        toTeam: 'Tổ 1',
        fromDate: '2026-12-01',
        toDate: '2026-12-04',
        expected: 2,
      },
    ]);
  });

  it('4. ngày mới trong tương lai: date_in_future', () => {
    expectErrorD(makeD(), startCmd('huong', '2026-12-01', '2026-12-11'), 'date_in_future', 400);
  });

  it('5. ngày mới bằng ngày cũ: no_change', () => {
    expectErrorD(makeD(), startCmd('huong', '2026-12-01', '2026-12-01'), 'no_change', 409);
  });

  it('6. không có giai đoạn bắt đầu ngày đó: period_not_found', () => {
    expectErrorD(makeD(), startCmd('huong', '2026-11-15', '2026-11-10'), 'period_not_found', 409, 'Giai đoạn này vừa thay đổi');
  });

  it('7. ngày mới không hợp lệ: invalid_date "Ngày không hợp lệ."', () => {
    expectErrorD(makeD(), startCmd('huong', '2026-12-01', '2026-13-01'), 'invalid_date', 400, 'Ngày không hợp lệ.');
  });

  it('8. move vào trong giai đoạn trước (tuan 09-01 → 06-01): invalid_date có 01/06/2026', () => {
    expectErrorD(makeD(), startCmd('tuan', '2026-09-01', '2026-06-01'), 'invalid_date', 400, '01/06/2026');
  });

  it('9. move sát mép cho phép (tuan 09-01 → 06-02): giai đoạn t2 thu còn một ngày', () => {
    const result = runD(makeD(), startCmd('tuan', '2026-09-01', '2026-06-02'));
    expect(periodsOfD(result.state, 'tuan')).toEqual([
      { teamId: 't1', from: null, to: '2026-05-31' },
      { teamId: 't2', from: '2026-06-01', to: '2026-06-01' },
      { teamId: 't1', from: '2026-06-02', to: null },
    ]);
  });

  it('10. move sang sau kết thúc giai đoạn trước (tuan 06-01 → 09-01): invalid_date có 31/08/2026', () => {
    expectErrorD(makeD(), startCmd('tuan', '2026-06-01', '2026-09-01'), 'invalid_date', 400, '31/08/2026');
  });

  it('11. move muộn trong khoảng (tuan 06-01 → 08-31): effect restamp Tổ 1 cho 06-01..08-30', () => {
    const result = runD(makeD(), startCmd('tuan', '2026-06-01', '2026-08-31', { updateDeclarations: true, expectedDeclarations: 0 }));
    expect(periodsOfD(result.state, 'tuan')).toEqual([
      { teamId: 't1', from: null, to: '2026-08-30' },
      { teamId: 't2', from: '2026-08-31', to: '2026-08-31' },
      { teamId: 't1', from: '2026-09-01', to: null },
    ]);
    expect(result.effects[0]).toMatchObject({ type: 'restampDeclarations', toTeam: 'Tổ 1', fromDate: '2026-06-01', toDate: '2026-08-30', expected: 0 });
  });

  it('12. return về sớm hơn trong khoảng trống (lan 08-01 → 07-01): kind return, effect restamp Tổ 2 cho 07-01..07-31', () => {
    const result = runD(makeD(), startCmd('lan', '2026-08-01', '2026-07-01', { updateDeclarations: true, expectedDeclarations: 1 }));
    expect(periodsOfD(result.state, 'lan')).toEqual([
      { teamId: 't1', from: '2026-02-01', to: '2026-03-31' },
      { teamId: 't2', from: '2026-07-01', to: null },
    ]);
    expect(result.events[0].payload.kind).toBe('return');
    expect(result.events[0].payload.team).toBe('Tổ 2');
    expect(result.events[0].payload.fromTeam).toBe('Tổ 1');
    expect(result.effects[0]).toMatchObject({ type: 'restampDeclarations', toTeam: 'Tổ 2', fromDate: '2026-07-01', toDate: '2026-07-31', expected: 1 });
  });

  it('13. return trước ngày nghỉ (lan 08-01 → 03-31): invalid_date "Ngày đi làm lại không được trước ngày nghỉ (01/04/2026)."', () => {
    expectErrorD(makeD(), startCmd('lan', '2026-08-01', '2026-03-31'), 'invalid_date', 400, 'Ngày đi làm lại không được trước ngày nghỉ (01/04/2026).');
  });

  it('14. return ngay ngày sau nghỉ (lan 08-01 → 04-01): được phép', () => {
    const result = runD(makeD(), startCmd('lan', '2026-08-01', '2026-04-01'));
    expect(periodsOfD(result.state, 'lan')).toEqual([
      { teamId: 't1', from: '2026-02-01', to: '2026-03-31' },
      { teamId: 't2', from: '2026-04-01', to: null },
    ]);
  });

  it('15. sửa ngày vào của giai đoạn đầu (lan 02-01 → 01-15): kind start, không effect dù updateDeclarations', () => {
    const result = runD(makeD(), startCmd('lan', '2026-02-01', '2026-01-15', { updateDeclarations: true }));
    expect(periodsOfD(result.state, 'lan')).toEqual([
      { teamId: 't1', from: '2026-01-15', to: '2026-03-31' },
      { teamId: 't2', from: '2026-08-01', to: null },
    ]);
    expect(result.events[0].payload.kind).toBe('start');
    expect(result.events[0].payload.fromTeam).toBe('');
    expect(result.effects).toEqual([]);
  });

  it('16. ngày vào mới sau kết thúc giai đoạn đầu (lan 02-01 → 04-01): invalid_date có 31/03/2026', () => {
    expectErrorD(makeD(), startCmd('lan', '2026-02-01', '2026-04-01'), 'invalid_date', 400, '31/03/2026');
  });

  it('17. giai đoạn không có ngày bắt đầu (bao): period_not_found', () => {
    expectErrorD(makeD(), startCmd('bao', '2026-01-01', '2026-01-02'), 'period_not_found', 409);
  });
});

describe('changeLeaveDate — sửa ngày nghỉ (design 2.5)', () => {
  it('18. người đang nghỉ (bao 10-01 → 09-15): giai đoạn cuối ngắn lại, leftOn đổi, vẫn inactive, không effect', () => {
    const result = runD(makeD(), leaveCmd('bao', '2026-10-01', '2026-09-15'));
    expect(periodsOfD(result.state, 'bao')).toEqual([{ teamId: 't1', from: null, to: '2026-09-14' }]);
    const member = result.state.members.find((m) => m.id === 'bao');
    expect(member.leftOn).toBe('2026-09-15');
    expect(member.active).toBe(false);
    expect(result.events).toEqual([
      {
        type: 'period_date_changed',
        payload: { memberId: 'bao', name: 'Bảo', kind: 'leave', team: 'Tổ 1', fromTeam: '', oldDate: '2026-10-01', newDate: '2026-09-15' },
      },
    ]);
    expect(result.effects).toEqual([]);
  });

  it('19. ngày nghỉ mới trong tương lai: date_in_future', () => {
    expectErrorD(makeD(), leaveCmd('bao', '2026-10-01', '2026-12-11'), 'date_in_future', 400);
  });

  it('20. ngày nghỉ mới bằng ngày cũ: no_change', () => {
    expectErrorD(makeD(), leaveCmd('bao', '2026-10-01', '2026-10-01'), 'no_change', 409);
  });

  it('21. người đã đi làm lại (lan, nghỉ 04-01 → 05-01): chỉ kéo dài giai đoạn trước', () => {
    const result = runD(makeD(), leaveCmd('lan', '2026-04-01', '2026-05-01'));
    expect(periodsOfD(result.state, 'lan')).toEqual([
      { teamId: 't1', from: '2026-02-01', to: '2026-04-30' },
      { teamId: 't2', from: '2026-08-01', to: null },
    ]);
    const member = result.state.members.find((m) => m.id === 'lan');
    expect(member.active).toBe(true);
    expect(member.leftOn).toBe(null);
  });

  it('22. ngày nghỉ sau ngày đi làm lại (lan → 08-02): invalid_date có 01/08/2026', () => {
    expectErrorD(makeD(), leaveCmd('lan', '2026-04-01', '2026-08-02'), 'invalid_date', 400, '01/08/2026');
  });

  it('23. ngày nghỉ không sau ngày vào (lan → 02-01): invalid_date có 01/02/2026', () => {
    expectErrorD(makeD(), leaveCmd('lan', '2026-04-01', '2026-02-01'), 'invalid_date', 400, '01/02/2026');
  });

  it('24. ngày kết thúc một lần chuyển tổ không phải nghỉ (huong 12-01): period_not_found', () => {
    expectErrorD(makeD(), leaveCmd('huong', '2026-12-01', '2026-11-20'), 'period_not_found', 409);
  });

  it('25. nhân viên không tồn tại: not_found (cả hai lệnh)', () => {
    expectErrorD(makeD(), startCmd('khong-co', '2026-01-01', '2026-01-02'), 'not_found', 404);
    expectErrorD(makeD(), leaveCmd('khong-co', '2026-01-01', '2026-01-02'), 'not_found', 404);
  });
});

// Spec team-roster-manager-dates, design muc 3.2: fixture S (parent 4.4), today '2026-12-03'.
// Bang B1-B10: nhom quan ly trong luat thuan.
describe('management team — nhóm quản lý (design 3.2)', () => {
  const createMgmt = { type: 'createTeam', name: 'Ban quản lý', kind: 'management' };
  const withMgmt = () => run(makeS(), createMgmt).state;
  const MGMT_ID = 'team-ban-quan-ly';

  it('B1. createTeam management: đứng đầu state, đủ trường, event team_created có kind', () => {
    const result = run(makeS(), createMgmt);
    expect(result.state.teams[0]).toEqual({ id: MGMT_ID, name: 'Ban quản lý', kind: 'management', active: true, leadMemberId: null });
    expect(result.events).toEqual([{ type: 'team_created', payload: { teamId: MGMT_ID, name: 'Ban quản lý', kind: 'management' } }]);
  });

  it('B2. tạo nhóm quản lý thứ hai: management_exists kèm tên nhóm đang có', () => {
    expectError(withMgmt(), { type: 'createTeam', name: 'Quản lý 2', kind: 'management' }, 'management_exists', 409, 'Đã có nhóm quản lý Ban quản lý.');
  });

  it('B3. setTeamLead lên nhóm quản lý: lead_not_allowed', () => {
    expectError(withMgmt(), { type: 'setTeamLead', teamId: MGMT_ID, memberId: 'huong' }, 'lead_not_allowed', 409, 'Nhóm quản lý không có trưởng tổ.');
  });

  it('B4. reorderTeams chỉ tổ thường: nhóm quản lý vẫn đứng đầu', () => {
    const result = run(withMgmt(), { type: 'reorderTeams', teamIds: ['team-to-2', 'team-to-1'] });
    expect(result.state.teams.map((t) => t.id)).toEqual([MGMT_ID, 'team-to-2', 'team-to-1']);
  });

  it('B5. reorderTeams chứa cả id nhóm quản lý: invalid_order', () => {
    expectError(withMgmt(), { type: 'reorderTeams', teamIds: [MGMT_ID, 'team-to-2', 'team-to-1'] }, 'invalid_order', 400);
  });

  it('B6. moveMember vào nhóm quản lý: như parent row 17 với toTeam Ban quản lý', () => {
    const result = run(withMgmt(), { type: 'moveMember', memberId: 'huong', toTeamId: MGMT_ID, from: '2026-12-01' });
    expect(periodsOf(result.state, 'huong')).toEqual([
      { teamId: 'team-to-1', from: null, to: '2026-11-30' },
      { teamId: MGMT_ID, from: '2026-12-01', to: null },
    ]);
    expect(result.events).toEqual([
      { type: 'lead_changed', payload: { teamId: 'team-to-1', teamName: 'Tổ 1', from: 'Nguyễn Thị Hương', to: '' } },
      { type: 'member_moved', payload: { memberId: 'huong', name: 'Nguyễn Thị Hương', fromTeam: 'Tổ 1', toTeam: 'Ban quản lý', from: '2026-12-01' } },
    ]);
  });

  it('B7. removeTeam nhóm quản lý: inactive nhưng giữ kind, formerTeams của document có kind', () => {
    const afterMove = run(withMgmt(), { type: 'moveMember', memberId: 'huong', toTeamId: MGMT_ID, from: '2026-12-01' }).state;
    const afterRemove = run(afterMove, { type: 'moveMember', memberId: 'huong', toTeamId: 'team-to-2', from: '2026-12-02' }).state;
    const result = run(afterRemove, { type: 'removeTeam', teamId: MGMT_ID });
    const removed = result.state.teams.find((t) => t.id === MGMT_ID);
    expect(removed.active).toBe(false);
    expect(removed.kind).toBe('management');
    const doc = toRosterDocument(result.state, 1);
    expect(doc.formerTeams).toEqual([{ id: MGMT_ID, name: 'Ban quản lý', kind: 'management' }]);
  });

  it('B8. toRosterDocument sau B1: teams[0] có kind management và members rỗng, teams[1] không có key kind', () => {
    const doc = toRosterDocument(withMgmt(), 1);
    expect(doc.teams[0].id).toBe(MGMT_ID);
    expect(doc.teams[0].kind).toBe('management');
    expect(doc.teams[0].members).toEqual([]);
    expect('kind' in doc.teams[1]).toBe(false);
  });

  it('B9. createTeam không kind: event kind team, document team không có key kind', () => {
    const result = run(makeS(), { type: 'createTeam', name: 'Tổ 3' });
    expect(result.events[0].payload.kind).toBe('team');
    const doc = toRosterDocument(result.state, 1);
    expect(doc.teams.every((t) => !('kind' in t))).toBe(true);
  });

  it('B10. rowsToRosterState với management row sort_order 5: team đó vẫn đứng đầu', async () => {
    const { rowsToRosterState } = await import('../../server-v4/src/modules/teams/postgresTeamCommandsStore.ts');
    const state = rowsToRosterState({
      teams: [
        { id: 'r1', legacy_team_id: 'team-to-1', name: 'Tổ 1', active: true, lead_member_key: null, sort_order: 1 },
        { id: 'r9', legacy_team_id: 'team-ban-quan-ly', name: 'Ban quản lý', active: true, lead_member_key: null, kind: 'management', sort_order: 5 },
        { id: 'r2', legacy_team_id: 'team-to-2', name: 'Tổ 2', active: true, lead_member_key: null, sort_order: 2 },
      ],
      members: [],
      memberships: [],
    });
    expect(state.teams[0].id).toBe('team-ban-quan-ly');
    expect(state.teams[0].kind).toBe('management');
    expect(state.teams[1].kind).toBe('team');
  });
});
