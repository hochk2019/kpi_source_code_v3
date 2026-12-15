import { fetchWithAuth } from '@/auth/localAuth.js';
import { requestV4Json } from '@/lib/v4WriteRequest.js';

// admin-area-upgrade (design 2.5): moi request cua trang Quan tri di qua day (fetchWithAuth ben
// trong requestV4Json). Loi nem V4WriteError voi cau tieng Viet cua may chu. D2-D5 them ham.

const BASE = '/api/v4/admin';
// design 4.5: tao/sua/xoa tai khoan di qua auth module (envelope giong nhau), khong phai admin base.
const AUTH_BASE = '/api/v4/auth';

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
    /** design 9: moi tai khoan (du trang thai) + nhan vien chua co tai khoan + so holder. */
    getAccounts() {
      return request('GET', `${BASE}/accounts`);
    },
    /** design 9: mot tai khoan kem phien dang dang nhap va hoat dong gan day. */
    getAccount(username) {
      return request('GET', `${BASE}/accounts/${encodeURIComponent(username)}`);
    },
    /** design 4.5/3.4: quyen (full map), vai tro, ho so, khoa/mo khoa qua cung route PATCH. */
    updateAccount(username, payload) {
      return request('PATCH', `${AUTH_BASE}/accounts/${encodeURIComponent(username)}`, payload);
    },
    /** design 4.4: khong gui password — may chu sinh mat khau tam, tra ve mot lan. */
    createAccount(payload) {
      return request('POST', `${AUTH_BASE}/accounts`, payload);
    },
    /** design 4.4: dat lai mat khau — may chu sinh mat khau tam, xoa moi phien cua tai khoan. */
    resetAccountPassword(username) {
      return request('POST', `${AUTH_BASE}/accounts/${encodeURIComponent(username)}/password`, {});
    },
    /** design 4.5: xoa mem — khoi phuc duoc trong muc "Da xoa". */
    deleteAccount(username) {
      return request('DELETE', `${AUTH_BASE}/accounts/${encodeURIComponent(username)}`);
    },
    /** design 4.5: khoi phuc tai khoan da xoa (status deleted -> active). */
    restoreAccount(username) {
      return request('POST', `${AUTH_BASE}/accounts/${encodeURIComponent(username)}/restore`, {});
    },
    /** design 7.4: dang xuat mot phien tu xa; id la 16 ky tu hex dau cua sha256(token). */
    revokeSession(sessionId) {
      return request('DELETE', `${BASE}/sessions/${encodeURIComponent(sessionId)}`);
    },
    /** design 4.6: bat dau xem thu voi quyen cua tai khoan khac (30 phut, chi doc). */
    startViewAs(username) {
      return request('POST', `${BASE}/view-as`, { username });
    },
    /** design 4.6: thoat xem thu — luon 200, xoa phien xem thu va cookie. */
    stopViewAs() {
      return request('POST', `${BASE}/view-as/stop`, {});
    },
    /** design 7.4: strip + bang phien + bang may cua muc Truy cap trong mot request. */
    getAccess() {
      return request('GET', `${BASE}/access`);
    },
    /** design 7.4: lich su dang nhap, phan trang bang cursor before. */
    getAccessLogins({ before, limit } = {}) {
      const params = new URLSearchParams();
      if (before) params.set('before', before);
      if (limit) params.set('limit', String(limit));
      const text = params.toString();
      return request('GET', `${BASE}/access/logins${text ? `?${text}` : ''}`);
    },
    /** design 7.4: dat ten/xoa ten (label rong) hoac chan/bo chan mot may theo IP. */
    patchMachine(ip, payload) {
      return request('PATCH', `${BASE}/machines/${encodeURIComponent(ip)}`, payload);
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
