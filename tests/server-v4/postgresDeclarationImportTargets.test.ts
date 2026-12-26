import { describe, expect, it, vi } from 'vitest';
import { lockImportTargets } from '../../server-v4/src/modules/declarations/postgresDeclarationImportTargets.ts';

describe('đối chiếu bản cũ trong giao dịch nhập', () => {
  const entry = { kind: 'update' as const, key: '10512345671_', nextRecord: {}, current: { declaration_id: 'a' }, changedFields: [] };
  const client = { query: vi.fn(async () => ({ rows: ['a', 'b'].map((id) => ({ id, key: entry.key, deleted: false })) })) };

  it('giữ đúng id đã chọn khi hai bản có cùng số và nhánh', async () => {
    const resolve = await lockImportTargets(client as never, [entry], new Set());
    expect(resolve(entry).id).toBe('a');
    expect(() => resolve({ ...entry, current: null })).toThrow('duy nhất');
  });
});
