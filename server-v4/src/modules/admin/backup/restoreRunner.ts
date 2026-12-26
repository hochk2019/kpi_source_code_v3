// admin-area-upgrade C2 (design 8.4): chay khoi phuc theo dung 8 buoc, dung thu tu,
// tu choi o buoc dau tien hong. Busy lock dung chung voi backup runner (8.2): restore
// giu lock suot qua trinh; ban `prerestore` o buoc 6 duoc ghi qua runPrerestore (wiring
// truyen mot runner rieng co lock noi bo de khong tu chan chinh minh).
// Tai khoan kho du lieu chi co SELECT/INSERT/UPDATE/DELETE (F20): khong TRUNCATE,
// khong setval, khong ALTER SEQUENCE, khong GRANT.

import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';

import {
  BACKUP_LARGE_IMPORT_MAX_BYTES,
  BackupInvalidError,
  backupByteLimitStatus,
  formatHmDdMmYyyy,
  readBackupBuffer,
  writeBackupBuffer,
  type BackupFileContent,
} from './backupFormat.js';
import {
  BACKUP_SETTINGS_KEY,
  DEFAULT_BACKUP_SETTINGS,
  backupFilePath,
  isDirectoryInsideRoot,
  readBackupSettings,
  resolveBackupDirectory,
  writeUniqueBackupFile,
  type BackupItemInfo,
  type BackupSettings,
} from './backupStore.js';
import type { BackupLock } from './backupWriter.js';
import type { MaintenanceFlag } from './maintenance.js';
import {
  chooseRestoreSet,
  computeNextvalCount,
  insertableColumns,
  MAX_NEXTVAL_CALLS,
  RestoreUnsupportedError,
  sortTablesByDependency,
  type ColumnInfo,
} from './restorePlan.js';

const MESSAGES = {
  backup_invalid: 'File này không phải bản sao lưu của hệ thống hoặc đã hỏng.',
  backup_version: 'Bản sao lưu này thuộc phiên bản cấu trúc dữ liệu khác nên không khôi phục trong ứng dụng được.',
  confirm_required: 'Gõ KHOI PHUC để xác nhận.',
  wrong_password: 'Mật khẩu không đúng.',
  import_running: 'Đang có lượt nhập dữ liệu chạy. Đợi xong rồi khôi phục.',
  backup_busy: 'Đang có một lượt sao lưu hoặc khôi phục chạy. Đợi xong rồi thử lại.',
  prerestore_failed: 'Không sao lưu được dữ liệu hiện tại nên chưa khôi phục gì cả.',
  not_found: 'Không tìm thấy bản sao lưu.',
  // Design khong ghim cau cho 409 nothing_to_undo — quyet dinh C2 ghi tai progress
  // (giao dien chi hien nut Hoan tac khi co lastRestore nen cau nay hiem khi lo ra).
  nothing_to_undo: 'Không có lần khôi phục nào để hoàn tác.',
  import_name_invalid: 'Tên file nhập không hợp lệ. Chỉ dùng tên file .kpibak nằm trong thư mục sao lưu.',
  import_too_large: 'File trên máy chủ vượt giới hạn 200 MiB. Không nhập bản này.',
  import_missing: 'Không tìm thấy file đó trong thư mục sao lưu trên máy chủ.',
};

const IMPORT_RUNNING_SQL =
  "SELECT count(*)::int AS n FROM import_jobs WHERE status IN ('queued', 'running') " +
  "AND updated_at > now() - interval '15 minutes'";

// T5 + 7b: ba bang nay chi vao tap khoi phuc khi dang rong (restorePlan quyet dinh).
const ONLY_WHEN_EMPTY_TABLES = ['system_events', 'access_machines', 'access_daily'];

const LIST_TABLES_SQL =
  "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'";
const FOREIGN_KEYS_SQL =
  'SELECT c.relname AS child, p.relname AS parent FROM pg_constraint k ' +
  'JOIN pg_class c ON c.oid = k.conrelid JOIN pg_class p ON p.oid = k.confrelid ' +
  "JOIN pg_namespace n ON n.oid = c.relnamespace WHERE k.contype = 'f' AND n.nspname = 'public'";
