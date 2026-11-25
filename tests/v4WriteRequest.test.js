import { describe, expect, it, vi } from 'vitest';
import {
  V4WriteError,
  V4_FALLBACK_MESSAGES,
  fallbackMessageForStatus,
  requestV4Json,
} from '../src/lib/v4WriteRequest.js';

const jsonResponse = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' },
});
const emptyResponse = (status) => new Response(null, { status });

async function captureError(promise) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('Expected requestV4Json to throw');
}

describe('requestV4Json', () => {
  it('mất mạng: ném V4WriteError status 0, network_error, câu tiếng Việt', async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    const error = await captureError(requestV4Json('POST', '/api/v4/x', { a: 1 }, { fetchFn }));
    expect(error).toBeInstanceOf(V4WriteError);
    expect(error.name).toBe('V4WriteError');
    expect(error.status).toBe(0);
    expect(error.code).toBe('network_error');
    expect(error.message).toBe('Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại.');
  });

  it.each([
    ['200 { ok:true, data }', jsonResponse(200, { ok: true, data: { a: 1 } }), { a: 1 }],
    ['200 không bọc data', jsonResponse(200, { a: 1 }), { a: 1 }],
    ['201 thân rỗng', emptyResponse(201), null],
  ])('thành công: %s', async (_label, response, expected) => {
    const fetchFn = vi.fn(async () => response);
    await expect(requestV4Json('POST', '/api/v4/x', { a: 1 }, { fetchFn })).resolves.toEqual(expected);
  });

  it.each([
    [
      '200 ok:false dùng câu máy chủ',
      jsonResponse(200, { ok: false, error: { code: 'x', message: 'Câu máy chủ.' } }),
      { status: 200, code: 'x', message: 'Câu máy chủ.' },
    ],
    [
      '403 dùng câu máy chủ',
      jsonResponse(403, { ok: false, error: { code: 'forbidden', message: 'Bạn không có quyền quản lý bộ quy tắc KPI.' } }),
      { status: 403, code: 'forbidden', message: 'Bạn không có quyền quản lý bộ quy tắc KPI.' },
    ],
    [
      '400 validation_error dùng câu dự phòng',
      jsonResponse(400, { error: { code: 'validation_error', message: 'Invalid input' } }),
      { status: 400, code: 'validation_error', message: 'Dữ liệu chưa hợp lệ, vui lòng kiểm tra lại.' },
    ],
    [
      '500 không lộ câu SQL',
      jsonResponse(500, { error: { code: 'db', message: 'relation x does not exist' } }),
      { status: 500, code: 'db', message: 'Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau.' },
    ],
    [
      '501 error là chuỗi',
      jsonResponse(501, { ok: false, error: 'Chế độ lưu dự phòng (SQLite) chưa lưu lịch sử quy tắc.' }),
      { status: 501, message: 'Chế độ lưu dự phòng (SQLite) chưa lưu lịch sử quy tắc.' },
    ],
    [
      '501 persistence_unsupported dùng câu dự phòng',
      jsonResponse(501, { ok: false, error: { code: 'persistence_unsupported', message: '...' } }),
      { status: 501, code: 'persistence_unsupported', message: 'Chế độ lưu dự phòng (SQLite) chưa hỗ trợ thao tác này.' },
    ],
  ])('lỗi: %s', async (_label, response, expected) => {
    const fetchFn = vi.fn(async () => response);
    const error = await captureError(requestV4Json('PUT', '/api/v4/x', { a: 1 }, { fetchFn }));
    expect(error).toBeInstanceOf(V4WriteError);
    expect(error).toMatchObject(expected);
  });

  it.each([
    [401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'],
    [404, 'Không tìm thấy dữ liệu cần lưu. Vui lòng tải lại trang.'],
    [409, 'Dữ liệu đã được người khác chỉnh sửa. Vui lòng tải lại và thử lại.'],
    [413, 'Dữ liệu gửi lên quá lớn.'],
    [503, 'Máy chủ gặp lỗi khi lưu. Vui lòng thử lại sau.'],
  ])('lỗi %i thân rỗng dùng câu dự phòng', async (status, message) => {
    const fetchFn = vi.fn(async () => emptyResponse(status));
    const error = await captureError(requestV4Json('DELETE', '/api/v4/x', undefined, { fetchFn }));
    expect(error).toMatchObject({ status, message });
    expect(fallbackMessageForStatus(status)).toBe(message);
  });

  it('body undefined: chỉ gửi method, không có body và Content-Type', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(200, { ok: true, data: {} }));
    await requestV4Json('DELETE', '/api/v4/x/1', undefined, { fetchFn });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn).toHaveBeenCalledWith('/api/v4/x/1', { method: 'DELETE' });
  });

  it('body có giá trị: gửi JSON kèm Content-Type', async () => {
    const fetchFn = vi.fn(async () => jsonResponse(200, { ok: true, data: {} }));
    await requestV4Json('POST', '/api/v4/x', { x: 1 }, { fetchFn });
    const [, init] = fetchFn.mock.calls[0];
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(init.body).toBe('{"x":1}');
  });

  it('bảng câu dự phòng có đủ trạng thái của design', () => {
    expect(Object.keys(V4_FALLBACK_MESSAGES).sort()).toEqual(
      ['0', '400', '401', '403', '404', '409', '413', '501', 'default'].sort(),
    );
    expect(fallbackMessageForStatus(502)).toBe(V4_FALLBACK_MESSAGES.default);
  });
});
