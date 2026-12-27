import { sendSmtpMail, verifySmtpMail } from '@kpi/backend-shared/runtime';

import {
  SMTP_ACTION_TIMEOUT_MS,
  sanitizeSmtpFailure,
  type ResolvedSmtpConfig,
  type SmtpTransportConfig,
} from './senderAccountModel.js';

export type ReportEmailAttachment = {
  filename: string;
  content: Buffer;
};

export type ReportEmailMessage = {
  to: string[];
  subject: string;
  text: string;
  html?: string;
  attachment: ReportEmailAttachment;
};

export type ReportEmailConfig = {
  transport: {
    host: string;
    port: number;
    secure: boolean;
    requireTLS?: boolean;
    tls?: { rejectUnauthorized: boolean };
    auth?: { user: string; pass: string };
    connectionTimeout?: number;
    greetingTimeout?: number;
    socketTimeout?: number;
  };
  from: string;
};

export type ReportEmailSendResult =
  | { ok: true }
  | { ok: false; reason?: string; error: string };

type SendMailFn = (payload: {
  from: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments: Array<{ filename: string; content: Buffer }>;
}) => Promise<unknown>;

function pick(env: Record<string, string | undefined>, keys: string[]): string {
  for (const key of keys) {
    const value = String(env[key] ?? '').trim();
    if (value) {
      return value;
    }
  }
  return '';
}

export function readReportEmailConfig(
  env: Record<string, string | undefined> = process.env,
): ReportEmailConfig | null {
  const host = pick(env, ['REPORT_EMAIL_HOST', 'REPORT_SMTP_HOST']);
  const from = pick(env, ['REPORT_EMAIL_FROM', 'REPORT_FROM']);
  if (!host || !from) {
    return null;
  }

  const portRaw = pick(env, ['REPORT_EMAIL_PORT', 'REPORT_SMTP_PORT']);
  const port = Number.parseInt(portRaw || '587', 10);
  const secureRaw = pick(env, ['REPORT_EMAIL_SECURE', 'REPORT_SMTP_SECURE']).toLowerCase();
  const secure = secureRaw ? ['1', 'true', 'yes', 'on'].includes(secureRaw) : port === 465;
  const user = pick(env, ['REPORT_EMAIL_USER', 'REPORT_SMTP_USER']);
  const pass = pick(env, ['REPORT_EMAIL_PASS', 'REPORT_SMTP_PASS', 'REPORT_EMAIL_PASSWORD']);

  return {
    transport: {
      host,
      port: Number.isFinite(port) ? port : 587,
      secure,
      tls: { rejectUnauthorized: true },
      connectionTimeout: SMTP_ACTION_TIMEOUT_MS,
      greetingTimeout: SMTP_ACTION_TIMEOUT_MS,
      socketTimeout: SMTP_ACTION_TIMEOUT_MS,
      ...(user || pass ? { auth: { user, pass } } : {}),
    },
    from,
  };
}

export function isReportSmtpConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(readReportEmailConfig(env));
}

export async function sendReportEmail(
  message: ReportEmailMessage,
  options: {
    env?: Record<string, string | undefined>;
    sendMail?: SendMailFn;
    config?: ReportEmailConfig | ResolvedSmtpConfig | null;
    sanitizeErrors?: boolean;
  } = {},
): Promise<ReportEmailSendResult> {
  const env = options.env ?? process.env;
  const config = options.config === undefined ? readReportEmailConfig(env) : options.config;
  if (!config) {
    return { ok: false, reason: 'unconfigured', error: 'chưa cấu hình email' };
  }

  const payload = {
    from: config.from,
    to: message.to.join(', '),
    subject: message.subject,
    text: message.text,
    ...(message.html ? { html: message.html } : {}),
    attachments: [{ filename: message.attachment.filename, content: message.attachment.content }],
  };

  try {
    if (options.sendMail) {
      await options.sendMail(payload);
      return { ok: true };
    }

    await sendSmtpMail(config.transport, payload);
    return { ok: true };
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      reason: 'smtp-error',
      error: options.sanitizeErrors ? sanitizeSmtpFailure() : raw,
    };
  }
}

export async function verifyReportSmtp(
  transport: SmtpTransportConfig,
  verifySmtp?: (transport: SmtpTransportConfig) => Promise<unknown>,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    if (verifySmtp) {
      await verifySmtp(transport);
    } else {
      await verifySmtpMail(transport);
    }
    return { ok: true };
  } catch {
    return { ok: false, error: sanitizeSmtpFailure() };
  }
}