const COLUMNS_SQL =
  'SELECT table_name, column_name, is_generated, identity_generation, column_default ' +
  "FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position";
const KEPT_SESSIONS_SQL = "SELECT COALESCE(jsonb_agg(to_jsonb(t)), '[]'::jsonb)::text AS rows_text FROM auth_sessions t";
const READ_SETTINGS_ROW_SQL = 'SELECT document FROM config_documents WHERE config_key = $1';
const UPSERT_SETTINGS_ROW_SQL =
  'INSERT INTO config_documents (config_key, document) VALUES ($1, $2::jsonb) ' +
  'ON CONFLICT (config_key) DO UPDATE SET document = EXCLUDED.document';
const DELETE_SETTINGS_ROW_SQL = 'DELETE FROM config_documents WHERE config_key = $1';
const SERIAL_SEQUENCE_SQL = 'SELECT pg_get_serial_sequence($1, $2) AS seq';
const ACTIVE_ACCOUNTS_SQL = "SELECT username FROM auth_accounts WHERE status = 'active'";

type ColumnRow = ColumnInfo & { table_name: string; column_default: string | null };

function quoteIdent(name: string): string {
  return `"${name.replace(/"/g, '""')}"`;
}

// 7e: INSERT ... SELECT <cot> FROM jsonb_populate_recordset(NULL::"<bang>", $1::jsonb).
function buildInsertSql(table: string, columns: string[]): string {
  const list = columns.map(quoteIdent).join(', ');
  const quoted = quoteIdent(table);
  return `INSERT INTO ${quoted} (${list}) SELECT ${list} FROM jsonb_populate_recordset(NULL::${quoted}, $1::jsonb)`;
}

