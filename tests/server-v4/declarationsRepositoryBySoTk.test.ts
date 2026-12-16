import { describe, expect, it, vi } from 'vitest';
import { DeclarationsRepository } from '../../server-v4/src/modules/declarations/DeclarationsRepository.ts';
import type { DeclarationAsyncReader } from '../../server-v4/src/modules/declarations/declarationAsyncReader.ts';

const ROWS = [
  { so_tk: '10512345678', nhanh: '', date: '2026-07-05' },
  { so_tk: '10512345678', nhanh: '1', date: '2026-07-05' },
  { so_tk: '10599999999', nhanh: '', date: '2026-07-05' },
];

function createRepository() {
  const readDeclarationRows = vi.fn(async () => ROWS.map((row) => ({ ...row })));
  const reader = { readDeclarationRows } as unknown as DeclarationAsyncReader;
  return { repository: new DeclarationsRepository(reader), readDeclarationRows };
}

describe('DeclarationsRepository.listDeclarationsBySoTk', () => {
  it('returns every branch of the requested 11-digit numbers', async () => {
    const { repository } = createRepository();
    const rows = await repository.listDeclarationsBySoTk(['10512345678']);
    expect(rows.map((row) => row.key).sort()).toEqual(['10512345678_', '10512345678_1']);
  });

  it('returns [] without reading when no number is requested', async () => {
    const { repository, readDeclarationRows } = createRepository();
    expect(await repository.listDeclarationsBySoTk([])).toEqual([]);
    expect(await repository.listDeclarationsBySoTk([''])).toEqual([]);
    expect(readDeclarationRows).not.toHaveBeenCalled();
  });

  it('returns [] for an unknown number', async () => {
    const { repository } = createRepository();
    expect(await repository.listDeclarationsBySoTk(['00000000000'])).toEqual([]);
  });

  it('uses readDeclarationRowsBySoTk when the reader supports it and returns the same rows as a full read', async () => {
    const { repository: fullReadRepository } = createRepository();
    const readDeclarationRows = vi.fn(async () => ROWS.map((row) => ({ ...row })));
    const readDeclarationRowsBySoTk = vi.fn(async (soTks: string[]) =>
      ROWS.filter((row) => soTks.includes(row.so_tk)).map((row) => ({ ...row })),
    );
    const reader = { readDeclarationRows, readDeclarationRowsBySoTk } as unknown as DeclarationAsyncReader;
    const repository = new DeclarationsRepository(reader);

    const wanted = ['10512345678', '', '10512345678', '10599999999'];
    const filtered = await repository.listDeclarationsBySoTk(wanted);
    expect(readDeclarationRowsBySoTk).toHaveBeenCalledWith(['10512345678', '10599999999']);
    expect(readDeclarationRows).not.toHaveBeenCalled();
    const keysOf = (rows: { key: string }[]) => rows.map((row) => row.key).sort();
    expect(keysOf(filtered)).toEqual(keysOf(await fullReadRepository.listDeclarationsBySoTk(wanted)));
    expect(keysOf(filtered)).toEqual(['10512345678_', '10512345678_1', '10599999999_']);
  });
});

describe('DeclarationsRepository.readDeclarationByIdentifier', () => {
  it('prefers the exact key over the bare-number fallback of another branch', async () => {
    const { repository } = createRepository();
    const row = await repository.readDeclarationByIdentifier('10512345678_1');
    // Hai dòng cùng số 10512345678 (nhánh '' và '1'): khóa đúng phải thắng fallback so_tk,
    // dù dòng nhánh '' đứng trước trong danh sách.
    expect(row?.key).toBe('10512345678_1');
    expect(row?.nhanh).toBe('1');
  });

  it('still resolves a bare declaration number through the fallback', async () => {
    const { repository } = createRepository();
    const row = await repository.readDeclarationByIdentifier('10599999999');
    expect(row?.key).toBe('10599999999_');
  });

  it('matches each branch key when three rows share one number (N3, N2, N1 list order)', async () => {
    const readDeclarationRows = vi.fn(async () => [
      { so_tk: '99900000001', nhanh: 'N3', date: '2026-07-05' },
      { so_tk: '99900000001', nhanh: 'N2', date: '2026-07-05' },
      { so_tk: '99900000001', nhanh: 'N1', date: '2026-07-05' },
    ]);
    const reader = { readDeclarationRows } as unknown as DeclarationAsyncReader;
    const repository = new DeclarationsRepository(reader);

    expect((await repository.readDeclarationByIdentifier('99900000001_N1'))?.nhanh).toBe('N1');
    expect((await repository.readDeclarationByIdentifier('99900000001_N2'))?.nhanh).toBe('N2');
    const bare = await repository.readDeclarationByIdentifier('99900000001');
    expect(bare?.so_tk).toBe('99900000001');
  });
});
