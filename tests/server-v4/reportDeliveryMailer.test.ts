import { describe, expect, it, vi } from 'vitest';

import {
  readReportEmailConfig,
  sendReportEmail,
} from '../../server-v4/src/modules/report-delivery/reportDeliveryMailer.ts';
import { transportFromAccount } from '../../server-v4/src/modules/report-delivery/senderAccountModel.ts';

describe('reportDeliveryMailer', () => {
  it('giữ chế độ TLS của máy chủ cũ và yêu cầu STARTTLS cho tài khoản đặt rõ chế độ này', () => {
    const legacy = readReportEmailConfig({
      REPORT_EMAIL_HOST: 'relay.example.test',
      REPORT_EMAIL_PORT: '25',
      REPORT_EMAIL_SECURE: 'false',
      REPORT_EMAIL_FROM: 'reports@example.test',
    });
    expect(legacy?.transport.secure).toBe(false);
    expect(legacy?.transport.requireTLS).toBeUndefined();

    const saved = transportFromAccount({
      id: 'company', name: 'Relay thử', provider: 'company', host: 'relay.example.test', port: 25,
      tls: 'starttls', from: 'reports@example.test', user: '', passwordSealed: '',
    }, '');
    expect(saved.transport.requireTLS).toBe(true);
  });

  it('thiếu host thì trả chưa cấu hình, không ném', async () => {
    const sendMail = vi.fn();
    const result = await sendReportEmail(
      {
        to: ['ops@example.com'],
        subject: 'Báo cáo KPI kỳ 2026-11 - Golden Logistics',
        text: 'Kỳ 2026-11',
        attachment: { filename: 'bao-cao-kpi-2026-11.xlsx', content: Buffer.from('xlsx') },
      },
      { env: {}, sendMail },
    );

    expect(result).toEqual({ ok: false, reason: 'unconfigured', error: 'chưa cấu hình email' });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('đọc cấu hình REPORT_* và gửi đúng người nhận kèm tệp', async () => {
    const sendMail = vi.fn(async () => ({ messageId: 'fake-1' }));
    const env = {
      REPORT_EMAIL_HOST: 'smtp.internal',
      REPORT_EMAIL_FROM: 'kpi@goldenlogistics.local',
      REPORT_EMAIL_PORT: '587',
    };

    expect(readReportEmailConfig(env)?.transport.host).toBe('smtp.internal');

    const result = await sendReportEmail(
      {
        to: ['ops@example.com', 'lead@example.com'],
        subject: 'Báo cáo KPI kỳ 2026-11 - Golden Logistics',
        text: 'Báo cáo KPI kỳ 2026-11',
        html: '<h1>Báo cáo KPI kỳ 2026-11</h1>',
        attachment: { filename: 'bao-cao-kpi-2026-11.xlsx', content: Buffer.from('xlsx-bytes') },
      },
      { env, sendMail },
    );

    expect(result.ok).toBe(true);
    expect(sendMail).toHaveBeenCalledTimes(1);
    const payload = sendMail.mock.calls[0]![0] as {
      to: string;
      subject: string;
      html: string;
      attachments: Array<{ filename: string }>;
    };
    expect(payload.to).toContain('ops@example.com');
    expect(payload.subject).toBe('Báo cáo KPI kỳ 2026-11 - Golden Logistics');
    expect(payload.html).toBe('<h1>Báo cáo KPI kỳ 2026-11</h1>');
    expect(payload.attachments[0]?.filename).toBe('bao-cao-kpi-2026-11.xlsx');
  });

  it('transport lỗi thì bắt và trả thông điệp, không ném', async () => {
    const sendMail = vi.fn(async () => {
      throw new Error('SMTP chết');
    });
    const result = await sendReportEmail(
      {
        to: ['ops@example.com'],
        subject: 'Báo cáo KPI kỳ 2026-11 - Golden Logistics',
        text: 'Kỳ 2026-11',
        attachment: { filename: 'bao-cao-kpi-2026-11.xlsx', content: Buffer.from('xlsx') },
      },
      {
        env: {
          REPORT_SMTP_HOST: 'smtp.internal',
          REPORT_EMAIL_FROM: 'kpi@goldenlogistics.local',
        },
        sendMail,
      },
    );

    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/SMTP chết/);
  });

  it('cấu hình tường minh thay SMTP môi trường khi được truyền vào', async () => {
    const sendMail = vi.fn(async () => ({ messageId: 'fake-2' }));
    const result = await sendReportEmail(
      {
        to: ['ops@example.com'],
        subject: 'Báo cáo',
        text: 'Kỳ',
        attachment: { filename: 'a.xlsx', content: Buffer.from('xlsx') },
      },
      {
        env: {
          REPORT_EMAIL_HOST: 'smtp.legacy',
          REPORT_EMAIL_FROM: 'legacy@example.com',
        },
        sendMail,
        config: {
          from: 'kpi@gmail.com',
          transport: { host: 'smtp.gmail.com', port: 465, secure: true },
        },
      },
    );
    expect(result.ok).toBe(true);
    expect(sendMail.mock.calls[0]![0].from).toBe('kpi@gmail.com');
  });
});
