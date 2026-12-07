import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { ECUS_OPERATOR_QUERY, createEcusBridgeService } = require('@kpi/backend-shared/ecus');

function buildService({ pool, config }) {
  const requests = [];
  const fakePool = {
    request() {
      const inputs = [];
      const request = {
        timeout: 0,
        input(name, type, value) {
          inputs.push({ name, type, value });
        },
        async query(text) {
          requests.push({ text, inputs, timeout: request.timeout });
          return { recordset: pool.recordset ?? [] };
        },
      };
      return request;
    },
  };

  const service = createEcusBridgeService({
    getEcusConfig: () => config,
    sqlPoolManager: { getPool: async () => fakePool },
    loadAccountRecords: () => [],
    persistAccountRecords: () => {},
    sortAccountRecords: (records) => records,
    normalizeAccountRecordForStorage: (record) => record ?? {},
    normalizeRoleKey: () => 'user',
    normalizePermissionsForRole: (permissions) => permissions ?? {},
    normalizeAccountUpdatedAt: () => '',
    toNullableString: (value) => (value == null ? null : `${value}`),
    normalizeMST: (value) => `${value ?? ''}`.trim(),
    normalizeStr: (value) => `${value ?? ''}`.trim(),
    toISODate: (value) => `${value ?? ''}`,
    safeParse: (value, fallback) => fallback,
    getValue: () => null,
    upsertValue: () => {},
    normalizeRangeDate: (value, options = {}) => {
      const date = new Date(`${value}`);
      if (options.isEnd) date.setHours(23, 59, 59, 999);
      return date;
    },
    buildConnectionConfig: (input) => input ?? {},
    logger: { error: () => {}, warn: () => {}, info: () => {} },
  });

  return { service, requests };
}

const config = {
  server: 'sql.example.local',
  database: 'ECUS5VNACCS',
  user: 'sa',
  password: 'x',
  requestTimeout: 60,
};

describe('fetchDeclarationOperators (design 4)', () => {
  it('runs the operator query once with from/to inputs and returns the recordset', async () => {
    const rows = [{ so_tk: '123', is_import_xml: 0 }];
    const { service, requests } = buildService({ pool: { recordset: rows }, config });
    const result = await service.fetchDeclarationOperators({ from: '2026-01-01', to: '2026-01-07' }, config);
    expect(result).toEqual(rows);
    expect(requests).toHaveLength(1);
    expect(requests[0].text).toBe(ECUS_OPERATOR_QUERY);
    const names = requests[0].inputs.map((input) => input.name);
    expect(names).toContain('from');
    expect(names).toContain('to');
    expect(requests[0].timeout).toBe(60);
  });

  it('rejects a range longer than 7 days without querying', async () => {
    const { service, requests } = buildService({ pool: {}, config });
    await expect(
      service.fetchDeclarationOperators({ from: '2026-01-01', to: '2026-01-08' }, config),
    ).rejects.toThrow('Khoảng ngày lấy thông tin máy tối đa 7 ngày.');
    expect(requests).toHaveLength(0);
  });

  it('accepts a range of exactly 7 days', async () => {
    const { service, requests } = buildService({ pool: {}, config });
    await service.fetchDeclarationOperators({ from: '2026-01-01', to: '2026-01-07' }, config);
    expect(requests).toHaveLength(1);
  });

  it('rejects when no server is configured, same sentence as fetchDeclarations', async () => {
    const empty = { server: '', database: '' };
    const { service } = buildService({ pool: {}, config: empty });
    await expect(
      service.fetchDeclarationOperators({ from: '2026-01-01', to: '2026-01-07' }, empty),
    ).rejects.toThrow('Chưa cấu hình máy chủ hoặc cơ sở dữ liệu SQL Server');
  });
});
