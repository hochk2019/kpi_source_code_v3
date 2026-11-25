import { describe, expect, it, vi } from 'vitest';

import { runTeamRosterSave } from '@/components/team-manager/teamRosterSaveFlow.js';

// v4-save-paths 8.25: trang Tổ đội lưu một lần; máy chủ đồng bộ gán MST trong cùng thao tác.
const t = (key) => `t:${key}`;
const ROSTER = { version: 1, teams: [{ id: 'team-1', name: 'Team 1', members: [] }] };
const MST_ROWS = [{ mst: '0101234567', person_import: 'Phương A' }];

function setup({ mstSync = { status: 'synced', updatedRows: 0, historyCount: 0 }, saveError = null, refreshError = null } = {}) {
  const deps = {
    saveTeamRoster: vi.fn(async (roster) => {
      if (saveError) throw new Error(saveError);
      return { roster, mstSync };
    }),
    refreshSharedKeys: vi.fn(async () => {
      if (refreshError) throw new Error(refreshError);
    }),
    getMSTMap: vi.fn(() => MST_ROWS),
    t,
  };
  return { deps, run: () => runTeamRosterSave({ roster: ROSTER, actor: 'admin', detail: 'Lưu tổ đội', ...deps }) };
}

describe('runTeamRosterSave', () => {
  it('máy chủ đổi dòng gán MST theo: báo đã lưu và đồng bộ, nạp lại gán MST và lịch sử', async () => {
    const { deps, run } = setup({ mstSync: { status: 'synced', updatedRows: 2, historyCount: 1 } });
    const result = await run();

    expect(deps.saveTeamRoster).toHaveBeenCalledWith(ROSTER, { actor: 'admin', detail: 'Lưu tổ đội' });
    expect(deps.refreshSharedKeys).toHaveBeenCalledWith(['mst_rows_v2', 'mst_history_v1']);
    expect(result).toEqual({ roster: ROSTER, message: 't:team.saveSyncSuccess', mstRows: MST_ROWS });
  });

  it('không dòng gán MST nào đổi: báo đã lưu tổ đội', async () => {
    expect((await setup().run()).message).toBe('t:team.saveSuccess');
  });

  it('chế độ lưu dự phòng: nói rõ chưa đồng bộ gán MST', async () => {
    const { run } = setup({ mstSync: { status: 'unsupported', updatedRows: 0, historyCount: 0 } });
    expect((await run()).message).toBe('Đã lưu Tổ đội. Chế độ lưu dự phòng chưa đồng bộ gán MST.');
  });

  it('tải lại gán MST lỗi: không ném, báo cần tải lại trang', async () => {
    const { run } = setup({ mstSync: { status: 'synced', updatedRows: 2, historyCount: 1 }, refreshError: 'mất mạng' });
    const result = await run();
    expect(result.message).toBe('Đã lưu Tổ đội và gán MST nhưng chưa tải lại được danh sách gán MST. Vui lòng tải lại trang.');
    expect(result.mstRows).toEqual(MST_ROWS);
  });

  it('lưu bị từ chối: ném lại câu của máy chủ, không tải lại gì', async () => {
    const { deps, run } = setup({ saveError: 'Bạn không có quyền quản lý tổ đội.' });
    await expect(run()).rejects.toThrow('Bạn không có quyền quản lý tổ đội.');
    expect(deps.refreshSharedKeys).not.toHaveBeenCalled();
  });
});