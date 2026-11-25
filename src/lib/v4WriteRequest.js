import { fetchWithAuth } from '../auth/localAuth.js';

// Lỗi của một lệnh ghi API v4: `message` đã là câu tiếng Việt để hiện thẳng cho người dùng.
export class V4WriteError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'V4WriteError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const V4_FALLBACK_MESSAGES = Object.freeze({
  0: 'Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.',
  400: 'Dữ liệu chưa hợp lệ, vui lòng kiểm tra lại.',
  401: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  403: 'Bạn không có quyền thực hiện thao tác này.',
  404: 'Không tìm thấy dữ liệu cần lưu. Vui lòng tải lại trang.',
  409: 'Dữ liệu đã được người khác chỉnh sửa. Vui lòng tải lại và thử lại.',
  413: 'Dữ liệu gửi lên quá lớn.',
  501: 'Chế độ lưu dự phòng (SQLite) chưa hỗ trợ thao tác này.',
  default: 'Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau.',
});

// Mã lỗi mà câu máy chủ là tiếng Anh chung chung: luôn dùng câu dự phòng.
const GENERIC_ERROR_CODES = new Set(['validation_error', 'VALIDATION_FAILED', 'internal_error']);

export function fallbackMessageForStatus(status) {
  return Object.prototype.hasOwnProperty.call(V4_FALLBACK_MESSAGES, status)
    ? V4_FALLBACK_MESSAGES[status]
    : V4_FALLBACK_MESSAGES.default;
}

async function readJsonSafely(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function pickErrorMessage(status, error) {
  if (typeof error === 'string' && error.trim()) return error;
  const serverMessage = typeof error?.message === 'string' ? error.message.trim() : '';
  if (serverMessage && !GENERIC_ERROR_CODES.has(error?.code) && status < 500) return serverMessage;
  return fallbackMessageForStatus(status);
}

/**
 * Gửi một lệnh ghi tới API v4 miền (không qua shared-sync) và trả `data` của phản hồi.
 * Dùng cho mọi đường ghi v4 mới; lỗi ném `V4WriteError` với câu tiếng Việt để hiện thẳng.
 * Không ghi cache, không tự thử lại: nơi gọi tự cập nhật cache sau khi thành công.
 */
export async function requestV4Json(method, url, body, { fetchFn = (...args) => fetchWithAuth(...args) } = {}) {
  const init = body === undefined
    ? { method }
    : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  let response;
  try {
    response = await fetchFn(url, init);
  } catch {
    throw new V4WriteError(0, 'network_error', V4_FALLBACK_MESSAGES[0]);
  }
  const status = Number(response?.status) || 0;
  const json = await readJsonSafely(response);
  if (!response?.ok || json?.ok === false) {
    const error = json?.error;
    const code = (typeof error?.code === 'string' && error.code) || `http_${status}`;
    throw new V4WriteError(status, code, pickErrorMessage(status, error), error?.details);
  }
  return json?.data !== undefined ? json.data : json;
}
