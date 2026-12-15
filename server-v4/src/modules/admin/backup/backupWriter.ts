// admin-area-upgrade C1 (design 8.1/8.2): backupWriter — chay mot luot sao luu:
// doc moi base table cua schema public (tru 3 bang loai tru cua design) trong MOT
// transaction REPEATABLE READ READ ONLY, build file .kpibak, ghi vao thu muc,
// ghi event backup/created hoac backup/failed, prune sau auto.
//
// Busy lock: chi mot sao luu/khoi phuc chay tai mot thoi diem (8.2). Lock la mot
// object nho duoc wiring tao mot lan va chia cho ca backup runner lan restore (C2) —
// khong phai bien module-level de test van lap duoc nhieu harness song song.

import {
  buildBackupId,
  formatSizeVi,
  kindLabelVi,
  writeBackupBuffer,
  type BackupKind,
} from './backupFormat.js';
import {
  ensureBackupDirectory,
  pruneBackups,
  readBackupSettings,
  resolveBackupDirectory,
  writeBackupFile,
} from './backupStore.js';

// design 8.1: moi base table cua public TRU 3 bang nay.
const EXCLUDED_TABLES = new Set(['_migrations', '_cutover_backfill_checkpoint', 'auth_sessions']);

const LIST_TABLES_SQL =
  "SELECT table_name FROM information_schema.tables " +
  "WHERE table_schema = 'public' AND table_type = 'BASE TABLE'";

function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

// Mot query moi bang: row_count + rows_text cung mot lan quet.
function buildTableReadSql(name: string): string {
  const quoted = quoteIdent(name);
  return (
    `SELECT (SELECT count(*) FROM ${quoted})::int AS row_count, ` +
    `(SELECT COALESCE(jsonb_agg(to_jsonb(t)), '[]'::jsonb)::text FROM ${quoted} t) AS rows_text`
  );
}

export type BackupLock = {
  tryAcquire(): boolean;
  release(): void;
  isHeld(): boolean;
};

export function createBackupLock(): BackupLock {
  let held = false;
  return {
    tryAcquire() {
      if (held) {
        return false;
      }
      held = true;
      return true;
    },
    release() {
      held = false;
    },
    isHeld() {
      return held;
    },
  };
}

type Queryable = {
  query(text: string, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
};

type Connectable = Queryable & {
  connect(): Promise<{ query: Queryable['query']; release(): void }>;
};

export type BackupRunOk = {
  status: 'ok';
  id: string;
  createdAt: string;
  sizeBytes: number;
  rows: number;
  durationMs: number;
};

export type BackupRunResult = BackupRunOk | { status: 'busy' };

type EventWriter = {
  record(event: {
    area: string;
    action: string;
    actor?: string | null;
    subject?: string | null;
    summary: string;
  }): Promise<void>;
};

export type BackupRunner = {
  run(kind: BackupKind, actor: string | null): Promise<BackupRunResult>;
  lock: BackupLock;
};

export function createBackupRunner(options: {
  pool: Connectable;
  events: EventWriter;
  schemaVersion: () => Promise<number>;
  lock?: BackupLock;
  now?: () => Date;
  logError?: (message: string, error: unknown) => void;
}): BackupRunner {
  const lock = options.lock ?? createBackupLock();
  const now = options.now ?? (() => new Date());
  const log = options.logError ?? ((message: string, error: unknown) => console.error(message, error));

  async function run(kind: BackupKind, actor: string | null): Promise<BackupRunResult> {
    if (!lock.tryAcquire()) {
      return { status: 'busy' };
    }
    const startedAt = Date.now();
    try {
      const settings = await readBackupSettings(options.pool);
      const directory = resolveBackupDirectory(settings);
      ensureBackupDirectory(directory);

      const client = await options.pool.connect();
      const tables: Array<{ name: string; rawText: string; rowCount: number }> = [];
      try {
        await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const tableList = await client.query(LIST_TABLES_SQL);
        const names = tableList.rows
          .map((row) => String(row.table_name ?? ''))
          .filter((name) => name && !EXCLUDED_TABLES.has(name))
          .sort();

        for (const name of names) {
          const result = await client.query(buildTableReadSql(name));
          const row = result.rows[0] ?? {};
          tables.push({
            name,
            rawText: String(row.rows_text ?? '[]'),
            rowCount: Number(row.row_count ?? 0),
          });
        }
        await client.query('COMMIT');
      } catch (error) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // Ket noi co the da chet — rollback that bai khong che loi goc.
        }
        throw error;
      } finally {
        client.release();
      }

      const schemaVersion = await options.schemaVersion();
      const createdAt = now();
      const buffer = writeBackupBuffer({
        createdAt: createdAt.toISOString(),
        kind,
        actor,
        schemaVersion,
        tables,
      });
      const id = buildBackupId(createdAt, kind);
      writeBackupFile(directory, id, buffer);

      const rows = tables.reduce((total, table) => total + table.rowCount, 0);
      await options.events.record({
        area: 'backup',
        action: 'created',
        actor,
        subject: id,
        summary: `Sao lưu ${kindLabelVi(kind)} xong, ${formatSizeVi(buffer.length)}`,
      });

      // design 8.2: sau moi auto thanh cong thi prune.
      if (kind === 'auto') {
        try {
          pruneBackups(directory, settings.keep);
        } catch (error) {
          log('backup prune failed', error);
        }
      }

      return {
        status: 'ok',
        id,
        createdAt: createdAt.toISOString(),
        sizeBytes: buffer.length,
        rows,
        durationMs: Date.now() - startedAt,
      };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      try {
        await options.events.record({
          area: 'backup',
          action: 'failed',
          actor,
          summary: `Sao lưu ${kindLabelVi(kind)} lỗi: ${reason}`,
        });
      } catch {
        // Ghi event that bai khong duoc che loi goc (systemEvents da tu nuot loi,
        // day chi la phong thu them).
      }
      throw error;
    } finally {
      lock.release();
    }
  }

  return { run, lock };
}
