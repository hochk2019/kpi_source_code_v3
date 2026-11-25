import { describe, expect, it, vi } from 'vitest';

import { putSharedStorageItem } from '@/lib/sharedStorageWrite.js';
import { getItem } from '@/lib/storageClient.js';

// v4-save-paths 8.21: ghi một khóa shared-sync mà KHÔNG ghi cache trước; nơi gọi tự ghi cache sau khi máy chủ xác nhận.
describe('putSharedStorageItem', () => {
  it('trả value và meta của máy chủ, cache chưa đổi', async () => {
    const roster = { version: 1, teams: [] };
    const mstSync = { status: 'synced', updatedRows: 1, historyCount: 1 };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true, status: 200,
      json: async () => ({ ok: true, key: 'team_roster_v1', value: roster, raw: JSON.stringify(roster), meta: { mstSync, requestId: 'r1' } }),
    });

    const result = await putSharedStorageItem('team_roster_v1', JSON.stringify(roster));

    expect(result).toEqual({ value: roster, meta: { mstSync, requestId: 'r1' } });
    expect(String(fetchMock.mock.calls[0][0])).toContain('/api/v4/shared-sync/storage/team_roster_v1');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'PUT', body: JSON.stringify({ value: JSON.stringify(roster) }) });
    expect(getItem('team_roster_v1')).toBeNull();
    fetchMock.mockRestore();
  });

  it('bị từ chối: ném câu tiếng Việt của máy chủ, cache không đổi', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false, status: 403, json: async () => ({ ok: false, error: { code: 'forbidden', message: 'Bạn không có quyền quản lý tổ đội.' } }),
    });
    await expect(putSharedStorageItem('team_roster_v1', '{}')).rejects.toMatchObject({ status: 403, message: 'Bạn không có quyền quản lý tổ đội.' });
    expect(getItem('team_roster_v1')).toBeNull();
    fetchMock.mockRestore();
  });
});