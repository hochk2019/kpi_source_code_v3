import { describe, expect, it } from 'vitest';

import {
  monthRanges,
  buildRosterGroups,
  stripNumbers,
  joinedLabel,
  leadNamesByTeam,
  correctableDates,
} from '@/components/team-roster/model/rosterView.js';

// Fixture R của design §3, thêm lead 'minh' cho t1 theo bảng test 6.9.
const R = {
  version: 1,
  teams: [
    { id: 't1', name: 'Tổ 1', leadMemberId: 'minh', members: [{ id: 'minh', name: 'Trần Văn Minh' }] },
    {
      id: 't2',
      name: 'Tổ 2',
      members: [
        { id: 'huong', name: 'Nguyễn Thị Hương', aliases: ['Huong NT'] },
        { id: 'lan', name: 'Lan' },
      ],
    },
  ],
  formerTeams: [{ id: 't9', name: 'Tổ cũ' }],
  departed: [{ id: 'bao', name: 'Bảo', leftOn: '2026-10-01', lastTeamId: 't1' }],
  memberships: [
    { memberId: 'huong', teamId: 't1', from: null, to: '2026-11-30' },
    { memberId: 'huong', teamId: 't2', from: '2026-12-01', to: null },
    { memberId: 'bao', teamId: 't9', from: null, to: '2026-03-31' },
    { memberId: 'bao', teamId: 't1', from: '2026-04-01', to: '2026-09-30' },
    { memberId: 'lan', teamId: 't1', from: '2026-02-01', to: '2026-03-31' },
    { memberId: 'lan', teamId: 't2', from: '2026-08-01', to: null },
  ],
};

describe('monthRanges (bảng 6.9)', () => {
  it("today '2026-12-03': tháng này trọn tháng 12 (khớp Báo cáo), tháng trước trọn tháng 11", () => {
    expect(monthRanges('2026-12-03')).toEqual({
      current: { from: '2026-12-01', to: '2026-12-31', month: 12 },
      previous: { from: '2026-11-01', to: '2026-11-30', month: 11 },
    });
  });

  it("today '2027-01-05': tháng trước là tháng 12 của năm trước", () => {
    expect(monthRanges('2027-01-05')).toEqual({
      current: { from: '2027-01-01', to: '2027-01-31', month: 1 },
      previous: { from: '2026-12-01', to: '2026-12-31', month: 12 },
    });
  });

  it("today '2028-03-31': tháng trước là tháng 2 nhuận có 29 ngày", () => {
    expect(monthRanges('2028-03-31').previous).toEqual({ from: '2028-02-01', to: '2028-02-29', month: 2 });
  });
});

// Bảng buildRosterGroups của 6.9: stats/prevStats theo đúng fixture của design.
const STATS = {
  byStaff: { 'tran van minh': { decls: 10, kpi: 12.5 } },
  byTeam: { 'to 1': { decls: 10, kpi: 12.5 } },
};
const PREV_STATS = {
  byStaff: { 'tran van minh': { decls: 40, kpi: 51 }, 'nguyen thi huong': { decls: 30, kpi: 36.5 } },
  byTeam: { 'to 1': { decls: 70, kpi: 87.5 } },
};
const baseInput = () => ({
  roster: R,
  mstByMember: { minh: 2 },
  stats: STATS,
  prevStats: PREV_STATS,
  accountByMember: null,
  query: '',
  showDeparted: false,
});

