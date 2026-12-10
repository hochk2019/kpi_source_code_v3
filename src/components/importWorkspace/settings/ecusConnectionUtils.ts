import type { ImportWorkspaceApi } from '../importWorkspaceApi';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy } from '../importWorkspaceFormat';
import type { EcusSyncConfig } from '../importWorkspaceTypes';

const COPY = IMPORT_COPY.settings.connection;

type EcusConnectionApi = Pick<ImportWorkspaceApi, 'readEcusConfig' | 'saveEcusConfig' | 'readEcusStatus'>;

export function validateEcusConnection(config: EcusSyncConfig): Record<string, string> {
  const c = config.connection;
  const errors: Record<string, string> = {};
  const required = (id: string, value: unknown, label: string) => {
    if (typeof value !== 'string' || value.trim() === '') {
      errors[id] = formatCopy(COPY.required, { field: label.toLowerCase() });
    }
  };
  required('ecus-server', c.server, COPY.server);
  required('ecus-database', c.database, COPY.database);
  required('ecus-user', c.user, COPY.user);
  if (c.port !== undefined && (!Number.isInteger(c.port) || c.port < 1 || c.port > 65535)) {
    errors['ecus-port'] = `${COPY.port}: 1–65535.`;
  }
  const t = c.requestTimeout;
  if (typeof t !== 'number' || !Number.isInteger(t) || t < 10 || t > 600) {
    errors['ecus-timeout'] = `${COPY.timeout}: 10–600.`;
  }
  return errors;
}

/** Chỉ gửi phần `connection`; mật khẩu trống → không gửi field và `preservePassword: true`. */
export function saveEcusConnection(api: EcusConnectionApi, draft: EcusSyncConfig): Promise<EcusSyncConfig> {
  const { hasPassword: _hasPassword, password, ...connection } = draft.connection;
  const next = password ? { ...connection, password } : connection;
  return api.saveEcusConfig({ connection: next as EcusSyncConfig['connection'] }, !password);
}

/**
 * Chuẩn hoá phản hồi `ecus-config` trước khi làm bản nháp: server cũ/thiếu có thể bỏ
 * `connection` hoặc `connection.options`. Mặc định khớp `DEFAULT_ECUS_CONNECTION` của server-v4
 * (`encrypt: false`, `trustServerCertificate: true`); mật khẩu luôn rỗng trong bản nháp.
 */
export function normalizeEcusConnectionDraft(config: EcusSyncConfig): EcusSyncConfig {
  const connection = (config?.connection ?? {}) as Partial<EcusSyncConfig['connection']>;
  const options = (connection.options ?? {}) as Partial<EcusSyncConfig['connection']['options']>;
  return {
    ...config,
    connection: {
      ...connection,
      password: '',
      options: {
        ...options,
        encrypt: typeof options.encrypt === 'boolean' ? options.encrypt : false,
        trustServerCertificate: typeof options.trustServerCertificate === 'boolean' ? options.trustServerCertificate : true,
      },
    },
  };
}
