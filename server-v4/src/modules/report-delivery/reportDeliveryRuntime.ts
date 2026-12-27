import type { ReportingService } from '../reporting/reportingService.js';
import { verifySmtpMail } from '@kpi/backend-shared/runtime';

import { digestInputFromView, buildReportDigestWorkbook } from './reportDigestBuilder.js';
import {
  isReportSmtpConfigured,
  readReportEmailConfig,
  sendReportEmail,
  type ReportEmailConfig,
  type ReportEmailMessage,
  type ReportEmailSendResult,
} from './reportDeliveryMailer.js';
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
  type ResolvedDeliverySender,
} from './reportDeliveryScheduler.js';
import { resolveScheduleSlot, scheduleUsesEmail } from './reportDeliveryPeriod.js';
import { createSenderAccountService, type SenderAccountService, type SmtpVerifier } from './senderAccountService.js';
import {
  createMemorySenderAccountStore,
  createPostgresSenderAccountStore,
  type SenderAccountStore,
} from './senderAccountStore.js';
import type { ResolvedSmtpConfig } from './senderAccountModel.js';
import type { PgTransactionPool } from '../../persistence/postgresTransaction.js';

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
  senderAccountStore?: SenderAccountStore;
  verifySmtp?: SmtpVerifier;
};

export type ReportDeliveryRuntime = {
  store: ReportDeliveryStore;
  env: Record<string, string | undefined>;
  tickDeps: ReportDeliveryTickDeps;
  senderAccounts?: SenderAccountService;
  readStatus: (includeSenderAddress?: boolean) => Promise<{ enabled: boolean; smtpConfigured: boolean; senderAddress?: string }>;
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

async function resolveLegacySender(
  env: Record<string, string | undefined>,
): Promise<ResolvedDeliverySender> {
  const config = readReportEmailConfig(env);
  if (!config) {
    return { ok: false, source: 'none', error: 'chưa cấu hình email' };
  }
  return { ok: true, source: 'environment', config };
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

  const senderAccountStore =
    options.senderAccountStore
    ?? (options.pool ? createPostgresSenderAccountStore(options.pool as PgTransactionPool) : undefined);

  const verifySmtp: SmtpVerifier =
    options.verifySmtp
    ?? (async (transport) => {
      await verifySmtpMail(transport);
    });

  const senderAccounts = senderAccountStore
    ? createSenderAccountService({ store: senderAccountStore, verifySmtp, env })
    : undefined;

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

  const resolveSender = async (): Promise<ResolvedDeliverySender> => {
    if (!senderAccounts) {
      return resolveLegacySender(env);
    }
    try {
      return await senderAccounts.resolveForDelivery(env);
    } catch {
      return {
        ok: false,
        source: 'default',
        error: 'Không đọc được tài khoản gửi mặc định. Kiểm tra kho cấu hình rồi thử lại.',
      };
    }
  };

  const sendMail =
    options.sendMail
    ?? (async (message: ReportEmailMessage, config?: ReportEmailConfig | ResolvedSmtpConfig) =>
      sendReportEmail(message, {
        env,
        config: config ?? undefined,
        sanitizeErrors: Boolean(senderAccounts),
      }));

  const tickDeps: ReportDeliveryTickDeps = {
    store,
    listSchedules,
    buildDigest,
    sendMail,
    resolveSender,
    now: options.now,
    env,
  };

  return {
    store,
    env,
    tickDeps,
    senderAccounts,
    readStatus: async (includeSenderAddress = false) => {
      const resolved = await resolveSender();
      return {
        enabled: shouldStartReportDeliveryScheduler(env) || Boolean(options.sendMail),
        smtpConfigured: resolved.ok || (!senderAccounts && isReportSmtpConfigured(env)),
        ...(includeSenderAddress && resolved.ok ? { senderAddress: resolved.config.from } : {}),
      };
    },
  };
}

export async function sendScheduleTestMail(
  runtime: ReportDeliveryRuntime,
  scheduleId: string,
  confirmation?: { senderAddress: string; recipients: string[] },
): Promise<{ ok: boolean; run?: unknown; error?: string }> {
  const schedules = await runtime.tickDeps.listSchedules();
  const schedule = schedules.find((item) => item.id === scheduleId);
  if (!schedule) {
    return { ok: false, error: 'Không tìm thấy lịch gửi.' };
  }
  const recipients = schedule.recipients.filter(Boolean);
  if (!scheduleUsesEmail(schedule) || !recipients.length) {
    return { ok: false, error: 'Bật kênh Email và lưu địa chỉ người nhận trước khi gửi thử.' };
  }
  let delivery = runtime.tickDeps;
  if (confirmation) {
    const sender = await delivery.resolveSender?.();
    if (
      !sender?.ok ||
      sender.config.from !== confirmation.senderAddress ||
      recipients.length !== confirmation.recipients.length ||
      recipients.some((recipient, index) => recipient !== confirmation.recipients[index])
    ) {
      return { ok: false, error: 'Địa chỉ gửi hoặc người nhận đã thay đổi. Tải lại trang rồi kiểm tra thông tin gửi thử.' };
    }
    delivery = { ...delivery, resolveSender: async () => sender };
  }
  const now = (runtime.tickDeps.now ?? (() => new Date()))();
  const slot = resolveScheduleSlot({ ...schedule, active: true }, now);
  if (!slot) return { ok: false, error: 'Không xác định được kỳ báo cáo để gửi thử.' };
  const runKey = `test:${now.toISOString()}`;
  const outcome = await deliverScheduleReport(delivery, schedule, { ...slot, runKey });
  const run = await runtime.store.findRun(schedule.id, runKey);
  return outcome === 'sent' ? { ok: true, run } : { ok: false, run, error: run?.error || 'Gửi thử thất bại.' };
}

export function maybeStartReportDeliveryScheduler(runtime: ReportDeliveryRuntime): { stop: () => void } | undefined {
  if (!shouldStartReportDeliveryScheduler(runtime.env)) {
    return undefined;
  }
  return startReportDeliveryScheduler(runtime.tickDeps);
}

export { createMemorySenderAccountStore };