describe('buildRosterGroups (bảng 6.9)', () => {
  it('mặc định: 2 nhóm theo thứ tự document, đủ trường nhóm và dòng', () => {
    const groups = buildRosterGroups(baseInput());
    expect(groups).toHaveLength(2);

    expect(groups[0]).toMatchObject({
      name: 'Tổ 1', leadName: 'Trần Văn Minh', memberCount: 1, mst: 2,
      decls: 10, kpi: 12.5, prevDecls: 70, prevKpi: 87.5,
    });
    expect(groups[0].rows).toHaveLength(1);
    expect(groups[0].rows[0]).toMatchObject({
      id: 'minh', isLead: true, joined: 'Từ đầu', mst: 2,
      decls: 10, kpi: 12.5, prevDecls: 40, prevKpi: 51,
    });

    expect(groups[1]).toMatchObject({ name: 'Tổ 2', prevDecls: 0, prevKpi: 0 });
    expect(groups[1].rows.map((r) => r.id)).toEqual(['lan', 'huong']);
    expect(groups[1].rows[1]).toMatchObject({
      joined: '01/12/2026', aliases: ['Huong NT'],
      decls: 0, kpi: 0, prevDecls: 30, prevKpi: 36.5,
    });
  });

  it("query 'huong nt': chỉ còn nhóm 2 với mỗi Hương (khớp tên gọi khác)", () => {
    const groups = buildRosterGroups({ ...baseInput(), query: 'huong nt' });
    expect(groups).toHaveLength(1);
    expect(groups[0].name).toBe('Tổ 2');
    expect(groups[0].rows.map((r) => r.id)).toEqual(['huong']);
  });

  it("query 'zzz': không còn nhóm nào", () => {
    expect(buildRosterGroups({ ...baseInput(), query: 'zzz' })).toHaveLength(0);
  });

  it('showDeparted: nhóm cuối departed có Bảo với ngày nghỉ và tổ cuối', () => {
    const groups = buildRosterGroups({ ...baseInput(), showDeparted: true });
    const last = groups[groups.length - 1];
    expect(last.departed).toBe(true);
    expect(last.rows[0]).toMatchObject({ id: 'bao', leftOn: '01/10/2026', lastTeam: 'Tổ 1' });
  });

  it('stats null: decls/kpi null khắp nơi, prev giữ nguyên', () => {
    const groups = buildRosterGroups({ ...baseInput(), stats: null });
    expect(groups[0].decls).toBeNull();
    expect(groups[0].kpi).toBeNull();
    expect(groups[0].rows[0].decls).toBeNull();
    expect(groups[0].rows[0].kpi).toBeNull();
    expect(groups[0].prevDecls).toBe(70);
    expect(groups[0].rows[0].prevKpi).toBe(51);
  });

  it('prevStats null: prevDecls/prevKpi null khắp nơi, decls/kpi giữ nguyên', () => {
    const groups = buildRosterGroups({ ...baseInput(), prevStats: null });
    expect(groups[0].prevDecls).toBeNull();
    expect(groups[0].prevKpi).toBeNull();
    expect(groups[0].rows[0].prevDecls).toBeNull();
    expect(groups[0].rows[0].prevKpi).toBeNull();
    expect(groups[0].decls).toBe(10);
    expect(groups[0].rows[0].decls).toBe(10);
  });

  it('accountByMember có minh: dòng minh có account, người khác rỗng; null thì không có khóa account', () => {
    const withAccounts = buildRosterGroups({ ...baseInput(), accountByMember: { minh: 'minh.tv' } });
    expect(withAccounts[0].rows[0].account).toBe('minh.tv');
    expect(withAccounts[1].rows[0].account).toBe('');
    const without = buildRosterGroups(baseInput());
    expect('account' in without[0].rows[0]).toBe(false);
  });
});

describe('stripNumbers', () => {
  it('cộng dồn các nhóm tổ; trường null khi một nhóm null', () => {
    const groups = buildRosterGroups(baseInput());
    expect(stripNumbers(groups)).toEqual({
      memberCount: 3, managerCount: 0, mst: 2, decls: 10, kpi: 12.5, prevDecls: 70, prevKpi: 87.5,
    });
    const failed = buildRosterGroups({ ...baseInput(), stats: null });
    expect(stripNumbers(failed).decls).toBeNull();
    expect(stripNumbers(failed).prevDecls).toBe(70);
  });
});

describe('joinedLabel', () => {
  it('from null: "Từ đầu"; có from: dd/mm/yyyy', () => {
    expect(joinedLabel({ from: null, to: null })).toBe('Từ đầu');
    expect(joinedLabel({ from: '2026-12-01', to: null })).toBe('01/12/2026');
  });
});

describe('leadNamesByTeam', () => {
  it('khóa normalizeName của tên tổ, giá trị tên trưởng tổ', () => {
    expect(leadNamesByTeam(R)).toEqual({ 'to 1': 'Trần Văn Minh' });
  });
});

