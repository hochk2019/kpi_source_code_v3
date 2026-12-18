import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';

import { buildDeclarationsRouter } from '../../server-v4/src/modules/declarations/declarationsRoutes.ts';
import { PUBLIC_VIEWER_ENV } from '../../server-v4/src/modules/auth/publicViewer.ts';

function record(overrides) {
  return {
    so_tk: '30921000001',
    so_tk_full: '30921000001',
    branch: 'HCM',
    declared_at: '2026-11-05',
    mst: '0300000001',
    company_name: 'Công ty Gamma',
    customs_type_code: 'A11',
    item_count: 3,
    staff_name_snapshot: 'Đặng Thu Hà',
    team_name_snapshot: 'Tổ 1',
    is_export: false,
    co_line_count: 0,
    reviewed: false,
    licenseSourceCodes: [],
    licenseRuleStamp: '',
    ...overrides,
  };
}

const TWIN_ROWS = [
  record({ so_tk: '30921000001', declared_at: '2026-11-05', company_name: 'Công ty Alpha' }),
  record({
    so_tk: '30921000002',
    declared_at: '2026-11-10',
    mst: '0300000002',
    company_name: 'Công ty Beta',
    customs_type_code: 'A12',
    staff_name_snapshot: '',
    team_name_snapshot: '',
  }),
];

function createDummyDomainModule(id, basePath) {
  return { id, name: id, version: '4.0.0', basePath, dependencies: [] };
}

function createDeclarationsReader(rows) {
  return {
    getSourceKind: () => 'relational-store',
    getHotPathKeys: () => [],
    getLegacyDbFile: () => null,
    readDeclarationRows: async () => JSON.parse(JSON.stringify(rows)),
  };
}

function createDeclarationsStore() {
  return {
    readEcusSyncConfig: async () => null,
    writeEcusSyncConfig: async () => {},
    readCoCodeConfig: async () => null,
    writeCoCodeConfig: async () => {},
    listImportAlerts: async () => [],
    readImportAlertConfig: async () => null,
    writeImportAlertConfig: async () => {},
    markImportAlertsReviewed: async () => ({ updated: 0 }),
    unmarkImportAlertsReviewed: async () => ({ updated: 0 }),
    readDeclarationAlertConfig: async () => null,
    writeDeclarationAlertConfig: async () => {},
    readDeclarationAlertState: async () => null,
    writeDeclarationAlertState: async () => {},
    markDeclarationsReviewed: async () => ({ updated: 0 }),
    unmarkDeclarationsReviewed: async () => ({ updated: 0 }),
    listDeletedDeclarations: async () => [],
    patchDeclaration: async () => {
      throw new Error('not used in page tests');
    },
  };
}

function createLifecycleStore() {
  return {
    softDelete: async () => [],
    restore: async () => [],
    hardDelete: async () => [],
    resolveDuplicates: async () => ({
      deleteGroups: 0,
      reviewGroups: 0,
      removed: 0,
      marked: 0,
      skippedReviewLocked: 0,
    }),
    readDuplicateReviewMarks: async () => ({}),
  };
}

function createAuthStore() {
  return {
    listAccounts: async () => [],
    saveAccounts: async () => {},
    readSession: async () => null,
    createSession: async () => null,
    deleteSession: async () => {},
    deleteSessionsForUser: async () => {},
  };
}

function buildTestApp({ rows = TWIN_ROWS, pool } = {}) {
  const app = express();
  app.use(express.json());
  const module_ = createDummyDomainModule('declarations', '/api/v4/declarations');
  const router = buildDeclarationsRouter(
    module_,
    createDeclarationsReader(rows),
    createDeclarationsStore(),
    createAuthStore(),
    {
      lifecycleStore: createLifecycleStore(),
      ...(pool ? { pool } : {}),
    },
  );
  app.use(module_.basePath, router);
  return app;
}

function canonicalRow(id, overrides) {
  return {
    declaration_id: id,
    declaration_no: '30921000001',
    declaration_no_raw: '30921000001',
    branch_code: 'HAN',
    declared_at: '2026-11-05',
    tax_code: '0300000001',
    company_name: 'Công ty Alpha',
    customs_type_code: 'A11',
    item_count: 3,
    license_count: 0,
    staff_name_snapshot: 'Đặng Thu Hà',
    team_name_snapshot: 'Tổ 1',
    agency_text: '',
    is_export: false,
    co_line_count: 0,
    reviewed: false,
    reviewed_at: '',
    reviewed_by: '',
    license_codes: [],
    license_source_codes: [],
    license_excluded_codes: [],
    license_rule_stamp: '',
    license_reconciled_at: '',
    late_arrival_at: '',
    created_at: '2026-11-05 10:00:00+07',
    deleted_at: '',
    ...overrides,
  };
}

