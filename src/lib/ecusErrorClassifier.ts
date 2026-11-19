// ─── ECUS Error Classifier ───────────────────────────────────────────────────
// Pure utility: classifies raw SQL/network errors into user-facing categories
// with Vietnamese messages and severity levels.
//
// Feature: ecus-sync-redesign
// Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5

import type { ClassifiedError, ErrorCategory, ErrorSeverity } from './ecusTypes';

// ─── Input Types ─────────────────────────────────────────────────────────────

export interface RawError {
  code?: string;
  message?: string;
  name?: string;
  number?: number; // SQL Server error number
  originalError?: {
    code?: string;
    message?: string;
  };
}

export interface ClassifyErrorContext {
  timeout: number; // configured timeout in seconds
  server?: string; // target server for message interpolation
}

// ─── Vietnamese Message Templates ────────────────────────────────────────────

const MESSAGE_TEMPLATES: Record<ErrorCategory, string> = {
  connection_timeout:
    'Hết thời gian kết nối ({timeout}s). Thử tăng thời gian chờ hoặc kiểm tra kết nối mạng đến SQL Server.',
  query_timeout:
    'Truy vấn quá thời gian cho phép ({timeout}s). Thử thu hẹp khoảng thời gian hoặc tăng timeout.',
  auth_failure:
    'Xác thực thất bại. Kiểm tra tài khoản và mật khẩu SQL Server trong cấu hình.',
  network_unreachable:
    'Không thể kết nối đến máy chủ {server}. Kiểm tra địa chỉ IP và tường lửa.',
  unknown: '', // built dynamically from raw error
};

// ─── Severity Mapping ────────────────────────────────────────────────────────

const SEVERITY_MAP: Record<ErrorCategory, ErrorSeverity> = {
  connection_timeout: 'warning',
  query_timeout: 'warning',
  auth_failure: 'error',
  network_unreachable: 'error',
  unknown: 'info',
};

// ─── Classification Logic ────────────────────────────────────────────────────

/**
 * Determines the error category from raw error signals.
 *
 * Priority order matters — connection_timeout before query_timeout because
 * both share the ETIMEOUT code.
 */
function classify(error: RawError): ErrorCategory {
  const code = error.code ?? error.originalError?.code ?? '';
  const message = (
    error.message ?? error.originalError?.message ?? ''
  ).toLowerCase();
  const originalMessage = (error.originalError?.message ?? '').toLowerCase();
  const sqlNumber = error.number;

  // 1. ETIMEOUT + connect context → connection_timeout
  if (code === 'ETIMEOUT') {
    if (
      message.includes('connect') ||
      originalMessage.includes('connect')
    ) {
      return 'connection_timeout';
    }
    // ETIMEOUT without connect context → query_timeout
    return 'query_timeout';
  }

  // 2. EREQUEST with timeout-related message → query_timeout
  if (code === 'EREQUEST') {
    if (
      message.includes('timeout') ||
      message.includes('timed out') ||
      originalMessage.includes('timeout') ||
      originalMessage.includes('timed out')
    ) {
      return 'query_timeout';
    }
  }

  // 3. Auth failure: ELOGIN or SQL Server error 18456
  if (code === 'ELOGIN' || sqlNumber === 18456) {
    return 'auth_failure';
  }

  // 4. Network unreachable: ESOCKET, ENOTFOUND, ENETUNREACH
  if (code === 'ESOCKET' || code === 'ENOTFOUND' || code === 'ENETUNREACH') {
    return 'network_unreachable';
  }

  // 5. Fallback
  return 'unknown';
}

// ─── Message Interpolation ───────────────────────────────────────────────────

function interpolateMessage(
  category: ErrorCategory,
  error: RawError,
  context: ClassifyErrorContext,
): string {
  if (category === 'unknown') {
    const code = error.code ?? error.originalError?.code ?? '';
    const msg = error.message ?? error.originalError?.message ?? '';
    const parts: string[] = [];
    if (code) parts.push(code);
    if (msg) parts.push(msg);
    const prefix = parts.length > 0 ? parts.join(': ') + '. ' : '';
    return prefix + 'Liên hệ quản trị viên nếu lỗi tiếp tục xảy ra.';
  }

  let template = MESSAGE_TEMPLATES[category];
  // Function replacers avoid `$&`, `$$`, `$1` special patterns in user-provided values.
  const timeoutText = String(context.timeout);
  const serverText = context.server ?? 'unknown';
  template = template.replace('{timeout}', () => timeoutText);
  template = template.replace('{server}', () => serverText);
  return template;
}

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Pure function: classifies a raw backend error into a user-facing category
 * with a Vietnamese message and severity level.
 *
 * Exported for property-based testing.
 */
export function classifyEcusError(
  error: RawError,
  context: ClassifyErrorContext,
): ClassifiedError {
  const category = classify(error);
  const severity = SEVERITY_MAP[category];
  const message = interpolateMessage(category, error, context);

  return {
    category,
    severity,
    message,
    rawCode: error.code ?? error.originalError?.code,
    rawMessage: error.message ?? error.originalError?.message,
  };
}

/**
 * Pure function: returns the severity level for a given error category.
 */
export function errorSeverity(category: ErrorCategory): ErrorSeverity {
  return SEVERITY_MAP[category] ?? 'info';
}
