import type { ReportingService } from '../reporting/reportingService.js';

import { digestInputFromView, buildReportDigestWorkbook } from './reportDigestBuilder.js';
import { isReportSmtpConfigured, sendReportEmail, type ReportEmailMessage, type ReportEmailSendResult } from './reportDeliveryMailer.js';
import type { ReportDeliverySchedule } from './reportDeliveryPeriod.js';
import {
  createMemoryReportDeliveryStore,
  createPostgresReportDeliveryStore,
  createProjectionReportDeliveryStore,
  type ReportDeliveryStore,
} from './reportDeliveryStore.js';
import {
  deliverScheduleReport,
  shouldStartReportDeliveryScheduler,
  startReportDeliveryScheduler,
  type ReportDeliveryTickDeps,
} from './reportDeliveryScheduler.js';
import { resolveScheduleSlot } from './reportDeliveryPeriod.js';

export type ReportDeliveryRuntimeOptions = {
  store?: ReportDeliveryStore;
  sendMail?: (message: ReportEmailMessage) => Promise<ReportEmailSendResult>;
  env?: Record<string, string | undefined>;
  listSchedules?: () => Promise<ReportDeliverySchedule[]>;
  buildDigest?: ReportDeliveryTickDeps['buildDigest'];
  now?: () => Date;
  pool?: { query: (sql: string, params?: unknown[]) => Promise<{ rows: Array<Record<string, unknown>> }> };
  projections?: { readValue(key: string): Promise<unknown>; writeValue(key: string, value: unknown): Promise<void> };
  reportingService?: ReportingService;
  getReportingService?: () => ReportingService | undefined;
};

export type ReportDeliveryRuntime = {
  store: ReportDeliveryStore;
  env: Record<string, string | undefined>;
  tickDeps: ReportDeliveryTickDeps;
  readStatus: () => { enabled: boolean; smtpConfigured: boolean };
};

function asSchedule(entry: Record<string, unknown>): ReportDeliverySchedule | null {
  const frequency = entry.frequency === 'monthly' ? 'monthly' : entry.frequency === 'weekly' ? 'weekly' : null;
  if (!frequency || !entry.id) {
    return null;
  }
  return {
    id: String(entry.id),
    name: String(entry.name || ''),
    frequency,
    time: String(entry.time || '08:00'),
    dayOfWeek: entry.dayOfWeek == null ? null : Number(entry.dayOfWeek),
    dayOfMonth: entry.dayOfMonth == null ? null : Number(entry.dayOfMonth),
    recipients: Array.isArray(entry.recipients) ? entry.recipients.map((item) => String(item)) : [],
    formats: Array.isArray(entry.formats) ? entry.formats.map((item) => String(item)) : ['excel'],
    deliveryChannels: Array.isArray(entry.deliveryChannels) ? entry.deliveryChannels.map((item) => String(item)) : ['email'],
    active: entry.active !== false,
  };
}

export function createReportDeliveryRuntime(options: ReportDeliveryRuntimeOptions = {}): ReportDeliveryRuntime {
  const env = options.env ?? process.env;
  const store =
    options.store
    ?? (options.pool
      ? createPostgresReportDeliveryStore(options.pool)
      : options.projections
        ? createProjectionReportDeliveryStore(options.projections)
        : createMemoryReportDeliveryStore());

  const listSchedules =
    options.listSchedules
    ?? (async () => {
      const service = options.reportingService ?? options.getReportingService?.();
      if (!service) {
        return [];
      }
      const payload = await service.listSchedules();
      return payload.items
        .map((item) => asSchedule(item as unknown as Record<string, unknown>))
        .filter((item): item is ReportDeliverySchedule => Boolean(item));
    });

  const buildDigest =
    options.buildDigest
    ?? (async ({ periodKey, range }) => {
      const service = options.reportingService ?? options.getReportingService?.();
      if (!service) {
        return buildReportDigestWorkbook({
          periodKey,
          range,
          summary: { decls: 0, kpi: 0 },
          staff: [],
        });
      }
      const view = await service.getView({ from: range.from, to: range.to, rows: false });
      return buildReportDigestWorkbook(digestInputFromView(periodKey, range, view));
    });

  const sendMail =
    options.sendMail
    ?? ((message: ReportEmailMessage) => sendReportEmail(message, { env }));

  const tickDeps: ReportDeliveryTickDeps = {
    store,
    listSchedules,
    buildDigest,
    sendMail,
    now: options.now,
    env,
  };

  return {
    store,
    env,
    tickDeps,
    readStatus: () => ({
      enabled: shouldStartReportDeliveryScheduler(env) || Boolean(options.sendMail),
      smtpConfigured: isReportSmtpConfigured(env),
    }),
  };
}

export async function sendScheduleTestMail(
  runtime: ReportDeliveryRuntime,
  scheduleId: string,
): Promise<{ ok: boolean; run?: unknown; error?: string }> {
  const schedules = await runtime.tickDeps.listSchedules();
  const schedule = schedules.find((item) => item.id === scheduleId);
  if (!schedule) {
    return { ok: false, error: 'Không tìm thấy lịch gửi.' };
  }
  const now = (runtime.tickDeps.now ?? (() => new Date()))();
  const slot = resolveScheduleSlot(schedule, now) ?? {
    periodKey: 'adhoc',
    dueAt: now,
    range: { from: '', to: '' },
  };
  const testSlot = {
    periodKey: `test:${now.toISOString()}`,
    range: slot.range,
  };
  const outcome = await deliverScheduleReport(runtime.tickDeps, schedule, testSlot);
  const run = await runtime.store.findRun(schedule.id, testSlot.periodKey);
  return outcome === 'sent' ? { ok: true, run } : { ok: false, run, error: run?.error || 'Gửi thử thất bại.' };
}

export function maybeStartReportDeliveryScheduler(runtime: ReportDeliveryRuntime): { stop: () => void } | undefined {
  if (!shouldStartReportDeliveryScheduler(runtime.env)) {
    return undefined;
  }
  return startReportDeliveryScheduler(runtime.tickDeps);
}
