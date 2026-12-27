import { randomUUID } from 'node:crypto';

import {
  isScheduleDue,
  scheduleUsesEmail,
  type ReportDeliverySchedule,
} from './reportDeliveryPeriod.js';
import {
  readReportEmailConfig,
  sendReportEmail,
  type ReportEmailConfig,
  type ReportEmailMessage,
  type ReportEmailSendResult,
} from './reportDeliveryMailer.js';
import type { ReportDeliveryStore } from './reportDeliveryStore.js';
import { buildReportDigestEmail, type ReportEmailOverview } from './reportDigestEmail.js';
import type { ResolvedSmtpConfig, StoredSenderAccount } from './senderAccountModel.js';

export type ReportDigestResult = {
  filename: string;
  buffer: Buffer;
  summaryText: string;
  overview?: ReportEmailOverview;
};

export type ResolvedDeliverySender =
  | { ok: true; source: 'default' | 'environment'; config: ReportEmailConfig | ResolvedSmtpConfig; account?: StoredSenderAccount }
  | { ok: false; source: 'default' | 'environment' | 'none'; error: string; account?: StoredSenderAccount };

export type ReportDeliveryTickDeps = {
  store: ReportDeliveryStore;
  listSchedules: () => Promise<ReportDeliverySchedule[]>;
  buildDigest: (input: {
    schedule: ReportDeliverySchedule;
    periodKey: string;
    range: { from: string; to: string };
  }) => Promise<ReportDigestResult>;
  sendMail?: (message: ReportEmailMessage, config?: ReportEmailConfig | ResolvedSmtpConfig) => Promise<ReportEmailSendResult>;
  resolveSender?: () => Promise<ResolvedDeliverySender>;
  now?: () => Date;
  env?: Record<string, string | undefined>;
};

export type ReportDeliveryTickResult = {
  sent: number;
  failed: number;
  skipped: number;
};

async function resolveDeliverySender(deps: ReportDeliveryTickDeps): Promise<ResolvedDeliverySender> {
  if (deps.resolveSender) {
    return deps.resolveSender();
  }
  const env = deps.env ?? process.env;
  const config = readReportEmailConfig(env);
  if (!config) {
    return { ok: false, source: 'none', error: 'chưa cấu hình email' };
  }
  return { ok: true, source: 'environment', config };
}

export async function deliverScheduleReport(
  deps: ReportDeliveryTickDeps,
  schedule: ReportDeliverySchedule,
  slot: { periodKey: string; reportPeriodKey?: string; range: { from: string; to: string }; runKey?: string },
): Promise<'sent' | 'failed' | 'skipped'> {
  const runKey = slot.runKey ?? slot.periodKey;
  const existing = await deps.store.findRun(schedule.id, runKey);
  if (existing) {
    return 'skipped';
  }

  const now = deps.now ?? (() => new Date());
  const createdAt = now().toISOString();
  const recipients = Array.isArray(schedule.recipients) ? schedule.recipients.filter(Boolean) : [];
  const resolved = await resolveDeliverySender(deps);

  if (!resolved.ok) {
    if (resolved.source === 'default') {
      console.error('report delivery sender failed', {
        senderId: resolved.account?.id ?? '',
        senderName: resolved.account?.name ?? '',
        reason: 'resolve',
      });
    }
    await deps.store.insertRun({
      id: randomUUID(),
      scheduleId: schedule.id,
      periodKey: runKey,
      recipients,
      status: 'failed',
      error: resolved.error,
      attachmentName: '',
      createdAt,
    });
    return 'failed';
  }

  try {
    const periodKey = slot.reportPeriodKey ?? slot.periodKey;
    const digest = await deps.buildDigest({
      schedule,
      periodKey,
      range: slot.range,
    });
    const message: ReportEmailMessage = {
      to: recipients,
      ...buildReportDigestEmail({
        periodKey, range: slot.range, scheduleName: schedule.name || schedule.id, createdAt,
        test: Boolean(slot.runKey), filename: digest.filename, summaryText: digest.summaryText, overview: digest.overview,
      }),
      attachment: { filename: digest.filename, content: digest.buffer },
    };

    const send = deps.sendMail
      ?? ((payload: ReportEmailMessage, config?: ReportEmailConfig | ResolvedSmtpConfig) =>
        sendReportEmail(payload, { env: deps.env, config: config ?? undefined, sanitizeErrors: resolved.source === 'default' }));
    const result = deps.sendMail && !deps.resolveSender
      ? await deps.sendMail(message)
      : await send(message, resolved.config);
    const status = result.ok ? 'sent' : 'failed';
    if (!result.ok && resolved.source === 'default') {
      console.error('report delivery sender failed', {
        senderId: resolved.account?.id ?? '',
        senderName: resolved.account?.name ?? '',
        reason: 'send',
      });
    }
    await deps.store.insertRun({
      id: randomUUID(),
      scheduleId: schedule.id,
      periodKey: runKey,
      recipients,
      status,
      error: result.ok ? '' : result.error,
      attachmentName: digest.filename,
      createdAt,
    });
    return status;
  } catch (error) {
    await deps.store.insertRun({
      id: randomUUID(),
      scheduleId: schedule.id,
      periodKey: runKey,
      recipients,
      status: 'failed',
      error: resolved.source === 'default'
        ? 'Không gửi được báo cáo. Kiểm tra tài khoản gửi mặc định rồi thử lại.'
        : error instanceof Error ? error.message : String(error),
      attachmentName: '',
      createdAt,
    });
    return 'failed';
  }
}

export async function runReportDeliveryTick(deps: ReportDeliveryTickDeps): Promise<ReportDeliveryTickResult> {
  const now = (deps.now ?? (() => new Date()))();
  const schedules = await deps.listSchedules();
  const result: ReportDeliveryTickResult = { sent: 0, failed: 0, skipped: 0 };

  for (const schedule of schedules) {
    try {
      if (!scheduleUsesEmail(schedule)) {
        result.skipped += 1;
        continue;
      }
      const slot = isScheduleDue(schedule, now);
      if (!slot) {
        result.skipped += 1;
        continue;
      }
      const outcome = await deliverScheduleReport(deps, schedule, slot);
      result[outcome] += 1;
    } catch {
      result.failed += 1;
    }
  }

  return result;
}

export function startReportDeliveryScheduler(
  deps: ReportDeliveryTickDeps,
  intervalMs = 60_000,
): { stop: () => void; tick: () => Promise<ReportDeliveryTickResult> } {
  let running = false;
  const tick = async () => {
    if (running) {
      return { sent: 0, failed: 0, skipped: 0 };
    }
    running = true;
    try {
      return await runReportDeliveryTick(deps);
    } finally {
      running = false;
    }
  };

  const timer = setInterval(() => {
    tick().catch((error) => {
      console.error('report delivery tick failed', error);
    });
  }, intervalMs);
  timer.unref?.();

  return {
    stop: () => clearInterval(timer),
    tick,
  };
}

export function shouldStartReportDeliveryScheduler(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.REPORT_DELIVERY_DISABLED === '1') {
    return false;
  }
  if (env.VITEST || env.NODE_ENV === 'test') {
    return false;
  }
  const enabled = String(env.REPORT_DELIVERY_ENABLED ?? '').trim().toLowerCase();
  return ['1', 'true', 'yes', 'on'].includes(enabled);
}
