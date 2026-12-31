import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

import {
  EcusAutoSyncService,
  startAutoSyncTicker,
  shouldStartAutoSyncTicker,
} from '../../server-v4/src/modules/declarations/ecusAutoSyncService.ts';

const NOW = '2026-10-26T03:30:00.000Z'; // 10:30 giờ VN thứ Hai 2026-10-26

function testConfig(overrides = {}) {
  return {
    enabled: true,
    includeTaxCodes: [],
    excludeTaxCodes: [],
    auto: {
      everyMinutes: 30,
      workStart: '07:00',
      workEnd: '19:00',
      workDays: [1, 2, 3, 4, 5, 6],
      nightlyTime: '03:00',
      dayWindowDays: 2,
      nightWindowDays: 7,
      inventoryMonths: 13,
      lateGraceDays: 3,
      lateTrackingSince: '2026-01-01',
    },
    ...overrides,
  };
}

function createHarness(options = {}) {
  const stateWrites = [];
  const configWrites = [];
  const jobCalls = [];
  const inventoryCalls = [];

  const store = {
    state: options.initialState ?? null,
    knownNumbers: new Set(options.known ?? []),
    async readState() {
      return this.state;
    },
    async writeState(value) {
      this.state = structuredClone(value);
      stateWrites.push(structuredClone(value));
    },
    withRunLock:
      options.lockBusy === true
        ? vi.fn(async () => ({ ran: false }))
        : vi.fn(async (fn) => ({ ran: true, value: await fn() })),
    readKnownNumbers: vi.fn(async () => new Set(store.knownNumbers)),
    markLateArrivals: vi.fn(async () => options.lateMonths ?? []),
  };

  const jobBehavior = options.jobBehavior ?? null;
  const jobService = {
    createCommitJobAndWait: vi.fn(async (actor, payload) => {
      jobCalls.push({ actor, payload: structuredClone(payload) });
      if (jobBehavior) {
        return jobBehavior(payload, jobCalls.length);
      }
      return { status: 'completed', result: { imported: 1 }, error: null };
    }),
  };

  const runner = {
    fetchReadiness: options.fetchReadiness,
    fetchInventory: vi.fn(async (range) => {
      inventoryCalls.push({ ...range });
      if (options.inventoryError) {
        throw options.inventoryError;
      }
      return options.inventory ?? [];
    }),
  };

  const readConfig = vi.fn(async () => options.config ?? testConfig());
  const writeConfig = vi.fn(async (config) => {
    configWrites.push(structuredClone(config));
    return config;
  });

  const service = new EcusAutoSyncService({
    pendingDeclarations: options.pendingDeclarations,
    store,
    jobService,
    runner,
    readConfig,
    writeConfig,
    now: options.now ?? (() => NOW),
  });

  return { service, store, jobService, runner, jobCalls, inventoryCalls, stateWrites, configWrites, readConfig, writeConfig };
}

const FREQUENT_SLOT = '2026-10-25#21';
const FREQUENT_WINDOW = { from: '2026-10-24', to: '2026-10-25' };

