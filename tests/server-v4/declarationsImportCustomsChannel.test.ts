import { describe, expect, it } from 'vitest';

import { migration029 } from '../../server-v4/src/migration/files/029_declaration_customs_channel.ts';
import {
  mapImportedDeclaration,
  mergeDeclarationRows,
} from '../../server-v4/src/modules/declarations/declarationsImportService.ts';
import { PostgresDeclarationsStore } from '../../server-v4/src/modules/declarations/postgresDeclarationsStore.ts';
import { buildCanonicalDeclaration } from '../../server-v4/src/modules/declarations/postgresDeclarationAsyncReader.ts';

const SO_TK = '10865541580';
const baseRow = () => ({
  so_tk: SO_TK,
  nhanh: 'HN',
  date: '2026-08-01',
  mst: '0100000001',
  cong_ty: 'Cty test',
  loai_hinh: 'A11',
});

const fileImporterRow = {
  date: '2026-02-14',
  so_tk: '00000012345',
  nhanh: 'Chi nhanh A',
  loai_hinh: 'A11',
  mst: '01012345671',
  cong_ty: 'Công ty A',
  phan_luong: 'Xanh',
};

describe('mapImportedDeclaration: phân luồng (lô I5, I15)', () => {
  it('hàng wizard Excel (strictDeclarationNumber) vẫn chuẩn hóa phân luồng', () => {
    expect(
      mapImportedDeclaration(fileImporterRow, { strictDeclarationNumber: true }),
    ).toMatchObject({ customs_channel: 'xanh' });
  });
  it('ánh xạ phan_luong ECUS/Excel sang customs_channel chuẩn', () => {
    expect(mapImportedDeclaration({ ...baseRow(), phan_luong: 'Vang' })).toMatchObject({
      customs_channel: 'vang',
    });
    expect(mapImportedDeclaration({ ...baseRow(), phan_luong: 'Đỏ' })).toMatchObject({
      customs_channel: 'do',
    });
  });
});

describe('mergeDeclarationRows: customs_channel (lô I6–I8)', () => {
  const mapped = (extra: Record<string, unknown>) =>
    mapImportedDeclaration({ ...baseRow(), ...extra }) as Record<string, unknown>;

  it('giữ luồng đỏ khi nguồn sau trống', () => {
    const existing = mapped({ phan_luong: 'Do' });
    const result = mergeDeclarationRows(existing, mapped({ phan_luong: '' }));
    expect(result.row.customs_channel).toBe('do');
    expect(result.changed).toBe(false);
  });

  it('cập nhật vang → do khi nguồn đổi luồng', () => {
    const existing = mapped({ phan_luong: 'Vang' });
    const result = mergeDeclarationRows(existing, mapped({ phan_luong: 'Do' }));
    expect(result.row.customs_channel).toBe('do');
    expect(result.changed).toBe(true);
    expect(result.changedFields).toContain('customs_channel');
  });

  it('tờ đã rà soát: bổ sung xanh khi đang trống', () => {
    const existing = { ...mapped({}), reviewed: true };
    const result = mergeDeclarationRows(existing, mapped({ phan_luong: 'Xanh' }));
    expect(result.filledReviewed).toBe(true);
    expect(result.row.customs_channel).toBe('xanh');
  });
});

describe('migration 029 customs_channel (lô I2)', () => {
  it('chạy up hai lần trên pool giả không lỗi', async () => {
    const calls: string[] = [];
    const pool = {
      query: async (text: string) => {
        calls.push(text);
        return { rows: [] };
      },
    };
    await pool.query(migration029.up);
    await pool.query(migration029.up);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain("customs_channel TEXT NOT NULL DEFAULT ''");
  });
});

describe('postgresDeclarationsStore: customs_channel roundtrip (lô I9)', () => {
  function fakePool() {
    const calls: Array<{ text: string; values: unknown[] }> = [];
    return {
      calls,
      async query(text: string, values: unknown[] = []) {
        calls.push({ text, values });
        return { rows: [] } as never;
      },
    };
  }

  it('INSERT ghi customs_channel từ bản ghi đã map', async () => {
    const pool = fakePool();
    const store = new PostgresDeclarationsStore(pool as never);
    const row = { ...mapImportedDeclaration({ ...baseRow(), phan_luong: 'Vàng' }) };
    await store.commitImportedDeclarations({
      entries: [{ kind: 'insert', key: String(row.key), nextRecord: row, current: null }],
      actor: { username: 'tester' },
      reason: 'test',
    } as never);
    const insert = pool.calls.find((c) => c.text.includes('INSERT INTO declarations'));
    expect(insert?.text).toContain('customs_channel');
    expect(insert?.values).toContain('vang');
  });
});

describe('buildCanonicalDeclaration: customs_channel cho báo cáo KPI', () => {
  it('đọc customs_channel từ CSDL', () => {
    expect(buildCanonicalDeclaration({ customs_channel: 'vang' }).customs_channel).toBe('vang');
  });
});
