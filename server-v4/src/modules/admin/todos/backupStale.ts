// admin-area-upgrade B4 (design 5.2 row 2): sao luu bi tre.
// Incident khi backup bat va (chua tung thanh cong ma cai dat cu hon 24h,
// hoac lan thanh cong cuoi cu hon 48h). {d} = so ngay tron tu lan thanh cong cuoi, it nhat 1.

import type { Todo, TodoRuleDeps } from './types.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export async function backupStale(deps: TodoRuleDeps): Promise<Todo | null> {
  if (!deps.readBackupStatus) {
    return null;
  }
  const backup = await deps.readBackupStatus();
  if (!backup || backup.enabled !== true) {
    return null;
  }
  const now = (deps.now ?? (() => Date.now()))();

  let days = 0;
  if (backup.lastSuccessAt) {
    const elapsed = now - new Date(backup.lastSuccessAt).getTime();
    if (elapsed < 48 * 60 * 60 * 1000) {
      return null;
    }
    days = Math.max(1, Math.floor(elapsed / DAY_MS));
  } else {
    const settingsAt = backup.settingsChangedAt ? new Date(backup.settingsChangedAt).getTime() : null;
    if (settingsAt === null || now - settingsAt < DAY_MS) {
      return null;
    }
    days = 1;
  }

  const base = `${days} ngày chưa sao lưu được dữ liệu`;
  return {
    id: 'backup-stale',
    level: 'incident',
    text: backup.lastError ? `${base}: ${backup.lastError}` : base,
    action: {
      label: 'Mở mục Sao lưu',
      href: '?tab=admin&view=backup',
      requires: ['dataHealthManage'],
    },
  };
}
