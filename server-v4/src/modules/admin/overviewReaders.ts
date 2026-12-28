// admin-area-upgrade B4 (design 5.1/5.2): readers SQL that cho overview va todo rules.
// Cac bang nho (auth_accounts, team_members) duoc loc o JS de test duoc behavior
// ma khong can DB that; cac truy van join/cua so phuc tap giu o SQL voi tham so
// thoi diem inject duoc (vietnamToday/now) de test pin duoc tham so.

import type { Queryable } from './logSources/index.js';
import { CURRENT_MST_ROLES_SQL } from '../mst-assignments/postgresMstPeriodsReader.js';
import { computeNextRunAt } from './backup/backupSchedule.js';
import { BACKUP_SETTINGS_KEY } from './backup/backupStore.js';

const DAY_MS = 24 * 60 * 60 * 1000;
export const STALE_ACCOUNT_THRESHOLD_DAYS = 90;

type TimeOpts = {
  now?: () => number;
  vietnamToday?: () => string;
};

function asTime(value: unknown): number | null {
  if (value == null) {
    return null;
  }
  if (value instanceof Date) {
    return value.getTime();
  }
  const parsed = Date.parse(`${value}`);
  return Number.isNaN(parsed) ? null : parsed;
}

function asCount(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

// ---------------------------------------------------------------------------
// design 5.2 rule 10: tai khoan active co lan dang nhap cuoi (hoac ngay tao neu
// chua tung dang nhap) tu 90 ngay tro len.
// ---------------------------------------------------------------------------

const READ_ACTIVE_ACCOUNTS_STALE_SQL =
  'SELECT username, last_login_at, created_at FROM auth_accounts ' +
  "WHERE status = 'active' ORDER BY username ASC";

export async function listStaleAccounts(pool: Queryable, opts: TimeOpts = {}): Promise<string[]> {
  const now = opts.now ? opts.now() : Date.now();
  const result = await pool.query(READ_ACTIVE_ACCOUNTS_STALE_SQL);
  const stale: string[] = [];
  for (const row of result.rows ?? []) {
    const reference = asTime(row.last_login_at) ?? asTime(row.created_at);
    if (reference == null) {
      continue;
    }
    if (now - reference >= STALE_ACCOUNT_THRESHOLD_DAYS * DAY_MS) {
      stale.push(`${row.username ?? ''}`);
    }
  }
  return stale.filter(Boolean);
}

// ---------------------------------------------------------------------------
// design 5.2 rule 9: tai khoan active gan nhan vien da nghi (left_on khong sau
// hom nay theo gio Viet Nam). auth_accounts.member_id tro team_members.legacy_member_id.
// ---------------------------------------------------------------------------

const READ_ACTIVE_ACCOUNTS_WITH_LEFT_ON_SQL =
  'SELECT a.username AS username, tm.left_on::text AS left_on ' +
  'FROM auth_accounts a ' +
  'JOIN team_members tm ON tm.legacy_member_id = a.member_id ' +
  "WHERE a.status = 'active' AND tm.left_on IS NOT NULL " +
  'ORDER BY a.username ASC';

export async function listDepartedAccounts(pool: Queryable, opts: TimeOpts = {}): Promise<string[]> {
  const today = opts.vietnamToday ? opts.vietnamToday() : new Date().toISOString().slice(0, 10);
  const result = await pool.query(READ_ACTIVE_ACCOUNTS_WITH_LEFT_ON_SQL);
  const departed: string[] = [];
  for (const row of result.rows ?? []) {
    const leftOn = `${row.left_on ?? ''}`.slice(0, 10);
    if (leftOn && leftOn <= today) {
      departed.push(`${row.username ?? ''}`);
    }
  }
  return departed.filter(Boolean);
}

// ---------------------------------------------------------------------------
// design 5.2 rule 8: nhan vien dang trong to (team_memberships.valid_during chua
// hom nay) ma khong co tai khoan active/locked nao gan member_id tuong ung.
// ---------------------------------------------------------------------------

const READ_STAFF_WITHOUT_ACCOUNT_SQL =
  'SELECT DISTINCT m.full_name AS full_name ' +
  'FROM team_memberships ms ' +
  'JOIN team_members m ON m.id = ms.member_id ' +
  'WHERE ms.valid_during @> $1::date ' +
  'AND NOT EXISTS ( ' +
  '  SELECT 1 FROM auth_accounts a ' +
  "  WHERE a.member_id = m.legacy_member_id AND a.status IN ('active', 'locked') " +
  ') ' +
  'ORDER BY m.full_name ASC';

export async function listStaffWithoutAccount(pool: Queryable, opts: TimeOpts = {}): Promise<string[]> {
  const today = opts.vietnamToday ? opts.vietnamToday() : new Date().toISOString().slice(0, 10);
  const result = await pool.query(READ_STAFF_WITHOUT_ACCOUNT_SQL, [today]);
  const names: string[] = [];
  for (const row of result.rows ?? []) {
    const name = `${row.full_name ?? ''}`.trim();
    if (name && !names.includes(name)) {
      names.push(name);
    }
  }
  return names;
}

// ---------------------------------------------------------------------------
// design 5.2 rule 11: cap (ip, tai khoan) co login.ok trong 24h qua, khong co
// login.ok nao truoc do, va co it nhat mot login.ok khac tu ip khac hoac cua
// tai khoan khac. Dang nhap dau tien cua mot tai khoan moi khong tinh.
// ---------------------------------------------------------------------------

const READ_NEW_MACHINE_LOGINS_SQL =
  'SELECT e.actor_username AS actor_username, e.ip AS ip, e.machine_name AS machine_name ' +
  'FROM system_events e ' +
  "WHERE e.area = 'auth' AND e.action = 'login.ok' " +
  '  AND e.occurred_at >= $1 ' +
  '  AND e.actor_username IS NOT NULL AND e.ip IS NOT NULL ' +
  '  AND NOT EXISTS ( ' +
  '    SELECT 1 FROM system_events older ' +
  "    WHERE older.area = 'auth' AND older.action = 'login.ok' " +
  '      AND older.actor_username = e.actor_username AND older.ip = e.ip ' +
  '      AND older.occurred_at < e.occurred_at ' +
  '  ) ' +
  '  AND EXISTS ( ' +
  '    SELECT 1 FROM system_events other ' +
  "    WHERE other.area = 'auth' AND other.action = 'login.ok' " +
  '      AND other.actor_username = e.actor_username ' +
  '      AND other.occurred_at < e.occurred_at ' +
  '  ) ' +
  'ORDER BY e.occurred_at DESC';

export type NewMachineLogin = { ip: string; username: string; machineName: string | null };

export async function listNewMachineLogins(pool: Queryable, opts: TimeOpts = {}): Promise<NewMachineLogin[]> {
  const now = opts.now ? opts.now() : Date.now();
  const cutoff = new Date(now - DAY_MS).toISOString();
  const result = await pool.query(READ_NEW_MACHINE_LOGINS_SQL, [cutoff]);
  const seen = new Set<string>();
  const items: NewMachineLogin[] = [];
  for (const row of result.rows ?? []) {
    const username = `${row.actor_username ?? ''}`;
    const ip = `${row.ip ?? ''}`;
    if (!username || !ip) {
      continue;
    }
    const key = `${ip}|${username}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    items.push({
      ip,
      username,
      machineName: row.machine_name ? `${row.machine_name}` : null,
    });
  }
  return items;
}

// ---------------------------------------------------------------------------
// Cac bo dem todo (design 5.2 rows 3-6).
// ---------------------------------------------------------------------------

export async function countDeclarationsWithoutStaff(pool: Queryable): Promise<number> {
  const result = await pool.query(
    'SELECT count(*) AS n FROM declarations ' +
      'WHERE deleted_at IS NULL AND (staff_name_snapshot IS NULL OR btrim(staff_name_snapshot) = \'\')',
  );
  return asCount(result.rows?.[0]?.n);
}

export async function countPendingSlips(pool: Queryable): Promise<number> {
  const result = await pool.query(
    "SELECT count(*) AS n FROM kpi_adjustments WHERE status = 'pending' AND deleted_at IS NULL",
  );
  return asCount(result.rows?.[0]?.n);
}

export async function countDuplicateDeclarationGroups(pool: Queryable): Promise<number> {
  const result = await pool.query(
    'SELECT count(*) AS n FROM ( ' +
      '  SELECT declaration_no FROM declarations ' +
      '  WHERE deleted_at IS NULL AND declaration_no IS NOT NULL AND declaration_no <> \'\' ' +
      '  GROUP BY declaration_no HAVING count(*) > 1 ' +
      ') dup',
  );
  return asCount(result.rows?.[0]?.n);
}

export async function countUnassignedMst(pool: Queryable): Promise<number> {
  const result = await pool.query(
    `SELECT count(*) AS n FROM mst_assignments ma
      LEFT JOIN (${CURRENT_MST_ROLES_SQL}) r ON r.tax_code = ma.tax_code
      WHERE (import_member_id IS NULL OR import_member_id = '')
        AND (export_member_id IS NULL OR export_member_id = '')
        AND r.service_only IS NOT TRUE`,
  );
  return asCount(result.rows?.[0]?.n);
}

export async function countServiceDeclarations(pool: Queryable): Promise<number> {
  const result = await pool.query(`
    SELECT count(*) AS service_review_count FROM (${CURRENT_MST_ROLES_SQL}) r
    WHERE r.service_only
      AND EXISTS (SELECT 1 FROM declarations d WHERE d.tax_code = r.tax_code AND d.deleted_at IS NULL)
      AND (EXISTS (SELECT 1 FROM mst_assignments m WHERE m.tax_code = r.tax_code)
        OR EXISTS (SELECT 1 FROM service_customers s WHERE s.tax_code = r.tax_code)
        OR EXISTS (SELECT 1 FROM customs_agencies a WHERE a.tax_code = r.tax_code))`);
  return asCount(result.rows?.[0]?.service_review_count);
}

// ---------------------------------------------------------------------------
// counts cua overview shape 5.1. Quyet dinh ngu nghia (ghi so trong progress.md):
// declarations/slips khong tinh dong xoa mem; staff tinh team_members.active = 1
// trong snapshot_key 'active' (cng-gtdy.13: thieu loc snapshot dem ca dong snapshot cu);
// mstAssignments tinh moi dong phan cong.
// ---------------------------------------------------------------------------

const READ_COUNTS_SQL =
  'SELECT ' +
  '(SELECT count(*) FROM declarations WHERE deleted_at IS NULL) AS declarations, ' +
  '(SELECT count(*) FROM kpi_adjustments WHERE deleted_at IS NULL) AS slips, ' +
  '(SELECT count(*) FROM mst_assignments) AS mstassignments, ' +
  "(SELECT count(*) FROM team_members WHERE snapshot_key = 'active' AND active = 1) AS staff, " +
  "(SELECT count(*) FROM auth_accounts WHERE status = 'active') AS accountsactive, " +
  "(SELECT count(*) FROM auth_accounts WHERE status = 'locked') AS accountslocked";

export type OverviewCounts = {
  declarations: number;
  slips: number;
  mstAssignments: number;
  staff: number;
  accountsActive: number;
  accountsLocked: number;
};

export function createCountsReader(pool: Queryable): () => Promise<OverviewCounts> {
  return async () => {
    const result = await pool.query(READ_COUNTS_SQL);
    const row = result.rows?.[0] ?? {};
    return {
      declarations: asCount(row.declarations),
      slips: asCount(row.slips),
      mstAssignments: asCount(row.mstassignments),
      staff: asCount(row.staff),
      accountsActive: asCount(row.accountsactive),
      accountsLocked: asCount(row.accountslocked),
    };
  };
}

// ---------------------------------------------------------------------------
// activityToday: dem su kien system_events ke tu nua dem gio Viet Nam va so
// tai khoan khac nhau gay ra chung.
// ---------------------------------------------------------------------------

const READ_ACTIVITY_TODAY_SQL =
  'SELECT count(*) AS events, count(DISTINCT actor_username) AS actors FROM system_events ' +
  'WHERE occurred_at >= ($1::date::timestamp AT TIME ZONE \'Asia/Ho_Chi_Minh\')';

export async function readActivityToday(
  pool: Queryable,
  opts: TimeOpts = {},
): Promise<{ events: number; actors: number }> {
  const today = opts.vietnamToday ? opts.vietnamToday() : new Date().toISOString().slice(0, 10);
  const result = await pool.query(READ_ACTIVITY_TODAY_SQL, [today]);
  const row = result.rows?.[0] ?? {};
  return { events: asCount(row.events), actors: asCount(row.actors) };
}

// ---------------------------------------------------------------------------
// recentImports: 5 lan nhap gan nhat (file Excel hoac dong bo ECUS), cung ngu
// nghia voi jobSource cua B2.
// ---------------------------------------------------------------------------

const READ_RECENT_IMPORTS_SQL =
  'SELECT id, status, actor, source, file_name, started_at, finished_at, updated_at, result_jsonb, error_jsonb ' +
  'FROM import_jobs ' +
  'ORDER BY COALESCE(finished_at, updated_at, started_at) DESC ' +
  'LIMIT 5';

export type RecentImportItem = {
  at: string;
  source: 'file' | 'ecus';
  actor: string;
  summary: string;
  failed: boolean;
};

function importSummary(row: Record<string, unknown>): string {
  const source = row.source === 'ecus' ? 'ecus' : 'file';
  const failed = row.status === 'failed';
  if (failed) {
    return source === 'ecus' ? 'Đồng bộ ECUS lỗi' : 'Nhập file lỗi';
  }
  const result = (row.result_jsonb ?? null) as Record<string, unknown> | null;
  const imported = asCount(result?.imported ?? result?.inserted);
  const updated = asCount(result?.updated);
  if (source === 'ecus') {
    return `Đồng bộ ECUS: thêm ${imported}, cập nhật ${updated}`;
  }
  const fileName = row.file_name ? `${row.file_name}` : '';
  return `Nhập file ${fileName}: thêm ${imported}, cập nhật ${updated}`;
}

export function createRecentImportsReader(pool: Queryable): () => Promise<RecentImportItem[]> {
  return async () => {
    const result = await pool.query(READ_RECENT_IMPORTS_SQL);
    const items: RecentImportItem[] = [];
    for (const row of result.rows ?? []) {
      const at = asTime(row.finished_at) ?? asTime(row.updated_at) ?? asTime(row.started_at);
      if (at == null) {
        continue;
      }
      items.push({
        at: new Date(at).toISOString(),
        source: row.source === 'ecus' ? 'ecus' : 'file',
        actor: row.actor ? `${row.actor}` : 'Hệ thống',
        summary: importSummary(row),
        failed: row.status === 'failed',
      });
    }
    return items;
  };
}

// ---------------------------------------------------------------------------
// database stats: latency do bang SELECT 1, dung luong pg_database_size, phien
// ban cau truc = max(version) chua rolled back trong _migrations.
// ---------------------------------------------------------------------------

const READ_DB_SIZE_AND_VERSION_SQL =
  'SELECT pg_database_size(current_database()) AS size_bytes, ' +
  '(SELECT COALESCE(max(version), 0) FROM _migrations WHERE rolled_back IS NOT TRUE) AS schema_version';

export type DatabaseStats = {
  ok: boolean;
  latencyMs: number;
  sizeBytes: number;
  schemaVersion: number;
};

export function createDatabaseStatsReader(
  pool: Queryable,
  opts: TimeOpts = {},
): () => Promise<DatabaseStats> {
  const nowFn = opts.now ?? (() => Date.now());
  return async () => {
    const started = nowFn();
    await pool.query('SELECT 1');
    const latencyMs = Math.max(0, Math.round(nowFn() - started));
    const result = await pool.query(READ_DB_SIZE_AND_VERSION_SQL);
    const row = result.rows?.[0] ?? {};
    return {
      ok: true,
      latencyMs,
      sizeBytes: asCount(row.size_bytes),
      schemaVersion: asCount(row.schema_version),
    };
  };
}

// G2 (R6.4, design 5.1 backup, 5.2 row 2): trang thai sao luu cho o "Ban sao luu gan nhat"
// va rule backup-stale. Nguon: document cai dat (bat/tat, gio chay, moc doi cai dat) va cac
// su kien backup/created, backup/failed ma backupWriter ghi (nhat ky giu mai nen du lich su).
export type BackupStatus = {
  enabled: boolean;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastError: string | null;
  nextRunAt: string | null;
  settingsChangedAt: string | null;
};

const READ_BACKUP_STATUS_SQL =
  'SELECT ' +
  '(SELECT document FROM config_documents WHERE config_key = $1) AS document, ' +
  '(SELECT updated_at FROM config_documents WHERE config_key = $1) AS settings_at, ' +
  "(SELECT max(occurred_at) FROM system_events WHERE area = 'backup' AND action = 'created') AS last_success, " +
  "(SELECT occurred_at FROM system_events WHERE area = 'backup' AND action = 'failed' ORDER BY occurred_at DESC, id DESC LIMIT 1) AS last_failure, " +
  "(SELECT summary FROM system_events WHERE area = 'backup' AND action = 'failed' ORDER BY occurred_at DESC, id DESC LIMIT 1) AS last_failure_summary";

function asIso(value: unknown): string | null {
  const time = asTime(value);
  return time === null ? null : new Date(time).toISOString();
}

function asDocument(raw: unknown): Record<string, unknown> | null {
  let value = raw;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

export function createBackupStatusReader(pool: Queryable, opts: TimeOpts = {}): () => Promise<BackupStatus> {
  return async () => {
    const result = await pool.query(READ_BACKUP_STATUS_SQL, [BACKUP_SETTINGS_KEY]);
    const row = (result.rows[0] ?? {}) as Record<string, unknown>;
    const document = asDocument(row.document);
    // design 8.1: chua co document = cai dat mac dinh (bat, 03:00).
    const enabled = typeof document?.enabled === 'boolean' ? document.enabled : true;
    const time = typeof document?.time === 'string' ? document.time : '03:00';
    const lastSuccessAt = asIso(row.last_success);
    const lastFailureAt = asIso(row.last_failure);
    const failureIsNewer =
      lastFailureAt !== null && (lastSuccessAt === null || Date.parse(lastFailureAt) > Date.parse(lastSuccessAt));
    // Cau su kien: "Sao lưu {kiểu} lỗi: {lý do}" (design 6.1) — ly do la phan sau "lỗi: ".
    const summary = typeof row.last_failure_summary === 'string' ? row.last_failure_summary : '';
    const marker = summary.indexOf('lỗi: ');
    const reason = marker >= 0 ? summary.slice(marker + 'lỗi: '.length).trim() : summary.trim();
    const now = new Date((opts.now ?? (() => Date.now()))());
    return {
      enabled,
      lastSuccessAt,
      lastFailureAt,
      lastError: failureIsNewer && reason ? reason : null,
      nextRunAt: enabled ? computeNextRunAt(time, now) : null,
      settingsChangedAt: document ? asIso(row.settings_at) : null,
    };
  };
}
