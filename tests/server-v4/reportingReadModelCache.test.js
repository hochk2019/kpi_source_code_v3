import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_RULES } from '../../packages/domain/src/reportingKpiComputation.js';
import { bumpDataVersion } from '../../server-v4/src/persistence/pgWriteVersion.ts';
import { ReportingService } from '../../server-v4/src/modules/reporting/reportingService.ts';
import { M, T } from '../helpers/reportFixtures.js';

// perf-read-speedup design 5.2 + 5.3 (2, 3): cache read-model báo cáo vô hiệu theo phiên bản dữ liệu pg.

const ACTIVE = { ...DEFAULT_RULES, id: 'rs-active', name: 'Đang áp dụng' };
const OTHER = { ...DEFAULT_RULES, id: 'rs-other', name: 'Bộ khác', license: { ...(DEFAULT_RULES.license || {}), defaultPoints: 1 } };
const NOV = { from: '2026-11-01', to: '2026-11-30' };

function createRepository(onRead) {
  const snapshot = {
    declarations: T,
    roster: M,
    ruleCollection: { activeId: ACTIVE.id, sets: [ACTIVE, OTHER] },
    activeRuleSet: ACTIVE,
    adjustments: [],
    ruleTimeline: [],
    officeCatalog: {},
    slipCatalog: null,
  };
  return {
    readReportingSnapshot: vi.fn(async () => {
      onRead?.();
      return snapshot;
    }),
    readRawMonthlyAggregateSnapshot: vi.fn(async () => null),
    readRawDefaultMonthlyAggregateSnapshot: vi.fn(async () => null),
  };
}

function withoutMeta(view) {
  const { meta: _meta, ...rest } = view;
  return rest;
}

