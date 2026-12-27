import { beforeEach, describe, expect, it, vi } from 'vitest';
import { acknowledgeSignal, readSignals } from '../../server-v4/src/modules/ecus-operators/operatorSignalInbox.ts';

const mocks = vi.hoisted(() => ({
  readSignalRows: vi.fn(),
  buildOperatorSignals: vi.fn(),
}));
vi.mock('../../server-v4/src/modules/ecus-operators/operatorEvidence.js', () => ({ readSignalRows: mocks.readSignalRows }));
vi.mock('../../server-v4/src/modules/ecus-operators/operatorSignals.js', () => ({ buildOperatorSignals: mocks.buildOperatorSignals }));

const roster = { members: [], names: [] };
const today = '2026-12-28';
const first = { id: 'a', token: 'evidence-1', person: 'Người thứ nhất', rows: [{ id: 't1' }] };
const second = { id: 'b', token: 'evidence-2', person: 'Người thứ hai', rows: [{ id: 't2' }] };
const feedback = { id: first.id, token: first.token, action: 'later', days: 30 };

function poolWith(rows: unknown[] = []) {
  return { query: vi.fn().mockResolvedValue({ rows, rowCount: 1 }) };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.readSignalRows.mockResolvedValue([{ id: 't1' }, { id: 't2' }]);
  mocks.buildOperatorSignals.mockReturnValue([first, second]);
});

describe('Phản hồi cảnh báo phân công', () => {
  it('mặc định 90 ngày, trả đúng số cảnh báo còn cần xem sau khi lọc xác nhận hỗ trợ', async () => {
    const pool = poolWith([{ signal_id: 'a', token: first.token, action: 'support', until_day: null }]);
    const result = await readSignals(pool, roster, today, undefined, false);
    expect(result).toEqual({ count: 1, items: [second] });
    expect(mocks.readSignalRows).toHaveBeenCalledWith(pool, roster, today, 90);
    expect(mocks.buildOperatorSignals).toHaveBeenCalledWith([{ id: 't1' }, { id: 't2' }]);
    expect(pool.query.mock.calls[0][1]).toEqual([['a', 'b']]);
  });

  it('chỉ trả số lượng cho chuông, bằng chứng mới mở lại hỗ trợ đã biết', async () => {
    const pool = poolWith([{ signal_id: 'a', token: 'older', action: 'support', until_day: null }]);
    expect(await readSignals(pool, roster, today, '30', true)).toEqual({ count: 2 });
    expect(mocks.readSignalRows).toHaveBeenCalledWith(pool, roster, today, 30);
  });

  it('phân trang danh sách cảnh báo giữ nguyên tổng số', async () => {
    const rows = Array.from({ length: 32 }, (_, i) => ({ ...first, id: String(i) }));
    mocks.buildOperatorSignals.mockReturnValue(rows);
    const result = await readSignals(poolWith(),roster,today,90,false,"2");
    expect(result).toEqual({ count:32,page:2,size:25,items:rows.slice(25) });
  });

  it('tạm ẩn đủ 7 ngày kể cả sang năm mới, hiện lại đúng ngày hẹn', async () => {
    const pool = poolWith([{ signal_id: 'a', token: first.token, action: 'later', until_day: '2027-01-04' }]);
    expect(await readSignals(pool, roster, '2027-01-03', 90, false)).toEqual({ count: 1, items: [second] });
    expect(await readSignals(pool, roster, '2027-01-04', 90, true)).toEqual({ count: 2 });
  });

  it('không truy cập bảng xác nhận nếu không có cảnh báo', async () => {
    mocks.buildOperatorSignals.mockReturnValue([]);
    const pool = poolWith();
    expect(await readSignals(pool, roster, today, 90, false)).toEqual({ count: 0, items: [] });
    expect(pool.query).not.toHaveBeenCalled();
  });

  it.each([7, ['30'], '30 ngày', -90, '', null, true])('từ chối kỳ khác 30 và 90 ngày %o', async days => {
    const pool = poolWith();
    await expect(readSignals(pool, roster, today, days, false)).rejects.toMatchObject({ statusCode: 400 });
    await expect(acknowledgeSignal(pool, roster, today, { ...feedback, days }, 'admin')).rejects.toMatchObject({ statusCode: 400 });
    expect(mocks.readSignalRows).not.toHaveBeenCalled();
    expect(pool.query).not.toHaveBeenCalled();
  });

  it.each([{ id: '' }, { token: [] }, { token: '' }, { action: 'move' }])('từ chối yêu cầu không hợp lệ %o', async patch => {
    const pool = poolWith();
    await expect(acknowledgeSignal(pool, roster, today, { ...feedback, ...patch }, 'admin'))
      .rejects.toMatchObject({ statusCode: 400 });
    expect(pool.query).not.toHaveBeenCalled();
  });

  it('dữ liệu xem cũ hoặc mã không có đều nhận cùng lỗi, không lộ tên người hay bằng chứng', async () => {
    const pool = poolWith();
    const attempt = (patch: Record<string, unknown>) => acknowledgeSignal(pool, roster, today, { ...feedback, ...patch }, 'admin')
      .catch(error => ({ code: error.code, statusCode: error.statusCode, message: error.message }));
    const changed = await attempt({ token: 'stale' });
    expect(changed).toMatchObject({ statusCode: 409, code: 'signal_stale' });
    expect(changed).toEqual(await attempt({ id: 'unknown' }));
    expect(JSON.stringify(changed)).not.toContain(first.token);
    expect(JSON.stringify(changed)).not.toContain(first.person);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it.each([['later', '2027-01-04'], ['support', null]])('đọc lại bằng chứng và chỉ lưu phản hồi %s', async (action, until) => {
    const pool = poolWith();
    const body = { ...feedback, action, actor: 'giả mạo', untilDay: '2126-01-01' };
    expect(await acknowledgeSignal(pool, roster, today, body, 'admin')).toEqual({ ok: true });
    expect(mocks.readSignalRows).toHaveBeenCalledWith(pool, roster, today, 30);
    expect(pool.query).toHaveBeenCalledTimes(1);
    const [sql, args] = pool.query.mock.calls[0];
    expect(sql).toContain('INSERT INTO operator_signal_ack');
    expect(sql).toContain('ON CONFLICT');
    expect(sql).not.toContain(first.token);
    expect(args).toEqual([first.id, first.token, action, until, 'admin', today]);
  });

  it('lệnh đồng thời không được chồng lên quyết định đã có', async () => {
    const pool = poolWith();
    pool.query.mockResolvedValue({ rows: [], rowCount: 0 });
    await expect(acknowledgeSignal(pool, roster, today, feedback, 'admin'))
      .rejects.toMatchObject({ statusCode: 409, code: 'signal_stale' });
  });
});
