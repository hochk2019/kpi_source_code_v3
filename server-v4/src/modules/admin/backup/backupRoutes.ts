// admin-area-upgrade C1 (design 8.3): routes sao luu — GET danh sach, POST chay thu cong,
// PUT settings, GET download. C2: upload, restore-preview, restore, undo-restore (logic
// nam trong restoreRunner; route chi kiem quyen, kiem id va doi ket qua thanh HTTP).
// Quyen: view 'backup' cua rule 2.1 (dataHealthManage hoac accountManage), moi route
// deu qua requireView('backup') — SQLite khong co module nay (adminRoutes da chan 501).

import express, { type Router } from 'express';
import fs from 'node:fs';

import { requireView, sendAdminError } from '../adminHttp.js';
import {
  BACKUP_LARGE_IMPORT_MAX_BYTES,
  BACKUP_UPLOAD_MAX_BYTES,
  backupIdTimestampParts,
  formatHmDdMmYyyy,
  isValidBackupId,
} from './backupFormat.js';
import {
  backupFilePath,
  isValidBackupTime,
  isValidKeepCount,
  dockerBackupVolumeRoot,
  isAllowedDockerBackupDirectory,
  isDockerBackupRuntime,
  listBackupItems,
  probeDirectoryWritable,
  readBackupSettings,
  resolveBackupDirectory,
  writeBackupSettings,
  type BackupSettings,
} from './backupStore.js';
import { computeNextRunAt } from './backupSchedule.js';
import type { RestoreRefusal, RestoreRunner } from './restoreRunner.js';
import type { AuthAccountRecord } from '../../auth/authTypes.js';
import type { AdminRouterOptions } from '../adminRoutes.js';

const BUSY_MESSAGE = 'Đang có một lượt sao lưu hoặc khôi phục chạy. Đợi xong rồi thử lại.';
const NOT_WRITABLE_MESSAGE = 'Thư mục này không ghi được. Chọn thư mục khác.';
const OUTSIDE_VOLUME_MESSAGE =
  'Khi chạy Docker chỉ được chọn thư mục nằm trên ổ lưu trữ sao lưu đã gắn.';
const NOT_FOUND_MESSAGE = 'Không tìm thấy bản sao lưu.';
const INTERNAL_MESSAGE = 'Có lỗi xảy ra. Thử lại sau.';
const INVALID_ID_MESSAGE = 'Tên bản sao lưu không hợp lệ.';
const UPLOAD_TOO_LARGE_MESSAGE =
  'File vượt giới hạn 64 MiB. Chép file vào thư mục sao lưu trên máy chủ rồi dùng Nhập bản lớn.';

