import { describe, expect, it, vi } from 'vitest';

import { createMemoryReportDeliveryStore } from '../../server-v4/src/modules/report-delivery/reportDeliveryStore.ts';
import {
  runReportDeliveryTick,
  shouldStartReportDeliveryScheduler,
} from '../../server-v4/src/modules/report-delivery/reportDeliveryScheduler.ts';

const dueSchedule = {
  id: 'weekly-blue',
  name: 'Weekly Blue',
  frequency: 'weekly' as const,
  time: '08:30',
  dayOfWeek: 1,
  dayOfMonth: null,
  recipients: ['ops@example.com', 'lead@example.com'],
  formats: ['excel'],
  deliveryChannels: ['email'],
  active: true,
};

function createDeps(overrides: Record<string, unknown> = {}) {
  const store = createMemoryReportDeliveryStore();
  const sendMail = vi.fn(async () => ({ ok: true as const }));
  const buildDigest = vi.fn(async () => ({
    filename: 'bao-cao-kpi-2026-W10.xlsx',
    buffer: Buffer.from('xlsx-bytes'),
    summaryText: '12 tờ, 34.5 điểm',
  }));

  return {
    store,
    sendMail,
    buildDigest,
    listSchedules: async () => [dueSchedule],
    now: () => new Date(2026, 2, 9, 8, 31, 0),
    env: {
      REPORT_EMAIL_HOST: 'smtp.internal',
      REPORT_EMAIL_FROM: 'kpi@goldenlogistics.local',
    },
    ...overrides,
  };
}

describe('reportDeliveryScheduler', () => {
  it('lịch đến hạn thì gửi đúng người nhận, đính kèm đúng tên, ghi nhật ký sent', async () => {
    const deps = createDeps();
    const result = await runReportDeliveryTick(deps);

    expect(result.sent).toBe(1);
    expect(deps.sendMail).toHaveBeenCalledTimes(1);
    const mail = deps.sendMail.mock.calls[0]![0] as {
      to: string[];
      attachment: { filename: string };
      subject: string;
    };
    expect(mail.to).toEqual(['ops@example.com', 'lead@example.com']);
    expect(mail.attachment.filename).toBe('bao-cao-kpi-2026-W10.xlsx');
    expect(mail.subject).toContain('Báo cáo KPI kỳ');

    const runs = await deps.store.listRuns();
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      scheduleId: 'weekly-blue',
      status: 'sent',
      attachmentName: 'bao-cao-kpi-2026-W10.xlsx',
    });
  });

  it('cùng lịch chạy lại trong cùng kỳ thì không gửi thêm', async () => {
    const deps = createDeps();
    await runReportDeliveryTick(deps);
    const second = await runReportDeliveryTick(deps);

    expect(second.sent).toBe(0);
    expect(deps.sendMail).toHaveBeenCalledTimes(1);
    expect(await deps.store.listRuns()).toHaveLength(1);
  });

  it('thiếu cấu hình SMTP thì ghi failed chưa cấu hình, không ném', async () => {
    const deps = createDeps({ env: {} });
    await expect(runReportDeliveryTick(deps)).resolves.toMatchObject({ failed: 1 });
    const runs = await deps.store.listRuns();
    expect(runs[0]).toMatchObject({ status: 'failed', error: 'chưa cấu hình email' });
    expect(deps.sendMail).not.toHaveBeenCalled();
  });

  it('transport lỗi thì ghi failed kèm message, tick vẫn xong', async () => {
    const deps = createDeps({
      sendMail: vi.fn(async () => ({ ok: false as const, error: 'SMTP chết' })),
    });
    await expect(runReportDeliveryTick(deps)).resolves.toMatchObject({ failed: 1 });
    const runs = await deps.store.listRuns();
    expect(runs[0]?.status).toBe('failed');
    expect(runs[0]?.error).toMatch(/SMTP chết/);
  });

  it('mặc định tắt gửi tự động, chỉ bật khi cấu hình REPORT_DELIVERY_ENABLED', () => {
    expect(shouldStartReportDeliveryScheduler({})).toBe(false);
    expect(shouldStartReportDeliveryScheduler({ NODE_ENV: 'production' })).toBe(false);
    expect(shouldStartReportDeliveryScheduler({ NODE_ENV: 'production', REPORT_DELIVERY_ENABLED: '1' })).toBe(true);
    expect(shouldStartReportDeliveryScheduler({
      NODE_ENV: 'production',
      REPORT_DELIVERY_ENABLED: '1',
      REPORT_DELIVERY_DISABLED: '1',
    })).toBe(false);
  });

  it('lịch chưa đến hạn thì không gửi gì', async () => {
    const deps = createDeps({
      now: () => new Date(2026, 2, 9, 8, 0, 0),
    });
    const result = await runReportDeliveryTick(deps);
    expect(result.sent).toBe(0);
    expect(deps.sendMail).not.toHaveBeenCalled();
    expect(await deps.store.listRuns()).toHaveLength(0);
  });
});
