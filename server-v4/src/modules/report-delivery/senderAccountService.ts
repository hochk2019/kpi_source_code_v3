import { randomUUID } from 'node:crypto';

import { isSealedSecret, openSecret, sealSecret } from '../../config/secretBox.js';
import {
  GMAIL_SMTP_HOST,
  GMAIL_SMTP_PORT,
  MAX_SENDER_ACCOUNTS,
  MAX_SENDER_NAME_LENGTH,
  MAX_SENDER_PASSWORD_LENGTH,
  MAX_SENDER_USER_LENGTH,
  SenderAccountError,
  authenticatedIdentity,
  isValidEmail,
  isValidSmtpHost,
  parsePort,
  parseProvider,
  parseTls,
  sanitizeSmtpFailure,
  text,
  toSenderAccountDto,
  transportFromAccount,
  type ResolvedSmtpConfig,
  type SenderAccountDraft,
  type SenderAccountDto,
  type SenderAccountsDocument,
  type StoredSenderAccount,
} from './senderAccountModel.js';
import type { SenderAccountStore } from './senderAccountStore.js';
import { readReportEmailConfig } from './reportDeliveryMailer.js';

export type SmtpVerifier = (transport: ResolvedSmtpConfig['transport']) => Promise<void>;

export type SenderAccountListPayload = {
  items: SenderAccountDto[];
  defaultId: string | null;
  fallback: {
    source: 'default' | 'environment' | 'none';
    smtpConfigured: boolean;
  };
};

export type SenderAccountService = {
  list(): Promise<SenderAccountListPayload>;
  create(draft: SenderAccountDraft): Promise<SenderAccountDto>;
  update(id: string, draft: SenderAccountDraft): Promise<SenderAccountDto>;
  verify(id: string): Promise<{ ok: true }>;
  setDefault(id: string): Promise<SenderAccountListPayload>;
  resolveForDelivery(env?: Record<string, string | undefined>): Promise<
    | { ok: true; source: 'default' | 'environment'; config: ResolvedSmtpConfig; account?: StoredSenderAccount }
    | { ok: false; source: 'default' | 'environment' | 'none'; error: string; account?: StoredSenderAccount }
  >;
};