describe('EcusAutoSyncService.run (design 6.5)', () => {
  it('nhập bù bản gốc chưa có trong kho dù bản sửa đang chờ',async()=>{
    const pending={number:'301000000111',mst:'0300000001',branch:'',date:'2026-09-30',source:'ecus',sourceId:'71',reason:'official'};
    const {service,jobCalls}=createHarness({pendingDeclarations:{list:async()=>[pending]},
      inventory:[{so_tk:'301000000110',ngay_dang_ky:pending.date,mst:pending.mst}],
      fetchReadiness:async()=>[{...pending,number:'301000000110',id:'70',official:'EDC',channel:'Vang'}]});
    expect(await service.run('frequent',FREQUENT_SLOT,FREQUENT_WINDOW)).toEqual({status:'ok'});
    expect(jobCalls[1]?.payload.rangeInput).toEqual({from:pending.date,to:pending.date});
  });
  it('tìm lại tờ chờ theo ngày mới, kể cả qua tháng, đã có số hoặc đã hết lượt nhập bù', async () => {
    const pending = {number:'301000000110', mst:'0300000001', branch:'', date:'2026-09-30', source:'ecus', sourceId:'71', reason:'official'};
    const ready = { ...pending, id:'71', date:'2026-10-02', official:'EDC', channel:'Xanh' };
    const pendingDeclarations = { list: async () => [pending, { ...pending, number:'301000000120', mst:'0300000002' }] };
    const fetchReadiness = vi.fn(async () => [ready, {...ready, number:'301000000120', mst:'0300000002', date:'2026-10-03'}]);
    const {service,jobCalls,store} = createHarness({pendingDeclarations, fetchReadiness,
      initialState:{unresolved:{'30100000011':2}},known:['30100000011'],
      config:testConfig({excludeTaxCodes:['0300000002']})});
    expect(await service.run('frequent',FREQUENT_SLOT,FREQUENT_WINDOW)).toEqual({status:'ok'});
    expect(jobCalls.map(call=>call.payload.rangeInput)).toEqual([FREQUENT_WINDOW,{from:'2026-10-02',to:'2026-10-02'}]);
    expect(jobCalls[1].payload.restoreDeleted).toBe(false);
    expect(store.state.unresolved['30100000011']).toBeUndefined();
  });

  it('không trừ lượt nhập bù khi tờ chưa có luồng, kể cả khi vừa vào danh sách chờ', async () => {
    const pending = {number:'301000000110', mst:'0300000001', branch:'', date:'2026-09-30', source:'ecus', sourceId:'71', reason:'channel'};
    const rows = [];
    const {service,jobCalls,store} = createHarness({pendingDeclarations:{list:async()=>[...rows]},
      inventory:[{so_tk:pending.number,ngay_dang_ky:pending.date,mst:pending.mst}],
      fetchReadiness:async()=>[{...pending,id:'71',official:'EDC',channel:''}],
      jobBehavior:(_,n)=>{ if(n===2)rows.push(pending);return {status:'completed'}; }});
    for (const slot of ['1','2','3']) {
      expect(await service.run('frequent',slot,FREQUENT_WINDOW)).toEqual({status:'ok'});
      expect(store.state.unresolved['30100000011']).toBeUndefined();
    }
    expect(jobCalls).toHaveLength(4);
  });
  it.each(['frequent', 'nightly', 'manual'])('lượt %s và nhập bù đều giữ nguyên tờ đã xóa', async (kind) => {
    const { service, jobCalls } = createHarness({
      inventory: [{ so_tk: '30100000011', ngay_dang_ky: '2026-10-08', mst: '0300000001' }],
    });
    await service.run(kind, FREQUENT_SLOT, FREQUENT_WINDOW);
    expect(jobCalls.map(({ payload }) => payload.restoreDeleted)).toEqual([false, false]);
  });

  it('lỗi nhập bù không tiêu lượt tìm tờ, vẫn thử lại sau hai lần lỗi', async () => {
    const { service, jobCalls, store } = createHarness({
      inventory: [{ so_tk: '30100000011', ngay_dang_ky: '2026-10-08', mst: '0300000001' }],
      jobBehavior: (payload, n) => payload.reason === 'auto:backfill' && n < 6
        ? { status: 'failed', error: { message: 'Mất kết nối ECUS' } }
        : { status: 'completed' },
    });
    for (const slot of ['1', '2']) {
      expect(await service.run('frequent', slot, FREQUENT_WINDOW)).toEqual({ status: 'failed' });
      expect(store.state.lastError).toContain('Mất kết nối ECUS');
      expect(store.state.unresolved['30100000011']).toBeUndefined();
      expect(store.state.lastSuccessAt).toBeFalsy();
    }
    expect(await service.run('frequent', '3', FREQUENT_WINDOW)).toEqual({ status: 'ok' });
    expect(jobCalls.filter(call => call.payload.reason === 'auto:backfill')).toHaveLength(3);
    expect(store.state.lastError).toBe('');
    expect(store.state.unresolved['30100000011']).toBe(1);
  });

  it('không lấy được khoá: trả busy và không ghi state, không chạy job', async () => {
    const { service, jobService, stateWrites } = createHarness({ lockBusy: true });

    const result = await service.run('frequent', FREQUENT_SLOT, FREQUENT_WINDOW);

    expect(result).toEqual({ status: 'busy' });
    expect(stateWrites).toHaveLength(0);
    expect(jobService.createCommitJobAndWait).not.toHaveBeenCalled();
  });

  it('window job xong + inventory không thiếu: một job auto:frequent, failures 0, lastSuccessAt có', async () => {
    const { service, jobCalls, store } = createHarness({
      inventory: [{ so_tk: '30100000001', ngay_dang_ky: '2026-10-20', mst: '0300000001' }],
      known: ['30100000001'],
    });

    const result = await service.run('frequent', FREQUENT_SLOT, FREQUENT_WINDOW);

    expect(result.status).toBe('ok');
    expect(jobCalls).toHaveLength(1);
    expect(jobCalls[0].payload.reason).toBe('auto:frequent');
    expect(jobCalls[0].payload.rangeInput).toEqual(FREQUENT_WINDOW);
    expect(jobCalls[0].actor.username).toBe('auto-sync');
    expect(jobCalls[0].actor.permissions?.syncManage).toBeTruthy();

    const state = store.state;
    expect(state.consecutiveFailures).toBe(0);
    expect(state.lastSuccessAt).toBe(NOW);
    expect(state.lastAttemptAt).toBe(NOW);
    expect(state.lastFrequentSlot).toBe(FREQUENT_SLOT);
    expect(state.lastRunKind).toBe('frequent');
    expect(state.lastError).toBe('');
    expect(state.lastInventory.checked).toBe(1);
    expect(state.lastInventory.missing).toBe(0);
  });

  it('hai số thiếu ngày 08 và 22/10: một job backfill 2026-10-08..2026-10-22 reason auto:backfill', async () => {
    const { service, jobCalls, store } = createHarness({
      inventory: [
        { so_tk: '30100000011', ngay_dang_ky: '2026-10-08T08:00:00', mst: '0300000001' },
        { so_tk: '30100000012', ngay_dang_ky: '2026-10-22T08:00:00', mst: '0300000001' },
      ],
      known: [],
    });

    await service.run('frequent', FREQUENT_SLOT, FREQUENT_WINDOW);

    expect(jobCalls).toHaveLength(2);
    expect(jobCalls[0].payload.reason).toBe('auto:frequent');
    expect(jobCalls[1].payload.reason).toBe('auto:backfill');
    expect(jobCalls[1].payload.rangeInput).toEqual({ from: '2026-10-08', to: '2026-10-22' });

    expect(store.state.lastInventory).toEqual({
      at: NOW,
      checked: 2,
      missing: 2,
      backfilled: 0,
      deferred: 0,
    });
  });

  it('sau backfill một số vẫn unknown: unresolved 1, lần hai lên 2, lần ba không backfill nữa', async () => {
    const harness = createHarness({
      inventory: [{ so_tk: '30100000011', ngay_dang_ky: '2026-10-08', mst: '0300000001' }],
      known: [],
    });

    await harness.service.run('frequent', 'slot-1', FREQUENT_WINDOW);
    expect(harness.store.state.unresolved['30100000011']).toBe(1);

    await harness.service.run('frequent', 'slot-2', FREQUENT_WINDOW);
    expect(harness.store.state.unresolved['30100000011']).toBe(2);

    const callsBefore = harness.jobCalls.length;
    await harness.service.run('frequent', 'slot-3', FREQUENT_WINDOW);

    const newCalls = harness.jobCalls.slice(callsBefore);
    expect(newCalls).toHaveLength(1);
    expect(newCalls[0].payload.reason).toBe('auto:frequent');
  });

  it('số đã backfill xong thì xoá khỏi unresolved', async () => {
    const harness = createHarness({
      inventory: [{ so_tk: '30100000011', ngay_dang_ky: '2026-10-08', mst: '0300000001' }],
      known: [],
      jobBehavior: (payload) => {
        if (payload.reason === 'auto:backfill') {
          harness.store.knownNumbers.add('30100000011');
        }
        return { status: 'completed', result: {}, error: null };
      },
    });

    await harness.service.run('frequent', FREQUENT_SLOT, FREQUENT_WINDOW);

    expect(harness.store.state.unresolved['30100000011']).toBeUndefined();
    expect(harness.store.state.lastInventory.backfilled).toBe(1);
  });

  it('markLateArrivals trả months: lateArrivals[0].months khớp, lastLateScanAt = đầu lượt chạy', async () => {
    const { service, store } = createHarness({
      inventory: [],
      lateMonths: [{ month: '2026-10', count: 12 }],
    });

    await service.run('frequent', FREQUENT_SLOT, FREQUENT_WINDOW);

    expect(store.state.lateArrivals).toHaveLength(1);
    expect(store.state.lateArrivals[0].months).toEqual([{ month: '2026-10', count: 12 }]);
    expect(store.state.lateArrivals[0].at).toBe(NOW);
    expect(store.state.lastLateScanAt).toBe(NOW);
  });

  it('markLateArrivals rỗng: không thêm entry nhưng vẫn cập nhật lastLateScanAt', async () => {
    const { service, store } = createHarness({ inventory: [], lateMonths: [] });

    await service.run('frequent', FREQUENT_SLOT, FREQUENT_WINDOW);

    expect(store.state.lateArrivals).toEqual([]);
    expect(store.state.lastLateScanAt).toBe(NOW);
  });

  it('window job failed "timeout": failures 1, lastError đúng tiền tố, slot vẫn ghi, không gọi inventory', async () => {
    const { service, store, runner, jobCalls } = createHarness({
      jobBehavior: () => ({ status: 'failed', result: null, error: { message: 'timeout' } }),
    });

    const result = await service.run('frequent', FREQUENT_SLOT, FREQUENT_WINDOW);

    expect(result.status).toBe('failed');
    expect(store.state.consecutiveFailures).toBe(1);
    expect(store.state.lastError.startsWith('Đồng bộ ECUS không chạy được:')).toBe(true);
    expect(store.state.lastError).toContain('timeout');
    expect(store.state.lastFrequentSlot).toBe(FREQUENT_SLOT);
    expect(store.state.lastAttemptAt).toBe(NOW);
    expect(store.state.lastSuccessAt).toBe('');
    expect(runner.fetchInventory).not.toHaveBeenCalled();
    expect(jobCalls).toHaveLength(1);
  });

  it('runner.fetchInventory throw: failure được ghi, run không ném ra ngoài', async () => {
    const { service, store, jobCalls } = createHarness({
      inventoryError: new Error('ecus down'),
    });

    const result = await service.run('frequent', FREQUENT_SLOT, FREQUENT_WINDOW);

    expect(result.status).toBe('failed');
    expect(store.state.consecutiveFailures).toBe(1);
    expect(store.state.lastError).toContain('ecus down');
    expect(jobCalls).toHaveLength(1);
    expect(jobCalls[0].payload.reason).toBe('auto:frequent');
  });

  it('lateTrackingSince rỗng: config được ghi ngày đầu tháng hiện tại', async () => {
    const config = testConfig();
    config.auto.lateTrackingSince = '';
    const { service, configWrites, store } = createHarness({ config, inventory: [] });

    await service.run('frequent', FREQUENT_SLOT, FREQUENT_WINDOW);

    expect(configWrites).toHaveLength(1);
    expect(configWrites[0].auto.lateTrackingSince).toBe('2026-10-01');
    expect(store.markLateArrivals).toHaveBeenCalledWith(
      expect.objectContaining({ trackingSince: '2026-10-01', graceDays: 3 }),
    );
  });

  it('manual run không truyền window: tự tính theo dayWindowDays', async () => {
    const { service, jobCalls } = createHarness({ inventory: [] });

    await service.run('manual', '', null);

    expect(jobCalls[0].payload.reason).toBe('auto:manual');
    expect(jobCalls[0].payload.rangeInput).toEqual({ from: '2026-10-25', to: '2026-10-26' });
  });

  it('nightly run ghi lastNightlyDate thay vì lastFrequentSlot', async () => {
    const { service, store } = createHarness({ inventory: [] });

    await service.run('nightly', '2026-10-25', { from: '2026-10-19', to: '2026-10-25' });

    expect(store.state.lastNightlyDate).toBe('2026-10-25');
    expect(store.state.lastFrequentSlot).toBe('');
    expect(store.state.lastRunKind).toBe('nightly');
  });
});

