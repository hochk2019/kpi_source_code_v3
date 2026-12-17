import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { FormEvent, ReactElement } from 'react';
import { Check, LoaderCircle, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useAppDialog } from '@/hooks/useAppDialog';
import { toast } from '@/shared/toast';
import { ImportErrorSummary } from '../ImportErrorSummary';
import { ImportApiError } from '../importApiErrors';
import type { ImportWorkspaceApi } from '../importWorkspaceApi';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy } from '../importWorkspaceFormat';
import type { EcusConnectionProfileView } from '../importWorkspaceTypes';
import {
  defaultNewProfileConnection,
  normalizeProfileDraft,
  profileApiErrorMessage,
  profileSubtitle,
  suggestNewProfileName,
  validateEcusProfileDraft,
  type ProfileDraft,
} from './ecusProfileUtils';

const COPY = IMPORT_COPY.settings.connection;
const SETTINGS = IMPORT_COPY.settings;

export interface EcusConnectionFormProps {
  api: Pick<
    ImportWorkspaceApi,
  | 'listEcusProfiles'
  | 'createEcusProfile'
  | 'updateEcusProfile'
  | 'deleteEcusProfile'
  | 'activateEcusProfile'
  | 'testEcusProfile'
  >;
  onDirtyChange?: (dirty: boolean) => void;
}

type TestResult = { ok: boolean; message: string } | null;

