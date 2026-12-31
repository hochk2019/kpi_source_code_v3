import { officialEcus } from './fixtures/officialEcus.ts';
import { describe, expect, it, vi } from 'vitest';

import { DeclarationsImportService } from '../../server-v4/src/modules/declarations/declarationsImportService.ts';
import { DeclarationsImportJobService } from '../../server-v4/src/modules/declarations/declarationsImportJobService.ts';

const ACTOR = {
  username: 'importer',
  role: 'staff',
  name: 'Importer',
  permissions: { syncManage: true, importUpload: true },
  memberId: null,
  memberName: null,
  teamId: null,
  teamName: null,
};

function rawRow(overrides = {}) {
  return {
    so_tk: '10512345671', phan_luong: 'Xanh',
    date: '2026-02-14',
    mst: '0999000012',
    cong_ty: 'Công ty mới',
    loai_hinh: 'A11',
    ...overrides,
  };
}

function operatorsResult(overrides = {}) {
  return { fetched: 2, stored: 2, machinesAdded: 1, failed: '', ...overrides };
}

function createHarness({ operators } = {}) {
  const store = {
    readEcusSyncConfig: vi.fn(async () => null),
    commitImportedDeclarations: vi.fn(async () => {}),
  };
  const repository = {
    listDeclarationsByKeys: vi.fn(async () => []),
    listDeclarations: vi.fn(async () => []),
    listDeclarationsBySoTk: vi.fn(async () => []),
    coerceDeclarationRecord: vi.fn((row) => row),
  };
  const runner = {
    ...officialEcus('2026-02-14', '0999000012'),
    fetch: vi.fn(async (range) => ({
      rawRows: [rawRow()],
      fetched: 1,
      limited: false,
      range,
    })),
  };
  const importService = new DeclarationsImportService(
    repository,
    store,
    runner,
    undefined,
    undefined,
    undefined,
    undefined,
    operators,
  );
  return { store, repository, importService, runner };
}

const RANGE_INPUT = { rangeInput: { from: '2026-02-01', to: '2026-02-14' } };

describe('ghi nhận máy truyền ECUS sau commit (design 5.4)', () => {
  it('không chia lại người làm khi cả đợt chỉ có tờ chờ', async () => {
    const operators = { recordRange: vi.fn(async () => operatorsResult()) };
    const { importService,runner } = createHarness({ operators });
    runner.fetchReadiness = async () => [];
    expect((await importService.commitEcusImport(ACTOR, RANGE_INPUT)).pending).toBe(1);
    expect(operators.recordRange).not.toHaveBeenCalled();
  });
  it('commit lấy từ ECUS: recordRange gọi đúng một lần với range của nguồn, response có operators', async () => {
    const operators = { recordRange: vi.fn(async () => operatorsResult()) };
    const { importService } = createHarness({ operators });

    const result = await importService.commitEcusImport(ACTOR, RANGE_INPUT);

    expect(operators.recordRange).toHaveBeenCalledTimes(1);
    expect(operators.recordRange).toHaveBeenCalledWith({ from: '2026-02-01', to: '2026-02-14' }, 'importer', ['10512345671_']);
    expect(result.operators).toEqual(operatorsResult());
  });

  it('commit mang rawRows (Excel/paste): KHÔNG gọi recordRange, operators null', async () => {
    const operators = { recordRange: vi.fn(async () => operatorsResult()) };
    const { importService } = createHarness({ operators });

    const result = await importService.commitEcusImport(ACTOR, { rawRows: [rawRow()] });

    expect(operators.recordRange).not.toHaveBeenCalled();
    expect(result.operators).toBeNull();
  });

  it('không nối port operators: commit vẫn thành công, operators null', async () => {
    const { importService } = createHarness();

    const result = await importService.commitEcusImport(ACTOR, RANGE_INPUT);

    expect(result.imported).toBe(1);
    expect(result.operators).toBeNull();
  });

  it('recordRange chậm hay kết quả failed không làm hỏng commit (kết quả vẫn trả về)', async () => {
    const operators = {
      recordRange: vi.fn(async () => operatorsResult({ fetched: 0, stored: 0, machinesAdded: 0, failed: 'Chưa lấy được thông tin máy từ ECUS: timeout' })),
    };
    const { importService } = createHarness({ operators });

    const result = await importService.commitEcusImport(ACTOR, RANGE_INPUT);

    expect(result.imported).toBe(1);
    expect(result.operators.failed).toContain('Chưa lấy được thông tin máy từ ECUS');
  });

  it('commit job hình thức auto-sync (rangeInput, không rawRows) chạy qua job service: recordRange được gọi', async () => {
    const operators = { recordRange: vi.fn(async () => operatorsResult()) };
    const { importService } = createHarness({ operators });
    // runCommitJob thoat som neu khong doc duoc job tu store — can store trong bo nho toi thieu.
    const jobs = new Map();
    const jobStore = {
      writeJob: vi.fn(async (job) => {
        jobs.set(job.id, structuredClone(job));
      }),
      readJob: vi.fn(async (id) => jobs.get(id) ?? null),
      listJobs: vi.fn(async () => []),
    };
    const jobService = new DeclarationsImportJobService(importService, jobStore);

    await jobService.createCommitJobAndWait(ACTOR, { ...RANGE_INPUT, reason: 'auto:nightly' });

    expect(operators.recordRange).toHaveBeenCalledTimes(1);
    expect(operators.recordRange).toHaveBeenCalledWith({ from: '2026-02-01', to: '2026-02-14' }, 'importer', ['10512345671_']);
  });
});
