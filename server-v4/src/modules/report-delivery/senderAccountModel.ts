import { isIP } from 'node:net';

export const SENDER_ACCOUNTS_CONFIG_KEY = 'report_sender_accounts_v1';
export const MAX_SENDER_ACCOUNTS = 20;
export const MAX_SENDER_NAME_LENGTH = 80;
export const MAX_SENDER_HOST_LENGTH = 253;
export const MAX_SENDER_EMAIL_LENGTH = 254;
export const MAX_SENDER_USER_LENGTH = 254;
export const MAX_SENDER_PASSWORD_LENGTH = 256;
export const SMTP_ACTION_TIMEOUT_MS = 15_000;

export const GMAIL_SMTP_HOST = 'smtp.gmail.com';
export const GMAIL_SMTP_PORT = 465;

export type SenderProvider = 'gmail' | 'company';
export type SenderTlsMode = 'implicit' | 'starttls';

export type StoredSenderAccount = {
  id: string;
  name: string;
  provider: SenderProvider;
  host: string;
  port: number;
  tls: SenderTlsMode;
  from: string;
  user: string;
  passwordSealed: string;
};

export type SenderAccountsDocument = {
  defaultId: string | null;
  accounts: StoredSenderAccount[];
};

export type SenderAccountDto = {
  id: string;
  name: string;
  provider: SenderProvider;
  host: string;
  port: number;
  tls: SenderTlsMode;
  from: string;
  user: string;
  hasPassword: boolean;
  isDefault: boolean;
};

export type SenderAccountDraft = {
  name?: unknown;
  provider?: unknown;
  host?: unknown;
  port?: unknown;
  tls?: unknown;
  from?: unknown;
  user?: unknown;
  password?: unknown;
  gmailAddress?: unknown;
  appPassword?: unknown;
};

export type SmtpTransportConfig = {
  host: string;
  port: number;
  secure: boolean;
  requireTLS?: boolean;
  tls?: { rejectUnauthorized: boolean };
  auth?: { user: string; pass: string };
  connectionTimeout?: number;
  greetingTimeout?: number;
  socketTimeout?: number;
};

export type ResolvedSmtpConfig = {
  transport: SmtpTransportConfig;
  from: string;
};

export class SenderAccountError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'SenderAccountError';
  }
}

export function emptySenderAccountsDocument(): SenderAccountsDocument {
  return { defaultId: null, accounts: [] };
}

export function toSenderAccountDto(
  account: StoredSenderAccount,
  defaultId: string | null,
): SenderAccountDto {
  return {
    id: account.id,
    name: account.name,
    provider: account.provider,
    host: account.host,
    port: account.port,
    tls: account.tls,
    from: account.from,
    user: account.user,
    hasPassword: Boolean(account.passwordSealed),
    isDefault: account.id === defaultId,
  };
}

export function parseSenderAccountsDocument(raw: unknown): SenderAccountsDocument {
  let document = raw;
  if (typeof document === 'string') {
    try {
      document = JSON.parse(document);
    } catch {
      return emptySenderAccountsDocument();
    }
  }
  if (!document || typeof document !== 'object' || Array.isArray(document)) {
    return emptySenderAccountsDocument();
  }
  const record = document as Record<string, unknown>;
  const accounts = Array.isArray(record.accounts)
    ? record.accounts.map(parseStoredAccount).filter((item): item is StoredSenderAccount => Boolean(item))
    : [];
  const defaultId = typeof record.defaultId === 'string' && record.defaultId.trim() ? record.defaultId : null;
  return { defaultId, accounts };
}

