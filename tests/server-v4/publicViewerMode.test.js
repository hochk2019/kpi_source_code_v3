import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { buildDeclarationsRouter } from '../../server-v4/src/modules/declarations/declarationsRoutes.ts';
import { buildReportingRouter } from '../../server-v4/src/modules/reporting/reportingRoutes.ts';
import { buildSharedSyncRouter } from '../../server-v4/src/app/shared-sync/sharedSyncRoutes.ts';
import { buildKpiRulesRouter } from '../../server-v4/src/modules/kpi-rules/kpiRulesRoutes.ts';
import { PUBLIC_VIEWER_ENV } from '../../server-v4/src/modules/auth/publicViewer.ts';
import { createDefaultKpiRuleCollection } from '../../server-v4/src/modules/kpi-rules/kpiRuleDefaults.ts';

const SAMPLE_DECLARATIONS = [
  {
    key: '10512345678_1',
    so_tk: '10512345678',
    nhanh: '1',
    mst: '0100000001',
    ten_dn: 'CÔNG TY TNHH VÍ DỤ A',
    ngay_dk: '2026-03-10',
    reviewed: false,
  },
];

function createDummyDomainModule(id, basePath) {
  return {
    id,
    name: id,
    version: '4.0.0',
    basePath,
    dependencies: [],
  };
}

function createDeclarationsReader(rows = SAMPLE_DECLARATIONS) {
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
    readCoDiscrepancyConfig: async () => null,
    writeCoDiscrepancyConfig: async () => {},
    readCoDiscrepancyState: async () => null,
    writeCoDiscrepancyState: async () => {},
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
      throw new Error('should not be called by viewer');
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
    readDuplicateReviewMarks: async () => ({
      '10512345678_1': { note: 'Đã rà soát tự động', actor: 'system' },
    }),
  };
}

function createProjectionPersistence() {
  const store = new Map();
  return {
    readValue: async (key) => store.get(key) ?? null,
    writeValue: async (key, value) => {
      store.set(key, value);
    },
    deleteValue: async (key) => {
      store.delete(key);
    },
    readScheduleEntries: async () => [],
    readMonthlyAggregateEntries: async () => [
      { month: '2026-03', totalPoints: 120, totalDeclarations: 45 },
    ],
    readJobRunEntries: async () => [],
  };
}

function createReportingReaders(rows = SAMPLE_DECLARATIONS) {
  return {
    adjustmentsReader: { readAdjustmentRows: async () => [] },
    declarationsReader: { readDeclarationRows: async () => JSON.parse(JSON.stringify(rows)) },
    kpiRulesReader: { readRuleCollection: async () => createDefaultKpiRuleCollection() },
    teamsReader: { readTeamRoster: async () => ({ version: 1, teams: [] }) },
  };
}

function createAuthStore({ withSession = false } = {}) {
  const accounts = withSession
    ? [{ username: 'staff1', passwordHash: 'x', role: 'staff' }]
    : [];
  return {
    listAccounts: async () => accounts,
    saveAccounts: async () => {},
    readSession: async (token) =>
      withSession && token === 'good-token'
        ? { username: 'staff1', expiresAt: Date.now() + 60000 }
        : null,
    createSession: async () => null,
    deleteSession: async () => {},
    deleteSessionsForUser: async () => {},
  };
}

function createSharedSyncPersistence(authStore) {
  return {
    sourceKind: 'test',
    declarationsReader: createDeclarationsReader(),
    mstAssignmentsReader: {
      readMstAssignmentRows: async () => [],
      readHistoryEntries: async () => [],
    },
    kpiRulesReader: { readRuleCollection: async () => createDefaultKpiRuleCollection() },
    teamsReader: { readTeamRoster: async () => ({ version: 1, teams: [] }) },
    hqAgenciesReader: {
      readBindings: async () => ({ version: 1, agencies: [] }),
      readHistoryEntries: async () => [],
    },
    adjustmentsReader: { readAdjustmentRows: async () => [] },
    adjustmentsStore: { readSettings: async () => null },
    projections: {
      readValue: async () => null,
      writeValue: async () => {},
    },
    authStore,
    uiPreferencesStore: undefined,
  };
}