describe('ReportingService cache read-model (postgres)', () => {
  it('cùng tham số gọi hai lần: snapshot chỉ đọc một lần, kết quả giống hệt bản không cache', async () => {
    const repository = createRepository();
    const service = new ReportingService(repository, { readModelCache: true });
    const plain = new ReportingService(createRepository());

    const first = await service.getView(NOV);
    const second = await service.getView(NOV);

    expect(repository.readReportingSnapshot).toHaveBeenCalledTimes(1);
    expect(withoutMeta(second)).toEqual(withoutMeta(first));
    expect(withoutMeta(second)).toEqual(withoutMeta(await plain.getView(NOV)));
    expect(service.readModelCacheStats()).toMatchObject({ hits: 1, size: 1 });
    expect(second.meta.servedAt).toEqual(expect.any(String));
  });

  it('sang ngày mới thì tính lại: kỳ đang chạy so với cùng số ngày, số ngày đổi theo hôm nay (spec company-view-redo T4)', async () => {
    const repository = createRepository();
    let now = new Date('2026-11-20T09:00:00+07:00');
    const service = new ReportingService(repository, { readModelCache: true, now: () => now });

    const day20 = await service.getView(NOV);
    await service.getView(NOV);
    now = new Date('2026-11-21T09:00:00+07:00');
    const day21 = await service.getView(NOV);

    expect(repository.readReportingSnapshot).toHaveBeenCalledTimes(2);
    expect(day20.summary.comparison).toEqual({ from: '2026-10-01', to: '2026-10-20', sameDays: true });
    expect(day21.summary.comparison).toEqual({ from: '2026-10-01', to: '2026-10-21', sameDays: true });
  });

  it('rows=false và limit cắt lúc trả trên cùng một entry, kết quả như bản không cache', async () => {
    const repository = createRepository();
    const service = new ReportingService(repository, { readModelCache: true });
    const plain = new ReportingService(createRepository());

    await service.getView(NOV);
    const noRows = await service.getView({ ...NOV, rows: false });
    const limited = await service.getView({ ...NOV, limit: 1 });

    expect(repository.readReportingSnapshot).toHaveBeenCalledTimes(1);
    expect(withoutMeta(noRows)).toEqual(withoutMeta(await plain.getView({ ...NOV, rows: false })));
    expect(withoutMeta(limited)).toEqual(withoutMeta(await plain.getView({ ...NOV, limit: 1 })));
    const again = await service.getView(NOV);
    expect(again.staff.items.every((item) => Array.isArray(item.rows))).toBe(true);
  });

  it('ruleId rỗng, ruleId của bộ đang áp dụng và ruleId lạ dùng chung một entry; bộ khác là entry riêng', async () => {
    const repository = createRepository();
    const service = new ReportingService(repository, { readModelCache: true });
    const plain = new ReportingService(createRepository());

    await service.getView(NOV);
    await service.getView({ ...NOV, ruleId: ACTIVE.id });
    await service.getView({ ...NOV, ruleId: 'khong-ton-tai' });
    expect(repository.readReportingSnapshot).toHaveBeenCalledTimes(1);

    const other = await service.getView({ ...NOV, ruleId: OTHER.id });
    expect(repository.readReportingSnapshot).toHaveBeenCalledTimes(2);
    expect(withoutMeta(other)).toEqual(withoutMeta(await plain.getView({ ...NOV, ruleId: OTHER.id })));
  });

  it('kỳ khác là entry khác', async () => {
    const repository = createRepository();
    const service = new ReportingService(repository, { readModelCache: true });
    await service.getView(NOV);
    await service.getView({ from: '2026-10-01', to: '2026-10-31' });
    expect(repository.readReportingSnapshot).toHaveBeenCalledTimes(2);
  });

  it('sau khi có ghi (bump phiên bản) thì tính lại', async () => {
    const repository = createRepository();
    const service = new ReportingService(repository, { readModelCache: true });
    await service.getView(NOV);
    bumpDataVersion();
    await service.getView(NOV);
    expect(repository.readReportingSnapshot).toHaveBeenCalledTimes(2);
    await service.getView(NOV);
    expect(repository.readReportingSnapshot).toHaveBeenCalledTimes(2);
  });

  it('ghi xảy ra TRONG lúc đang đọc snapshot: entry đó không bao giờ được dùng lại', async () => {
    let bumpOnRead = true;
    const repository = createRepository(() => {
      if (bumpOnRead) {
        bumpDataVersion();
        bumpOnRead = false;
      }
    });
    const service = new ReportingService(repository, { readModelCache: true });
    await service.getView(NOV);
    await service.getView(NOV);
    expect(repository.readReportingSnapshot).toHaveBeenCalledTimes(2);
    await service.getView(NOV);
    expect(repository.readReportingSnapshot).toHaveBeenCalledTimes(2);
  });

  it('/detail sau /view cùng kỳ: lấy dòng từ cache, giống hệt bản không cache (cng-j9pl)', async () => {
    const repository = createRepository();
    const service = new ReportingService(repository, { readModelCache: true });
    const plain = new ReportingService(createRepository());

    const view = await service.getView(NOV);
    const ha = view.staff.items.find((item) => item.name === 'Đặng Thu Hà');
    const team = view.teams.items.find((item) => item.name === 'Tổ 1');

    expect(await service.getDetail(NOV, 'staff', ha.key)).toEqual(await plain.getDetail(NOV, 'staff', ha.key));
    expect(await service.getDetail({ ...NOV, ruleId: ACTIVE.id }, 'team', team.key)).toEqual(
      await plain.getDetail(NOV, 'team', team.key),
    );
    await expect(service.getDetail(NOV, 'staff', 'khong-co')).resolves.toEqual([]);
    expect(repository.readReportingSnapshot).toHaveBeenCalledTimes(1);
  });

  it('/detail khi chưa có /view: đọc snapshot như cũ và không ghi vào cache', async () => {
    const repository = createRepository();
    const service = new ReportingService(repository, { readModelCache: true });
    await service.getDetail(NOV, 'staff', 'x');
    await service.getDetail(NOV, 'staff', 'x');
    expect(repository.readReportingSnapshot).toHaveBeenCalledTimes(2);
    expect(service.readModelCacheStats()).toMatchObject({ size: 0 });
  });

  it('LRU tối đa 12 entry', async () => {
    const repository = createRepository();
    const service = new ReportingService(repository, { readModelCache: true });
    for (let day = 1; day <= 13; day += 1) {
      await service.getView({ from: `2026-11-${String(day).padStart(2, '0')}`, to: '2026-11-30' });
    }
    expect(service.readModelCacheStats()).toMatchObject({ size: 12 });
    await service.getView({ from: '2026-11-01', to: '2026-11-30' });
    expect(repository.readReportingSnapshot).toHaveBeenCalledTimes(14);
  });
});

describe('ReportingService không cache khi không bật (SQLite/noop — design 5.3 mục 3)', () => {
  it('mặc định tắt: mỗi lần gọi đều đọc snapshot, không có thống kê cache', async () => {
    const repository = createRepository();
    const service = new ReportingService(repository);
    await service.getView(NOV);
    await service.getView(NOV);
    await service.getDetail(NOV, 'staff', 'x');
    expect(repository.readReportingSnapshot).toHaveBeenCalledTimes(3);
    expect(service.readModelCacheStats()).toBeNull();
  });
});