function parseStoredAccount(raw: unknown): StoredSenderAccount | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const id = text(record.id);
  const name = text(record.name);
  const provider = record.provider === 'gmail' ? 'gmail' : record.provider === 'company' ? 'company' : null;
  if (!id || !name || !provider) {
    return null;
  }
  const tls = record.tls === 'starttls' ? 'starttls' : 'implicit';
  const port = Number(record.port);
  return {
    id,
    name,
    provider,
    host: text(record.host),
    port: Number.isInteger(port) ? port : provider === 'gmail' ? GMAIL_SMTP_PORT : 587,
    tls: provider === 'gmail' ? 'implicit' : tls,
    from: text(record.from),
    user: text(record.user),
    passwordSealed: typeof record.passwordSealed === 'string' ? record.passwordSealed : '',
  };
}

export function text(value: unknown): string {
  return String(value ?? '').trim();
}

export function isValidEmail(value: string): boolean {
  if (!value || value.length > MAX_SENDER_EMAIL_LENGTH) {
    return false;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function isValidSmtpHost(value: string): boolean {
  if (!value || value.length > MAX_SENDER_HOST_LENGTH) {
    return false;
  }
  if (isIP(value)) {
    return true;
  }
  if (/[:/?#\s@]/.test(value) || value.includes('://') || value.includes('/')) {
    return false;
  }
  return /^(?=.{1,253}$)[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/.test(value);
}

export function parsePort(value: unknown, fallback: number): number {
  const raw = text(value);
  if (!raw) return fallback;
  const port = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new SenderAccountError(400, 'invalid_port', 'Cổng SMTP phải là số từ 1 đến 65535.');
  }
  return port;
}

export function parseTls(value: unknown, fallback: SenderTlsMode): SenderTlsMode {
  const raw = text(value).toLowerCase();
  if (!raw) {
    return fallback;
  }
  if (raw === 'implicit' || raw === 'tls' || raw === 'ssl') {
    return 'implicit';
  }
  if (raw === 'starttls') {
    return 'starttls';
  }
  throw new SenderAccountError(400, 'invalid_tls', 'Chế độ mã hóa phải là TLS hoặc STARTTLS.');
}

export function parseProvider(value: unknown): SenderProvider {
  const raw = text(value).toLowerCase();
  if (raw === 'gmail') {
    return 'gmail';
  }
  if (raw === 'company' || raw === 'custom' || raw === 'smtp') {
    return 'company';
  }
  throw new SenderAccountError(400, 'invalid_provider', 'Chọn Gmail hoặc Email công ty.');
}

export function authenticatedIdentity(account: Pick<StoredSenderAccount, 'provider' | 'user' | 'host' | 'port' | 'tls'>): string {
  if (account.provider === 'gmail') return JSON.stringify(['gmail', account.user.toLowerCase()]);
  return JSON.stringify(['company', account.user, account.host.toLowerCase(), account.port, account.tls]);
}

export function transportFromAccount(
  account: StoredSenderAccount,
  password: string,
): ResolvedSmtpConfig {
  const host = account.provider === 'gmail' ? GMAIL_SMTP_HOST : account.host;
  const port = account.provider === 'gmail' ? GMAIL_SMTP_PORT : account.port;
  const tls = account.provider === 'gmail' ? 'implicit' : account.tls;
  const user = account.provider === 'gmail' ? account.from : account.user;
  const from = account.from;
  const transport: SmtpTransportConfig = {
    host,
    port,
    secure: tls === 'implicit',
    requireTLS: tls === 'starttls',
    tls: { rejectUnauthorized: true },
    connectionTimeout: SMTP_ACTION_TIMEOUT_MS,
    greetingTimeout: SMTP_ACTION_TIMEOUT_MS,
    socketTimeout: SMTP_ACTION_TIMEOUT_MS,
  };
  if (user) {
    transport.auth = { user, pass: password };
  }
  return { transport, from };
}

export function sanitizeSmtpFailure(): string {
  return 'Không kết nối được máy chủ gửi thư. Kiểm tra máy chủ, cổng, mã hóa và thông tin đăng nhập.';
}

export function sanitizeSenderResolutionFailure(name: string): string {
  const label = name.trim() || 'mặc định';
  return `Không dùng được tài khoản gửi "${label}". Kiểm tra lại cấu hình rồi thử gửi.`;
}
