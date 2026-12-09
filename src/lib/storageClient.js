import { fetchWithAuth } from '../auth/localAuth.js';
import { SHARED_LIGHT_BOOTSTRAP_MODE } from '../../packages/domain/src/bootstrapStorageKeys.js';

export const STORAGE_LIMIT_ERROR_MESSAGE = 'Dung lượng dữ liệu vượt quá giới hạn máy chủ.';
const SHARED_SYNC_BASE_PATH = '/api/v4/shared-sync';

// Cache for synchronous reads (to quickly render UI on load)
const cache = new Map();
const listeners = new Map();

// Mặc định rỗng: để fetchWithAuth/buildUrl tự áp VITE_API_BASE (và ưu tiên dev proxy khi khác origin).
// Ghép thẳng VITE_API_BASE ở đây sẽ bỏ qua proxy, vd. :6000 bị trình duyệt chặn ERR_UNSAFE_PORT.
let apiBase = '';

function normalizeBaseUrl(base) {
  if (!base) return '';
  return base.endsWith('/') ? base.slice(0, -1) : base;
}

export function subscribe(key, listener) {
  const fn = typeof listener === 'function' ? listener : null;
  if (!fn) return () => { };
  if (!listeners.has(key)) listeners.set(key, new Set());
  listeners.get(key).add(fn);
  return () => {
    const subs = listeners.get(key);
    if (subs) {
      subs.delete(fn);
      if (subs.size === 0) listeners.delete(key);
    }
  };
}

function notify(key) {
  const subs = listeners.get(key);
  if (!subs) return;
  const value = cache.has(key) ? cache.get(key) : null;
  for (const fn of subs) {
    try { fn(value); } catch (err) { console.error('Shared storage listener error', err); }
  }
}

export function getItem(key) {
  return cache.has(key) ? cache.get(key) : null;
}

export function updateCachedItem(key, value) {
  if (!key) return null;
  // Notify chỉ khi nội dung thực sự đổi (E1 spec report-page-upgrade): refresh khi mở trang
  // ghi lại y hệt dữ liệu bootstrap đã nạp — listener chạy lại vô ích kéo theo refetch thừa.
  if (value === null || value === undefined) {
    if (!cache.has(key)) return getItem(key);
    cache.delete(key);
  } else {
    const serialized = typeof value === 'string' ? value : JSON.stringify(value);
    if (cache.get(key) === serialized) return getItem(key);
    cache.set(key, serialized);
  }
  notify(key);
  return getItem(key);
}

// --------------------- Direct API Operations ---------------------

export async function setItem(key, value) {
  const payload = value === null || value === undefined ? { value: null } : { value };
  const target = `${normalizeBaseUrl(apiBase)}${SHARED_SYNC_BASE_PATH}/storage/${encodeURIComponent(key)}`;

  // Optimistic cache update for immediate synchronous reads
  updateCachedItem(key, value);

  const response = await fetchWithAuth(target, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Failed to save ${key}: HTTP ${response.status}`);
  }

  return value;
}

export async function removeItem(key) {
  await setItem(key, null);
}

export async function patchDeclRows(updates, options = {}) {
  const list = Array.isArray(updates) ? updates : [];
  if (list.length === 0) return { ok: true, updated: 0 };

  const target = `${normalizeBaseUrl(apiBase)}${SHARED_SYNC_BASE_PATH}/declarations`;
  const payload = { updates: list };
  if (options?.actor) payload.actor = options.actor;
  if (options?.detail) payload.detail = options.detail;

  const response = await fetchWithAuth(target, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    let body = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    const error = new Error(
      body?.error?.message || 'Không lưu được tờ khai lên máy chủ (HTTP ' + response.status + '). Vui lòng thử lại.',
    );
    error.status = response.status;
    error.code = body?.error?.code || '';
    throw error;
  }
  return await response.json();
}

export async function initSharedStorage(options = {}) {
  // Previously triggered background worker loops -> Now just updates api base.
  apiBase = options.baseUrl ?? apiBase;
  return true;
}

// Nạp snapshot nhẹ (roster, quy tắc, đại lý, cấu hình) vào cache sau khi có phiên đăng nhập.
// Các khóa nặng (tờ khai, gán MST, điểm KPI) do từng trang tự nạp khi mở qua refreshSharedKeys.
export async function loadSharedBootstrap(options = {}) {
  const mode = options.mode || SHARED_LIGHT_BOOTSTRAP_MODE;
  const target = `${normalizeBaseUrl(apiBase)}${SHARED_SYNC_BASE_PATH}/bootstrap?mode=${encodeURIComponent(mode)}`;

  let payload;
  try {
    const response = await fetchWithAuth(target, { method: 'GET' });
    if (!response.ok) return false;
    payload = await response.json();
  } catch (error) {
    console.warn('Không thể nạp dữ liệu dùng chung từ máy chủ', error);
    return false;
  }

  const data = payload?.data;
  if (data && typeof data === 'object') {
    for (const [key, raw] of Object.entries(data)) {
      // Máy chủ chưa có dữ liệu (null) thì bỏ qua: không xóa cache cục bộ,
      // tránh mất dữ liệu đang hiển thị khi khóa chưa từng được đồng bộ lên.
      if (raw === null || raw === undefined) continue;
      updateCachedItem(key, raw);
    }
  }
  return true;
}

export async function refreshSharedKeys(keys) {
  const targets = Array.isArray(keys) ? keys : [keys];
  const results = {};

  await Promise.allSettled(
    targets.map(async (key) => {
      const url = `${normalizeBaseUrl(apiBase)}${SHARED_SYNC_BASE_PATH}/storage/${encodeURIComponent(key)}`;
      const response = await fetchWithAuth(url, { method: 'GET' });
      if (!response.ok) throw new Error('Fetch failed');

      const payload = await response.json();
      const raw = payload?.raw;

      if (raw === null || raw === undefined) {
        // Máy chủ chưa có dữ liệu cho khóa này: không xóa cache cục bộ (BC-B7/BC-B8/PR-H7),
        // chỉ báo về null để nơi gọi biết là không có gì để nạp.
        results[key] = null;
      } else {
        updateCachedItem(key, raw);
        results[key] = payload?.value ?? null;
      }
    })
  );

  return results;
}

// --------------------- Stub Operations ---------------------
// Removed offline queue logic. Keeping empty functions so exports don't break App.js and helpers.
export function clearStorageCache() { cache.clear(); }
export function getSyncStatus() { return { remoteEnabled: true, waitingForBackend: false, queueSize: 0 }; }
export function subscribeSyncStatus() { return () => { }; }
export async function waitForSharedWrites() { return true; }
export function resetStorageClientForTests() { clearStorageCache(); }
export const sharedStorageKeys = new Set([
  'decl_rows_v1', 'mst_rows_v2', 'mst_history_v1', 'decl_history_v1',
  'kpi_rules_v2', 'team_roster_v1', 'audit_logs_v1', 'import_logs_v1',
  'hq_agencies_v1', 'hq_history_v1', 'kpi_users_v1', 'kpi_adjustments_v1',
  'kpi_adjustment_settings_v1', 'kpi_report_schedule_v1', 'kpi_command_center_pins_v1',
  'ui_layout_config_v1'
]);

