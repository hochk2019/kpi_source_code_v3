import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import mssql from 'mssql';
import { createDefaultCoDiscrepancyRunner } from '../../server-v4/src/modules/declarations/ecusCoDiscrepancyRunner.ts';

const original = mssql.ConnectionPool;
const query = vi.fn(async (_sql: string): Promise<{ recordset: Record<string, unknown>[] }> => ({ recordset: [] }));
const input = vi.fn();
class FakePool {
  connected = false;
  async connect() { this.connected = true; return this; }
  async close() { this.connected = false; }
  request() { return { input, query }; }
}

function runner() {
  return createDefaultCoDiscrepancyRunner(null, {
    loadConfig: async () => ({ connection: { server: 'TEST', database: 'TEST_DB' } }) as never,
  });
}

describe('Tra cứu từng phiên bản khai chính thức trên ECUS', () => {
  beforeEach(() => {
    (mssql as { ConnectionPool: unknown }).ConnectionPool = FakePool;
    vi.clearAllMocks();
  });
  afterEach(() => { (mssql as { ConnectionPool: unknown }).ConnectionPool = original; });

  it('truy vấn chỉ đọc theo ID từng bản, không buộc có ngày đăng ký hay tên máy', async () => {
    const row = {
      id: 88, number: '108905776340', mst: ' 0100123456 ', date: null,
      channel: null, status: 'N', xml: 0, official: null, provisional: 1, nextId: 89,
    };
    query.mockResolvedValueOnce({ recordset: [
      row, { ...row, id: 89, number: '108905776341', date: '2026-12-12', channel: ' Vang ', status: 'T', xml: 1, official: 'IDC', provisional: 0, nextId: null },
    ] });
    const rows = await runner().fetchReadiness!(['10890577634', '108905776341', '10890577634', 'bad input']);
    expect(input.mock.calls).toEqual([['n0', '10890577634']]);
    expect(query).toHaveBeenCalledOnce();
    const sql = query.mock.calls[0][0];
    expect(sql).toMatch(/^SELECT/i);
    expect(sql).not.toMatch(/;|\b(INSERT|UPDATE|DELETE|MERGE|EXEC|INTO|PCName)\b|10890577634|bad input|@from|@to/i);
    expect(sql).toContain('@n0');
    expect(sql).toContain('l.ToKhaiID = md._DToKhaiMDID');
    for (const type of ['IDC', 'EDC', 'IDE', 'EDE', 'IDA', 'EDA', 'IDA01', 'EDA01']) expect(sql).toContain(`'${type}'`);
    expect(rows).toEqual([
      { id: '88', number: '108905776340', mst: '0100123456', date: '', channel: '', status: 'N', xml: false, official: '', provisional: true, nextId: '89' },
      { id: '89', number: '108905776341', mst: '0100123456', date: '2026-12-12', channel: 'Vang', status: 'T', xml: true, official: 'IDC', provisional: false, nextId: '' },
    ]);
  });

  it('chia lô số khai hợp lệ và bỏ qua danh sách rỗng', async () => {
    const source = runner();
    expect(await source.fetchReadiness!(['', '123', '1234567890123', '12345678901;'])).toEqual([]);
    expect(query).not.toHaveBeenCalled();
    const keys = Array.from({ length: 2500 }, (_, i) => String(10000000000 + i));
    await source.fetchReadiness!(keys);
    expect(input).toHaveBeenCalledTimes(2500);
    expect(query.mock.calls.length).toBeGreaterThan(1);
    for (const [sql] of query.mock.calls) expect(sql.match(/@n\d+/gu)?.length).toBeLessThan(2100);
  });

  it('đối chiếu đúng số đăng ký DTBLP của cùng ID khi SOTK của bản gốc đã đổi đuôi', async () => {
    const row = { number: '309265161351', originalNumber: '309265161350', official: 'EDC' };
    query.mockResolvedValueOnce({ recordset: [row, { ...row, official: 'EDE' }, { ...row, originalNumber: '309265161360' }] });
    const facts = await runner().fetchReadiness!(['30926516135']);
    expect(query.mock.calls[0][0]).toContain('lp._DTokhaiMDID = md._DToKhaiMDID');
    expect(facts.map(f=>f.number)).toEqual(['309265161350','309265161351','309265161351']);
  });

  it('trả lỗi nguồn khi không đọc được, tránh nhầm thành tờ không có nhật ký', async () => {
    query.mockRejectedValueOnce(new Error('timeout'));
    await expect(runner().fetchReadiness!(['30926171691'])).rejects.toThrow('timeout');
  });
});
