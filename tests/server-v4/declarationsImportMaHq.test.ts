import { describe, expect, it } from 'vitest';

import { mapImportedDeclaration } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';
import { PostgresDeclarationsStore } from '../../server-v4/src/modules/declarations/postgresDeclarationsStore.ts';

function fakePool(handler?: (text: string, values: unknown[]) => unknown) {
  const calls: Array<{ text: string; values: unknown[] }> = [];
  return {
    calls,
    async query(text: string, values: unknown[] = []) {
      calls.push({ text, values });
      if (handler) {
        return handler(text, values) as never;
      }
      return { rows: [] } as never;
    },
  };
}

const BASE_ROW = {
  so_tk: '309213645010',
  nhanh: '01',
  date: '2026-11-20',
  mst: '0101234567',
  cong_ty: 'CÔNG TY TEST',
  loai_hinh: 'B11',
};

describe('mapImportedDeclaration: ma_hq (spec hq-office-stats R1)', () => {
  it('row có ma_hq/ten_hq thì mapped record giữ đủ cả khóa Việt lẫn khóa canonical', () => {
    const mapped = mapImportedDeclaration({ ...BASE_ROW, ma_hq: '18A3', ten_hq: 'CCHQBACNINH' });
    expect(mapped).not.toBeNull();
    expect(mapped).toMatchObject({
      ma_hq: '18A3',
      customs_office_code: '18A3',
      ten_hq: 'CCHQBACNINH',
      customs_office_name: 'CCHQBACNINH',
    });
  });

  it('nhận diện alias MA_HQ/TEN_HQ hoa từ truy vấn ECUS', () => {
    const mapped = mapImportedDeclaration({ ...BASE_ROW, MA_HQ: '28NJ', TEN_HQ: 'CCHQHANAM' });
    expect(mapped).toMatchObject({ ma_hq: '28NJ', ten_hq: 'CCHQHANAM' });
  });

  it('row không có cột mã HQ thì để rỗng, không bao giờ bịa', () => {
    const mapped = mapImportedDeclaration({ ...BASE_ROW });
    expect(mapped).toMatchObject({ ma_hq: '', customs_office_code: '' });
  });
});

describe('postgresDeclarationsStore.commitImportedDeclarations: office columns + catalog auto-enrol', () => {
  function commitInput(nextRecord: Record<string, unknown>) {
    return {
      entries: [{ kind: 'insert', key: String(nextRecord.key ?? 'k1'), nextRecord, current: null }],
      actor: { username: 'tester', role: 'admin' },
      reason: 'file-import',
    } as never;
  }

  it('INSERT ghi customs_office_code/name từ row ma_hq/ten_hq', async () => {
    const pool = fakePool();
    const store = new PostgresDeclarationsStore(pool as never);
    const row = { ...mapImportedDeclaration({ ...BASE_ROW, ma_hq: '18A3', ten_hq: 'CCHQBACNINH' }) };
    await store.commitImportedDeclarations(commitInput(row));
    const insert = pool.calls.find((c) => c.text.includes('INSERT INTO declarations'));
    expect(insert).toBeDefined();
    expect(insert!.text).toContain('customs_office_code');
    expect(insert!.text).toContain('customs_office_name');
    expect(insert!.values).toContain('18A3');
    expect(insert!.values).toContain('CCHQBACNINH');
  });

  it('mã HQ lạ tự ghi danh vào catalog với source ecus/import và tên thô', async () => {
    const pool = fakePool();
    const store = new PostgresDeclarationsStore(pool as never);
    const row = { ...mapImportedDeclaration({ ...BASE_ROW, ma_hq: '99ZZ', ten_hq: 'CCHQXA' }) };
    await store.commitImportedDeclarations(commitInput(row));
    const enrol = pool.calls.find((c) => c.text.includes('hq_office_catalog') && c.text.includes('INSERT'));
    expect(enrol).toBeDefined();
    expect(enrol!.values).toContain('99ZZ');
    expect(enrol!.values).toContain('CCHQXA');
  });

  it('tự ghi danh không bao giờ ghi đè display_name đã seed', async () => {
    const pool = fakePool();
    const store = new PostgresDeclarationsStore(pool as never);
    const row = { ...mapImportedDeclaration({ ...BASE_ROW, ma_hq: '18A3', ten_hq: 'TENMOI' }) };
    await store.commitImportedDeclarations(commitInput(row));
    const enrol = pool.calls.find((c) => c.text.includes('hq_office_catalog') && c.text.includes('INSERT'));
    expect(enrol).toBeDefined();
    // ON CONFLICT chỉ được làm mới raw_name/updated_at, tuyệt đối không đụng display_name.
    expect(enrol!.text).toContain('ON CONFLICT');
    expect(enrol!.text).not.toMatch(/display_name\s*=\s*EXCLUDED\.display_name/);
  });

  it('row không có mã HQ thì không ghi danh catalog', async () => {
    const pool = fakePool();
    const store = new PostgresDeclarationsStore(pool as never);
    const row = { ...mapImportedDeclaration({ ...BASE_ROW }) };
    await store.commitImportedDeclarations(commitInput(row));
    const enrol = pool.calls.find((c) => c.text.includes('hq_office_catalog'));
    expect(enrol).toBeUndefined();
  });
});
