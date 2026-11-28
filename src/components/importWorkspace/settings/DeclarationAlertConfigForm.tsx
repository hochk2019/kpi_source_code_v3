import { useEffect } from 'react';
import type { FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { ImportErrorSummary } from '../ImportErrorSummary';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy } from '../importWorkspaceFormat';
import type { ImportWorkspaceApi } from '../importWorkspaceApi';
import type { DeclarationAlertConfig } from '../importWorkspaceTypes';
import { useSettingsForm } from './useSettingsForm';

const COPY = IMPORT_COPY.settings;
const THRESHOLD_ID = 'alert-threshold-days';

export interface DeclarationAlertConfigFormProps {
  api: ImportWorkspaceApi;
  onDirtyChange?: (dirty: boolean) => void;
}

export function validateAlertConfig(c: DeclarationAlertConfig): Record<string, string> {
  const ok = Number.isInteger(c.thresholdDays) && c.thresholdDays >= 1 && c.thresholdDays <= 90;
  return ok ? {} : { thresholdDays: `${COPY.alerts.thresholdDays} phải từ 1 đến 90.` };
}

export function DeclarationAlertConfigForm({ api, onDirtyChange }: DeclarationAlertConfigFormProps) {
  const { draft, dirty, loading, saving, error, fieldErrors, setFieldErrors, setDraft, submit, reset } =
    useSettingsForm<DeclarationAlertConfig>(
      () => api.readAlertConfig(),
      async (config) => (await api.saveAlertConfig(config)).config,
    );

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const errors = validateAlertConfig(draft);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    await submit();
  }

  if (loading) return <p role="status" className="text-sm text-ds-text-muted">{COPY.saving}</p>;
  if (!draft) {
    return error ? (
      <ImportErrorSummary tone="destructive" title={formatCopy(COPY.loadError, { message: error.message })} items={[]} />
    ) : null;
  }

  const thresholdError = fieldErrors.thresholdDays;
  const errorId = thresholdError ? `${THRESHOLD_ID}-error` : undefined;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4" aria-label={COPY.sections.alerts}>
      {error ? <ImportErrorSummary tone="destructive" title={error.message} items={[]} /> : null}
      {thresholdError ? (
        <ImportErrorSummary
          tone="destructive"
          title={IMPORT_COPY.errors.validation}
          items={[{ message: thresholdError, href: `#${THRESHOLD_ID}` }]}
        />
      ) : null}
      <div className="flex items-center gap-2">
        <Switch
          className="shrink-0"
          id="alert-enabled"
          checked={draft.enabled}
          onCheckedChange={(enabled: boolean) => setDraft((p) => ({ ...p, enabled }))}
        />
        <Label className="min-w-0" htmlFor="alert-enabled">{COPY.alerts.enabled}</Label>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="min-w-0" htmlFor={THRESHOLD_ID}>{COPY.alerts.thresholdDays}</Label>
          <Input
            id={THRESHOLD_ID}
            type="number"
            inputMode="numeric"
            min={1}
            max={90}
            value={Number.isFinite(draft.thresholdDays) ? draft.thresholdDays : ''}
            aria-invalid={thresholdError ? true : undefined}
            aria-describedby={errorId}
            onChange={(e) =>
              setDraft((p) => ({ ...p, thresholdDays: e.target.value.trim() === '' ? Number.NaN : Number(e.target.value) }))
            }
          />
          {thresholdError ? <p id={errorId} className="text-sm text-ds-destructive">{thresholdError}</p> : null}
        </div>
        <div className="space-y-1.5">
          <Label className="min-w-0" htmlFor="alert-channel">{COPY.alerts.channel}</Label>
          <Input
            id="alert-channel"
            value={draft.channel === 'audit' ? COPY.alerts.channelAudit : draft.channel}
            readOnly
          />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Switch
          className="shrink-0"
          id="alert-auto-resolve"
          checked={draft.autoResolveReviewed}
          onCheckedChange={(autoResolveReviewed: boolean) => setDraft((p) => ({ ...p, autoResolveReviewed }))}
        />
        <Label className="min-w-0" htmlFor="alert-auto-resolve">{COPY.alerts.autoResolve}</Label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={saving || !dirty}>{saving ? COPY.saving : COPY.save}</Button>
        <Button type="button" variant="ghost" onClick={reset} disabled={saving || !dirty}>{COPY.reset}</Button>
        {dirty ? <span className="text-sm text-ds-warning-text">{COPY.unsaved}</span> : null}
      </div>
    </form>
  );
}
