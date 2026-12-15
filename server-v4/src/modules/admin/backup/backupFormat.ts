// admin-area-upgrade C1 (design 8.1): dinh dang file .kpibak — thuan tuy, khong io.
//
// File = gzip cua van ban UTF-8 nhieu dong:
//   dong 1   header JSON (truong sha256 = hex sha256 cua TOAN BO phan sau dong 1)
//   moi dong {"table":"<ten>","rows":<raw text>} — raw text la chuoi postgres tra ve,
//            viet nguyen van vao file va trich nguyen van khi doc.
//
// Not-allowed cua design: JSON.parse phan rows text. So nguyen lon (bigint khai hai)
// khong bao gio di qua JS number nen giu nguyen tung chu so — test byte-identical
// cua C1 ghim dieu nay. Vi vay doc dong table bang quet chuoi thu cong:
// phan envelope {"table":"..." ,"rows": ... } do chinh ta viet nen biet chinh xac hinh dang.

import crypto from 'node:crypto';
import zlib from 'node:zlib';

export const BACKUP_ID_PATTERN = /^kpi-\d{8}-\d{6}-(auto|manual|prerestore|upgrade|upload)\.kpibak$/;

export const BACKUP_KINDS = ['auto', 'manual', 'prerestore', 'upgrade', 'upload'] as const;
export type BackupKind = (typeof BACKUP_KINDS)[number];

const KIND_LABELS: Record<BackupKind, string> = {
  auto: 'tự động',
  manual: 'thủ công',
  prerestore: 'trước khi khôi phục',
  upgrade: 'sau nâng cấp',
  upload: 'tải lên',
};

// design 6.1: {kiểu} trong cau su kien "Sao lưu {kiểu} xong, {dung lượng}".
export function kindLabelVi(kind: string): string {
  return KIND_LABELS[kind as BackupKind] ?? kind;
}

// design 10: Dates `HH:mm dd/mm/yyyy` — dung cho cau su kien backup/downloaded va
// backup/restored. Gio local cua server (khop voi timestamp trong ten file).
export function formatHmDdMmYyyy(date: Date): string {
  const hh = pad2(date.getHours());
  const mm = pad2(date.getMinutes());
  const dd = pad2(date.getDate());
  const mo = pad2(date.getMonth() + 1);
  return `${hh}:${mm} ${dd}/${mo}/${date.getFullYear()}`;
}

