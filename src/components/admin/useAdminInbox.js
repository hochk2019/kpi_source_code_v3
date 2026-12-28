import { useCallback, useEffect, useState } from 'react';

import { getAuth } from '@/auth/localAuth.js';
import { requestV4Json } from '@/lib/v4WriteRequest.js';
import { resolveAdminViews } from './adminAccess.js';

// admin-area-upgrade E2 (design 5.5 + 11.1): hop thu quan tri cua chuong.
// Mở được Quản trị hoặc được sửa MST (chỉ nhận cảnh báo dịch vụ).
// Dùng 1 request lúc mount, mỗi lần mở chuông
// component goi refetch. Khong nhip dinh ky. Loi bi nuot: items rong —
// chuong khong bao gio chet vi inbox quan tri.

const EMPTY_INBOX = { items: [], count: 0 };

const toInbox = (data) => ({
  items: Array.isArray(data?.items) ? data.items : [],
  count: Number.isFinite(Number(data?.count)) ? Number(data.count) : 0,
});

export function useAdminInbox() {
  const permissions = getAuth()?.permissions;
  const enabled = permissions?.mstEdit === true || resolveAdminViews(permissions).length > 0;
  const [inbox, setInbox] = useState(EMPTY_INBOX);

  const refetch = useCallback(() => {
    if (!enabled) {
      return;
    }
    requestV4Json('GET', '/api/v4/admin/inbox')
      .then((data) => setInbox(toInbox(data)))
      .catch(() => setInbox(EMPTY_INBOX));
  }, [enabled]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { ...inbox, refetch };
}

export default useAdminInbox;
