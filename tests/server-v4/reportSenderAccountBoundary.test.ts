import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetSecretBoxForTests } from '../../server-v4/src/config/secretBox.js';
import { deliverScheduleReport } from '../../server-v4/src/modules/report-delivery/reportDeliveryScheduler.js';
import { createMemoryReportDeliveryStore } from '../../server-v4/src/modules/report-delivery/reportDeliveryStore.js';
import { createSenderAccountService } from '../../server-v4/src/modules/report-delivery/senderAccountService.js';
import { createMemorySenderAccountStore } from '../../server-v4/src/modules/report-delivery/senderAccountStore.js';

const company = {
  provider: 'company',
  name: 'Tài khoản thử',
  host: 'mail.example.test',
  port: 587,
  tls: 'starttls',
  from: 'report@example.test',
  user: 'report-user',
  password: 'sample-app-password',
};

describe('report sender account boundary', () => {
  beforeEach(() => {
    vi.stubEnv('KPI_CONFIG_ENCRYPTION_KEY', 'test-key-for-report-senders-0123456789');
    resetSecretBoxForTests();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    resetSecretBoxForTests();
  });

  it('requires fresh credentials when an authenticated SMTP destination changes', async () => {
    const verifySmtp = vi.fn().mockResolvedValue(undefined);
    const service = createSenderAccountService({ store: createMemorySenderAccountStore(), verifySmtp, env: {} });
    const account = await service.create(company);

    await expect(service.update(account.id, { host: 'other.example.test' })).rejects.toMatchObject({
      code: 'password_required',
    });
    await service.update(account.id, { name: 'Tên mới' });
    await service.verify(account.id);
    expect(verifySmtp).toHaveBeenCalledWith(expect.objectContaining({
      host: company.host,
      auth: { user: company.user, pass: company.password },
    }));
  });

  it('keeps a missing selected sender from falling through to legacy settings', async () => {
    const service = createSenderAccountService({
      store: createMemorySenderAccountStore({ accounts: [], defaultId: 'missing-default' }),
      verifySmtp: vi.fn(),
      env: { REPORT_EMAIL_HOST: 'legacy.example.test', REPORT_EMAIL_FROM: 'legacy@example.test' },
    });

    await expect(service.resolveForDelivery()).resolves.toMatchObject({ ok: false, source: 'default' });
  });

  it('handles a Gmail app password pasted with visible spaces', async () => {
    const verifySmtp = vi.fn().mockResolvedValue(undefined);
    const service = createSenderAccountService({ store: createMemorySenderAccountStore(), verifySmtp, env: {} });
    const account = await service.create({
      provider: 'gmail',
      name: 'Gmail thử',
      gmailAddress: 'sender@gmail.com',
      appPassword: 'abcd efgh ijkl mnop',
    });

    await service.verify(account.id);
    expect(verifySmtp).toHaveBeenCalledWith(expect.objectContaining({
      host: 'smtp.gmail.com',
      auth: { user: 'sender@gmail.com', pass: 'abcdefghijklmnop' },
    }));
  });

  it('records a safe delivery failure when the selected sender transport throws', async () => {
    const store = createMemoryReportDeliveryStore();
    const schedule = {
      id: 'monthly', name: 'Lịch thử', frequency: 'monthly' as const, active: true,
      recipients: ['recipient@example.test'], formats: ['excel'], deliveryChannels: ['email'],
      time: '08:00', dayOfMonth: 1, dayOfWeek: null,
    };
    const slot = { periodKey: '2026-11', range: { from: '2026-11-01', to: '2026-11-30' } };
    const result = await deliverScheduleReport({
      store,
      listSchedules: async () => [],
      buildDigest: async () => ({ filename: 'report.xlsx', buffer: Buffer.alloc(0), summaryText: '' }),
      resolveSender: async () => ({
        ok: true, source: 'default',
        config: { from: company.from, transport: { host: company.host, port: company.port, secure: true } },
      }),
      sendMail: async () => { throw new Error(`Rejected fixture credential: ${company.password}`); },
    }, schedule, slot);

    expect(result).toBe('failed');
    const run = await store.findRun(schedule.id, slot.periodKey);
    expect(run?.error).toBeTruthy();
    expect(run?.error).not.toContain(company.password);
  });
});
