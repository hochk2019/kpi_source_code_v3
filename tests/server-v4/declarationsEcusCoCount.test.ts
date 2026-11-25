import { describe, expect, it, vi } from 'vitest';
import { DeclarationsRepository } from '../../server-v4/src/modules/declarations/DeclarationsRepository.ts';
import type { DeclarationAsyncReader } from '../../server-v4/src/modules/declarations/declarationAsyncReader.ts';
import { DeclarationsCoMonitoringService } from '../../server-v4/src/modules/declarations/declarationsCoMonitoringService.ts';
import {
  DeclarationsImportService,
  mapImportedDeclaration,
} from '../../server-v4/src/modules/declarations/declarationsImportService.ts';
import type { DeclarationsStore } from '../../server-v4/src/modules/declarations/declarationsStore.ts';

// Dòng của truy vấn ECUS mặc định (`ecusSyncConfig.ts`): không có nhánh, số C/O ở cột `co_count_num`.
const ecusRow = (coCountNum: number) => ({
  so_tk: '105123456780',
  ngay_dang_ky: '2026-07-05',
  loai_hinh: 'A11',
  mst: '0101234567',
  cong_ty: 'Cty ECUS',
  muc_hang: 7,
  license_count: 0,
  license_codes: '',
  co_count_num: coCountNum,
});

describe('mapImportedDeclaration reads ECUS co_count_num (task 7.2)', () => {
  it('maps co_count_num into co_line_count and has_co', () => {
    expect(mapImportedDeclaration(ecusRow(3))).toMatchObject({ co_line_count: 3, has_co: true, co: 'Có' });
  });

  it('keeps C/O = 0 when ECUS reports 0', () => {
    expect(mapImportedDeclaration(ecusRow(0))).toMatchObject({ co_line_count: 0, has_co: false, co: '' });
  });
});

const ACTOR = { username: 'manager', permissions: { syncManage: true } } as never;
const RANGE = { from: '2026-07-01', to: '2026-07-10' };

function createService(storedRows: Record<string, unknown>[], rawRows: unknown[]) {
  const reader = { readDeclarationRows: vi.fn(async () => storedRows.map((row) => ({ ...row }))) };
  const repository = new DeclarationsRepository(reader as unknown as DeclarationAsyncReader);
  const store = {
    readEcusSyncConfig: vi.fn(async () => null),
    readCoDiscrepancyConfig: vi.fn(async () => null),
    writeCoDiscrepancyState: vi.fn(async (state: unknown) => state),
  } as unknown as DeclarationsStore;
  const runner = { fetch: vi.fn(async () => ({ rawRows, fetched: rawRows.length, limited: false, range: RANGE })) };
  return new DeclarationsCoMonitoringService(repository, new DeclarationsImportService(repository, store), store, runner);
}

// Bản ghi đã lưu: cùng tờ khai, có 3 dòng C/O.
const storedWithCo = () => mapImportedDeclaration({ ...ecusRow(3), nhanh: '' }) as Record<string, unknown>;

describe('DeclarationsCoMonitoringService.runCoDiscrepancy compares raw ECUS C/O values (task 7.3)', () => {
  it('reports a mismatch when stored has N C/O lines and ECUS reports 0', async () => {
    const { state } = await createService([storedWithCo()], [ecusRow(0)]).runCoDiscrepancy(ACTOR, { rangeInput: RANGE });
    expect(state).toMatchObject({ status: 'ok', totalChecked: 1, mismatchCount: 1 });
    expect(state.mismatches[0]).toMatchObject({
      key: '10512345678_',
      stored: { co_line_count: 3, has_co: true },
      remote: { co_line_count: 0, has_co: false },
    });
  });

  it('reports no mismatch when ECUS reports the same N C/O lines', async () => {
    const { state } = await createService([storedWithCo()], [ecusRow(3)]).runCoDiscrepancy(ACTOR, { rangeInput: RANGE });
    expect(state).toMatchObject({ status: 'ok', totalChecked: 1, mismatchCount: 0, mismatches: [] });
  });

  it('matches a stored record of another branch when ECUS has no branch (QĐ-1)', async () => {
    const stored = mapImportedDeclaration({ ...ecusRow(3), nhanh: '1' }) as Record<string, unknown>;
    const { state } = await createService([stored], [ecusRow(0)]).runCoDiscrepancy(ACTOR, { rangeInput: RANGE });
    expect(state.mismatches).toEqual([
      expect.objectContaining({ key: '10512345678_1', nhanh: '1', remote: expect.objectContaining({ co_line_count: 0 }) }),
    ]);
  });
});
