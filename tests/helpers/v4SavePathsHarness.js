// Khung test chung cho spec v4-save-paths-data-loss-fix (task 1, 2): giả `fetch` theo bảng định tuyến,
// đếm unhandled rejection, gom kết quả thao tác lưu. Không import gì từ `src/`.
import { vi } from 'vitest';

export const GUARDED_KEYS = Object.freeze([
  'kpi_adjustments_v1',
  'kpi_rules_v2',
  'mst_rows_v2',
  'mst_history_v1',
  'ui_layout_config_v1',
]);

const GUARDED_KEY_SET = new Set(GUARDED_KEYS);
const OPEN_WRITE_KEYS = new Set(['team_roster_v1', 'kpi_command_center_pins_v1']);
const STORAGE_PATH = /^\/api\/v4\/shared-sync\/storage\/([^/]+)$/;
const DOMAIN_WRITE_PATHS = [
  /^\/api\/v4\/kpi-adjustments(\/|$)/,
  /^\/api\/v4\/kpi-rules(\/|$)/,
  /^\/api\/v4\/rules(\/|$)/,
  /^\/api\/v4\/mst-assignments(\/|$)/,
  /^\/api\/v4\/ui-preferences(\/|$)/,
  /^\/api\/v4\/hq-agencies(\/|$)/,
];

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function parseBody(raw) {
  if (typeof raw !== 'string') return raw ?? undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function parseStoredValue(value) {
  if (typeof value !== 'string') return value ?? null;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

// Cùng dạng phản hồi route PUT `/storage/:key` (server-v4/src/app/shared-sync/sharedSyncRoutes.ts).
function storageWriteBody(key, body) {
  const value = parseStoredValue(body?.value);
  const meta = { requestId: 'stub-request', durationMs: 0 };
  if (key === 'team_roster_v1') {
    meta.mstSync = { status: 'synced', updatedRows: 0, historyCount: 0 };
  }
  return { ok: true, key, value, raw: value === null ? null : JSON.stringify(value), meta };
}

function guardedKeyOf(path) {
  const match = STORAGE_PATH.exec(path);
  if (!match) return null;
  const key = decodeURIComponent(match[1]);
  return GUARDED_KEY_SET.has(key) ? key : null;
}

function isDomainWrite(method, path) {
  if (method === 'GET' || method === 'HEAD') return false;
  if (method === 'PATCH' && path === '/api/v4/shared-sync/declarations') return true;
  return DOMAIN_WRITE_PATHS.some((pattern) => pattern.test(path));
}

// Khóa okHandlers: "<METHOD|*> <mẫu đường dẫn>", mẫu hỗ trợ `:tên` (một đoạn) và `*` (phần còn lại).
function compileHandlers(okHandlers) {
  return Object.entries(okHandlers || {}).map(([spec, handler]) => {
    const [method, pattern = ''] = spec.trim().split(/\s+/, 2);
    const names = [];
    const source = pattern
      .split(/(:\w+|\*)/)
      .map((part) => {
        if (part === '*') return '.*';
        if (part.startsWith(':')) {
          names.push(part.slice(1));
          return '([^/]+)';
        }
        return part.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
      })
      .join('');
    return { method: method.toUpperCase(), regex: new RegExp(`^${source}$`), names, handler };
  });
}

/**
 * Giả `globalThis.fetch`. Handler nhận `{ method, path, query, body, params }` và trả `{ status?, body }`
 * (không trả gì thì dùng phản hồi mặc định).
 * `mode`: 'ok' | 'fail' (trả `failStatus`) | 'network' (`fetch` ném TypeError như khi mất mạng).
 * `failOpenPuts`: khi mode khác 'ok', PUT các khóa shared-sync máy chủ vẫn nhận ghi (team_roster_v1...) cũng lỗi theo mode.
 */
export function installFetchStub({ mode = 'fail', failStatus = 500, guardedPutStatus = 404, okHandlers = {}, failOpenPuts = false } = {}) {
  const calls = [];
  const handlers = compileHandlers(okHandlers);

  function runHandler(call) {
    for (const entry of handlers) {
      if (entry.method !== '*' && entry.method !== call.method) continue;
      const match = entry.regex.exec(call.path);
      if (!match) continue;
      const params = Object.fromEntries(entry.names.map((name, index) => [name, decodeURIComponent(match[index + 1])]));
      const result = entry.handler({ ...call, params });
      if (result && typeof result === 'object' && 'body' in result) {
        return jsonResponse(result.status ?? 200, result.body);
      }
    }
    return null;
  }

  function failure() {
    if (mode === 'network') throw new TypeError('Failed to fetch');
    return jsonResponse(failStatus, { ok: false, error: { code: 'internal_error', message: 'boom' } });
  }

  function route(call) {
    const storage = STORAGE_PATH.exec(call.path);
    if (storage) {
      const key = decodeURIComponent(storage[1]);
      if (call.method === 'GET') {
        return jsonResponse(200, { ok: true, key, value: null, raw: null, meta: { requestId: 'stub-request', durationMs: 0 } });
      }
      if (call.method === 'PUT' && OPEN_WRITE_KEYS.has(key)) {
        if (failOpenPuts && mode !== 'ok') return failure();
        return jsonResponse(200, storageWriteBody(key, call.body));
      }
      if (call.method === 'PUT' && GUARDED_KEY_SET.has(key)) {
        return guardedPutStatus < 300
          ? jsonResponse(guardedPutStatus, storageWriteBody(key, call.body))
          : jsonResponse(guardedPutStatus, { ok: false, error: { code: 'not_found', message: 'Not Found' } });
      }
    }
    if (isDomainWrite(call.method, call.path)) {
      if (mode !== 'ok') return failure();
      return runHandler(call) ?? jsonResponse(200, { ok: true, data: call.body ?? {} });
    }
    return runHandler(call) ?? jsonResponse(200, { ok: true });
  }

  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init = {}) => {
    const href = typeof input === 'string' ? input : input?.url ?? String(input);
    const url = new URL(href, 'http://localhost');
    const call = {
      method: String(init?.method ?? input?.method ?? 'GET').toUpperCase(),
      path: url.pathname,
      query: Object.fromEntries(url.searchParams.entries()),
      body: parseBody(init?.body),
    };
    calls.push(call);
    const response = route(call);
    call.status = response.status;
    return response;
  });

  return {
    calls,
    guardedPuts: () => calls.filter((call) => call.method === 'PUT' && guardedKeyOf(call.path)),
    callsTo: (method, regex) => calls.filter((call) => call.method === method && regex.test(call.path)),
    /** Đổi cách máy chủ giả trả lời cho các lời gọi sau đó (dùng khi một chuỗi thao tác gặp lúc được lúc lỗi). */
    setMode: (nextMode, nextFailStatus = failStatus) => {
      mode = nextMode;
      failStatus = nextFailStatus;
    },
    restore: () => spy.mockRestore(),
  };
}

/** Gỡ tạm listener `unhandledRejection` của Vitest để mã chưa sửa không làm hỏng cả lượt chạy (T-02). */
export function captureUnhandledRejections() {
  const saved = process.listeners('unhandledRejection');
  process.removeAllListeners('unhandledRejection');
  const events = [];
  const listener = (reason) => {
    events.push(reason);
  };
  process.on('unhandledRejection', listener);
  return {
    events,
    restore() {
      process.off('unhandledRejection', listener);
      for (const fn of saved) process.on('unhandledRejection', fn);
    },
  };
}

export async function settle(fn) {
  try {
    const value = await fn();
    if (value && typeof value === 'object' && value.ok === false) {
      return { ok: false, error: value, value };
    }
    return { ok: true, value };
  } catch (error) {
    return { ok: false, error };
  }
}

export function flushAsync(ms = 30) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Promise bị từ chối đã gắn sẵn `.catch`, để nơi gọi không chờ cũng không sinh unhandled rejection. */
export function preHandledReject(error) {
  const promise = Promise.reject(error);
  promise.catch(() => {});
  return promise;
}