function buildTestApp({ withSession = false } = {}) {
  const app = express();
  app.use(express.json());

  const authStore = createAuthStore({ withSession });

  const declModule = createDummyDomainModule('declarations', '/api/v4/declarations');
  const declRouter = buildDeclarationsRouter(
    declModule,
    createDeclarationsReader(),
    createDeclarationsStore(),
    authStore,
    {
      lifecycleStore: createLifecycleStore(),
    },
  );
  app.use(declModule.basePath, declRouter);

  const repModule = createDummyDomainModule('reporting', '/api/v4/reporting');
  const repRouter = buildReportingRouter(
    repModule,
    createProjectionPersistence(),
    createReportingReaders(),
    undefined,
    authStore,
  );
  app.use(repModule.basePath, repRouter);

  app.use(
    '/api/v4/shared-sync',
    buildSharedSyncRouter(createSharedSyncPersistence(authStore), authStore),
  );


  const rulesModule = createDummyDomainModule('kpi-rules', '/api/v4/rules');
  app.use(
    rulesModule.basePath,
    buildKpiRulesRouter(
      rulesModule,
      { readRuleCollection: async () => createDefaultKpiRuleCollection() },
      { listHistory: async () => [{ id: 'h1', ruleId: 'r1', action: 'save', actor: 'staff1', at: '2026-03-10T00:00:00Z' }] },
      authStore,
    ),
  );

  return app;
}

