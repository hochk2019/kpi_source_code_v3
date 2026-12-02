import { describe, expect, it, vi } from 'vitest';
import { DeclarationsRepository } from '../../server-v4/src/modules/declarations/DeclarationsRepository.ts';

function makeReader(rows) {
  return {
    readDeclarationRows: vi.fn(async () => rows.map((row) => ({ ...row }))),
  };
}

const ACTIVE_RULE = { stamp: 'rule-v2@2026-01-01T00:00:00.000Z', applyFrom: '2026-01-01' };

function makeLoader(rule = ACTIVE_RULE) {
  return { load: vi.fn(async () => rule) };
}

describe('DeclarationsRepository needsReconcile (spec kpi-reconcile-and-rules C1)', () => {
  const baseRows = [
    {
      so_tk: '00000000001',
      nhanh: 'N1',
      date: '2026-02-10',
      licenseSourceCodes: ['ABC1'],
      licenseRuleStamp: '',
    },
    {
      so_tk: '00000000002',
      nhanh: 'N1',
      date: '2026-02-10',
      licenseSourceCodes: ['ABC2'],
      licenseRuleStamp: 'rule-v2@2026-01-01T00:00:00.000Z',
    },
    {
      so_tk: '00000000003',
      nhanh: 'N1',
      date: '2026-02-10',
    },
  ];

  it('search needsReconcile=1 trên 3 dòng (stale, current, none) → còn 1 dòng stale', async () => {
    const repository = new DeclarationsRepository(makeReader(baseRows), makeLoader());
    const result = await repository.searchDeclarations({ needsReconcile: '1' });
    expect(result.map((row) => row.so_tk)).toEqual(['00000000001']);
  });

  it('dòng trả về mang licenseReconcileState đúng từng trạng thái', async () => {
    const repository = new DeclarationsRepository(makeReader(baseRows), makeLoader());
    const result = await repository.searchDeclarations({});
    const stateOf = Object.fromEntries(result.map((row) => [row.so_tk, row.licenseReconcileState]));
    expect(stateOf['00000000001']).toBe('stale');
    expect(stateOf['00000000002']).toBe('current');
    expect(stateOf['00000000003']).toBe('none');
  });

  it('loader chỉ được gọi một lần mỗi lượt search', async () => {
    const loader = makeLoader();
    const repository = new DeclarationsRepository(makeReader(baseRows), loader);
    await repository.searchDeclarations({});
    expect(loader.load).toHaveBeenCalledTimes(1);
  });

  it('không có loader (SQLite) → không gắn trạng thái, lọc needsReconcile không ra gì', async () => {
    const repository = new DeclarationsRepository(makeReader(baseRows));
    const rows = await repository.searchDeclarations({});
    expect(rows[0].licenseReconcileState).toBeUndefined();
    const filtered = await repository.searchDeclarations({ needsReconcile: true });
    expect(filtered).toHaveLength(0);
  });

  it('loader trả null → activeStamp rỗng: tờ chưa đóng dấu lẫn tờ dấu không khớp đều là stale (đúng hàm thuần)', async () => {
    const repository = new DeclarationsRepository(makeReader(baseRows), makeLoader(null));
    const result = await repository.searchDeclarations({ needsReconcile: true });
    expect(result.map((row) => row.so_tk)).toEqual(['00000000001', '00000000002']);
  });
});
