import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/shared/toast';
import { ImportErrorSummary } from '../ImportErrorSummary';
import { ImportApiError } from '../importApiErrors';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy, formatCount, formatDateTime } from '../importWorkspaceFormat';
import type { ImportWorkspaceApi } from '../importWorkspaceApi';
import type { CoDiscrepancyConfig, CoDiscrepancyState } from '../importWorkspaceTypes';
import { useSettingsForm } from './useSettingsForm';

const COPY = IMPORT_COPY.settings;

export interface CoDiscrepancyMonitorFormProps {
  api: ImportWorkspaceApi;
  onDirtyChange?: (dirty: boolean) => void;
}

const FIELD_IDS = {
  cron: 'co-monitor-cron',
  rangeDays: 'co-monitor-range',
  threshold: 'co-monitor-threshold',
  sampleLimit: 'co-monitor-sample',
} as const;

function inRange(v: number, min: number, max: number): boolean {
  return Number.isInteger(v) && v >= min && v <= max;
}

export function validateCoMonitor(c: CoDiscrepancyConfig): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!c.cron.trim()) errors.cron = `${COPY.coMonitor.cron}: không được để trống.`;
  if (!inRange(c.rangeDays, 1, 31)) errors.rangeDays = `${COPY.coMonitor.rangeDays} phải từ 1 đến 31.`;
  if (!Number.isFinite(c.threshold) || c.threshold < 0) errors.threshold = `${COPY.coMonitor.threshold} phải từ 0 trở lên.`;
  if (!inRange(c.sampleLimit, 1, 200)) errors.sampleLimit = `${COPY.coMonitor.sampleLimit} phải từ 1 đến 200.`;
  return errors;
}

function toNumber(raw: string): number {
  return raw.trim() === '' ? Number.NaN : Number(raw);
}

export function CoDiscrepancyMonitorForm({ api, onDirtyChange }: CoDiscrepancyMonitorFormProps) {
  const [state, setState] = useState<CoDiscrepancyState | null>(null);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const runningRef = useRef(false);

  const form = useSettingsForm<CoDiscrepancyConfig>(
    async () => {
      const payload = await api.readCoDiscrepancy();
      setState(payload.state);
      return payload.config;
    },
    (draft) => api.saveCoDiscrepancyConfig(draft),
  );
  const { draft, dirty, loading, saving, error, fieldErrors, setFieldErrors, setDraft, submit, reset } = form;

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!draft) return;
    const errors = validateCoMonitor(draft);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    await submit();
  }

  async function handleRun() {
    if (runningRef.current) return;
    runningRef.current = true;
    setRunning(true);
    setRunError(null);
    try {
      await api.runCoDiscrepancy();
      toast.success(COPY.coMonitor.runDone, { prefix: false });
      setState((await api.readCoDiscrepancy()).state);
    } catch (err) {
      setRunError(err instanceof ImportApiError ? err.message : IMPORT_COPY.errors.unknown);
    } finally {
      runningRef.current = false;
      setRunning(false);
    }
  }

  if (loading) return <p role="status" className="text-sm text-ds-text-muted">{COPY.saving}</p>;
  if (!draft) {
    return error ? (
      <ImportErrorSummary tone="destructive" title={formatCopy(COPY.loadError, { message: error.message })} items={[]} />
    ) : null;
  }

  const summaryItems = Object.entries(fieldErrors).map(([key, message]) => ({
    message,
    href: `#${FIELD_IDS[key as keyof typeof FIELD_IDS]}`,
  }));
  const errorId = (key: keyof typeof FIELD_IDS) => (fieldErrors[key] ? `${FIELD_IDS[key]}-error` : undefined);

  function numberField(key: 'rangeDays' | 'threshold' | 'sampleLimit', label: string, min: number, max?: number) {
    const value = draft![key];
    return (
      <div className="space-y-1.5">
        <Label className="min-w-0" htmlFor={FIELD_IDS[key]}>{label}</Label>
        <Input
          id={FIELD_IDS[key]}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={Number.isFinite(value) ? value : ''}
          aria-invalid={fieldErrors[key] ? true : undefined}
          aria-describedby={errorId(key)}
          onChange={(e) => setDraft((p) => ({ ...p, [key]: toNumber(e.target.value) }))}
        />
        {fieldErrors[key] ? (
          <p id={errorId(key)} className="text-sm text-ds-destructive">{fieldErrors[key]}</p>
        ) : null}
      </div>
    );
  }

  const lastRun = state?.lastRunAt
    ? formatCopy(COPY.coMonitor.lastRun, {
        time: formatDateTime(state.lastRunAt),
        checked: formatCount(state.totalChecked),
        mismatch: formatCount(state.mismatchCount),
      })
    : COPY.coMonitor.never;

  const STATUS_COPY: Record<string, string> = COPY.coMonitor.status;
  const statusText = state?.status
    ? formatCopy(COPY.coMonitor.statusLabel, { status: STATUS_COPY[state.status] ?? state.status })
    : null;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4" aria-label={COPY.sections.coMonitor}>
      {error ? <ImportErrorSummary tone="destructive" title={error.message} items={[]} /> : null}
      {summaryItems.length > 0 ? (
        <ImportErrorSummary tone="destructive" title={IMPORT_COPY.errors.validation} items={summaryItems} />
      ) : null}
      <div className="flex items-center gap-2">
        <Switch
          className="shrink-0"
          id="co-monitor-enabled"
          checked={draft.enabled}
          onCheckedChange={(enabled: boolean) => setDraft((p) => ({ ...p, enabled }))}
        />
        <Label className="min-w-0" htmlFor="co-monitor-enabled">{COPY.coMonitor.enabled}</Label>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="min-w-0" htmlFor={FIELD_IDS.cron}>{COPY.coMonitor.cron}</Label>
          <Input
            id={FIELD_IDS.cron}
            value={draft.cron}
            aria-invalid={fieldErrors.cron ? true : undefined}
            aria-describedby={errorId('cron')}
            onChange={(e) => setDraft((p) => ({ ...p, cron: e.target.value }))}
          />
          {fieldErrors.cron ? <p id={errorId('cron')} className="text-sm text-ds-destructive">{fieldErrors.cron}</p> : null}
        </div>
        {numberField('rangeDays', COPY.coMonitor.rangeDays, 1, 31)}
        {numberField('threshold', COPY.coMonitor.threshold, 0)}
        {numberField('sampleLimit', COPY.coMonitor.sampleLimit, 1, 200)}
      </div>

      <div className="space-y-1 rounded-md border border-ds-border bg-ds-surface-muted p-3 text-sm" aria-live="polite">
        <p>{lastRun}</p>
        {statusText ? <p className="text-ds-text-muted">{statusText}</p> : null}
        {state?.error ? <p className="text-ds-destructive">{state.error}</p> : null}
        {runError ? <p role="alert" className="text-ds-destructive">{runError}</p> : null}
        <Button type="button" variant="outline" size="sm" onClick={handleRun} disabled={running}>
          <Play className="size-4" aria-hidden="true" />
          {COPY.coMonitor.runNow}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={saving || !dirty}>{saving ? COPY.saving : COPY.save}</Button>
        <Button type="button" variant="ghost" onClick={reset} disabled={saving || !dirty}>{COPY.reset}</Button>
        {dirty ? <span className="text-sm text-ds-warning-text">{COPY.unsaved}</span> : null}
      </div>
    </form>
  );
}
