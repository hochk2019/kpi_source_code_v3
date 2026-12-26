import { randomUUID } from 'node:crypto';

import {
  isScheduleDue,
  scheduleUsesEmail,
  type ReportDeliverySchedule,
} from './reportDeliveryPeriod.js';
import {
  isReportSmtpConfigured,
  sendReportEmail,
  type ReportEmailMessage,
  type ReportEmailSendResult,
} from './reportDeliveryMailer.js';
import type { ReportDeliveryStore } from './reportDeliveryStore.js';

export type ReportDigestResult = {
  filename: string;
  buffer: Buffer;
  summaryText: string;
};

export type ReportDeliveryTickDeps = {
  store: ReportDeliveryStore;
  listSchedules: () => Promise<ReportDeliverySchedule[]>;
  buildDigest: (input: {
    schedule: ReportDeliverySchedule;
    periodKey: string;
    range: { from: string; to: string };
  }) => Promise<ReportDigestResult>;
  sendMail?: (message: ReportEmailMessage) => Promise<ReportEmailSendResult>;
  now?: () => Date;
  env?: Record<string, string | undefined>;
};

export type ReportDeliveryTickResult = {
  sent: number;
  failed: number;
  skipped: number;
};

function formatPeriodLabel(periodKey: string, range: { from: string; to: string }): string {
  return `${periodKey} (${range.from} đến ${range.to})`;
}

export async function deliverScheduleReport(
  deps: ReportDeliveryTickDeps,
  schedule: ReportDeliverySchedule,
  slot: { periodKey: string; range: { from: string; to: string } },
): Promise<'sent' | 'failed' | 'skipped'> {
  const existing = await deps.store.findRun(schedule.id, slot.periodKey);
  if (existing) {
    return 'skipped';
  }

  const now = deps.now ?? (() => new Date());
  const createdAt = now().toISOString();
  const recipients = Array.isArray(schedule.recipients) ? schedule.recipients.filter(Boolean) : [];
  const env = deps.env ?? process.env;

  if (!isReportSmtpConfigured(env)) {
    await deps.store.insertRun({
      id: randomUUID(),
      scheduleId: schedule.id,
      periodKey: slot.periodKey,
      recipients,
      status: 'failed',
      error: 'chưa cấu hình email',
      attachmentName: '',
      createdAt,
    });
    return 'failed';
  }

  try {
    const digest = await deps.buildDigest({
      schedule,
      periodKey: slot.periodKey,
      range: slot.range,
    });
    const periodLabel = formatPeriodLabel(slot.periodKey, slot.range);
    const message: ReportEmailMessage = {
      to: recipients,
      subject: `Báo cáo KPI kỳ ${slot.periodKey} - Golden Logistics`,
      text: [
        `Báo cáo KPI kỳ ${periodLabel}.`,
        `Lịch: ${schedule.name || schedule.id}.`,
        `Giờ gửi: ${createdAt}.`,
        digest.summaryText,
      ].join('\n'),
      attachment: { filename: digest.filename, content: digest.buffer },
    };

    const send = deps.sendMail
      ?? ((payload: ReportEmailMessage) => sendReportEmail(payload, { env: deps.env }));
    const result = await send(message);
    const status = result.ok ? 'sent' : 'failed';
    await deps.store.insertRun({
      id: randomUUID(),
      scheduleId: schedule.id,
      periodKey: slot.periodKey,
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
      periodKey: slot.periodKey,
      recipients,
      status: 'failed',
      error: error instanceof Error ? error.message : String(error),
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