/** Pool gia lap theo van ban SQL: du cho moi truy van cua store trang. */
function createScriptedPool() {
  const calls = [];
  return {
    calls,
    async query(text, values) {
      calls.push({ text, values });
      // SQL canonical cua readRowsByIds chua ca FILTER (trong array_agg), DISTINCT, 'd.id::text AS
      // declaration_id' va 'count' long nhau, nen thu tu kiem phai di tu dac trung nhat:
      // strip co alias nostaff, rows canonical co license_codes — hai nhanh nay phai dung truoc.
      if (text.includes('AS nostaff')) {
        return { rows: [{ total: '2', nostaff: '1', noteam: '1', stale: '0', late: '0', unreviewed: '2', mismatch: '0', pendingmachine: '0' }] };
      }
      if (text.includes('license_codes')) {
        return {
          rows: [
            canonicalRow('d1'),
            canonicalRow('d2', { declaration_no: '30921000002', company_name: 'Công ty Beta' }),
          ],
        };
      }
      if (text.includes('GROUP BY declaration_no HAVING')) {
        return { rows: [] };
      }
      if (text.includes('d.id::text AS id')) {
        return { rows: [{ id: 'd1' }, { id: 'd2' }] };
      }
      if (text.includes('DISTINCT')) {
        return { rows: [{ v: 'Đặng Thu Hà' }] };
      }
      if (text.includes('count(*)')) {
        return { rows: [{ total: '2' }] };
      }
      return { rows: [] };
    },
  };
}

describe('GET /api/v4/declarations/page (design 3.3)', () => {
  const originalEnv = process.env[PUBLIC_VIEWER_ENV];

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env[PUBLIC_VIEWER_ENV];
    } else {
      process.env[PUBLIC_VIEWER_ENV] = originalEnv;
    }
  });

  it('che do PostgreSQL: 200, dung shape, moi dong operator null va co key/late/duplicate/licenseReconcileState', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const app = buildTestApp({ pool: createScriptedPool() });
    const res = await request(app).get('/api/v4/declarations/page?month=2026-11');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.total).toBe(2);
    expect(res.body.page).toBe(1);
    expect(res.body.pageSize).toBe(50);
    expect(res.body.period).toEqual({ from: '2026-11-01', to: '2026-11-30', ignored: false });
    expect(Array.isArray(res.body.rows)).toBe(true);
    expect(res.body.rows).toHaveLength(2);
    const [first] = res.body.rows;
    expect(first.operator).toBeNull();
    expect(first.key).toBe('30921000001_HAN');
    expect(first.late).toBe(false);
    expect(first.duplicate).toBe(false);
    expect(first).toHaveProperty('licenseReconcileState');
    expect(first.so_tk).toBe('30921000001');
    expect(first.cong_ty).toBe('Công ty Alpha');
    expect(res.body.strip).toEqual({ total: 2, noStaff: 1, noTeam: 1, stale: 0, late: 0, unreviewed: 2, mismatch: 0, pendingMachine: 0 });
    expect(res.body.options.staff).toContain('Đặng Thu Hà');
  });

  it('che do song sinh trong bo nho (khong pool): cung shape, so lieu tu du lieu bo nho', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const app = buildTestApp();
    const res = await request(app).get('/api/v4/declarations/page?month=2026-11');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.total).toBe(2);
    expect(res.body.rows).toHaveLength(2);
    const [first] = res.body.rows;
    expect(first.operator).toBeNull();
    expect(first.key).toBe('30921000001_HCM');
    expect(first).toHaveProperty('licenseReconcileState');
    expect(res.body.strip.total).toBe(2);
    expect(res.body.strip.noStaff).toBe(1);
    expect(res.body.options.staff).toContain('Đặng Thu Hà');
    expect(res.body.options.types).toContain('A11');
  });

  it('khach chi-xem (public viewer bat): 200 khong can dang nhap', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const app = buildTestApp();
    const res = await request(app).get('/api/v4/declarations/page');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('public viewer tat va chua dang nhap: 401', async () => {
    delete process.env[PUBLIC_VIEWER_ENV];
    const app = buildTestApp();
    const res = await request(app).get('/api/v4/declarations/page');
    expect(res.status).toBe(401);
    expect(res.body.ok).toBe(false);
  });

  it('month=2026-13: 400 "Tháng không hợp lệ."', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const app = buildTestApp();
    const res = await request(app).get('/api/v4/declarations/page?month=2026-13');
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Tháng không hợp lệ.');
  });

  it('keysOnly khi 600 to khop: 500 keys, total 600', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const rows = [];
    for (let index = 0; index < 600; index += 1) {
      rows.push(record({ so_tk: `3092100${String(index).padStart(4, '0')}` }));
    }
    const app = buildTestApp({ rows });
    const res = await request(app).get('/api/v4/declarations/page?range=all&keysOnly=1');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.total).toBe(600);
    expect(res.body.keys).toHaveLength(500);
    expect(res.body.keys[0]).toMatch(/^3092100\d{4}_HCM$/);
    expect(res.body.rows).toBeUndefined();
  });
  it('stripOnly=1: chi tra strip cua ky, khong rows/total/options (perf-read-speedup C2)', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const app = buildTestApp({ rows: TWIN_ROWS });
    const res = await request(app).get('/api/v4/declarations/page?range=all&stripOnly=1');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.strip).toBeTruthy();
    expect(res.body.strip.total).toBe(2);
    expect(res.body.strip.noStaff).toBe(1);
    expect(res.body.rows).toBeUndefined();
    expect(res.body.total).toBeUndefined();
    expect(res.body.keys).toBeUndefined();
    expect(res.body.options).toBeUndefined();
  });
  it('stripOnly=1 van ton trong ky custom from/to', async () => {
    process.env[PUBLIC_VIEWER_ENV] = '1';
    const app = buildTestApp({ rows: TWIN_ROWS });
    const res = await request(app).get('/api/v4/declarations/page?range=custom&from=2026-11-06&to=2026-11-30&stripOnly=1');
    expect(res.status).toBe(200);
    expect(res.body.strip.total).toBe(1);
  });
});
