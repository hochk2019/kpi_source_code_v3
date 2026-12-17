import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const SEALED_PREFIX = 'enc:v1:';

let cachedKey: Buffer | null = null;

export function resetSecretBoxForTests(): void {
  cachedKey = null;
}

export function isSealedSecret(value: unknown): boolean {
  return typeof value === 'string' && value.startsWith(SEALED_PREFIX);
}

export function sealSecret(plain: string): string {
  if (plain === '') {
    return '';
  }
  if (isSealedSecret(plain)) {
    return plain;
  }

  const key = loadKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${SEALED_PREFIX}${iv.toString('base64url')}.${tag.toString('base64url')}.${ciphertext.toString('base64url')}`;
}

export function openSecret(
  value: string,
): { ok: true; value: string } | { ok: false; reason: 'bad_key' | 'malformed' } {
  if (!value.startsWith(SEALED_PREFIX)) {
    return { ok: true, value };
  }

  const parsed = parseSealedPayload(value);
  if (!parsed) {
    return { ok: false, reason: 'malformed' };
  }

  try {
    const decipher = createDecipheriv('aes-256-gcm', loadKey(), parsed.iv);
    decipher.setAuthTag(parsed.tag);
    const plain = Buffer.concat([decipher.update(parsed.ciphertext), decipher.final()]).toString('utf8');
    return { ok: true, value: plain };
  } catch {
    return { ok: false, reason: 'bad_key' };
  }
}

function loadKey(): Buffer {
  if (cachedKey) {
    return cachedKey;
  }

  const fromEnv = process.env.KPI_CONFIG_ENCRYPTION_KEY;
  if (fromEnv !== undefined && fromEnv !== '') {
    if (fromEnv.length < 32) {
      throw new Error('KPI_CONFIG_ENCRYPTION_KEY phải dài ít nhất 32 ký tự.');
    }
    cachedKey = createHash('sha256').update(fromEnv, 'utf8').digest();
    return cachedKey;
  }

  cachedKey = loadOrCreateKeyFile();
  return cachedKey;
}

function resolveKeyFilePath(): string {
  const configured = process.env.KPI_CONFIG_ENCRYPTION_KEY_FILE;
  if (configured !== undefined && configured.trim() !== '') {
    return path.resolve(configured.trim());
  }
  return path.resolve(process.cwd(), 'data', 'config-encryption.key');
}

function loadOrCreateKeyFile(): Buffer {
  const filePath = resolveKeyFilePath();
  if (fs.existsSync(filePath)) {
    return readKeyFile(filePath);
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const bytes = randomBytes(32);
  try {
    fs.writeFileSync(filePath, `${bytes.toString('base64')}\n`, {
      encoding: 'utf8',
      mode: 0o600,
      flag: 'wx',
    });
  } catch (error) {
    if (isFileExistsError(error) && fs.existsSync(filePath)) {
      return readKeyFile(filePath);
    }
    throw error;
  }

  try {
    fs.chmodSync(filePath, 0o600);
  } catch {
    // Windows không áp quyền kiểu Unix. File vẫn chỉ chứa khóa, và khóa không được ghi ra log.
  }

  console.info(
    `[config-secret] Đã tạo khóa mã hóa cấu hình mới tại ${filePath}. Hãy sao lưu file này cùng cơ sở dữ liệu.`,
  );
  return bytes;
}

function readKeyFile(filePath: string): Buffer {
  const raw = fs.readFileSync(filePath, 'utf8').replace(/\s+/gu, '');
  const decoded = Buffer.from(raw, 'base64');
  if (decoded.length !== 32) {
    throw new Error(`File khóa mã hóa cấu hình không hợp lệ (cần đúng 32 byte base64): ${filePath}`);
  }
  return decoded;
}

function isFileExistsError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  return 'code' in error && error.code === 'EEXIST';
}

function parseSealedPayload(
  value: string,
): { iv: Buffer; tag: Buffer; ciphertext: Buffer } | null {
  const body = value.slice(SEALED_PREFIX.length);
  const parts = body.split('.');
  if (parts.length !== 3) {
    return null;
  }

  const iv = decodeBase64Url(parts[0]);
  const tag = decodeBase64Url(parts[1]);
  const ciphertext = decodeBase64Url(parts[2]);
  if (!iv || !tag || !ciphertext) {
    return null;
  }
  if (iv.length !== 12 || tag.length !== 16) {
    return null;
  }
  return { iv, tag, ciphertext };
}

function decodeBase64Url(value: string): Buffer | null {
  if (!value || !/^[A-Za-z0-9_-]+$/u.test(value)) {
    return null;
  }
  const decoded = Buffer.from(value, 'base64url');
  return decoded.length > 0 ? decoded : null;
}
