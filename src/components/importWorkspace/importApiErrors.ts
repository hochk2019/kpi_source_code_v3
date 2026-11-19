import { IMPORT_COPY } from './importWorkspaceCopy';

const E = IMPORT_COPY.errors;
const RAW_BODY_PREFIX = 'Request body';

export class ImportApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ImportApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const CODE_MESSAGES: Record<string, string> = {
  preview_stale: E.previewStale,
  review_locked: E.reviewLocked,
  payload_too_large: E.payloadTooLarge,
  invalid_json: E.invalidJson,
  VALIDATION_FAILED: E.validation,
  invalid_request: E.validation,
  auth_required: E.authRequired,
  job_stale: E.jobStale,
  file_import_unavailable: E.unavailable,
  lifecycle_unavailable: E.unavailable,
  network: E.network,
};

const hasOwn = (obj: object, key: string): boolean => Object.prototype.hasOwnProperty.call(obj, key);

function messageForStatus(status: number): string {
  switch (status) {
    case 0: return E.network;
    case 400: return E.validation;
    case 401: return E.authRequired;
    case 403: return E.forbidden;
    case 404: return E.notFound;
    case 409: return E.previewStale;
    case 413: return E.payloadTooLarge;
    default: return status >= 500 && status <= 599 ? E.server : E.unknown;
  }
}

/**
 * Thứ tự ưu tiên: `code` đã biết → (403/409 có message server tiếng Việt) → `status` → `errors.unknown`.
 * Không bao giờ trả chuỗi bắt đầu bằng "Request body".
 */
export function messageForImportError(status: number, code: string, serverMessage?: string): string {
  if (hasOwn(CODE_MESSAGES, code)) return CODE_MESSAGES[code];
  const text = typeof serverMessage === 'string' ? serverMessage.trim() : '';
  if ((status === 403 || status === 409) && text && !text.startsWith(RAW_BODY_PREFIX)) return text;
  return messageForStatus(status);
}

async function readBody(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

/** Chuyển response lỗi (hoặc lỗi `fetch`) thành `ImportApiError` có thông điệp tiếng Việt. */
export async function toImportApiError(response: Response | null, cause?: unknown): Promise<ImportApiError> {
  if (!response) {
    return new ImportApiError(0, 'network', E.network, cause);
  }
  const body = (await readBody(response)) as
    | { error?: { code?: unknown; message?: unknown; details?: unknown } | string }
    | null;
  const err = body && typeof body === 'object' && body.error && typeof body.error === 'object' ? body.error : undefined;
  const code = typeof err?.code === 'string' ? err.code : '';
  const serverMessage = typeof err?.message === 'string' ? err.message : undefined;
  return new ImportApiError(
    response.status,
    code,
    messageForImportError(response.status, code, serverMessage),
    err?.details,
  );
}