export function createSenderAccountService(options: {
  store: SenderAccountStore;
  verifySmtp: SmtpVerifier;
  env?: Record<string, string | undefined>;
}): SenderAccountService {
  const env = options.env ?? process.env;

  const listFrom = (document: SenderAccountsDocument): SenderAccountListPayload => {
    const items = document.accounts.map((account) => toSenderAccountDto(account, document.defaultId));
    const fallback = resolveFallback(document, env);
    return { items, defaultId: document.defaultId, fallback };
  };

  return {
    async list() {
      return listFrom(await options.store.read());
    },

    async create(draft) {
      const created = await options.store.update((current) => {
        if (current.accounts.length >= MAX_SENDER_ACCOUNTS) {
          throw new SenderAccountError(400, 'limit_reached', 'Đã đủ số tài khoản gửi tối đa.');
        }
        const account = buildAccountFromDraft(draft, null);
        return { ...current, accounts: [...current.accounts, account] };
      });
      const account = created.accounts[created.accounts.length - 1];
      if (!account) {
        throw new SenderAccountError(500, 'store_error', 'Không lưu được tài khoản gửi.');
      }
      return toSenderAccountDto(account, created.defaultId);
    },

    async update(id, draft) {
      const updated = await options.store.update((current) => {
        const index = current.accounts.findIndex((item) => item.id === id);
        if (index < 0) {
          throw new SenderAccountError(404, 'not_found', 'Không tìm thấy tài khoản gửi.');
        }
        const nextAccount = buildAccountFromDraft(draft, current.accounts[index]!);
        const accounts = current.accounts.slice();
        accounts[index] = nextAccount;
        return { ...current, accounts };
      });
      const account = updated.accounts.find((item) => item.id === id);
      if (!account) {
        throw new SenderAccountError(404, 'not_found', 'Không tìm thấy tài khoản gửi.');
      }
      return toSenderAccountDto(account, updated.defaultId);
    },

    async verify(id) {
      const document = await options.store.read();
      const account = document.accounts.find((item) => item.id === id);
      if (!account) {
        throw new SenderAccountError(404, 'not_found', 'Không tìm thấy tài khoản gửi.');
      }
      const resolved = openAccountConfig(account);
      if (!resolved.ok) {
        throw new SenderAccountError(400, 'unreadable_secret', 'Không đọc được mật khẩu đã lưu của tài khoản gửi.');
      }
      try {
        await options.verifySmtp(resolved.config.transport);
      } catch {
        throw new SenderAccountError(400, 'smtp_verify_failed', sanitizeSmtpFailure());
      }
      return { ok: true };
    },

    async setDefault(id) {
      const updated = await options.store.update((current) => {
        if (!current.accounts.some((item) => item.id === id)) {
          throw new SenderAccountError(404, 'not_found', 'Không tìm thấy tài khoản gửi.');
        }
        return { ...current, defaultId: id };
      });
      return listFrom(updated);
    },

    async resolveForDelivery(deliveryEnv = env) {
      const document = await options.store.read();
      if (document.defaultId) {
        const account = document.accounts.find((item) => item.id === document.defaultId);
        if (!account) {
          return {
            ok: false,
            source: 'default',
            error: 'Không dùng được tài khoản gửi mặc định. Kiểm tra lại cấu hình rồi thử gửi.',
          };
        }
        const opened = openAccountConfig(account);
        if (!opened.ok) {
          return {
            ok: false,
            source: 'default',
            error: `Không dùng được tài khoản gửi "${account.name}". Kiểm tra lại cấu hình rồi thử gửi.`,
            account,
          };
        }
        return { ok: true, source: 'default', config: opened.config, account };
      }
      const legacy = readReportEmailConfig(deliveryEnv);
      if (!legacy) {
        return { ok: false, source: 'none', error: 'chưa cấu hình email' };
      }
      return {
        ok: true,
        source: 'environment',
        config: {
          from: legacy.from,
          transport: {
            ...legacy.transport,
            tls: { rejectUnauthorized: true },
          },
        },
      };
    },
  };
}

function resolveFallback(
  document: SenderAccountsDocument,
  env: Record<string, string | undefined>,
): SenderAccountListPayload['fallback'] {
  if (document.defaultId) {
    const account = document.accounts.find((item) => item.id === document.defaultId);
    const opened = account ? openAccountConfig(account) : { ok: false as const };
    return { source: 'default', smtpConfigured: opened.ok };
  }
  if (readReportEmailConfig(env)) {
    return { source: 'environment', smtpConfigured: true };
  }
  return { source: 'none', smtpConfigured: false };
}

function openAccountConfig(
  account: StoredSenderAccount,
): { ok: true; config: ResolvedSmtpConfig } | { ok: false } {
  if (!account.passwordSealed) {
    if (account.user) {
      return { ok: false };
    }
    return { ok: true, config: transportFromAccount(account, '') };
  }
  if (!isSealedSecret(account.passwordSealed)) return { ok: false };
  const opened = openSecret(account.passwordSealed);
  if (!opened.ok) {
    return { ok: false };
  }
  return { ok: true, config: transportFromAccount(account, opened.value) };
}

