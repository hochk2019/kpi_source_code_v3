import { describe, expect, it, vi } from 'vitest';

import { createTeamRosterApi } from '@/components/team-roster/teamRosterApi.js';

const makeApi = () => {
  const request = vi.fn(() => Promise.resolve({}));
  return { request, api: createTeamRosterApi({ request }) };
};

// Design 6.9: getOverview, getHistory({before}), previewMove, runCommand(expectedRevision, command).
describe('createTeamRosterApi', () => {
  it('getOverview gọi GET overview', async () => {
    const { request, api } = makeApi();
    await api.getOverview();
    expect(request).toHaveBeenCalledWith('GET', '/api/v4/teams/overview');
  });

  it('getHistory không tham số: không query; có before: đưa vào query', async () => {
    const { request, api } = makeApi();
    await api.getHistory();
    expect(request).toHaveBeenCalledWith('GET', '/api/v4/teams/history');
    await api.getHistory({ before: 40 });
    expect(request).toHaveBeenCalledWith('GET', '/api/v4/teams/history?before=40');
  });

  it('previewMove POST move-preview với body nguyên vẹn', async () => {
    const { request, api } = makeApi();
    const body = { memberId: 'm1', toTeamId: 't2', from: '2026-12-01' };
    await api.previewMove(body);
    expect(request).toHaveBeenCalledWith('POST', '/api/v4/teams/move-preview', body);
  });

  it('runCommand POST commands với expectedRevision và command', async () => {
    const { request, api } = makeApi();
    const command = { type: 'renameTeam', teamId: 't1', name: 'Tổ Một' };
    await api.runCommand(7, command);
    expect(request).toHaveBeenCalledWith('POST', '/api/v4/teams/commands', { expectedRevision: 7, command });
  });

  it('previewDateChange POST date-change-preview với body nguyên vẹn', async () => {
    const { request, api } = makeApi();
    const body = { memberId: 'huong', from: '2026-12-01', newFrom: '2026-11-20' };
    await api.previewDateChange(body);
    expect(request).toHaveBeenCalledWith('POST', '/api/v4/teams/date-change-preview', body);
  });
});