describe('EcusAutoSyncService.scanLate (design 6.5)', () => {
  it('chỉ quét về muộn: không đụng lastAttemptAt/consecutiveFailures, không chạy job', async () => {
    const { service, store, jobService } = createHarness({
      lateMonths: [{ month: '2026-09', count: 2 }],
      initialState: null,
    });

    await service.scanLate();

    expect(jobService.createCommitJobAndWait).not.toHaveBeenCalled();
    expect(store.state.lastAttemptAt).toBe('');
    expect(store.state.consecutiveFailures).toBe(0);
    expect(store.state.lateArrivals[0].months).toEqual([{ month: '2026-09', count: 2 }]);
    expect(store.state.lastLateScanAt).toBe(NOW);
  });

  it('scanLate khi khoá bận: không làm gì, không ném lỗi', async () => {
    const { service, store } = createHarness({ lockBusy: true });

    await service.scanLate();

    expect(store.state).toBeNull();
  });
});


describe('acknowledge (design 6.6)', () => {
  it('ack sync_failed: ghi ackFailureAt = now, tra ok', async () => {
    const { service, store } = createHarness();
    const result = await service.acknowledge('sync_failed');
    expect(result).toEqual({ status: 'ok' });
    expect(store.state.ackFailureAt).toBe(NOW);
    expect(store.state.ackLateAt).toBe('');
  });

  it('ack late_arrivals: ghi ackLateAt = now', async () => {
    const { service, store } = createHarness();
    await service.acknowledge('late_arrivals');
    expect(store.state.ackLateAt).toBe(NOW);
  });

  it('khoa ban: tra busy, khong ghi state', async () => {
    const { service, store, stateWrites } = createHarness({ lockBusy: true });
    const result = await service.acknowledge('sync_failed');
    expect(result).toEqual({ status: 'busy' });
    expect(stateWrites).toHaveLength(0);
    expect(store.state).toBeNull();
  });
});

