import { requestV4Json } from '@/lib/v4WriteRequest.js';

// admin-area-upgrade (design 2.5): moi request cua trang Quan tri di qua day (fetchWithAuth ben
// trong requestV4Json). Loi nem V4WriteError voi cau tieng Viet cua may chu. D2-D5 them ham.

const BASE = '/api/v4/admin';

export function createAdminApi({ request = requestV4Json } = {}) {
  return {
    /** design 5.1: mot request ve ca muc Tinh trang he thong. */
    getOverview() {
      return request('GET', `${BASE}/overview`);
    },
    /** design 5.4: chay kiem tra du lieu ngay (ket qua hien o lan tai overview sau). */
    runDataCheck() {
      return request('POST', `${BASE}/check/run`, {});
    },
  };
}

export const adminApi = createAdminApi();
