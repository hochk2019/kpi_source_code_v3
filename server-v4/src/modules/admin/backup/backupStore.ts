// admin-area-upgrade C1 (design 8.1/8.2): backupStore — thu muc file, danh sach,
// prune va settings trong config_documents (khoa backup_settings_v1).
//
// Chi doc/ghi file bang id da qua BACKUP_ID_PATTERN (not-allowed cua design:
// "a path built from an unchecked id"). Moi ham nhan tham so dir/settings tuong minh
// de test chay tren thu muc tam — khong co bien module-level.

import fs from 'node:fs';
import path from 'node:path';

import { BACKUP_ID_PATTERN, buildBackupId, readBackupBuffer, type BackupKind } from './backupFormat.js';

export const BACKUP_SETTINGS_KEY = 'backup_settings_v1';

export type BackupSettings = {
  enabled: boolean;
  time: string;
  keep: number;
  directory: string | null;
  lastSchemaVersion: number | null;
  lastRestore: { at: string; backupId: string; undoId: string; actor: string | null } | null;
};

export const DEFAULT_BACKUP_SETTINGS: BackupSettings = {
  enabled: true,
  time: '03:00',
  keep: 14,
  directory: null,
  lastSchemaVersion: null,
  lastRestore: null,
};

type Queryable = {
  query(text: string, values?: unknown[]): Promise<{ rows: Array<Record<string, unknown>> }>;
};

// ---------------------------------------------------------------------------
// settings trong config_documents
// ---------------------------------------------------------------------------

const UPSERT_SETTINGS_SQL =
  'INSERT INTO config_documents (config_key, document) ' +
  'VALUES ($1, $2::jsonb) ' +
  'ON CONFLICT (config_key) DO UPDATE SET document = EXCLUDED.document';

const READ_SETTINGS_SQL = 'SELECT document FROM config_documents WHERE config_key = $1';

function parseDocument(raw: unknown): Record<string, unknown> | null {
  let document = raw;
  if (typeof document === 'string') {
    try {
      document = JSON.parse(document);
    } catch {
      return null;
    }
  }
  if (!document || typeof document !== 'object' || Array.isArray(document)) {
    return null;
  }
  return document as Record<string, unknown>;
}

// Merge len default: document cu thieu truong (hoac he thong moi chua co document)
// van day du hinh dang design 8.1.
export async function readBackupSettings(pool: Queryable): Promise<BackupSettings> {
  const result = await pool.query(READ_SETTINGS_SQL, [BACKUP_SETTINGS_KEY]);
  const document = result.rows.length > 0 ? parseDocument(result.rows[0]?.document) : null;
  if (!document) {
    return { ...DEFAULT_BACKUP_SETTINGS };
  }
  return {
    enabled: typeof document.enabled === 'boolean' ? document.enabled : DEFAULT_BACKUP_SETTINGS.enabled,
    time: typeof document.time === 'string' ? document.time : DEFAULT_BACKUP_SETTINGS.time,
    keep: typeof document.keep === 'number' ? document.keep : DEFAULT_BACKUP_SETTINGS.keep,
    directory: typeof document.directory === 'string' ? document.directory : null,
    lastSchemaVersion: typeof document.lastSchemaVersion === 'number' ? document.lastSchemaVersion : null,
    lastRestore:
      document.lastRestore && typeof document.lastRestore === 'object'
        ? (document.lastRestore as BackupSettings['lastRestore'])
        : null,
  };
}

export async function writeBackupSettings(pool: Queryable, settings: BackupSettings): Promise<void> {
  await pool.query(UPSERT_SETTINGS_SQL, [BACKUP_SETTINGS_KEY, JSON.stringify(settings)]);
}

// ---------------------------------------------------------------------------
// thu muc
// ---------------------------------------------------------------------------

export function isDockerBackupRuntime(
  env: Record<string, string | undefined> = process.env,
): boolean {
  const flag = String(env.KPI_DOCKER ?? '')
    .trim()
    .toLowerCase();
  if (flag === '1' || flag === 'true' || flag === 'yes') {
    return true;
  }
  try {
    return fs.existsSync('/.dockerenv');
  } catch {
    return false;
  }
}

// Volume Docker: KPI_BACKUP_DIR (compose gan /app/backups), khong thi /app/backups.
export function dockerBackupVolumeRoot(
  env: Record<string, string | undefined> = process.env,
): string | null {
  if (!isDockerBackupRuntime(env)) {
    return null;
  }
  const fromEnv = typeof env.KPI_BACKUP_DIR === 'string' ? env.KPI_BACKUP_DIR.trim() : '';
  return path.resolve(fromEnv || '/app/backups');
}

