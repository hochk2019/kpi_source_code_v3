import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import { ADMIN_ROLE, DEFAULT_ROLE, getPermissionTemplate } from '../../packages/domain/src/accountRoles.js';
import { buildV4App } from '../../server-v4/src/index.ts';
import { reportingModule } from '../../server-v4/src/modules/reporting/reporting.module.ts';
import { createMemoryReportDeliveryStore } from '../../server-v4/src/modules/report-delivery/reportDeliveryStore.ts';

function createAccount(username: string, role: string, permissions?: Record<string, boolean>) {
  return {
    username,
    passwordHash: 'unused',
    role,
    name: username,
    permissions: permissions ? { ...getPermissionTemplate(role), ...permissions } : getPermissionTemplate(role),
    memberId: null,
    memberName: null,
    teamId: null,
    teamName: null,
    updatedAt: '2026-03-14T00:00:00.000Z',
  };
}

function createAuthStore() {
  const accounts = [
    createAccount('manager', ADMIN_ROLE),
    createAccount('staff', DEFAULT_ROLE, { reportsExport: false, reportsSchedule: false }),
    createAccount('exporter', DEFAULT_ROLE, { reportsExport: true }),
    createAccount('scheduler', DEFAULT_ROLE, { reportsSchedule: true }),
  ];
  const sessions = new Map([
    ['session-manager', 'manager'],
    ['session-staff', 'staff'],
    ['session-exporter', 'exporter'],
    ['session-scheduler', 'scheduler'],
  ]);

  return {
    async listAccounts() {
      return accounts;
    },
    async saveAccounts() {},
    async readSession(token: string) {
      const username = sessions.get(token);
      return username
        ? { token, username, createdAt: Date.now(), expiresAt: Date.now() + 86400_000 }
        : null;
    },
    async createSession(username: string) {
      return { token: 'new', username, createdAt: Date.now(), expiresAt: Date.now() + 86400_000 };
    },
    async deleteSession() {},
    async deleteSessionsForUser() {},
  };
}

function createPersistence(authStore: ReturnType<typeof createAuthStore>) {
  return {
    mode: 'postgres',
    sourceKind: 'relational-store',
    authStore,
    adjustmentsReader: { readAdjustmentRows: async () => [] },
    declarationsReader: { readDeclarationRows: async () => [] },
    kpiRulesReader: { readRuleCollection: async () => ({ version: 2, activeId: 'default', sets: [] }) },
    teamsReader: { readTeamRoster: async () => ({ version: 1, teams: [] }) },
    projections: {
      readValue: async () => null,
      writeValue: async () => {},
      deleteValue: async () => {},
      readScheduleEntries: async () => [],
      readMonthlyAggregateEntries: async () => [],
      readJobRunEntries: async () => [],
    },
    dispose: async () => {},
  };
}

const TEST_CSRF_TOKEN = 'test-csrf-token';

function sessionHeaders(token: string) {
  return {
    Cookie: `kpi_session=${token}; kpi_csrf=${TEST_CSRF_TOKEN}`,
    'X-CSRF-Token': TEST_CSRF_TOKEN,
  };
}