type PoolLike = {
  query(text: string, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
};

function serverError(res: express.Response, error: unknown): void {
  console.error('admin backup route failed', error);
  sendAdminError(res, 500, 'internal_error', INTERNAL_MESSAGE);
}

export function buildAdminBackupRouter(options: AdminRouterOptions): Router {
  const router = express.Router();
  const pool = options.pool as PoolLike;
  const requireBackupView = requireView('backup');

  async function currentSchemaVersion(): Promise<number> {
    return options.ports?.schemaVersion ? options.ports.schemaVersion() : 0;
  }

  // GET /api/v4/admin/backups — shape 8.3: settings 4 truong, nextRunAt, lastRestore,
  // schemaVersion, items moi nhat truoc.
  router.get('/backups', async (req, res) => {
    const account = await requireBackupView(req, res, options.authStore);
    if (!account) {
      return;
    }
    try {
      const settings = await readBackupSettings(pool);
      const schemaVersion = await currentSchemaVersion();
      const directory = resolveBackupDirectory(settings);
      const volumeDirectory = dockerBackupVolumeRoot();
      res.json({
        ok: true,
        settings: {
          enabled: settings.enabled,
          time: settings.time,
          keep: settings.keep,
          directory: settings.directory,
        },
        directoryLocked: isDockerBackupRuntime(),
        volumeDirectory,
        // Tat sao luu tu dong thi khong con "lan ke tiep" — quyet dinh C1 ghi tai progress.
        nextRunAt: settings.enabled ? computeNextRunAt(settings.time) : null,
        lastRestore: settings.lastRestore,
        schemaVersion,
        items: listBackupItems(directory, schemaVersion),
        maxUploadBytes: BACKUP_UPLOAD_MAX_BYTES,
        largeImportMaxBytes: BACKUP_LARGE_IMPORT_MAX_BYTES,
      });
    } catch (error) {
      serverError(res, error);
    }
  });

  // POST /api/v4/admin/backups — chay backup manual; dang ban thi 409 (8.2).
  router.post('/backups', async (req, res) => {
    const account = await requireBackupView(req, res, options.authStore);
    if (!account) {
      return;
    }
    const runner = options.backup?.runner;
    if (!runner) {
      serverError(res, new Error('backup runner chua duoc wiring'));
      return;
    }
    try {
      const result = await runner.run('manual', account.username);
      if (result.status === 'busy') {
        sendAdminError(res, 409, 'backup_busy', BUSY_MESSAGE);
        return;
      }
      res.json({
        ok: true,
        item: {
          id: result.id,
          createdAt: result.createdAt,
          kind: 'manual',
          actor: account.username,
          sizeBytes: result.sizeBytes,
          rows: result.rows,
          schemaVersion: await currentSchemaVersion(),
          restorable: true,
        },
      });
    } catch (error) {
      serverError(res, error);
    }
  });

  // PUT /api/v4/admin/backups/settings — validate 8.3, probe thu muc ghi duoc,
  // ghi event backup/settings va len lich lai cron qua hook.
  router.put('/backups/settings', async (req, res) => {
    const account = await requireBackupView(req, res, options.authStore);
    if (!account) {
      return;
    }
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const enabled = body.enabled;
      const time = body.time;
      const keep = body.keep;
      const directory = body.directory;

      if (typeof enabled !== 'boolean' || !isValidBackupTime(time) || !isValidKeepCount(keep)) {
        sendAdminError(res, 400, 'invalid_request', 'Cài đặt sao lưu không hợp lệ.');
        return;
      }
      if (directory !== null && typeof directory !== 'string') {
        sendAdminError(res, 400, 'invalid_request', 'Cài đặt sao lưu không hợp lệ.');
        return;
      }

      const trimmedDirectory = typeof directory === 'string' && directory.trim() ? directory.trim() : null;
      if (trimmedDirectory) {
        if (!isAllowedDockerBackupDirectory(trimmedDirectory)) {
          sendAdminError(res, 400, 'directory_outside_volume', OUTSIDE_VOLUME_MESSAGE);
          return;
        }
        const writable = await probeDirectoryWritable(trimmedDirectory);
        if (!writable) {
          sendAdminError(res, 400, 'directory_not_writable', NOT_WRITABLE_MESSAGE);
          return;
        }
      }

      const current = await readBackupSettings(pool);
      const next: BackupSettings = {
        ...current,
        enabled,
        time: time as string,
        keep: keep as number,
        directory: trimmedDirectory,
      };
      await writeBackupSettings(pool, next);
      await options.events?.record({
        area: 'backup',
        action: 'settings',
        actor: account.username,
        summary: 'Đổi lịch sao lưu',
      });
      options.backup?.onSettingsChanged?.(next);
      res.json({
        ok: true,
        settings: { enabled, time, keep, directory: trimmedDirectory },
      });
    } catch (error) {
      serverError(res, error);
    }
  });

  // GET /api/v4/admin/backups/:id/download — id phai qua BACKUP_ID_PATTERN truoc khi
  // cham vao duong dan (not-allowed cua design: "a path built from an unchecked id").
  router.get('/backups/:id/download', async (req, res) => {
    const account = await requireBackupView(req, res, options.authStore);
    if (!account) {
      return;
    }
    try {
      const id = req.params.id;
      if (!isValidBackupId(id)) {
        sendAdminError(res, 400, 'invalid_request', INVALID_ID_MESSAGE);
        return;
      }
      const settings = await readBackupSettings(pool);
      const filePath = backupFilePath(resolveBackupDirectory(settings), id);
      if (!filePath || !fs.existsSync(filePath)) {
        sendAdminError(res, 404, 'not_found', NOT_FOUND_MESSAGE);
        return;
      }

      // Thoi diem trong ten file la gio local luc tao — dung no cho cau su kien,
      // ke ca khi file hong khong doc duoc header (quyet dinh C1 ghi tai progress).
      const stamp = backupIdTimestampParts(id);
      let when = '';
      if (stamp) {
        when = formatHmDdMmYyyy(
          new Date(stamp.year, stamp.month - 1, stamp.day, stamp.hour, stamp.minute, stamp.second),
        );
      }
      await options.events?.record({
        area: 'backup',
        action: 'downloaded',
        actor: account.username,
        subject: id,
        summary: `Tải bản sao lưu ${when}`,
      });

      res.setHeader('Content-Disposition', `attachment; filename="${id}"`);
      res.setHeader('Content-Type', 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
    } catch (error) {
      serverError(res, error);
    }
  });

  // Khung chung cua 4 route C2: quyen 'backup', runner da wiring, id hop le (khi co :id),
  // loi bat ngo → 500.
  function restoreRoute(
    handler: (req: express.Request, res: express.Response, account: AuthAccountRecord, restore: RestoreRunner) => Promise<void>,
  ) {
    return async (req: express.Request, res: express.Response) => {
      const account = await requireBackupView(req, res, options.authStore);
      if (!account) {
        return;
      }
      const restore = options.backup?.restore;
      if (!restore) {
        serverError(res, new Error('restore runner chua duoc wiring'));
        return;
      }
      if (req.params.id !== undefined && !isValidBackupId(req.params.id)) {
        sendAdminError(res, 400, 'invalid_request', INVALID_ID_MESSAGE);
        return;
      }
      try {
        await handler(req, res, account, restore);
      } catch (error) {
        serverError(res, error);
      }
    };
  }

  function send(res: express.Response, outcome: { ok: true } | RestoreRefusal, body: () => object): void {
    if (outcome.ok) {
      res.json(body());
      return;
    }
    sendAdminError(res, outcome.status, outcome.code, outcome.message);
  }

  // POST /api/v4/admin/backups/upload — body octet-stream toi da 64 MB (8.3).
  router.post(
    '/backups/upload',
    express.raw({ type: 'application/octet-stream', limit: '64mb' }),
    restoreRoute(async (req, res, _account, restore) => {
      const outcome = await restore.upload(Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0));
      send(res, outcome, () => ({ ok: true, item: outcome.ok ? outcome.item : null }));
    }),
  );

  // POST /api/v4/admin/backups/import-server-file — nhap ban lon da chep vao thu muc sao luu.
  router.post(
    '/backups/import-server-file',
    restoreRoute(async (req, res, _account, restore) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const outcome = await restore.importServerFile(body.name);
      send(res, outcome, () => ({ ok: true, item: outcome.ok ? outcome.item : null }));
    }),
  );

  // POST /api/v4/admin/backups/undo-restore — 8.4 khong buoc 3.
  router.post(
    '/backups/undo-restore',
    restoreRoute(async (_req, res, account, restore) => {
      const outcome = await restore.undo({ account });
      send(res, outcome, () => outcome);
    }),
  );

  router.post(
    '/backups/:id/restore-preview',
    restoreRoute(async (req, res, _account, restore) => {
      const preview = await restore.preview(String(req.params.id));
      send(res, preview, () => preview);
    }),
  );

  router.post(
    '/backups/:id/restore',
    restoreRoute(async (req, res, account, restore) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const outcome = await restore.restore({ backupId: String(req.params.id), confirm: body.confirm, password: body.password, account });
      send(res, outcome, () => outcome);
    }),
  );

  return router;
}
