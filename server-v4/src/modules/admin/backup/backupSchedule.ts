// admin-area-upgrade C1 (design 8.2): lich sao luu tu dong.
// - Cron hang ngay theo settings.time (gio local cua server, node-cron mac dinh).
// - Sau moi auto thanh cong, prune da nam trong backupWriter.
// - 10 giay sau khi tao: neu lastSchemaVersion khac schema version hien tai thi chay
//   backup kind 'upgrade' va luu lai version. Neu luc do dang busy thi bo qua —
//   lastSchemaVersion khong doi nen lan boot sau se chay lai (quyet dinh C1).
// computeNextRunAt la ham thuan phuc vu GET /admin/backups.

import cron from 'node-cron';

import {
  readBackupSettings,
  writeBackupSettings,
  isValidBackupTime,
  type BackupSettings,
} from './backupStore.js';
import type { BackupRunner, BackupRunResult } from './backupWriter.js';

// Lan chay ke tiep cua lich HH:mm theo gio local cua server:
// hom nay neu chua toi, ngay mai neu da qua. Tra null khi time khong hop le.
export function computeNextRunAt(time: string, now: Date = new Date()): string | null {
  if (!isValidBackupTime(time)) {
    return null;
  }
  const [hour, minute] = time.split(':').map(Number);
  const next = new Date(now.getTime());
  next.setHours(hour, minute, 0, 0);
  if (next.getTime() <= now.getTime()) {
    next.setDate(next.getDate() + 1);
  }
  return next.toISOString();
}

type CronJob = { stop(): void };
type CronLike = {
  schedule(expression: string, fn: () => void | Promise<void>): CronJob;
};

type Queryable = {
  query(text: string, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
};

export type BackupScheduleHandle = {
  // Init doc settings tu DB la async nhung buildV4App sync — handle tra ve ngay,
  // cron duoc dat khi ready resolve. Production khong can cho; test await ready.
  ready: Promise<void>;
  stop(): void;
  // Dat lai cron theo settings moi — goi sau khi PUT settings thanh cong (8.3).
  reload(settings: BackupSettings): void;
  // Chay auto backup ngay — cho test va cho ve sau neu can nut "chay theo lich ngay".
  runAutoNow(): Promise<BackupRunResult>;
};

// 'HH:mm' → bieu thuc node-cron 'm H * * *'. Chi goi voi time da hop le.
function cronExpressionOf(time: string): string {
  const [hour, minute] = time.split(':').map(Number);
  return `${minute} ${hour} * * *`;
}

export function createBackupSchedule(options: {
  pool: Queryable;
  runner: BackupRunner;
  cron?: CronLike;
  schemaVersion: () => Promise<number>;
  upgradeDelayMs?: number;
  setTimeoutLike?: typeof setTimeout;
  clearTimeoutLike?: typeof clearTimeout;
  logError?: (message: string, error: unknown) => void;
}): BackupScheduleHandle {
  const cronLike: CronLike = options.cron ?? (cron as unknown as CronLike);
  const setTimeoutFn = options.setTimeoutLike ?? setTimeout;
  const clearTimeoutFn = options.clearTimeoutLike ?? clearTimeout;
  const upgradeDelayMs = options.upgradeDelayMs ?? 10_000;
  const log = options.logError ?? ((message: string, error: unknown) => console.error(message, error));

  let job: CronJob | null = null;
  let upgradeTimer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  // reload den truoc khi init doc xong settings thi init khong duoc de settings cu
  // len lich moi — race nay nho nhung that (admin PUT settings ngay sau boot).
  let reloaded = false;

  async function runAutoNow(): Promise<BackupRunResult> {
    try {
      return await options.runner.run('auto', null);
    } catch (error) {
      // Runner da ghi event backup/failed ben trong; cron khong duoc chet theo.
      log('scheduled backup failed', error);
      return { status: 'busy' };
    }
  }

  function scheduleWith(settings: BackupSettings): void {
    job?.stop();
    job = null;
    if (!settings.enabled || !isValidBackupTime(settings.time)) {
      return;
    }
    job = cronLike.schedule(cronExpressionOf(settings.time), async () => {
      await runAutoNow();
    });
  }

  // Init async: doc settings roi dat lich. Upgrade timer dat song song ngay —
  // khi fire no tu doc lai settings vi co the vua bi PUT settings thay doi.
  const ready = (async () => {
    try {
      const initialSettings = await readBackupSettings(options.pool);
      if (!stopped && !reloaded) {
        scheduleWith(initialSettings);
      }
    } catch (error) {
      log('backup schedule init failed', error);
    }
  })();

  // Callback tra promise de test stub await duoc tron vong; setTimeout that bo qua no.
  upgradeTimer = setTimeoutFn(
    () =>
      (async () => {
        try {
          const [settings, currentVersion] = await Promise.all([
            readBackupSettings(options.pool),
            options.schemaVersion(),
          ]);
          // currentVersion <= 0 nghia la khong doc duoc schema version (DB chua san
          // sang hoac chua migration) — backup luc nay vo nghia, bo qua (quyet dinh C1).
          if (currentVersion <= 0 || settings.lastSchemaVersion === currentVersion) {
            return;
          }
          const result = await options.runner.run('upgrade', null);
          if (result.status === 'ok') {
            await writeBackupSettings(options.pool, { ...settings, lastSchemaVersion: currentVersion });
          }
          // busy/failed: khong cap nhat version — lan boot sau se thu lai (quyet dinh C1).
        } catch (error) {
          log('upgrade backup check failed', error);
        }
      })(),
    upgradeDelayMs,
  );

  return {
    ready,
    stop() {
      stopped = true;
      job?.stop();
      job = null;
      if (upgradeTimer !== null) {
        clearTimeoutFn(upgradeTimer);
        upgradeTimer = null;
      }
    },
    reload(settings: BackupSettings) {
      if (stopped) {
        return;
      }
      reloaded = true;
      scheduleWith(settings);
    },
    runAutoNow,
  };
}