// design 10: Sizes: `4,2 MB`, `812 KB` — KB nguyen duoi 1 MB, MB mot so le dau phay.
export function formatSizeVi(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '0 KB';
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export function isValidBackupId(id: unknown): id is string {
  return typeof id === 'string' && BACKUP_ID_PATTERN.test(id);
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

// Ten file theo gio local cua server (design 8.1: "server local time").
export function buildBackupId(date: Date, kind: BackupKind): string {
  const ymd = `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`;
  const hms = `${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`;
  return `kpi-${ymd}-${hms}-${kind}.kpibak`;
}

export class BackupInvalidError extends Error {
  readonly code = 'backup_invalid';

  constructor(detail: string) {
    super(`backup_invalid: ${detail}`);
    this.name = 'BackupInvalidError';
  }
}

export type BackupTableInput = {
  name: string;
  rawText: string;
  rowCount: number;
};

export type BackupWriteInput = {
  createdAt: string;
  kind: BackupKind;
  actor: string | null;
  schemaVersion: number;
  tables: BackupTableInput[];
};

export type BackupHeader = {
  format: 'kpibak';
  version: 1;
  createdAt: string;
  kind: BackupKind;
  actor: string | null;
  schemaVersion: number;
  sha256: string;
  tables: Array<{ name: string; rows: number }>;
};

export type BackupFileContent = {
  header: BackupHeader;
  tables: Array<{ name: string; rawText: string }>;
};

function sha256Hex(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

// Noi dong table bang string concatenation — rawText nhom NGUYEN VAN nhu mot JSON value,
// khong stringify/parse giua chung.
function buildTableLine(name: string, rawText: string): string {
  return `{"table":${JSON.stringify(name)},"rows":${rawText}}`;
}

export function writeBackupBuffer(input: BackupWriteInput): Buffer {
  const body = input.tables.map((table) => buildTableLine(table.name, table.rawText)).join('\n');
  const header: BackupHeader = {
    format: 'kpibak',
    version: 1,
    createdAt: input.createdAt,
    kind: input.kind,
    actor: input.actor,
    schemaVersion: input.schemaVersion,
    sha256: sha256Hex(body),
    tables: input.tables.map((table) => ({ name: table.name, rows: table.rowCount })),
  };
  const text = `${JSON.stringify(header)}\n${body}`;
  return zlib.gzipSync(Buffer.from(text, 'utf8'));
}

// Quet mot JSON string token bat dau tai `start` (vi tri dau " mo).
// Tra ve [gia tri da unescape, vi tri sau dau " dong] hoac null khi khong hop le.
function scanJsonStringToken(line: string, start: number): [string, number] | null {
  if (line[start] !== '"') {
    return null;
  }
  let index = start + 1;
  while (index < line.length) {
    const ch = line[index];
    if (ch === '\\') {
      index += 2;
      continue;
    }
    if (ch === '"') {
      const token = line.slice(start, index + 1);
      try {
        return [JSON.parse(token) as string, index + 1];
      } catch {
        return null;
      }
    }
    index += 1;
  }
  return null;
}

const TABLE_LINE_PREFIX = '{"table":';
const ROWS_MARKER = ',"rows":';

// Trich raw text cua mot dong table ma khong he parse no — chi cat chuoi.
function parseTableLine(line: string): { name: string; rawText: string } {
  if (!line.startsWith(TABLE_LINE_PREFIX)) {
    throw new BackupInvalidError('dong table khong dung hinh dang');
  }
  const scanned = scanJsonStringToken(line, TABLE_LINE_PREFIX.length);
  if (!scanned) {
    throw new BackupInvalidError('ten bang trong dong table khong doc duoc');
  }
  const [name, afterName] = scanned;
  if (line.slice(afterName, afterName + ROWS_MARKER.length) !== ROWS_MARKER) {
    throw new BackupInvalidError('thieu marker ,"rows": trong dong table');
  }
  const rawStart = afterName + ROWS_MARKER.length;
  if (!line.endsWith('}') || rawStart > line.length - 1) {
    throw new BackupInvalidError('dong table khong ket thuc dung');
  }
  return { name, rawText: line.slice(rawStart, line.length - 1) };
}

// Buoc 1 cua 8.4: gunzip, dong 1 parse va co format/version dung, sha256 phan than khop.
export function readBackupBuffer(buffer: Buffer): BackupFileContent {
  let text: string;
  try {
    text = zlib.gunzipSync(buffer).toString('utf8');
  } catch {
    throw new BackupInvalidError('file khong phai gzip');
  }

  const newlineAt = text.indexOf('\n');
  if (newlineAt < 0) {
    throw new BackupInvalidError('file khong co dong header');
  }
  const headerLine = text.slice(0, newlineAt);
  const body = text.slice(newlineAt + 1);

  let header: BackupHeader;
  try {
    header = JSON.parse(headerLine) as BackupHeader;
  } catch {
    throw new BackupInvalidError('dong header khong phai JSON');
  }
  if (header?.format !== 'kpibak' || header?.version !== 1) {
    throw new BackupInvalidError('format/version khong dung');
  }
  if (sha256Hex(body) !== header.sha256) {
    throw new BackupInvalidError('sha256 khong khop — file da bi sua hoac hong');
  }

  const tables = body.length === 0 ? [] : body.split('\n').map((line) => parseTableLine(line));
  return { header, tables };
}