// Bảng correctableDates của design 5.2 (spec team-roster-manager-dates), fixture D dạng client
// (periods cũ nhất trước, đúng đầu ra của periodsOfMember).
const PERIODS_D = {
  huong: [
    { teamId: 't1', team: 'Tổ 1', from: null, to: '2026-11-30' },
    { teamId: 't2', team: 'Tổ 2', from: '2026-12-01', to: null },
  ],
  tuan: [
    { teamId: 't1', team: 'Tổ 1', from: null, to: '2026-05-31' },
    { teamId: 't2', team: 'Tổ 2', from: '2026-06-01', to: '2026-08-31' },
    { teamId: 't1', team: 'Tổ 1', from: '2026-09-01', to: null },
  ],
  lan: [
    { teamId: 't1', team: 'Tổ 1', from: '2026-02-01', to: '2026-03-31' },
    { teamId: 't2', team: 'Tổ 2', from: '2026-08-01', to: null },
  ],
  bao: [{ teamId: 't1', team: 'Tổ 1', from: null, to: '2026-09-30' }],
};

describe('correctableDates (bảng design 5.2)', () => {
  it('huong: một move ở 2026-12-01', () => {
    expect(correctableDates(PERIODS_D.huong, null)).toEqual([
      { kind: 'move', date: '2026-12-01', team: 'Tổ 2', fromTeam: 'Tổ 1' },
    ]);
  });

  it('tuan: hai move, không có leave vì các giai đoạn liền nhau', () => {
    expect(correctableDates(PERIODS_D.tuan, null)).toEqual([
      { kind: 'move', date: '2026-06-01', team: 'Tổ 2', fromTeam: 'Tổ 1' },
      { kind: 'move', date: '2026-09-01', team: 'Tổ 1', fromTeam: 'Tổ 2' },
    ]);
  });

  it('lan: start rồi leave rồi return, xếp theo ngày', () => {
    expect(correctableDates(PERIODS_D.lan, null)).toEqual([
      { kind: 'start', date: '2026-02-01', team: 'Tổ 1', fromTeam: '' },
      { kind: 'leave', date: '2026-04-01', team: 'Tổ 1', fromTeam: '' },
      { kind: 'return', date: '2026-08-01', team: 'Tổ 2', fromTeam: 'Tổ 1' },
    ]);
  });

  it('bao đã nghỉ: một leave ở ngày sau ngày kết thúc giai đoạn cuối', () => {
    expect(correctableDates(PERIODS_D.bao, '2026-10-01')).toEqual([
      { kind: 'leave', date: '2026-10-01', team: 'Tổ 1', fromTeam: '' },
    ]);
  });

  it('một giai đoạn duy nhất không mốc: rỗng', () => {
    expect(correctableDates([{ teamId: 't1', team: 'Tổ 1', from: null, to: null }], null)).toEqual([]);
  });
});


// Design 5.1 (spec team-roster-manager-dates): nhom quan ly tren trang To doi.
const R_MANAGER = {
  ...R,
  teams: [
    { id: 'team-bql', name: 'Ban quản lý', kind: 'management', members: [{ id: 'son', name: 'Phạm Văn Sơn' }] },
    ...R.teams,
  ],
  memberships: [...R.memberships, { memberId: 'son', teamId: 'team-bql', from: null, to: null }],
};
const managerInput = () => ({ ...baseInput(), roster: R_MANAGER, mstByMember: { minh: 2, son: 1 } });

describe('buildRosterGroups — nhóm quản lý (design 5.1)', () => {
  it('nhóm quản lý đứng đầu và mang kind management; tổ thường mang kind team', () => {
    const groups = buildRosterGroups(managerInput());
    expect(groups[0]).toMatchObject({ name: 'Ban quản lý', kind: 'management' });
    expect(groups[1]).toMatchObject({ name: 'Tổ 1', kind: 'team' });
  });

  it('roster không có kind (dữ liệu cũ): nhóm vẫn mang kind team', () => {
    const groups = buildRosterGroups(baseInput());
    expect(groups[0].kind).toBe('team');
  });
});

describe('stripNumbers — nhóm quản lý (design 5.1)', () => {
  it('3 tổ thường + nhóm quản lý: Nhân viên không đếm quản lý, managerCount đếm riêng', () => {
    const groups = buildRosterGroups(managerInput());
    const totals = stripNumbers(groups);
    expect(totals.memberCount).toBe(3);
    expect(totals.managerCount).toBe(1);
  });

  it('không có quản lý: managerCount 0', () => {
    const groups = buildRosterGroups(baseInput());
    expect(stripNumbers(groups).managerCount).toBe(0);
  });
});
