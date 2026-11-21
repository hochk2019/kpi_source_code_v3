import { useEffect, useId, useState } from 'react';
import type { FormEvent, ReactElement } from 'react';
import { LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { ImportErrorSummary } from '../ImportErrorSummary';
import type { ImportWorkspaceApi } from '../importWorkspaceApi';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy } from '../importWorkspaceFormat';
import type { EcusSyncConfig } from '../importWorkspaceTypes';
import { useSettingsForm } from './useSettingsForm';

const COPY = IMPORT_COPY.settings.connection;

export interface EcusConnectionFormProps {
  api: Pick<ImportWorkspaceApi, 'readEcusConfig' | 'saveEcusConfig' | 'readEcusStatus'>;
  /** Cho `ImportSettingsTab` chặn rời mục khi có thay đổi chưa lưu. */
  onDirtyChange?: (dirty: boolean) => void;
}

type TestResult = { ok: boolean; message: string } | null;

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
export function saveEcusConnection(api: EcusConnectionFormProps['api'], draft: EcusSyncConfig): Promise<EcusSyncConfig> {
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

export function EcusConnectionForm({ api, onDirtyChange }: EcusConnectionFormProps) {
  const formId = useId();
  const form = useSettingsForm<EcusSyncConfig>(
    () => api.readEcusConfig().then(normalizeEcusConnectionDraft),
    (draft) => saveEcusConnection(api, draft).then(normalizeEcusConnectionDraft),
  );
  const { draft, dirty, loading, saving, error, fieldErrors, setFieldErrors, setDraft, submit, reset } = form;
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<TestResult>(null);

  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);

  if (!loading && !draft) {
    const message = formatCopy(IMPORT_COPY.settings.loadError, { message: error?.message ?? '' });
    return <ImportErrorSummary tone="destructive" title={message} items={[]} />;
  }
  if (loading || !draft) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-ds-text-muted">
        <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
        {IMPORT_COPY.settings.loading}
      </p>
    );
  }

  const conn = draft.connection;
  const patch = (p: Partial<EcusSyncConfig['connection']>) =>
    setDraft((prev) => ({ ...prev, connection: { ...prev.connection, ...p } }));
  const patchOptions = (p: Partial<EcusSyncConfig['connection']['options']>) =>
    setDraft((prev) => ({
      ...prev,
      connection: { ...prev.connection, options: { ...prev.connection.options, ...p } },
    }));

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const errors = validateEcusConnection(draft);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    setTest(null);
    await submit();
  };

  const onTest = async () => {
    setTesting(true);
    setTest(null);
    try {
      const status = await api.readEcusStatus();
      const db = status.database as { ok?: unknown; message?: unknown };
      setTest(
        db.ok === true
          ? { ok: true, message: COPY.testOk }
          : { ok: false, message: formatCopy(COPY.testFailed, { message: typeof db.message === 'string' ? db.message : '' }) },
      );
    } catch (err) {
      setTest({ ok: false, message: formatCopy(COPY.testFailed, { message: err instanceof Error ? err.message : '' }) });
    } finally {
      setTesting(false);
    }
  };

  const field = (id: string, label: string, input: (aria: Record<string, unknown>) => ReactElement) => {
    const msg = fieldErrors[id];
    return (
      <div className="space-y-1.5">
        <Label htmlFor={id} className="text-sm font-medium">{label}</Label>
        {input({ id, 'aria-invalid': msg ? true : undefined, 'aria-describedby': msg ? `${id}-error` : undefined })}
        {msg ? (
          <p id={`${id}-error`} className="text-sm text-ds-destructive">
            {msg}
          </p>
        ) : null}
      </div>
    );
  };

  const summaryItems = Object.entries(fieldErrors).map(([id, message]) => ({ message, href: `#${id}` }));
  const testHintId = `${formId}-test-hint`;
  const numberOrUndefined = (v: string) => (v === '' ? undefined : Number(v));

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4" aria-label={IMPORT_COPY.settings.sections.connection}>
      {summaryItems.length > 0 ? (
        <ImportErrorSummary tone="destructive" title={IMPORT_COPY.settings.fixFields} items={summaryItems} autoFocus />
      ) : null}
      {error ? <ImportErrorSummary tone="destructive" title={error.message} items={[]} /> : null}
      <div className="grid gap-4 md:grid-cols-2">
        {field('ecus-server', COPY.server, (a) => (
          <Input {...a} value={conn.server ?? ''} onChange={(e) => patch({ server: e.target.value })} />
        ))}
        {field('ecus-port', COPY.port, (a) => (
          <Input {...a} type="number" inputMode="numeric" value={conn.port ?? ''} onChange={(e) => patch({ port: numberOrUndefined(e.target.value) })} />
        ))}
        {field('ecus-database', COPY.database, (a) => (
          <Input {...a} value={conn.database ?? ''} onChange={(e) => patch({ database: e.target.value })} />
        ))}
        {field('ecus-user', COPY.user, (a) => (
          <Input {...a} autoComplete="off" value={conn.user ?? ''} onChange={(e) => patch({ user: e.target.value })} />
        ))}
        {field('ecus-password', COPY.password, (a) => (
          <Input
            {...a}
            type="password"
            autoComplete="new-password"
            placeholder={conn.hasPassword ? COPY.passwordKept : COPY.passwordNew}
            value={conn.password ?? ''}
            onChange={(e) => patch({ password: e.target.value })}
          />
        ))}
        {field('ecus-timeout', COPY.timeout, (a) => (
          <Input {...a} type="number" inputMode="numeric" value={conn.requestTimeout ?? ''} onChange={(e) => patch({ requestTimeout: numberOrUndefined(e.target.value) })} />
        ))}
      </div>
      <div className="flex flex-wrap gap-6">
        <div className="flex items-center gap-2">
          <Switch className="" id="ecus-encrypt" checked={conn.options.encrypt} onCheckedChange={(v: boolean) => patchOptions({ encrypt: v })} />
          <Label htmlFor="ecus-encrypt" className="text-sm">{COPY.encrypt}</Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch className="" id="ecus-trust-cert" checked={conn.options.trustServerCertificate} onCheckedChange={(v: boolean) => patchOptions({ trustServerCertificate: v })} />
          <Label htmlFor="ecus-trust-cert" className="text-sm">{COPY.trustCert}</Label>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={!dirty || saving}>
          {saving ? IMPORT_COPY.settings.saving : IMPORT_COPY.settings.save}
        </Button>
        <Button type="button" variant="outline" disabled={!dirty || saving} onClick={reset}>
          {IMPORT_COPY.settings.reset}
        </Button>
        <span title={dirty ? COPY.testNeedsSave : undefined}>
          <Button type="button" variant="outline" disabled={dirty || testing} aria-describedby={dirty ? testHintId : undefined} onClick={onTest}>
            {testing ? <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
            {COPY.test}
          </Button>
        </span>
        {dirty ? (
          <span id={testHintId} className="text-sm text-ds-text-muted">
            {IMPORT_COPY.settings.unsaved}. {COPY.testNeedsSave}
          </span>
        ) : null}
      </div>
      <p role="status" className={test?.ok ? 'text-sm text-ds-success-text' : 'text-sm text-ds-destructive'}>
        {test?.message ?? ''}
      </p>
    </form>
  );
}
