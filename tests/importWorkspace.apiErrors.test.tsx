import { describe, expect, it } from 'vitest';
import {
  ImportApiError,
  messageForImportError,
  toImportApiError,
} from '@/components/importWorkspace/importApiErrors';
import { IMPORT_COPY } from '@/components/importWorkspace/importWorkspaceCopy';

const E = IMPORT_COPY.errors;

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('messageForImportError — theo code', () => {
  it.each([
    ['preview_stale', E.previewStale],
    ['review_locked', E.reviewLocked],
    ['payload_too_large', E.payloadTooLarge],
    ['invalid_json', E.invalidJson],
    ['VALIDATION_FAILED', E.validation],
    ['invalid_request', E.validation],
    ['auth_required', E.authRequired],
    ['job_stale', E.jobStale],
    ['file_import_unavailable', E.unavailable],
    ['lifecycle_unavailable', E.unavailable],
  ])('code %s ra đúng chuỗi', (code, expected) => {
    expect(messageForImportError(500, code, 'bất kỳ')).toBe(expected);
  });

  it('code không phải khóa riêng của bảng (vd. "toString") không làm hỏng', () => {
    expect(messageForImportError(500, 'toString')).toBe(E.server);
  });
});

describe('messageForImportError — theo status', () => {
  it.each([
    [401, E.authRequired],
    [404, E.notFound],
    [413, E.payloadTooLarge],
    [500, E.server],
    [503, E.server],
    [418, E.unknown],
    [0, E.network],
  ])('status %i', (status, expected) => {
    expect(messageForImportError(status, '')).toBe(expected);
  });

  it('403/409 dùng message server tiếng Việt', () => {
    expect(messageForImportError(403, '', 'Bạn không có quyền quản lý đồng bộ ECUS.')).toBe(
      'Bạn không có quyền quản lý đồng bộ ECUS.',
    );
    expect(messageForImportError(409, '', 'Tờ khai đang được xử lý.')).toBe('Tờ khai đang được xử lý.');
  });

  it('403/409 không dùng message bắt đầu "Request body"', () => {
    expect(messageForImportError(403, '', 'Request body validation failed')).toBe(E.forbidden);
    expect(messageForImportError(409, '', 'Request body validation failed')).toBe(E.previewStale);
  });

  it('status khác không dùng message server', () => {
    expect(messageForImportError(400, '', 'Request body validation failed')).toBe(E.validation);
    expect(messageForImportError(500, '', 'Lỗi tuỳ ý')).toBe(E.server);
  });
});

describe('toImportApiError', () => {
  it('đọc status, code và ánh xạ message', async () => {
    const err = await toImportApiError(
      jsonResponse(400, { ok: false, error: { code: 'VALIDATION_FAILED', message: 'Request body validation failed', details: [1] } }),
    );
    expect(err).toBeInstanceOf(ImportApiError);
    expect(err).toBeInstanceOf(Error);
    expect(err.status).toBe(400);
    expect(err.code).toBe('VALIDATION_FAILED');
    expect(err.message).toBe(E.validation);
    expect(err.details).toEqual([1]);
  });

  it('giữ message server tiếng Việt cho 409', async () => {
    const err = await toImportApiError(
      jsonResponse(409, { ok: false, error: { code: 'conflict', message: 'Job khác đang chạy.' } }),
    );
    expect(err.code).toBe('conflict');
    expect(err.message).toBe('Job khác đang chạy.');
  });

  it('body không phải JSON → code rỗng, theo status', async () => {
    const err = await toImportApiError(new Response('<html>oops</html>', { status: 502 }));
    expect(err.status).toBe(502);
    expect(err.code).toBe('');
    expect(err.message).toBe(E.server);
  });

  it('error là chuỗi (định dạng cũ) → code rỗng', async () => {
    const err = await toImportApiError(jsonResponse(403, { ok: false, error: 'forbidden' }));
    expect(err.code).toBe('');
    expect(err.message).toBe(E.forbidden);
  });

  it('lỗi mạng (response null) → status 0, code network', async () => {
    const cause = new TypeError('Failed to fetch');
    const err = await toImportApiError(null, cause);
    expect(err.status).toBe(0);
    expect(err.code).toBe('network');
    expect(err.message).toBe(E.network);
    expect(err.details).toBe(cause);
  });
});
