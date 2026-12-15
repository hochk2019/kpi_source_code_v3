import { fetchWithAuth } from '@/auth/localAuth.js';
import { requestV4Json } from '@/lib/v4WriteRequest.js';

// admin-area-upgrade (design 2.5): moi request cua trang Quan tri di qua day (fetchWithAuth ben
// trong requestV4Json). Loi nem V4WriteError voi cau tieng Viet cua may chu. D2-D5 them ham.

const BASE = '/api/v4/admin';

function logQuery({ q, area, actor, from, to, before, limit } = {}) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (area) params.set('area', area);
  if (actor) params.set('actor', actor);
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  if (before) params.set('before', before);
  if (limit) params.set('limit', String(limit));
  const text = params.toString();
  return text ? `?${text}` : '';
}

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
    /** design 6.3: mot trang nhat ky hop nhat; before la cursor cua trang truoc. */
    getLog(filters = {}) {
      return request('GET', `${BASE}/log${logQuery(filters)}`);
    },
    /** design 6.3: chi tiet mot dong nhat ky (changes + facts). */
    getLogDetail(id) {
      return request('GET', `${BASE}/log/detail?id=${encodeURIComponent(id)}`);
    },
    /** design 6.3: tai CSV cac dong khop bo loc (toi da 5.000, UTF-8 BOM). */
    async downloadLogCsv(filters = {}) {
      const response = await fetchWithAuth(`${BASE}/log/export${logQuery(filters)}`, {
        headers: { Accept: 'text/csv' },
      });
      if (!response.ok) {
        throw new Error('Không tải được file CSV. Vui lòng thử lại.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const stamp = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      link.download = `nhat-ky-${stamp.getFullYear()}${pad(stamp.getMonth() + 1)}${pad(stamp.getDate())}-${pad(stamp.getHours())}${pad(stamp.getMinutes())}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    },
  };
}

export const adminApi = createAdminApi();