describe('Chế độ Public Viewer (chỉ-đọc, không đăng nhập, env-gated)', () => {
  const originalEnv = process.env[PUBLIC_VIEWER_ENV];

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env[PUBLIC_VIEWER_ENV];
    } else {
      process.env[PUBLIC_VIEWER_ENV] = originalEnv;
    }
  });

  describe('Khi cờ TẮT (mặc định)', () => {
    beforeEach(() => {
      delete process.env[PUBLIC_VIEWER_ENV];
    });

    it('GET /imports/search trả 401 khi chưa đăng nhập', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/declarations/imports/search');
      expect(res.status).toBe(401);
      expect(res.body?.error?.code).toBe('auth_required');
    });

    it('GET /imports/deleted-declarations trả 401 khi chưa đăng nhập', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/declarations/imports/deleted-declarations');
      expect(res.status).toBe(401);
      expect(res.body?.error?.code).toBe('auth_required');
    });

    it('GET /imports/duplicates/marks trả 401 khi chưa đăng nhập', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/declarations/imports/duplicates/marks');
      expect(res.status).toBe(401);
      expect(res.body?.error?.code).toBe('auth_required');
    });

    it('GET /imports/alerts trả 401 khi chưa đăng nhập', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/declarations/imports/alerts');
      expect(res.status).toBe(401);
      expect(res.body?.error?.code).toBe('auth_required');
    });

    it('GET /reporting/view trả 401 khi chưa đăng nhập', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/reporting/view');
      expect(res.status).toBe(401);
      expect(res.body?.error?.code).toBe('auth_required');
    });

    it('GET /reporting/aggregates/monthly trả 401 khi chưa đăng nhập', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/reporting/aggregates/monthly');
      expect(res.status).toBe(401);
      expect(res.body?.error?.code).toBe('auth_required');
    });

    it('GET /shared-sync/storage/decl_rows_v1 trả 401 khi chưa đăng nhập', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/shared-sync/storage/decl_rows_v1');
      expect(res.status).toBe(401);
      expect(res.body?.error?.code).toBe('auth_required');
    });

    it('GET /shared-sync/storage/mst_rows_v2 trả 401 khi cờ tắt', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/shared-sync/storage/mst_rows_v2');
      expect(res.status).toBe(401);
    });

    it('GET /api/v4/rules/history trả 401 khi cờ tắt', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/rules/history');
      expect(res.status).toBe(401);
    });
  });

  describe('Khi cờ BẬT (KPI_V4_PUBLIC_VIEWER=true)', () => {
    beforeEach(() => {
      process.env[PUBLIC_VIEWER_ENV] = 'true';
    });

    it('GET /imports/search trả 200 và danh sách kết quả', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/declarations/imports/search?page=1&pageSize=10');
      expect(res.status).toBe(200);
      expect(res.body?.ok).toBe(true);
      expect(Array.isArray(res.body?.rows)).toBe(true);
      expect(res.body.rows.length).toBeGreaterThan(0);
    });

    it('GET /imports/deleted-declarations trả 200', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/declarations/imports/deleted-declarations');
      expect(res.status).toBe(200);
      expect(res.body?.ok).toBe(true);
      expect(Array.isArray(res.body?.rows)).toBe(true);
    });

    it('GET /imports/duplicates/marks trả 200', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/declarations/imports/duplicates/marks');
      expect(res.status).toBe(200);
      expect(res.body?.ok).toBe(true);
      expect(res.body?.marks).toBeDefined();
    });

    it('GET /imports/alerts trả 200 cho khách (dữ liệu cảnh báo suy từ tờ khai)', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/declarations/imports/alerts');
      expect(res.status).toBe(200);
      expect(res.body?.ok).toBe(true);
      expect(res.body?.summary).toBeDefined();
    });

    it('GET /imports/alerts/config BỊ CHẶN 401 (cấu hình cảnh báo vẫn kín)', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/declarations/imports/alerts/config');
      expect(res.status).toBe(401);
      expect(res.body?.error?.code).toBe('auth_required');
    });

    it('POST /imports/alerts/review BỊ CHẶN 401 (khách không được rà soát cảnh báo)', async () => {
      const app = buildTestApp();
      const res = await request(app)
        .post('/api/v4/declarations/imports/alerts/review')
        .send({ keys: ['10512345678_1'] });
      expect(res.status).toBe(401);
      expect(res.body?.error?.code).toBe('auth_required');
    });

    it('GET /reporting/view trả 200 và cấu trúc báo cáo', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/reporting/view');
      expect(res.status).toBe(200);
      expect(res.body?.ok).toBe(true);
      expect(res.body?.data).toBeDefined();
    });

    it('GET /reporting/detail trả 200 cho khách (đọc dòng tờ khai của một nhân viên)', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/reporting/detail').query({ scope: 'staff', key: 'none' });
      expect(res.status).toBe(200);
      expect(res.body?.ok).toBe(true);
      expect(res.body?.data?.rows).toEqual([]);
    });

    it('GET /reporting/aggregates/monthly trả 200 và dữ liệu tổng hợp', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/reporting/aggregates/monthly');
      expect(res.status).toBe(200);
      expect(res.body?.ok).toBe(true);
      expect(res.body?.data).toBeDefined();
    });

    it('POST /imports/delete BỊ CHẶN 401 khi chưa đăng nhập (không cho xoá)', async () => {
      const app = buildTestApp();
      const res = await request(app)
        .post('/api/v4/declarations/imports/delete')
        .send({ keys: ['10512345678_1'], mode: 'soft' });
      expect(res.status).toBe(401);
      expect(res.body?.error?.code).toBe('auth_required');
    });

    it('POST /imports/restore BỊ CHẶN 401 khi chưa đăng nhập (không cho khôi phục)', async () => {
      const app = buildTestApp();
      const res = await request(app)
        .post('/api/v4/declarations/imports/restore')
        .send({ keys: ['10512345678_1'] });
      expect(res.status).toBe(401);
      expect(res.body?.error?.code).toBe('auth_required');
    });

    it('POST /imports/duplicates/resolve BỊ CHẶN 401 khi chưa đăng nhập', async () => {
      const app = buildTestApp();
      const res = await request(app)
        .post('/api/v4/declarations/imports/duplicates/resolve')
        .send({
          groups: [{
            resolution: 'review',
            prefix: '10512345678',
            keys: ['10512345678_1'],
          }],
        });
      expect(res.status).toBe(401);
      expect(res.body?.error?.code).toBe('auth_required');
    });

    it('PATCH /declarations/:id BỊ CHẶN 401 khi chưa đăng nhập', async () => {
      const app = buildTestApp();
      const res = await request(app)
        .patch('/api/v4/declarations/10512345678_1')
        .send({ nhan_vien: 'Nguyễn Văn A' });
      expect(res.status).toBe(401);
      expect(res.body?.error?.code).toBe('auth_required');
    });

    it('POST /reporting/schedules BỊ CHẶN 401 khi chưa đăng nhập', async () => {
      const app = buildTestApp();
      const res = await request(app)
        .post('/api/v4/reporting/schedules')
        .send({ name: 'Lịch báo cáo tuần' });
      expect(res.status).toBe(401);
      expect(res.body?.error?.code).toBe('auth_required');
    });

    it('DELETE /reporting/schedules/:id BỊ CHẶN 401 khi chưa đăng nhập', async () => {
      const app = buildTestApp();
      const res = await request(app).delete('/api/v4/reporting/schedules/sched-1');
      expect(res.status).toBe(401);
      expect(res.body?.error?.code).toBe('auth_required');
    });

    it('GET /imports/ecus-config BỊ CHẶN 401 (không lộ cấu hình ECUS)', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/declarations/imports/ecus-config');
      expect(res.status).toBe(401);
      expect(res.body?.error?.code).toBe('auth_required');
    });

    it('GET /reporting/observability BỊ CHẶN 401 (không mở lộ lịch sử job nội bộ)', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/reporting/observability');
      expect(res.status).toBe(401);
    });

    describe('shared-sync storage (whitelist khóa đọc cho khách)', () => {
      it('GET storage/decl_rows_v1 trả 200 với đúng shape (ok/key/value/raw/meta)', async () => {
        const app = buildTestApp();
        const res = await request(app).get('/api/v4/shared-sync/storage/decl_rows_v1');
        expect(res.status).toBe(200);
        expect(res.body?.ok).toBe(true);
        expect(res.body?.key).toBe('decl_rows_v1');
        expect(Array.isArray(res.body?.value)).toBe(true);
        expect(res.body.value.length).toBeGreaterThan(0);
        expect(typeof res.body?.raw).toBe('string');
        expect(res.body?.meta?.requestId).toBeDefined();
      });

      it.each(['hq_agencies_v1', 'team_roster_v1', 'kpi_rules_v2'])(
        'GET storage/%s trả 200 cho khách',
        async (key) => {
          const app = buildTestApp();
          const res = await request(app).get(`/api/v4/shared-sync/storage/${key}`);
          expect(res.status).toBe(200);
          expect(res.body?.ok).toBe(true);
          expect(res.body?.value).toBeDefined();
        },
      );

      it.each(['kpi_users_v1', 'ui_layout_config_v1', 'audit_logs_v1', 'decl_history_v1'])(
        'GET storage/%s BỊ CHẶN 401 (khóa nhạy cảm/theo người dùng)',
        async (key) => {
          const app = buildTestApp();
          const res = await request(app).get(`/api/v4/shared-sync/storage/${key}`);
          expect(res.status).toBe(401);
          expect(res.body?.error?.code).toBe('auth_required');
        },
      );

      it('GET storage/<khóa-lạ> trả 401 cho khách (không lộ khóa tồn tại hay không)', async () => {
        const app = buildTestApp();
        const res = await request(app).get('/api/v4/shared-sync/storage/khoa_khong_ton_tai');
        expect(res.status).toBe(401);
        expect(res.body?.error?.code).toBe('auth_required');
      });

      it('PUT storage/team_roster_v1 BỊ CHẶN 401 kể cả với khóa whitelist', async () => {
        const app = buildTestApp();
        const res = await request(app)
          .put('/api/v4/shared-sync/storage/team_roster_v1')
          .send({ value: { version: 1, teams: [] } });
        expect(res.status).toBe(401);
        expect(res.body?.error?.code).toBe('auth_required');
      });

      it('GET storage/mst_rows_v2 trả 200 cho khách khi cờ bật', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/shared-sync/storage/mst_rows_v2');
      expect(res.status).toBe(200);
      expect(res.body?.ok).toBe(true);
    });

    it('GET storage/mst_history_v1 trả 200 cho khách khi cờ bật', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/shared-sync/storage/mst_history_v1');
      expect(res.status).toBe(200);
    });

    it('GET storage/kpi_adjustments_v1 trả 200 cho khách khi cờ bật', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/shared-sync/storage/kpi_adjustments_v1');
      expect(res.status).toBe(200);
    });

    it('GET storage/kpi_adjustment_settings_v1 trả 200 cho khách khi cờ bật', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/shared-sync/storage/kpi_adjustment_settings_v1');
      expect(res.status).toBe(200);
    });

    it('PUT storage/mst_rows_v2 BỊ CHẶN 401 kể cả khi khóa đọc đã mở', async () => {
      const app = buildTestApp();
      const res = await request(app).put('/api/v4/shared-sync/storage/mst_rows_v2').send({ value: [] });
      expect(res.status).toBe(401);
    });

    it('PUT storage/kpi_adjustments_v1 BỊ CHẶN 401 kể cả khi khóa đọc đã mở', async () => {
      const app = buildTestApp();
      const res = await request(app).put('/api/v4/shared-sync/storage/kpi_adjustments_v1').send({ value: [] });
      expect(res.status).toBe(401);
    });

    it('GET storage/kpi_users_v1 BỊ CHẶN 401 (tài khoản không bao giờ mở)', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/shared-sync/storage/kpi_users_v1');
      expect(res.status).toBe(401);
    });

    it('GET storage/audit_logs_v1 BỊ CHẶN 401 (nhật ký không mở)', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/shared-sync/storage/audit_logs_v1');
      expect(res.status).toBe(401);
    });

    it('GET /api/v4/rules/history trả 200 cho khách khi cờ bật', async () => {
      const app = buildTestApp();
      const res = await request(app).get('/api/v4/rules/history');
      expect(res.status).toBe(200);
      expect(res.body?.ok).toBe(true);
      expect(Array.isArray(res.body?.history)).toBe(true);
    });

    it('POST /api/v4/rules/sets BỊ CHẶN 401 cho khách (ghi vẫn kín)', async () => {
      const app = buildTestApp();
      const res = await request(app).post('/api/v4/rules/sets').send({ name: 'x' });
      expect(res.status).toBe(401);
    });

    it('GET /shared-sync/bootstrap BỊ CHẶN 401 (chứa khóa nhạy cảm)', async () => {
        const app = buildTestApp();
        const res = await request(app).get('/api/v4/shared-sync/bootstrap');
        expect(res.status).toBe(401);
      });

      it('người dùng ĐÃ đăng nhập vẫn đọc storage bình thường (kể cả khóa theo người dùng)', async () => {
        const app = buildTestApp({ withSession: true });
        const cookie = 'kpi_session=good-token';
        const rows = await request(app)
          .get('/api/v4/shared-sync/storage/decl_rows_v1')
          .set('Cookie', cookie);
        expect(rows.status).toBe(200);
        expect(Array.isArray(rows.body?.value)).toBe(true);
        const layout = await request(app)
          .get('/api/v4/shared-sync/storage/ui_layout_config_v1')
          .set('Cookie', cookie);
        expect(layout.status).toBe(200);
      });
    });
  });
});