function realPathOrResolved(target: string): string {
  const resolved = path.resolve(target);
  try {
    return fs.realpathSync(resolved);
  } catch {
    const parent = path.dirname(resolved);
    try {
      return path.join(fs.realpathSync(parent), path.basename(resolved));
    } catch {
      return resolved;
    }
  }
}

// Duong that (theo symlink/junction) phai nam trong goc volume, ke ca chinh goc.
export function isDirectoryInsideRoot(candidate: string, root: string): boolean {
  const realRoot = realPathOrResolved(root);
  const realCandidate = realPathOrResolved(candidate);
  const relative = path.relative(realRoot, realCandidate);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

export function isAllowedDockerBackupDirectory(
  candidate: string,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const root = dockerBackupVolumeRoot(env);
  if (!root) {
    return true;
  }
  return isDirectoryInsideRoot(candidate, root);
}

// design 8.1: settings.directory, else env KPI_BACKUP_DIR, else <cwd>/data/backups-v4.
// Docker: settings.directory chi duoc dung khi duong that nam trong volume.
export function resolveBackupDirectory(
  settings: { directory?: string | null },
  env: Record<string, string | undefined> = process.env,
  cwd: string = process.cwd(),
): string {
  const dockerRoot = dockerBackupVolumeRoot(env);
  const fromSettings = typeof settings.directory === 'string' ? settings.directory.trim() : '';
  if (dockerRoot) {
    if (fromSettings && isDirectoryInsideRoot(fromSettings, dockerRoot)) {
      return path.resolve(fromSettings);
    }
    return dockerRoot;
  }
  if (fromSettings) {
    return fromSettings;
  }
  const fromEnv = typeof env.KPI_BACKUP_DIR === 'string' ? env.KPI_BACKUP_DIR.trim() : '';
  if (fromEnv) {
    return fromEnv;
  }
  return path.join(cwd, 'data', 'backups-v4');
}

// Tao thu muc khi thieu (design 8.1: "created when missing").
export function ensureBackupDirectory(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

// design 8.3: thu muc hop le = ghi va xoa duoc mot file thu.
export async function probeDirectoryWritable(dir: string): Promise<boolean> {
  const probeName = path.join(dir, `.probe-${process.pid}-${Date.now()}`);
  try {
    await fs.promises.writeFile(probeName, 'probe');
    await fs.promises.unlink(probeName);
    return true;
  } catch {
    try {
      await fs.promises.unlink(probeName);
    } catch {
      // probe chua tung duoc tao — bo qua.
    }
    return false;
  }
}

// ---------------------------------------------------------------------------
// danh sach file
// ---------------------------------------------------------------------------

export type BackupItemInfo = {
  id: string;
  createdAt: string | null;
  kind: BackupKind | null;
  actor: string | null;
  sizeBytes: number;
  rows: number | null;
  schemaVersion: number | null;
  restorable: boolean;
};

function kindOfId(id: string): BackupKind | null {
  const match = /-(auto|manual|prerestore|upgrade|upload)\.kpibak$/.exec(id);
  return match ? (match[1] as BackupKind) : null;
}

// Timestamp trong ten file la gio local cua server luc tao — doc lai thanh ISO local.
function createdAtFromId(id: string): string | null {
  const match = /^kpi-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})(\d{3})?-/.exec(id);
  if (!match) {
    return null;
  }
  const [, year, month, day, hour, minute, second, millis] = match;
  const date = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hour),
    Number(minute),
    Number(second),
    millis ? Number(millis) : 0,
  );
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function safeReadHeader(filePath: string) {
  try {
    return readBackupBuffer(fs.readFileSync(filePath)).header;
  } catch {
    return null;
  }
}