type Queryable = {
  query(text: string, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
};

type Connectable = Queryable & {
  connect(): Promise<{ query: Queryable['query']; release(): void }>;
};

type EventWriter = {
  record(event: { area: string; action: string; actor?: string | null; subject?: string | null; summary: string }): Promise<void>;
};

export type RestoreAccount = { username: string; passwordHash?: string };

export type RestoreOutcome =
  | { ok: true; restoredFrom: string; undoId: string }
  | { ok: false; status: number; code: string; message: string };

export type RestoreRefusal = { ok: false; status: number; code: string; message: string };

export type RestorePreview = {
  ok: true;
  valid: boolean;
  reason: string | null;
  createdAt: string | null;
  rows: Array<{ label: string; current: number; after: number }>;
  otherTablesDiffer: number;
};

export type RestoreRunner = {
  restore(input: { backupId: string; confirm: unknown; password: unknown; account: RestoreAccount }): Promise<RestoreOutcome>;
  undo(input: { account: RestoreAccount }): Promise<RestoreOutcome>;
  preview(backupId: string): Promise<RestorePreview | RestoreRefusal>;
  upload(buffer: Buffer): Promise<{ ok: true; item: BackupItemInfo } | RestoreRefusal>;
  importServerFile(name: unknown): Promise<{ ok: true; item: BackupItemInfo } | RestoreRefusal>;
};

// design 8.3: dong cua preview, dung thu tu va nhan nay.
const PREVIEW_ROWS: Array<{ table: string; label: string }> = [
  { table: 'declarations', label: 'Tờ khai' },
  { table: 'kpi_adjustments', label: 'Phiếu điểm' },
  { table: 'mst_assignments', label: 'MST đã gán' },
  { table: 'auth_accounts', label: 'Tài khoản' },
  { table: 'team_members', label: 'Nhân viên' },
  { table: 'teams', label: 'Tổ' },
  { table: 'kpi_rule_sets', label: 'Bộ quy tắc KPI' },
];
// Bang khong bao gio bi ghi de khi khoi phuc (T5) — lech so dong cua chung khong co nghia
// nen khong tinh vao otherTablesDiffer (quyet dinh C2 ghi tai progress).
const NOT_RESTORED_TABLES = new Set(['system_events', 'access_machines', 'access_daily', 'auth_sessions']);

function refuse(status: number, code: keyof typeof MESSAGES): RestoreOutcome {
  return { ok: false, status, code, message: MESSAGES[code] };
}

export function createRestoreRunner(options: {
  pool: Connectable;
  events: EventWriter;
  lock: BackupLock;
  maintenance: MaintenanceFlag;
  schemaVersion: () => Promise<number>;
  runPrerestore: (actor: string) => Promise<{ id: string }>;
  reloadBlockedIps?: () => Promise<void> | void;
  now?: () => Date;
}): RestoreRunner {
  const now = options.now ?? (() => new Date());

  // Buoc 1: doc + kiem file (id da qua BACKUP_ID_PATTERN o route).
  async function readFile(backupId: string): Promise<{ content: BackupFileContent } | RestoreOutcome> {
    const settings = await readBackupSettings(options.pool);
    const filePath = backupFilePath(resolveBackupDirectory(settings), backupId);
    if (!filePath || !fs.existsSync(filePath)) {
      return refuse(404, 'not_found');
    }
    try {
      return { content: readBackupBuffer(fs.readFileSync(filePath)) };
    } catch (error) {
      if (error instanceof BackupInvalidError) {
        return refuse(400, 'backup_invalid');
      }
      throw error;
    }
  }

  async function run(input: {
    backupId: string;
    account: RestoreAccount;
    check?: () => Promise<RestoreOutcome | null>;
    mode: 'restore' | 'undo';
  }): Promise<RestoreOutcome> {
    const read = await readFile(input.backupId);
    if (!('content' in read)) {
      return read;
    }
    // Buoc 2: cung schema version.
    if (read.content.header.schemaVersion !== (await options.schemaVersion())) {
      return refuse(409, 'backup_version');
    }
    // Buoc 3 (route restore; undo bo qua).
    const refused = input.check ? await input.check() : null;
    if (refused) {
      return refused;
    }
    if (!options.lock.tryAcquire()) {
      return refuse(409, 'backup_busy');
    }
    try {
      // Buoc 4: khong co lot nhap dang chay.
      const importJobs = await options.pool.query(IMPORT_RUNNING_SQL);
      if (Number(importJobs.rows[0]?.n ?? 0) > 0) {
        return refuse(409, 'import_running');
      }
      // Buoc 5: bat bao tri — tu day luon tat trong finally.
      options.maintenance.turnOn();
      // Buoc 6: ban truoc khi khoi phuc.
      let prerestoreId: string;
      try {
        prerestoreId = (await options.runPrerestore(input.account.username)).id;
      } catch {
        return refuse(500, 'prerestore_failed');
      }
      // Buoc 7: mot giao dich tren mot client, ke ca dau Hoan tac.
      const lastRestore =
        input.mode === 'undo'
          ? null
          : { at: now().toISOString(), backupId: input.backupId, undoId: prerestoreId, actor: input.account.username };
      try {
        await loadInTransaction(read.content, lastRestore);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        await options.events.record({
          area: 'backup',
          action: 'restore.failed',
          actor: input.account.username,
          subject: input.backupId,
          summary: `Khôi phục dữ liệu lỗi, dữ liệu giữ nguyên: ${reason}`,
        });
        return {
          ok: false,
          status: 500,
          code: error instanceof RestoreUnsupportedError ? 'restore_unsupported' : 'restore_failed',
          message: `Khôi phục lỗi nên dữ liệu được giữ nguyên như trước. Lý do: ${reason}`,
        };
      }
      // Buoc 8: sau commit — dau Hoan tac da nam trong giao dich buoc 7.
      try {
        await options.reloadBlockedIps?.();
      } catch (error) {
        console.error('restore: nap lai danh sach may chan loi', error);
      }
      await options.events.record(
        input.mode === 'undo'
          ? { area: 'backup', action: 'restore.undone', actor: input.account.username, subject: input.backupId, summary: 'Hoàn tác khôi phục' }
          : {
              area: 'backup',
              action: 'restored',
              actor: input.account.username,
              subject: input.backupId,
              summary: `Khôi phục dữ liệu về bản ${formatHmDdMmYyyy(new Date(read.content.header.createdAt))}`,
            },
      );
      return { ok: true, restoredFrom: input.backupId, undoId: prerestoreId };
    } finally {
      options.maintenance.turnOff();
      options.lock.release();
    }
  }

  async function restore(input: {
    backupId: string;
    confirm: unknown;
    password: unknown;
    account: RestoreAccount;
  }): Promise<RestoreOutcome> {
    return run({
      backupId: input.backupId,
      account: input.account,
      mode: 'restore',
      check: async () => {
        const confirm = typeof input.confirm === 'string' ? input.confirm.trim().toUpperCase() : '';
        if (confirm !== 'KHOI PHUC') {
          return refuse(400, 'confirm_required');
        }
        const password = typeof input.password === 'string' ? input.password : '';
        const hash = input.account.passwordHash ?? '';
        if (!password || !hash || !(await bcrypt.compare(password, hash))) {
          return refuse(403, 'wrong_password');
        }
        return null;
      },
    });
  }

  async function undo(input: { account: RestoreAccount }): Promise<RestoreOutcome> {
    const settings = await readBackupSettings(options.pool);
    if (!settings.lastRestore?.undoId) {
      return refuse(409, 'nothing_to_undo');
    }
    return run({ backupId: settings.lastRestore.undoId, account: input.account, mode: 'undo' });
  }

  // Buoc 7a-7h. Moi loi → ROLLBACK roi nem lai cho run() ghi restore.failed.
  function settingsWithLastRestore(
    keptSettings: unknown,
    lastRestore: BackupSettings['lastRestore'],
  ): BackupSettings {
    let document: Record<string, unknown> | null = null;
    if (typeof keptSettings === 'string') {
      try {
        document = JSON.parse(keptSettings) as Record<string, unknown>;
      } catch {
        document = null;
      }
    } else if (keptSettings && typeof keptSettings === 'object' && !Array.isArray(keptSettings)) {
      document = keptSettings as Record<string, unknown>;
    }
    return {
      enabled: typeof document?.enabled === 'boolean' ? document.enabled : DEFAULT_BACKUP_SETTINGS.enabled,
      time: typeof document?.time === 'string' ? document.time : DEFAULT_BACKUP_SETTINGS.time,
      keep: typeof document?.keep === 'number' ? document.keep : DEFAULT_BACKUP_SETTINGS.keep,
      directory: typeof document?.directory === 'string' ? document.directory : null,
      lastSchemaVersion: typeof document?.lastSchemaVersion === 'number' ? document.lastSchemaVersion : null,
      lastRestore,
    };
  }

  async function loadInTransaction(
    content: BackupFileContent,
    lastRestore: BackupSettings['lastRestore'],
  ): Promise<void> {
    const client = await options.pool.connect();
    try {
      await client.query('BEGIN');

      // 7a: bang, khoa ngoai, cot insert duoc, cot serial.
      const currentTables = (await client.query(LIST_TABLES_SQL)).rows.map((row) => String(row.table_name));
      const edges = (await client.query(FOREIGN_KEYS_SQL)).rows.map((row) => ({
        child: String(row.child),
        parent: String(row.parent),
      }));
      const columnsByTable = new Map<string, ColumnRow[]>();
      for (const row of (await client.query(COLUMNS_SQL)).rows as ColumnRow[]) {
        const list = columnsByTable.get(row.table_name) ?? [];
        list.push(row);
        columnsByTable.set(row.table_name, list);
      }

      // 7b: tap khoi phuc.
      const fileTables = content.tables.map((table) => table.name);
      const current = new Set(currentTables);
      const emptyNow: string[] = [];
      for (const table of ONLY_WHEN_EMPTY_TABLES) {
        if (current.has(table) && fileTables.includes(table)) {
          const probe = await client.query(`SELECT EXISTS (SELECT 1 FROM ${quoteIdent(table)}) AS has_rows`);
          if (!probe.rows[0]?.has_rows) {
            emptyNow.push(table);
          }
        }
      }
      const order = sortTablesByDependency(chooseRestoreSet({ fileTables, currentTables, emptyNow }), edges);

      // 7c: giu phien dang nhap + document cai dat sao luu hien tai.
      const keptSessions = current.has('auth_sessions')
        ? (JSON.parse(
            String((await client.query(KEPT_SESSIONS_SQL)).rows[0]?.rows_text ?? '[]'),
          ) as Array<Record<string, unknown>>)
        : [];
      const keptSettings = current.has('config_documents')
        ? (await client.query(READ_SETTINGS_ROW_SQL, [BACKUP_SETTINGS_KEY])).rows[0]?.document
        : undefined;

      // 7d: xoa — auth_sessions truoc, roi con truoc cha. Khong TRUNCATE (F20).
      if (current.has('auth_sessions')) {
        await client.query(`DELETE FROM ${quoteIdent('auth_sessions')}`);
      }
      for (const table of [...order].reverse()) {
        await client.query(`DELETE FROM ${quoteIdent(table)}`);
      }

      // 7e: chen cha truoc con, $1 = raw text nguyen van cua dong bang.
      const rawByTable = new Map(content.tables.map((table) => [table.name, table.rawText]));
      for (const table of order) {
        await client.query(buildInsertSql(table, insertableColumns(columnsByTable.get(table) ?? [])), [
          rawByTable.get(table) ?? '[]',
        ]);
      }

      // 7f: duoi sequence bang nextval, khong setval (F20).
      for (const table of order) {
        for (const column of columnsByTable.get(table) ?? []) {
          if (!String(column.column_default ?? '').startsWith('nextval(')) {
            continue;
          }
          const seq = (await client.query(SERIAL_SEQUENCE_SQL, [quoteIdent(table), column.column_name])).rows[0]?.seq;
          if (!seq) {
            continue;
          }
          const state = (
            await client.query(
              `SELECT (SELECT max(${quoteIdent(column.column_name)}) FROM ${quoteIdent(table)})::text AS max_value, ` +
                `last_value::text AS last_value, is_called FROM ${String(seq)}`,
            )
          ).rows[0];
          const needed = computeNextvalCount({
            max: state?.max_value == null ? null : Number(state.max_value),
            lastValue: Number(state?.last_value ?? 0),
            isCalled: state?.is_called === true,
          });
          if (needed > MAX_NEXTVAL_CALLS) {
            throw new RestoreUnsupportedError(`sequence ${String(seq)} can goi nextval ${needed} lan`);
          }
          if (needed > 0) {
            await client.query(
              `SELECT count(*) FROM (SELECT nextval($1::regclass) FROM generate_series(1, ${needed})) s`,
              [String(seq)],
            );
          }
        }
      }

      // 7g: dat lai document cai dat sao luu (khong bao gio khoi phuc), ghi dau Hoan tac
      // cung giao dich, roi chen lai phien cua tai khoan con active sau khi nap.
      if (order.includes('config_documents')) {
        if (keptSettings !== undefined) {
          await client.query(UPSERT_SETTINGS_ROW_SQL, [
            BACKUP_SETTINGS_KEY,
            typeof keptSettings === 'string' ? keptSettings : JSON.stringify(keptSettings),
          ]);
        } else {
          await client.query(DELETE_SETTINGS_ROW_SQL, [BACKUP_SETTINGS_KEY]);
        }
      }
      if (current.has('config_documents')) {
        await client.query(UPSERT_SETTINGS_ROW_SQL, [
          BACKUP_SETTINGS_KEY,
          JSON.stringify(settingsWithLastRestore(keptSettings, lastRestore)),
        ]);
      }
      if (keptSessions.length > 0 && current.has('auth_accounts')) {
        const active = new Set(
          (await client.query(ACTIVE_ACCOUNTS_SQL)).rows.map((row) => String(row.username).toLowerCase()),
        );
        const sessions = keptSessions.filter((session) => active.has(String(session.username ?? '').toLowerCase()));
        if (sessions.length > 0) {
          await client.query(buildInsertSql('auth_sessions', insertableColumns(columnsByTable.get('auth_sessions') ?? [])), [
            JSON.stringify(sessions),
          ]);
        }
      }

      // 7h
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
  }

  async function preview(backupId: string): Promise<RestorePreview | RestoreRefusal> {
    const read = await readFile(backupId);
    if (!('content' in read)) {
      if (read.ok === false && read.code === 'backup_invalid') {
        return { ok: true, valid: false, reason: read.message, createdAt: null, rows: [], otherTablesDiffer: 0 };
      }
      return read as RestoreRefusal;
    }
    const { header } = read.content;
    const versionOk = header.schemaVersion === (await options.schemaVersion());
    const existing = new Set((await options.pool.query(LIST_TABLES_SQL)).rows.map((row) => String(row.table_name)));
    const after = new Map(header.tables.map((table) => [table.name, Number(table.rows) || 0]));
    const countNow = async (table: string): Promise<number> =>
      existing.has(table)
        ? Number((await options.pool.query(`SELECT count(*)::int AS n FROM ${quoteIdent(table)}`)).rows[0]?.n ?? 0)
        : 0;

    const rows: RestorePreview['rows'] = [];
    for (const { table, label } of PREVIEW_ROWS) {
      rows.push({ label, current: await countNow(table), after: after.get(table) ?? 0 });
    }
    const labeled = new Set(PREVIEW_ROWS.map((row) => row.table));
    let otherTablesDiffer = 0;
    for (const [table, rowsAfter] of after) {
      if (labeled.has(table) || NOT_RESTORED_TABLES.has(table) || !existing.has(table)) {
        continue;
      }
      if ((await countNow(table)) !== rowsAfter) {
        otherTablesDiffer += 1;
      }
    }
    return {
      ok: true,
      valid: versionOk,
      reason: versionOk ? null : MESSAGES.backup_version,
      createdAt: header.createdAt,
      rows,
      otherTablesDiffer,
    };
  }

  // design 8.3 upload: kiem buoc 1-2 cua 8.4 roi luu thanh kind upload. Raw text cua tung
  // bang giu nguyen; chi header doi kind (sha256 chi tinh tren phan than nen van khop).
  async function upload(buffer: Buffer): Promise<{ ok: true; item: BackupItemInfo } | RestoreRefusal> {
    let content: BackupFileContent;
    try {
      content = readBackupBuffer(buffer);
    } catch (error) {
      if (error instanceof BackupInvalidError) {
        return refuse(400, 'backup_invalid') as RestoreRefusal;
      }
      throw error;
    }
    const schemaVersion = await options.schemaVersion();
    if (content.header.schemaVersion !== schemaVersion) {
      return refuse(409, 'backup_version') as RestoreRefusal;
    }
    const rowsOf = new Map(content.header.tables.map((table) => [table.name, Number(table.rows) || 0]));
    const stored = writeBackupBuffer({
      createdAt: content.header.createdAt,
      kind: 'upload',
      actor: content.header.actor,
      schemaVersion,
      tables: content.tables.map((table) => ({ ...table, rowCount: rowsOf.get(table.name) ?? 0 })),
    });
    const id = writeUniqueBackupFile(
      resolveBackupDirectory(await readBackupSettings(options.pool)),
      now(),
      'upload',
      stored,
    );
    return {
      ok: true,
      item: {
        id,
        createdAt: content.header.createdAt,
        kind: 'upload',
        actor: content.header.actor,
        sizeBytes: stored.length,
        rows: [...rowsOf.values()].reduce((total, value) => total + value, 0),
        schemaVersion,
        restorable: true,
      },
    };
  }

  async function importServerFile(name: unknown): Promise<{ ok: true; item: BackupItemInfo } | RestoreRefusal> {
    const fileName = typeof name === 'string' ? name.trim() : '';
    if (
      !fileName ||
      fileName !== path.basename(fileName) ||
      fileName.includes('..') ||
      fileName.includes('/') ||
      fileName.includes('\\') ||
      !fileName.toLowerCase().endsWith('.kpibak')
    ) {
      return refuse(400, 'import_name_invalid') as RestoreRefusal;
    }
    const directory = resolveBackupDirectory(await readBackupSettings(options.pool));
    const filePath = path.resolve(directory, fileName);
    if (!isDirectoryInsideRoot(filePath, directory) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      return refuse(404, 'import_missing') as RestoreRefusal;
    }
    const sizeBytes = fs.statSync(filePath).size;
    if (backupByteLimitStatus(sizeBytes, BACKUP_LARGE_IMPORT_MAX_BYTES) === 'too_large') {
      return refuse(413, 'import_too_large') as RestoreRefusal;
    }
    return upload(fs.readFileSync(filePath));
  }

  return { restore, undo, preview, upload, importServerFile };
}