describe('report delivery routes', () => {
  it('GET delivery-runs không đăng nhập thì 401', async () => {
    const app = buildV4App({
      modules: [reportingModule],
      persistence: createPersistence(createAuthStore()) as never,
    });
    const response = await request(app).get('/api/v4/reporting/delivery-runs');
    expect(response.status).toBe(401);
  });

  it('GET delivery-runs user thường không quyền thì 403', async () => {
    const app = buildV4App({
      modules: [reportingModule],
      persistence: createPersistence(createAuthStore()) as never,
    });
    const response = await request(app)
      .get('/api/v4/reporting/delivery-runs')
      .set(sessionHeaders('session-staff'));
    expect(response.status).toBe(403);
  });

  it('GET delivery-runs user có quyền thì 200 kèm danh sách', async () => {
    const store = createMemoryReportDeliveryStore();
    await store.insertRun({
      id: 'run-1',
      scheduleId: 'weekly-blue',
      periodKey: '2026-W10',
      recipients: ['ops@example.com'],
      status: 'sent',
      error: '',
      attachmentName: 'bao-cao-kpi-2026-W10.xlsx',
      createdAt: '2026-03-09T01:31:00.000Z',
    });

    const app = buildV4App({
      modules: [reportingModule],
      persistence: createPersistence(createAuthStore()) as never,
      reportingDelivery: { store },
    });
    const response = await request(app)
      .get('/api/v4/reporting/delivery-runs')
      .set(sessionHeaders('session-exporter'));
    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.data.items).toEqual([
      expect.objectContaining({
        id: 'run-1',
        attachmentName: 'bao-cao-kpi-2026-W10.xlsx',
        status: 'sent',
      }),
    ]);
  });

  it('POST gửi thử dùng cổng gửi giả, ghi nhật ký và không gửi thật', async () => {
    const store = createMemoryReportDeliveryStore();
    const sendMail = vi.fn(async () => ({ ok: true as const }));
    const buildDigest = vi.fn(async () => ({
      filename: 'bao-cao-kpi-2026-W10.xlsx',
      buffer: Buffer.from('xlsx'),
      summaryText: 'ok',
    }));
    const app = buildV4App({
      modules: [reportingModule],
      persistence: createPersistence(createAuthStore()) as never,
      reportingDelivery: {
        store,
        sendMail,
        buildDigest,
        now: () => new Date('2026-03-12T12:00:00.000Z'),
        env: {
          REPORT_EMAIL_HOST: 'smtp.internal',
          REPORT_EMAIL_FROM: 'kpi@goldenlogistics.local',
        },
        listSchedules: async () => [{
          id: 'weekly-blue',
          name: 'Weekly Blue',
          frequency: 'weekly',
          time: '08:30',
          dayOfWeek: 1,
          dayOfMonth: null,
          recipients: ['ops@example.com'],
          formats: ['excel'],
          deliveryChannels: ['email'],
          active: false,
        }],
      },
    });

    const schedulerView = await request(app)
      .get('/api/v4/reporting/schedules')
      .set(sessionHeaders('session-scheduler'));
    expect(schedulerView.body.data.deliveryRuntime.senderAddress).toBe('kpi@goldenlogistics.local');
    const staffView = await request(app)
      .get('/api/v4/reporting/schedules')
      .set(sessionHeaders('session-staff'));
    expect(staffView.body.data.deliveryRuntime).not.toHaveProperty('senderAddress');

    const denied = await request(app)
      .post('/api/v4/reporting/schedules/weekly-blue/test-send')
      .set(sessionHeaders('session-staff'))
      .send({});
    expect(denied.status).toBe(403);

    const changedRecipient = await request(app)
      .post('/api/v4/reporting/schedules/weekly-blue/test-send')
      .set(sessionHeaders('session-scheduler'))
      .send({ confirmation: { senderAddress: 'kpi@goldenlogistics.local', recipients: ['old@example.com'] } });
    expect(changedRecipient.body.data).toMatchObject({ ok: false });
    expect(sendMail).not.toHaveBeenCalled();

    const changedSender = await request(app)
      .post('/api/v4/reporting/schedules/weekly-blue/test-send')
      .set(sessionHeaders('session-scheduler'))
      .send({ confirmation: { senderAddress: 'old@example.com', recipients: ['ops@example.com'] } });
    expect(changedSender.body.data).toMatchObject({ ok: false });
    expect(sendMail).not.toHaveBeenCalled();

    const allowed = await request(app)
      .post('/api/v4/reporting/schedules/weekly-blue/test-send')
      .set(sessionHeaders('session-scheduler'))
      .send({ confirmation: { senderAddress: 'kpi@goldenlogistics.local', recipients: ['ops@example.com'] } });
    expect(allowed.status).toBe(200);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({
      subject: '[Gửi thử] Báo cáo KPI kỳ 2026-W10 - Golden Logistics',
    }), expect.anything());
    expect(buildDigest).toHaveBeenCalledWith(expect.objectContaining({
      periodKey: '2026-W10',
      range: { from: '2026-03-02', to: '2026-03-08' },
    }));
    const runs = await store.listRuns();
    expect(runs[0]?.attachmentName).toBe('bao-cao-kpi-2026-W10.xlsx');
    expect(runs[0]?.periodKey.startsWith('test:')).toBe(true);
  });

  it('POST gửi thử dùng tài khoản mặc định khi đã chọn', async () => {
    process.env.KPI_CONFIG_ENCRYPTION_KEY = 'test-config-encryption-key-32b!!';
    const { resetSecretBoxForTests, sealSecret } = await import('../../server-v4/src/config/secretBox.ts');
    resetSecretBoxForTests();
    const { createMemorySenderAccountStore } = await import('../../server-v4/src/modules/report-delivery/senderAccountStore.ts');
    const senderAccountStore = createMemorySenderAccountStore({
      defaultId: 'acc-1',
      accounts: [{
        id: 'acc-1',
        name: 'Gmail KPI',
        provider: 'gmail',
        host: 'smtp.gmail.com',
        port: 465,
        tls: 'implicit',
        from: 'kpi@gmail.com',
        user: 'kpi@gmail.com',
        passwordSealed: sealSecret('gmail-app-secret'),
      }],
    });
    const store = createMemoryReportDeliveryStore();
    const sendMail = vi.fn(async () => ({ ok: true as const }));
    const app = buildV4App({
      modules: [reportingModule],
      persistence: createPersistence(createAuthStore()) as never,
      reportingDelivery: {
        store,
        sendMail,
        senderAccountStore,
        env: {
          REPORT_EMAIL_HOST: 'smtp.legacy',
          REPORT_EMAIL_FROM: 'legacy@example.com',
        },
        listSchedules: async () => [{
          id: 'weekly-blue',
          name: 'Weekly Blue',
          frequency: 'weekly',
          time: '08:30',
          dayOfWeek: 1,
          dayOfMonth: null,
          recipients: ['ops@example.com'],
          formats: ['excel'],
          deliveryChannels: ['email'],
          active: true,
        }],
        buildDigest: async () => ({
          filename: 'bao-cao-kpi-2026-W10.xlsx',
          buffer: Buffer.from('xlsx'),
          summaryText: 'ok',
        }),
      },
    });

    const allowed = await request(app)
      .post('/api/v4/reporting/schedules/weekly-blue/test-send')
      .set(sessionHeaders('session-scheduler'))
      .send({});
    expect(allowed.status).toBe(200);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail.mock.calls[0]![1]).toMatchObject({
      from: 'kpi@gmail.com',
      transport: { host: 'smtp.gmail.com', port: 465, secure: true },
    });
  });
});