describe('startAutoSyncTicker (design 6.5)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function fakeTickerService({ config, state, nowIso = NOW }) {
    return {
      planInputs: vi.fn(async () => ({ config, state, nowIso })),
      run: vi.fn(async () => ({ status: 'ok' })),
      scanLate: vi.fn(async () => ({ status: 'ok' })),
    };
  }

  function enabledConfig() {
    return testConfig();
  }

  it('dueRun none và lastLateScanAt còn mới: không làm gì', async () => {
    const service = fakeTickerService({
      config: { ...enabledConfig(), enabled: false },
      state: { lastNightlyDate: '', lastFrequentSlot: '', lastLateScanAt: NOW },
    });

    const ticker = startAutoSyncTicker(service, { intervalMs: 60000 });
    await vi.advanceTimersByTimeAsync(120000);
    ticker.stop();

    expect(service.run).not.toHaveBeenCalled();
    expect(service.scanLate).not.toHaveBeenCalled();
  });

  it('frequent đến hạn: gọi run một lần với kind/slot/window đúng', async () => {
    const service = fakeTickerService({
      config: enabledConfig(),
      state: { lastNightlyDate: '2026-10-26', lastFrequentSlot: '', lastLateScanAt: NOW },
    });

    const ticker = startAutoSyncTicker(service, { intervalMs: 60000 });
    await vi.advanceTimersByTimeAsync(60000);
    ticker.stop();

    expect(service.run).toHaveBeenCalledTimes(1);
    const [kind, slot, window] = service.run.mock.calls[0];
    expect(kind).toBe('frequent');
    expect(slot).toMatch(/^2026-10-26#/);
    expect(window).toEqual({ from: '2026-10-25', to: '2026-10-26' });
  });

  it('tick đến khi tick trước còn chạy: bỏ qua, không chồng run', async () => {
    const service = fakeTickerService({
      config: enabledConfig(),
      state: { lastNightlyDate: '2026-10-26', lastFrequentSlot: '', lastLateScanAt: NOW },
    });
    let release;
    service.run.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ status: 'ok' });
        }),
    );

    const ticker = startAutoSyncTicker(service, { intervalMs: 60000 });
    await vi.advanceTimersByTimeAsync(180000);

    expect(service.run).toHaveBeenCalledTimes(1);
    release();
    ticker.stop();
  });

  it('stop(): không còn tick nào nữa', async () => {
    const service = fakeTickerService({
      config: enabledConfig(),
      state: { lastNightlyDate: '2026-10-26', lastFrequentSlot: '', lastLateScanAt: NOW },
    });

    const ticker = startAutoSyncTicker(service, { intervalMs: 60000 });
    ticker.stop();
    await vi.advanceTimersByTimeAsync(300000);

    expect(service.run).not.toHaveBeenCalled();
    expect(service.scanLate).not.toHaveBeenCalled();
  });

  it('none và lastLateScanAt quá 30 phút: gọi scanLate', async () => {
    const service = fakeTickerService({
      config: { ...enabledConfig(), enabled: false },
      state: { lastNightlyDate: '', lastFrequentSlot: '', lastLateScanAt: '' },
    });

    const ticker = startAutoSyncTicker(service, { intervalMs: 60000 });
    await vi.advanceTimersByTimeAsync(60000);
    ticker.stop();

    expect(service.scanLate).toHaveBeenCalledTimes(1);
    expect(service.run).not.toHaveBeenCalled();
  });

  it('lỗi bên trong tick không làm chết ticker', async () => {
    const service = fakeTickerService({
      config: enabledConfig(),
      state: { lastNightlyDate: '2026-10-26', lastFrequentSlot: '', lastLateScanAt: NOW },
    });
    service.planInputs.mockRejectedValueOnce(new Error('db down'));

    const ticker = startAutoSyncTicker(service, { intervalMs: 60000 });
    await vi.advanceTimersByTimeAsync(60000);
    await vi.advanceTimersByTimeAsync(60000);
    ticker.stop();

    expect(service.planInputs.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});

describe('shouldStartAutoSyncTicker', () => {
  it('KPI_ECUS_AUTO_SYNC=off thì không start', () => {
    expect(shouldStartAutoSyncTicker({ KPI_ECUS_AUTO_SYNC: 'off' })).toBe(false);
    expect(shouldStartAutoSyncTicker({})).toBe(true);
    expect(shouldStartAutoSyncTicker({ KPI_ECUS_AUTO_SYNC: '' })).toBe(true);
  });
});
