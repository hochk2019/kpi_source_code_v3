import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { ECUS_INVENTORY_QUERY, createEcusBridgeService } = require('@kpi/backend-shared/ecus');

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
    normalizeRangeDate: (value) => new Date(`${value}T00:00:00Z`),
    buildConnectionConfig: (input) => input ?? {},
    logger: { error: () => {}, warn: () => {}, info: () => {} },
  });

  return { service, requests };
}

describe('ECUS_INVENTORY_QUERY text (design 6.3)', () => {
  it('contains no mutation keywords as whole words', () => {
    const banned = /\b(INSERT|UPDATE|DELETE|MERGE|DROP|ALTER|CREATE|TRUNCATE|EXEC|EXECUTE|INTO)\b/giu;
    expect(ECUS_INVENTORY_QUERY.match(banned)).toBeNull();
  });

  it('has @from and @to parameters', () => {
    expect(ECUS_INVENTORY_QUERY).toContain('@from');
    expect(ECUS_INVENTORY_QUERY).toContain('@to');
  });

  it('has exactly one dbo. and one WITH (NOLOCK)', () => {
    expect(ECUS_INVENTORY_QUERY.match(/dbo\./giu) ?? []).toHaveLength(1);
    expect(ECUS_INVENTORY_QUERY.match(/WITH\s*\(NOLOCK\)/giu) ?? []).toHaveLength(1);
  });

  it('has no semicolon', () => {
    expect(ECUS_INVENTORY_QUERY).not.toContain(';');
  });
});

describe('fetchDeclarationInventory (design 6.3)', () => {
  const config = {
    server: 'sql.example.local',
    database: 'ECUS5VNACCS',
    user: 'sa',
    password: 'x',
    requestTimeout: 60,
  };

  it('runs one query with the constant, inputs from and to, returns the recordset', async () => {
    const recordset = [
      { so_tk: '10123456789', ngay_dang_ky: '2026-10-08', mst: '0100000001' },
      { so_tk: '10123456790', ngay_dang_ky: '2026-10-09', mst: '0100000002' },
    ];
    const { service, requests } = buildService({ pool: { recordset }, config });

    const result = await service.fetchDeclarationInventory({ from: '2026-10-01', to: '2026-10-31' }, config);

    expect(result).toEqual(recordset);
    expect(requests).toHaveLength(1);
    expect(requests[0].text).toBe(ECUS_INVENTORY_QUERY);
    const inputNames = requests[0].inputs.map((input) => input.name);
    expect(inputNames).toContain('from');
    expect(inputNames).toContain('to');
    expect(inputNames).toHaveLength(2);
  });

  it('rejects with the same sentence as fetchDeclarations when no server is configured', async () => {
    const { service } = buildService({ pool: {}, config: { server: '', database: '' } });

    await expect(
      service.fetchDeclarationInventory({ from: '2026-10-01', to: '2026-10-31' }, { server: '', database: '' }),
    ).rejects.toThrow('Chưa cấu hình máy chủ hoặc cơ sở dữ liệu SQL Server');
  });
});
