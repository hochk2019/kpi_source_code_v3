// admin-area-upgrade B4 (design 5.2 row 1): dong bo ECUS loi >= 3 lan lien tiep.

import { formatCount, formatVietnamDateTime } from './todoFormat.js';
import type { Todo, TodoRuleDeps } from './types.js';

export async function syncFailing(deps: TodoRuleDeps): Promise<Todo | null> {
  if (!deps.readSyncStatus) {
    return null;
  }
  const sync = await deps.readSyncStatus();
  const failures = sync?.consecutiveFailures ?? 0;
  if (!sync || failures < 3) {
    return null;
  }
  return {
    id: 'sync-failing',
    level: 'incident',
    text: `Đồng bộ ECUS lỗi ${formatCount(failures)} lần liên tiếp. Lần cuối ${formatVietnamDateTime(sync.lastAttemptAt)}: ${sync.lastError ?? ''}`,
    action: {
      label: 'Mở cài đặt đồng bộ',
      href: '?tab=import&importTab=settings',
      requires: ['syncManage'],
    },
  };
}