function buildAccountFromDraft(
  draft: SenderAccountDraft,
  existing: StoredSenderAccount | null,
): StoredSenderAccount {
  const name = text(draft.name) || existing?.name || '';
  if (!name || name.length > MAX_SENDER_NAME_LENGTH) {
    throw new SenderAccountError(400, 'invalid_name', 'Nhập tên tài khoản gửi, tối đa 80 ký tự.');
  }

  const provider = draft.provider === undefined && existing ? existing.provider : parseProvider(draft.provider);
  const passwordInput = text(draft.password ?? draft.appPassword);
  if (passwordInput.length > MAX_SENDER_PASSWORD_LENGTH) {
    throw new SenderAccountError(400, 'invalid_password', 'Mật khẩu quá dài.');
  }

  if (provider === 'gmail') {
    const address = text(draft.gmailAddress ?? draft.from ?? draft.user) || (existing?.provider === 'gmail' ? existing.from : '');
    if (!isValidEmail(address)) {
      throw new SenderAccountError(400, 'invalid_from', 'Nhập địa chỉ Gmail hợp lệ.');
    }
    const nextIdentity = authenticatedIdentity({
      provider, user: address, host: GMAIL_SMTP_HOST, port: GMAIL_SMTP_PORT, tls: 'implicit',
    });
    const previousIdentity = existing ? authenticatedIdentity(existing) : '';
    const passwordSealed = resolvePasswordSealed({
      passwordInput: passwordInput.replace(/\s/g, ''),
      existing,
      identityChanged: Boolean(existing) && previousIdentity !== nextIdentity,
      authRequired: true,
    });
    return {
      id: existing?.id ?? randomUUID(),
      name,
      provider,
      host: GMAIL_SMTP_HOST,
      port: GMAIL_SMTP_PORT,
      tls: 'implicit',
      from: address,
      user: address,
      passwordSealed,
    };
  }

  const host = text(draft.host) || existing?.host || '';
  if (!isValidSmtpHost(host)) {
    throw new SenderAccountError(400, 'invalid_host', 'Máy chủ SMTP phải là tên miền hoặc địa chỉ IP, không dùng dạng URL.');
  }
  const port = draft.port === undefined || draft.port === ''
    ? (existing?.port ?? 587)
    : parsePort(draft.port, 587);
  const tls = draft.tls === undefined && existing ? existing.tls : parseTls(draft.tls, port === 465 ? 'implicit' : 'starttls');
  const from = text(draft.from) || existing?.from || '';
  if (!isValidEmail(from)) {
    throw new SenderAccountError(400, 'invalid_from', 'Nhập địa chỉ gửi hợp lệ.');
  }
  const user = draft.user === undefined && existing ? existing.user : text(draft.user);
  if (user.length > MAX_SENDER_USER_LENGTH) {
    throw new SenderAccountError(400, 'invalid_user', 'Tên đăng nhập SMTP quá dài.');
  }
  const nextIdentity = authenticatedIdentity({ provider, user, host, port, tls });
  const previousIdentity = existing ? authenticatedIdentity(existing) : '';
  const passwordSealed = resolvePasswordSealed({
    passwordInput,
    existing,
    identityChanged: Boolean(existing) && previousIdentity !== nextIdentity,
    authRequired: Boolean(user),
  });
  return {
    id: existing?.id ?? randomUUID(),
    name,
    provider,
    host,
    port,
    tls,
    from,
    user,
    passwordSealed,
  };
}

function resolvePasswordSealed(input: {
  passwordInput: string;
  existing: StoredSenderAccount | null;
  identityChanged: boolean;
  authRequired: boolean;
}): string {
  if (input.passwordInput) {
    if (!input.authRequired) {
      throw new SenderAccountError(400, 'username_required', 'Nhập tên đăng nhập SMTP khi dùng mật khẩu.');
    }
    if (isSealedSecret(input.passwordInput)) {
      throw new SenderAccountError(400, 'invalid_password', 'Mật khẩu có định dạng không hợp lệ.');
    }
    return sealSecret(input.passwordInput);
  }
  if (!input.authRequired) {
    return '';
  }
  if (input.existing && !input.identityChanged && input.existing.passwordSealed) {
    return input.existing.passwordSealed;
  }
  throw new SenderAccountError(400, 'password_required', 'Nhập mật khẩu cho tài khoản gửi này.');
}
