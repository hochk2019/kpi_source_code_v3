import { useId, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { CircleCheck, CircleX, LoaderCircle, Plus, TriangleAlert, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy, formatDateTime } from '../importWorkspaceFormat';
import type { EcusStatus } from '../importWorkspaceTypes';
import { parseMstList } from '../settings/mstListCodec';
import type { EcusParams, EcusFieldErrors } from './importWizardMachine';

export type EcusConnectionState =
  | { state: 'loading' }
  | { state: 'ready'; label: string; checkedAt: string }
  | { state: 'not_configured' }
  | { state: 'timeout'; message: string }
  | { state: 'error'; message: string };

/** Ánh xạ phản hồi `readEcusStatus()` sang trạng thái kết nối hiển thị. */
export function mapEcusStatusToConnection(status: EcusStatus): EcusConnectionState {
  const db = status.database as { ok?: unknown; state?: unknown; message?: unknown };
  if (db.ok === true) {
    const conn = status.config?.connection;
    return {
      state: 'ready',
      label: `${conn?.server ?? ''}/${conn?.database ?? ''}`,
      checkedAt: status.backend.checkedAt,
    };
  }
  if (db.state === 'not_configured') return { state: 'not_configured' };
  const message = typeof db.message === 'string' ? db.message : '';
  if (db.state === 'timeout') return { state: 'timeout', message };
  return { state: 'error', message };
}

export interface EcusSourcePanelProps {
  ecus: EcusParams;
  connection: EcusConnectionState;
  onChange: (patch: Partial<EcusParams>) => void;
  onOpenSettings: () => void;
  fieldErrors: EcusFieldErrors;
}

const COPY = IMPORT_COPY.source.ecus;

function ConnectionLine({ connection }: { connection: EcusConnectionState }) {
  switch (connection.state) {
    case 'loading':
      return (
        <span className="flex items-center gap-2 text-ds-text-muted">
          <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
          {COPY.checking}
        </span>
      );
    case 'ready':
      return (
        <span className="flex flex-wrap items-center gap-x-2 text-ds-success-text">
          <CircleCheck className="size-4" aria-hidden="true" />
          {COPY.connected} · {connection.label}
          <span className="text-ds-text-muted">
            {formatCopy(COPY.checkedAt, { time: formatDateTime(connection.checkedAt) })}
          </span>
        </span>
      );
    case 'not_configured':
      return (
        <span className="flex items-center gap-2 text-ds-warning-text">
          <TriangleAlert className="size-4" aria-hidden="true" />
          {COPY.notConfigured}
        </span>
      );
    case 'timeout':
      return (
        <span className="flex items-center gap-2 text-ds-warning-text">
          <TriangleAlert className="size-4" aria-hidden="true" />
          {COPY.timeout}
          {connection.message ? <span className="text-ds-text-muted">· {connection.message}</span> : null}
        </span>
      );
    default:
      return (
        <span className="flex items-center gap-2 text-ds-destructive">
          <CircleX className="size-4" aria-hidden="true" />
          {COPY.connectionError}
          {connection.message ? <span className="text-ds-text-muted">· {connection.message}</span> : null}
        </span>
      );
  }
}

export function EcusSourcePanel({ ecus, connection, onChange, onOpenSettings, fieldErrors }: EcusSourcePanelProps) {
  const uid = useId();
  const [draft, setDraft] = useState('');
  const [mstError, setMstError] = useState<string | null>(null);

  const fromErr = fieldErrors.from;
  const toErr = fieldErrors.to;
  const mstErr = fieldErrors.includeTaxCodes ?? mstError ?? undefined;
  const rangeHintId = `${uid}-range`;
  const fromErrId = `${uid}-from-err`;
  const toErrId = `${uid}-to-err`;
  const mstHintId = `${uid}-mst-hint`;
  const mstErrId = `${uid}-mst-err`;

  const addMst = () => {
    if (!draft.trim()) return;
    const { values, invalid } = parseMstList(draft);
    if (invalid.length > 0) {
      setMstError(formatCopy(IMPORT_COPY.errors.invalidMst, { values: invalid.join(', ') }));
      return;
    }
    setMstError(null);
    setDraft('');
    const merged = [...ecus.includeTaxCodes];
    for (const v of values) if (!merged.includes(v)) merged.push(v);
    onChange({ includeTaxCodes: merged });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    addMst();
  };

  return (
    <div className="space-y-4">
      <div className="rounded-md border border-ds-border-subtle bg-ds-surface-card p-3 text-sm">
        <p className="mb-1 font-medium text-ds-text-primary">{COPY.connection}</p>
        <div role="status" data-testid="ecus-connection">
          <ConnectionLine connection={connection} />
        </div>
      </div>

      {connection.state !== 'ready' && connection.state !== 'loading' ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 rounded-md border border-ds-warning/40 bg-ds-warning-soft p-3 text-sm text-ds-warning-text"
        >
          <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
          <span>{COPY.connectionWarning}</span>
          <Button type="button" variant="link" className="h-auto p-0" onClick={onOpenSettings}>
            {COPY.openSettings}
          </Button>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ecus-from" className="text-sm font-medium">{COPY.from}</Label>
          <Input
            id="ecus-from"
            type="date"
            value={ecus.from}
            max={ecus.to || undefined}
            onChange={(e) => onChange({ from: e.target.value })}
            aria-invalid={fromErr ? true : undefined}
            aria-describedby={fromErr ? `${fromErrId} ${rangeHintId}` : rangeHintId}
          />
          {fromErr ? (
            <p id={fromErrId} className="text-sm text-ds-destructive">
              {fromErr}
            </p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ecus-to" className="text-sm font-medium">{COPY.to}</Label>
          <Input
            id="ecus-to"
            type="date"
            value={ecus.to}
            min={ecus.from || undefined}
            onChange={(e) => onChange({ to: e.target.value })}
            aria-invalid={toErr ? true : undefined}
            aria-describedby={toErr ? `${toErrId} ${rangeHintId}` : rangeHintId}
          />
          {toErr ? (
            <p id={toErrId} className="text-sm text-ds-destructive">
              {toErr}
            </p>
          ) : null}
        </div>
        <p id={rangeHintId} className="text-sm text-ds-text-muted sm:col-span-2">
          {COPY.rangeHint}
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="ecus-mst-input" className="text-sm font-medium">{COPY.mstLabel}</Label>
        {ecus.includeTaxCodes.length > 0 ? (
          <ul className="flex flex-wrap gap-2" aria-label={COPY.mstLabel}>
            {ecus.includeTaxCodes.map((mst) => (
              <li
                key={mst}
                className="inline-flex items-center gap-1 rounded-full border border-ds-border-subtle bg-ds-surface-muted py-0.5 pl-3 pr-1 text-sm"
              >
                <span>{mst}</span>
                <button
                  type="button"
                  className="inline-flex size-6 cursor-pointer items-center justify-center rounded-full hover:bg-ds-surface-card focus-visible:outline-2 focus-visible:outline-offset-1"
                  aria-label={formatCopy(COPY.removeMst, { mst })}
                  onClick={() => onChange({ includeTaxCodes: ecus.includeTaxCodes.filter((v) => v !== mst) })}
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="flex gap-2">
          <Input
            id="ecus-mst-input"
            inputMode="numeric"
            autoComplete="off"
            value={draft}
            placeholder={COPY.mstPlaceholder}
            onChange={(e) => {
              setDraft(e.target.value);
              if (mstError) setMstError(null);
            }}
            onKeyDown={onKeyDown}
            aria-invalid={mstErr ? true : undefined}
            aria-describedby={mstErr ? `${mstErrId} ${mstHintId}` : mstHintId}
          />
          <Button type="button" variant="outline" className="h-11 shrink-0 sm:h-9" onClick={addMst}>
            <Plus className="size-4" aria-hidden="true" />
            {COPY.addMst}
          </Button>
        </div>
        {mstErr ? (
          <p id={mstErrId} className="text-sm text-ds-destructive">
            {mstErr}
          </p>
        ) : null}
        <p id={mstHintId} className="text-sm text-ds-text-muted">
          {COPY.mstHint}
        </p>
      </div>
    </div>
  );
}
