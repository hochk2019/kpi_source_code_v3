import { describe, expect, it, vi } from 'vitest';
import { lockImportTargets } from '../../server-v4/src/modules/declarations/postgresDeclarationImportTargets.ts';

describe('đối chiếu bản cũ trong giao dịch nhập', () => {
  const entry = { kind: 'update' as const, key: '10512345671_', nextRecord: {}, current: { declaration_id: 'a' }, changedFields: [] };
  const client = { query: vi.fn(async () => ({ rows: ['a', 'b'].map((id) => ({ id, key: entry.key, deleted: false })) })) };

  it('phát hiện thay đại lý dù vẫn có cùng trạng thái', async () => {
    const db = { query: async () => ({ rows: [{ id: 'a', key: entry.key, deleted: false, payer_state: 'agency', agency_text: 'FCL' }] }) };
    const resolve = await lockImportTargets(db as never, [entry], new Set());
    expect(() => resolve({ ...entry, current: { ...entry.current, payerState: 'agency', agency: 'JNB' } })).toThrow('bên thuê');
  });

  it('hủy kế hoạch cũ nếu đã chốt bên thuê trong lúc nhập để không ghi sai số giấy phép', async () => {
    const db = { query: async () => ({ rows: [{ id: 'a', key: entry.key, deleted: false, payer_state: 'agency' }] }) };
    const resolve = await lockImportTargets(db as never, [entry], new Set());
    expect(() => resolve({ ...entry, current: { ...entry.current, payerState: 'pending' } })).toThrow('bên thuê');
    expect(resolve({ ...entry, current: { ...entry.current, payerState: 'agency' } }).id).toBe('a');
  });

  it('giữ đúng id đã chọn khi hai bản có cùng số và nhánh', async () => {
    const resolve = await lockImportTargets(client as never, [entry], new Set());
    expect(resolve(entry).id).toBe('a');
    expect(() => resolve({ ...entry, current: null })).toThrow('duy nhất');
  });

  it('chặn khôi phục tờ đã xóa khi mã số thuế nguồn khác mã đã lưu', async () => {
    const input = { ...entry, kind: 'insert' as const, current: null, nextRecord: { mst: '0100000002' } };
    const db = { query: async () => ({ rows: [{ id: 'a', key: entry.key, deleted: true, tax_code: '0100000001' }] }) };
    const resolve = await lockImportTargets(db as never, [input], new Set([entry.key]));
    expect(() => resolve(input)).toThrow(/mã số thuế/i);
    expect(resolve({ ...input, nextRecord: { mst: '0100000001' } }).id).toBe('a');
  });
});
