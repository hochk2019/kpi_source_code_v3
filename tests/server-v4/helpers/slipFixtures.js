// Fixture dung chung cho moi test server cua spec kpi-adjustments-upgrade (design 3.6).
// Hà bé la ten goi khac cua Đặng Thu Hà; thang 10/2026 Ha o Team 2, tu 01/11/2026 o Team 1.

export const ROSTER = {
  version: 1,
  teams: [
    { id: 't1', name: 'Team 1', members: [
      { id: 'm-ha', name: 'Đặng Thu Hà', aliases: ['Hà bé'] },
      { id: 'm-hoa', name: 'Nguyễn Xuân Hòa', aliases: ['Hòa'] } ] },
    { id: 't2', name: 'Team 2', members: [ { id: 'm-trang', name: 'Phạm Thu Trang' } ] },
  ],
  memberships: [
    { memberId: 'm-ha', teamId: 't2', from: null, to: '2026-10-31' },
    { memberId: 'm-ha', teamId: 't1', from: '2026-11-01', to: null },
    { memberId: 'm-hoa', teamId: 't1', from: null, to: null },
    { memberId: 'm-trang', teamId: 't2', from: null, to: null },
  ],
};

export const TODAY = '2026-12-04';

export const actor = (username, permissions, memberName = null) =>
  ({ username, role: 'staff', name: username, permissions, memberId: null, memberName, teamId: null, teamName: null });

export const LEAD = actor('tp.minh', { adjustSubmit: true, adjustApprove: true });
export const MANAGER = actor('ql.an', { adjustSubmit: true, adjustApprove: true, adjustOverridePoints: true });
export const STAFF_HA = actor('ha.dt', { adjustSubmit: true }, 'Đặng Thu Hà');
export const STAFF_NOLINK = actor('nv.moi', { adjustSubmit: true }, null);
export const READER = actor('xem', {});