// Liet ke file .kpibak hop le-ten trong thu muc, moi nhat truoc (design 8.3).
// File hong (khong doc duoc header) van hien: restorable false, rows/schemaVersion null
// de nguoi quan tri nhin thay ma don dep — quyet dinh ghi tai C1 progress.
export function listBackupItems(dir: string, currentSchemaVersion: number): BackupItemInfo[] {
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }

  const items: BackupItemInfo[] = [];
  for (const name of names) {
    if (!BACKUP_ID_PATTERN.test(name)) {
      continue;
    }
    const filePath = path.join(dir, name);
    let sizeBytes = 0;
    try {
      sizeBytes = fs.statSync(filePath).size;
    } catch {
      continue;
    }
    const header = safeReadHeader(filePath);
    items.push({
      id: name,
      createdAt: header?.createdAt ?? createdAtFromId(name),
      kind: header?.kind ?? kindOfId(name),
      actor: header?.actor ?? null,
      sizeBytes,
      rows: header ? header.tables.reduce((total, table) => total + (table.rows ?? 0), 0) : null,
      schemaVersion: header?.schemaVersion ?? null,
      restorable: header != null && header.schemaVersion === currentSchemaVersion,
    });
  }

  // Ten file zero-padded theo thoi gian nen sort chuoi giam dan = moi nhat truoc.
  items.sort((a, b) => (a.id < b.id ? 1 : -1));
  return items;
}

// ---------------------------------------------------------------------------
// prune (design 8.2)
// ---------------------------------------------------------------------------

const PRUNE_KEEP: Array<{ kind: BackupKind; count: number }> = [
  { kind: 'auto', count: 0 }, // count thay bang tham so keep cua settings
  { kind: 'prerestore', count: 5 },
  { kind: 'upgrade', count: 3 },
];

// Giu `keep` file auto moi nhat, 5 prerestore moi nhat, 3 upgrade moi nhat;
// manual va upload khong bao gio bi xoa. Tra ve id da xoa.
export function pruneBackups(dir: string, keep: number): { deleted: string[] } {
  let names: string[];
  try {
    names = fs.readdirSync(dir).filter((name) => BACKUP_ID_PATTERN.test(name));
  } catch {
    return { deleted: [] };
  }

  const deleted: string[] = [];
  for (const rule of PRUNE_KEEP) {
    const limit = rule.kind === 'auto' ? keep : rule.count;
    const ofKind = names
      .filter((name) => name.endsWith(`-${rule.kind}.kpibak`))
      .sort()
      .reverse(); // moi nhat truoc
    for (const name of ofKind.slice(limit)) {
      try {
        fs.unlinkSync(path.join(dir, name));
        deleted.push(name);
      } catch {
        // File da bien mat hoac dang bi giu — bo qua, prune khong bao gio lam backup loi.
      }
    }
  }
  return { deleted };
}

// ---------------------------------------------------------------------------
// doc/ghi file theo id da kiem chung
// ---------------------------------------------------------------------------

export function backupFilePath(dir: string, id: string): string | null {
  if (!BACKUP_ID_PATTERN.test(id)) {
    return null;
  }
  return path.join(dir, id);
}

export class BackupFileExistsError extends Error {
  readonly code = 'backup_exists';

  constructor(id: string) {
    super(`Bản sao lưu ${id} đã tồn tại. Không ghi đè bản trước.`);
    this.name = 'BackupFileExistsError';
  }
}

export function writeBackupFile(dir: string, id: string, buffer: Buffer): void {
  const filePath = backupFilePath(dir, id);
  if (!filePath) {
    throw new Error(`invalid backup id: ${id}`);
  }
  ensureBackupDirectory(dir);
  try {
    fs.writeFileSync(filePath, buffer, { flag: 'wx' });
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? String((error as { code?: unknown }).code) : '';
    if (code === 'EEXIST') {
      throw new BackupFileExistsError(id);
    }
    throw error;
  }
}

// Ghi file voi id duy nhat: neu trung mili giay thi tang moc thoi gian roi thu lai.
export function writeUniqueBackupFile(dir: string, date: Date, kind: BackupKind, buffer: Buffer): string {
  ensureBackupDirectory(dir);
  for (let offset = 0; offset < 2000; offset += 1) {
    const stamp = new Date(date.getTime() + offset);
    const id = buildBackupId(stamp, kind);
    try {
      writeBackupFile(dir, id, buffer);
      return id;
    } catch (error) {
      if (error instanceof BackupFileExistsError) {
        continue;
      }
      throw error;
    }
  }
  throw new Error('Không tạo được tên bản sao lưu duy nhất.');
}

// ---------------------------------------------------------------------------
// validators cho PUT settings (design 8.3)
// ---------------------------------------------------------------------------

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidBackupTime(time: unknown): time is string {
  return typeof time === 'string' && TIME_PATTERN.test(time);
}

const KEEP_CHOICES = [7, 14, 30, 60];

export function isValidKeepCount(keep: unknown): keep is number {
  return typeof keep === 'number' && KEEP_CHOICES.includes(keep);
}
