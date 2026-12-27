import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

import { ADMIN_ROLE, DEFAULT_ROLE, getPermissionTemplate } from '../../packages/domain/src/accountRoles.js';
import { buildV4App } from '../../server-v4/src/index.ts';
import { reportingModule } from '../../server-v4/src/modules/reporting/reporting.module.ts';
import { createMemoryReportDeliveryStore } from '../../server-v4/src/modules/report-delivery/reportDeliveryStore.ts';
import { createMemorySenderAccountStore } from '../../server-v4/src/modules/report-delivery/senderAccountStore.ts';
import { resetSecretBoxForTests } from '../../server-v4/src/config/secretBox.ts';
import { openSecret } from '../../server-v4/src/config/secretBox.ts';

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
    createAccount('staff', DEFAULT_ROLE, { reportsExport: false, reportsSchedule: false, accountManage: false }),
    createAccount('scheduler', DEFAULT_ROLE, { reportsSchedule: true, accountManage: false }),
  ];
  const sessions = new Map([
    ['session-manager', 'manager'],
    ['session-staff', 'staff'],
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

describe('sender accounts routes', () => {
  const previousKey = process.env.KPI_CONFIG_ENCRYPTION_KEY;

  beforeEach(() => {
    process.env.KPI_CONFIG_ENCRYPTION_KEY = 'test-config-encryption-key-32b!!';
    resetSecretBoxForTests();
  });

  afterEach(() => {
    if (previousKey === undefined) {
      delete process.env.KPI_CONFIG_ENCRYPTION_KEY;
    } else {
      process.env.KPI_CONFIG_ENCRYPTION_KEY = previousKey;
    }
    resetSecretBoxForTests();
  });

  function createApp(overrides: Record<string, unknown> = {}) {
    const senderAccountStore = createMemorySenderAccountStore();
    const verifySmtp = vi.fn(async () => undefined);
    const sendMail = vi.fn(async () => ({ ok: true as const }));
    const app = buildV4App({
      modules: [reportingModule],
      persistence: createPersistence(createAuthStore()) as never,
      reportingDelivery: {
        store: createMemoryReportDeliveryStore(),
        senderAccountStore,
        verifySmtp,
        sendMail,
        env: {},
        ...overrides,
      },
    });
    return { app, senderAccountStore, verifySmtp, sendMail };
  }

  it('GET sender-accounts không đăng nhập thì 401', async () => {
    const { app } = createApp();
    const response = await request(app).get('/api/v4/reporting/sender-accounts');
    expect(response.status).toBe(401);
  });

  it('user thường và người chỉ đặt lịch bị 403', async () => {
    const { app } = createApp();
    const staff = await request(app).get('/api/v4/reporting/sender-accounts').set(sessionHeaders('session-staff'));
    const scheduler = await request(app)
      .post('/api/v4/reporting/sender-accounts')
      .set(sessionHeaders('session-scheduler'))
      .send({ name: 'A', provider: 'gmail', gmailAddress: 'a@gmail.com', appPassword: 'app-pass' });
    expect(staff.status).toBe(403);
    expect(scheduler.status).toBe(403);
  });

  it('không có kho quản lý thì trả unavailable', async () => {
    const app = buildV4App({
      modules: [reportingModule],
      persistence: createPersistence(createAuthStore()) as never,
      reportingDelivery: { store: createMemoryReportDeliveryStore(), env: {} },
    });
    const response = await request(app)
      .get('/api/v4/reporting/sender-accounts')
      .set(sessionHeaders('session-manager'));
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('unavailable');
  });

  it('admin thêm Gmail và email công ty, danh sách không lộ mật khẩu hay bản mã hóa', async () => {
    const { app, senderAccountStore } = createApp();
    const gmail = await request(app)
      .post('/api/v4/reporting/sender-accounts')
      .set(sessionHeaders('session-manager'))
      .send({
        name: 'Gmail KPI',
        provider: 'gmail',
        gmailAddress: 'kpi@gmail.com',
        appPassword: 'gmail-app-secret',
        host: 'evil.example',
        port: 25,
      });
    expect(gmail.status).toBe(200);
    expect(gmail.body.data).toMatchObject({
      name: 'Gmail KPI',
      provider: 'gmail',
      host: 'smtp.gmail.com',
      port: 465,
      tls: 'implicit',
      from: 'kpi@gmail.com',
      user: 'kpi@gmail.com',
      hasPassword: true,
      isDefault: false,
    });

    const company = await request(app)
      .post('/api/v4/reporting/sender-accounts')
      .set(sessionHeaders('session-manager'))
      .send({
        name: 'SMTP công ty',
        provider: 'company',
        host: 'smtp.company.local',
        port: 587,
        tls: 'starttls',
        from: 'kpi@company.local',
        user: 'kpi',
        password: 'company-secret',
      });
    expect(company.status).toBe(200);
    expect(company.body.data.tls).toBe('starttls');

    const listed = await request(app)
      .get('/api/v4/reporting/sender-accounts')
      .set(sessionHeaders('session-manager'));
    expect(listed.status).toBe(200);
    const serialized = JSON.stringify(listed.body);
    expect(serialized).not.toContain('gmail-app-secret');
    expect(serialized).not.toContain('company-secret');
    expect(serialized).not.toContain('enc:v1:');
    expect(listed.body.data.items).toHaveLength(2);

    const stored = await senderAccountStore.read();
    expect(stored.accounts[0]?.passwordSealed.startsWith('enc:v1:')).toBe(true);
    expect(openSecret(stored.accounts[0]!.passwordSealed)).toEqual({ ok: true, value: 'gmail-app-secret' });
  });

  it('sửa để trống mật khẩu thì giữ bản mã hóa cũ nếu danh tính không đổi', async () => {
    const { app, senderAccountStore } = createApp();
    const created = await request(app)
      .post('/api/v4/reporting/sender-accounts')
      .set(sessionHeaders('session-manager'))
      .send({
        name: 'SMTP công ty',
        provider: 'company',
        host: 'smtp.company.local',
        port: 587,
        tls: 'starttls',
        from: 'kpi@company.local',
        user: 'kpi',
        password: 'company-secret',
      });
    const id = created.body.data.id as string;
    const before = (await senderAccountStore.read()).accounts[0]!.passwordSealed;

    const patched = await request(app)
      .patch(`/api/v4/reporting/sender-accounts/${id}`)
      .set(sessionHeaders('session-manager'))
      .send({
        name: 'SMTP công ty 2',
        provider: 'company',
        host: 'smtp.company.local',
        port: 587,
        tls: 'starttls',
        from: 'kpi@company.local',
        user: 'kpi',
        password: '',
      });
    expect(patched.status).toBe(200);
    expect(patched.body.data.hasPassword).toBe(true);
    expect((await senderAccountStore.read()).accounts[0]!.passwordSealed).toBe(before);
  });

  it('đổi danh tính đăng nhập thì bắt buộc mật khẩu mới', async () => {
    const { app } = createApp();
    const created = await request(app)
      .post('/api/v4/reporting/sender-accounts')
      .set(sessionHeaders('session-manager'))
      .send({
        name: 'SMTP công ty',
        provider: 'company',
        host: 'smtp.company.local',
        port: 587,
        tls: 'starttls',
        from: 'kpi@company.local',
        user: 'kpi',
        password: 'company-secret',
      });
    const denied = await request(app)
      .patch(`/api/v4/reporting/sender-accounts/${created.body.data.id}`)
      .set(sessionHeaders('session-manager'))
      .send({
        name: 'SMTP công ty',
        provider: 'company',
        host: 'smtp.company.local',
        port: 587,
        tls: 'starttls',
        from: 'kpi@company.local',
        user: 'other',
        password: '',
      });
    expect(denied.status).toBe(400);
    expect(denied.body.error.code).toBe('password_required');
  });

  it('từ chối host dạng URL', async () => {
    const { app } = createApp();
    const response = await request(app)
      .post('/api/v4/reporting/sender-accounts')
      .set(sessionHeaders('session-manager'))
      .send({
        name: 'Xấu',
        provider: 'company',
        host: 'smtp://mail.company.local',
        port: 587,
        tls: 'starttls',
        from: 'kpi@company.local',
      });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('invalid_host');
  });

  it('kiểm tra kết nối gọi verify với hồ sơ đã chọn và không gửi thư', async () => {
    const { app, verifySmtp, sendMail } = createApp();
    const created = await request(app)
      .post('/api/v4/reporting/sender-accounts')
      .set(sessionHeaders('session-manager'))
      .send({
        name: 'SMTP công ty',
        provider: 'company',
        host: 'smtp.company.local',
        port: 587,
        tls: 'starttls',
        from: 'kpi@company.local',
        user: 'kpi',
        password: 'company-secret',
      });
    const verified = await request(app)
      .post(`/api/v4/reporting/sender-accounts/${created.body.data.id}/verify`)
      .set(sessionHeaders('session-manager'))
      .send({});
    expect(verified.status).toBe(200);
    expect(verifySmtp).toHaveBeenCalledTimes(1);
    expect(verifySmtp.mock.calls[0]![0]).toMatchObject({
      host: 'smtp.company.local',
      port: 587,
      secure: false,
      requireTLS: true,
      auth: { user: 'kpi', pass: 'company-secret' },
    });
    expect(sendMail).not.toHaveBeenCalled();
    expect(JSON.stringify(verified.body)).not.toContain('company-secret');
  });

  it('đặt mặc định được lưu và chọn lại được', async () => {
    const { app, senderAccountStore } = createApp();
    const created = await request(app)
      .post('/api/v4/reporting/sender-accounts')
      .set(sessionHeaders('session-manager'))
      .send({
        name: 'Gmail KPI',
        provider: 'gmail',
        gmailAddress: 'kpi@gmail.com',
        appPassword: 'gmail-app-secret',
      });
    const id = created.body.data.id as string;
    const first = await request(app)
      .post(`/api/v4/reporting/sender-accounts/${id}/default`)
      .set(sessionHeaders('session-manager'))
      .send({});
    const second = await request(app)
      .post(`/api/v4/reporting/sender-accounts/${id}/default`)
      .set(sessionHeaders('session-manager'))
      .send({});
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body.data.defaultId).toBe(id);
    expect((await senderAccountStore.read()).defaultId).toBe(id);
  });
});