export function EcusConnectionForm({ api, onDirtyChange }: EcusConnectionFormProps) {
  const formId = useId();
  const { confirm } = useAppDialog();
  const [profiles, setProfiles] = useState<EcusConnectionProfileView[]>([]);
  const [activeProfileId, setActiveProfileId] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const [savedDraft, setSavedDraft] = useState<ProfileDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<TestResult>(null);
  const draftRef = useRef<ProfileDraft | null>(null);

  const dirty = draft !== null && savedDraft !== null && JSON.stringify(draft) !== JSON.stringify(savedDraft);

  const applyList = useCallback((list: { profiles: EcusConnectionProfileView[]; activeProfileId: string }, selectId?: string) => {
    setProfiles(list.profiles);
    setActiveProfileId(list.activeProfileId);
    const nextSelected = selectId ?? list.activeProfileId;
    const profile = list.profiles.find((p) => p.id === nextSelected) ?? list.profiles[0];
    if (!profile) return;
    const normalized = normalizeProfileDraft(profile);
    draftRef.current = normalized;
    setSelectedId(profile.id);
    setDraft(normalized);
    setSavedDraft(normalized);
    setFieldErrors({});
    setTest(null);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .listEcusProfiles()
      .then((list) => {
        if (!active) return;
        applyList(list);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : SETTINGS.loadError.replace('{message}', ''));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, applyList]);

  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);

  const patchConnection = (p: Partial<ProfileDraft['connection']>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = { ...prev, connection: { ...prev.connection, ...p } };
      draftRef.current = next;
      return next;
    });
  };

  const patchOptions = (p: Partial<ProfileDraft['connection']['options']>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = {
        ...prev,
        connection: { ...prev.connection, options: { ...prev.connection.options, ...p } },
      };
      draftRef.current = next;
      return next;
    });
  };

  const selectProfile = async (id: string) => {
    if (id === selectedId) return;
    if (dirty) {
      const ok = await confirm(SETTINGS.unsavedConfirm);
      if (!ok) return;
    }
    const profile = profiles.find((p) => p.id === id);
    if (!profile) return;
    const normalized = normalizeProfileDraft(profile);
    draftRef.current = normalized;
    setSelectedId(id);
    setDraft(normalized);
    setSavedDraft(normalized);
    setFieldErrors({});
    setTest(null);
  };

  if (!loading && error && !draft) {
    return <ImportErrorSummary tone="destructive" title={error} items={[]} />;
  }

  if (loading || !draft) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-ds-text-muted">
        <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
        {SETTINGS.loading}
      </p>
    );
  }

  const conn = draft.connection;
  const selectedProfile = profiles.find((p) => p.id === selectedId);
  const isActiveSelected = selectedId === activeProfileId;
  const atProfileLimit = profiles.length >= 10;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const errors = validateEcusProfileDraft(draft);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    setSaving(true);
    setError(null);
    setTest(null);
    try {
      const { hasPassword: _hp, password, ...connection } = conn;
      const body = {
        name: draft.name.trim(),
        connection: password ? { ...connection, password } : connection,
        preservePassword: !password,
      };
      const result = await api.updateEcusProfile(selectedId, body);
      applyList(result, selectedId);
      toast.success(COPY.toastSaved, { prefix: false });
    } catch (err) {
      if (err instanceof ImportApiError) {
        const fieldMsg = profileApiErrorMessage(err.code);
        if (fieldMsg && (err.code === 'profile_name_taken' || err.code === 'invalid_profile_name')) {
          setFieldErrors({ 'profile-name': fieldMsg });
        } else {
          setError(fieldMsg ?? err.message);
        }
      } else {
        setError(IMPORT_COPY.errors.unknown);
      }
    } finally {
      setSaving(false);
    }
  };

  const onReset = () => {
    if (savedDraft) {
      draftRef.current = savedDraft;
      setDraft(savedDraft);
      setFieldErrors({});
      setTest(null);
    }
  };

  const onAddProfile = async () => {
    if (atProfileLimit) return;
    const name = suggestNewProfileName(profiles);
    try {
      const result = await api.createEcusProfile({ name, connection: defaultNewProfileConnection() });
      applyList(result, result.profile.id);
      toast.success(COPY.toastAdded, { prefix: false });
    } catch (err) {
      if (err instanceof ImportApiError) {
        setError(profileApiErrorMessage(err.code) ?? err.message);
      }
    }
  };

  const onActivate = async () => {
    if (!selectedProfile || isActiveSelected || dirty) return;
    const server = conn.server?.trim() || COPY.noServer;
    const database = conn.database?.trim() || '';
    const ok = await confirm(formatCopy(COPY.activateBody, { server, database }), {
      title: formatCopy(COPY.activateTitle, { name: selectedProfile.name }),
      confirmLabel: COPY.activateConfirm,
      cancelLabel: COPY.cancel,
    });
    if (!ok) return;
    try {
      const list = await api.activateEcusProfile(selectedId);
      applyList(list, selectedId);
      toast.success(formatCopy(COPY.toastActivated, { name: selectedProfile.name }), { prefix: false });
    } catch (err) {
      if (err instanceof ImportApiError) setError(profileApiErrorMessage(err.code) ?? err.message);
    }
  };

  const onDelete = async () => {
    if (!selectedProfile || isActiveSelected) return;
    const ok = await confirm(COPY.deleteBody, {
      title: formatCopy(COPY.deleteTitle, { name: selectedProfile.name }),
      confirmLabel: COPY.deleteConfirm,
      cancelLabel: COPY.cancel,
      variant: 'destructive',
    });
    if (!ok) return;
    try {
      const list = await api.deleteEcusProfile(selectedId);
      applyList(list, list.activeProfileId);
      toast.success(formatCopy(COPY.toastDeleted, { name: selectedProfile.name }), { prefix: false });
    } catch (err) {
      if (err instanceof ImportApiError) setError(profileApiErrorMessage(err.code) ?? err.message);
    }
  };

  const onTest = async () => {
    setTesting(true);
    setTest(null);
    try {
      const { database } = await api.testEcusProfile(selectedId);
      const db = database as { ok?: unknown; message?: unknown };
      setTest(
        db.ok === true
          ? { ok: true, message: COPY.testOk }
          : { ok: false, message: formatCopy(COPY.testFailed, { message: typeof db.message === 'string' ? db.message : '' }) },
      );
    } catch (err) {
      setTest({
        ok: false,
        message: formatCopy(COPY.testFailed, { message: err instanceof Error ? err.message : '' }),
      });
    } finally {
      setTesting(false);
    }
  };

  const field = (id: string, label: string, input: (aria: Record<string, unknown>) => ReactElement) => {
    const msg = fieldErrors[id];
    return (
      <div className="space-y-1.5">
        <Label htmlFor={id} className="text-sm font-medium">
          {label}
        </Label>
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
  const actionHintId = `${formId}-action-hint`;
  const numberOrUndefined = (v: string) => (v === '' ? undefined : Number(v));

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4" aria-label={SETTINGS.sections.connection}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold text-ds-text-primary">{COPY.profilesTitle}</h3>
        <span title={atProfileLimit ? COPY.profileLimit : undefined}>
          <Button type="button" variant="outline" disabled={atProfileLimit} onClick={() => void onAddProfile()}>
            <Plus className="size-4" aria-hidden="true" />
            {COPY.addProfile}
          </Button>
        </span>
      </div>
      {atProfileLimit ? <p className="text-sm text-ds-text-muted">{COPY.profileLimit}</p> : null}

      <div role="radiogroup" aria-label={COPY.profilesTitle} className="flex flex-col gap-2">
        {profiles.map((profile) => {
          const selected = profile.id === selectedId;
          return (
            <button
              key={profile.id}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => void selectProfile(profile.id)}
              className={
                'flex w-full flex-col gap-1 rounded-md border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-accent ' +
                (selected ? 'border-ds-accent bg-ds-surface-muted' : 'border-ds-border-subtle hover:bg-ds-surface-muted')
              }
            >
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-ds-text-primary">{profile.name}</span>
                {profile.isActive ? (
                  <Badge variant="secondary" className="gap-1 font-normal">
                    <Check className="size-3.5" aria-hidden="true" />
                    {COPY.activeBadge}
                  </Badge>
                ) : null}
              </span>
              <span className="text-sm text-ds-text-secondary">{profileSubtitle(profile)}</span>
            </button>
          );
        })}
      </div>

      {summaryItems.length > 0 ? (
        <ImportErrorSummary tone="destructive" title={SETTINGS.fixFields} items={summaryItems} autoFocus />
      ) : null}
      {error ? <ImportErrorSummary tone="destructive" title={error} items={[]} /> : null}

      {field('profile-name', COPY.profileName, (a) => (
        <Input
          {...a}
          className="max-w-xl"
          value={draft.name}
          onChange={(e) => {
            const name = e.target.value;
            setDraft((prev) => {
              if (!prev) return prev;
              const next = { ...prev, name };
              draftRef.current = next;
              return next;
            });
          }}
        />
      ))}

      <div className="grid gap-4 md:grid-cols-2">
        {field('ecus-server', COPY.server, (a) => (
          <Input {...a} value={conn.server ?? ''} onChange={(e) => patchConnection({ server: e.target.value })} />
        ))}
        {field('ecus-port', COPY.port, (a) => (
          <Input
            {...a}
            type="number"
            inputMode="numeric"
            value={conn.port ?? ''}
            onChange={(e) => patchConnection({ port: numberOrUndefined(e.target.value) })}
          />
        ))}
        {field('ecus-database', COPY.database, (a) => (
          <Input {...a} value={conn.database ?? ''} onChange={(e) => patchConnection({ database: e.target.value })} />
        ))}
        {field('ecus-user', COPY.user, (a) => (
          <Input {...a} autoComplete="off" value={conn.user ?? ''} onChange={(e) => patchConnection({ user: e.target.value })} />
        ))}
        {field('ecus-password', COPY.password, (a) => (
          <Input
            {...a}
            type="password"
            autoComplete="new-password"
            placeholder={conn.hasPassword ? COPY.passwordKept : COPY.passwordNew}
            value={conn.password ?? ''}
            onChange={(e) => patchConnection({ password: e.target.value })}
          />
        ))}
        {field('ecus-timeout', COPY.timeout, (a) => (
          <Input
            {...a}
            type="number"
            inputMode="numeric"
            value={conn.requestTimeout ?? ''}
            onChange={(e) => patchConnection({ requestTimeout: numberOrUndefined(e.target.value) })}
          />
        ))}
      </div>

      <div className="flex flex-wrap gap-6">
        <div className="flex items-center gap-2">
          <Switch className="" id="ecus-encrypt" checked={conn.options.encrypt} onCheckedChange={(v: boolean) => patchOptions({ encrypt: v })} />
          <Label htmlFor="ecus-encrypt" className="text-sm">
            {COPY.encrypt}
          </Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch
            className=""
            id="ecus-trust-cert"
            checked={conn.options.trustServerCertificate}
            onCheckedChange={(v: boolean) => patchOptions({ trustServerCertificate: v })}
          />
          <Label htmlFor="ecus-trust-cert" className="text-sm">
            {COPY.trustCert}
          </Label>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={!dirty || saving}>
          {saving ? SETTINGS.saving : COPY.saveProfile}
        </Button>
        <Button type="button" variant="outline" disabled={!dirty || saving} onClick={onReset}>
          {SETTINGS.reset}
        </Button>
        <span title={dirty ? COPY.testNeedsSave : undefined}>
          <Button
            type="button"
            variant="outline"
            disabled={dirty || testing}
            aria-describedby={dirty ? actionHintId : undefined}
            onClick={() => void onTest()}
          >
            {testing ? <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
            {COPY.test}
          </Button>
        </span>
        {!isActiveSelected ? (
          <span title={dirty ? COPY.testNeedsSave : undefined}>
            <Button type="button" variant="outline" disabled={dirty} aria-describedby={dirty ? actionHintId : undefined} onClick={() => void onActivate()}>
              {COPY.useProfile}
            </Button>
          </span>
        ) : null}
        <span title={isActiveSelected ? COPY.cannotDeleteActive : undefined}>
          <Button type="button" variant="outline" disabled={isActiveSelected} onClick={() => void onDelete()}>
            {COPY.deleteProfile}
          </Button>
        </span>
        {dirty ? (
          <span id={actionHintId} className="text-sm text-ds-text-muted">
            {COPY.testNeedsSave}
          </span>
        ) : null}
      </div>
      <p role="status" className={test?.ok ? 'text-sm text-ds-success-text' : 'text-sm text-ds-destructive'}>
        {test?.message ?? ''}
      </p>
    </form>
  );
}