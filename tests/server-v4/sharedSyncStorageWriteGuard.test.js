import { describe, expect, it, vi } from 'vitest';

import { writeSharedSyncValue } from '../../server-v4/src/app/shared-sync/sharedSyncStorage.ts';

describe('writeSharedSyncValue write guard', () => {
  it.each(['decl_rows_v1', 'import_logs_v1', 'ui_layout_config_v1', 'kpi_adjustments_v1', 'kpi_rules_v2', 'mst_rows_v2', 'mst_history_v1'])('does not write key %s on the server', async (key) => {
    const touch = vi.fn();
    const persistence = new Proxy({}, { get: () => ({ writeRoster: touch, writeRosterWithSync: touch, writeValue: touch }) });

    await expect(writeSharedSyncValue(persistence, key, [])).resolves.toBeUndefined();
    expect(touch).not.toHaveBeenCalled();
  });

  // v4-save-paths 9.1: test chặn không chặn nhầm khóa máy chủ vẫn nhận ghi (3.2).
  it('team_roster_v1 vẫn ghi được qua teamsStore', async () => {
    const mstSync = { status: 'synced', updatedRows: 0, historyCount: 0 };
    const teamsStore = { writeRosterWithSync: vi.fn(async (roster) => ({ roster, mstSync })) };
    const roster = { version: 1, teams: [{ id: 'team-1', name: 'Team 1', members: [{ id: 'team-1-lan', name: 'Lan' }] }] };

    await expect(writeSharedSyncValue({ teamsStore }, 'team_roster_v1', roster)).resolves.toEqual(roster);
    expect(teamsStore.writeRosterWithSync).toHaveBeenCalledTimes(1);
  });

  it('kpi_command_center_pins_v1 vẫn ghi được', async () => {
    const projections = { writeValue: vi.fn(async () => {}) };
    await expect(writeSharedSyncValue({ projections }, 'kpi_command_center_pins_v1', ['bao-cao', ''])).resolves.toEqual(['bao-cao']);
    expect(projections.writeValue).toHaveBeenCalledWith('kpi_command_center_pins_v1', { pins: ['bao-cao'] });
  });
});
