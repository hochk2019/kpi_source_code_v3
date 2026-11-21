import { useEffect, useId, useState } from 'react';
import { ArrowUpWideNarrow, Layers, PenLine, RefreshCw } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ImportStatusBadge } from './ImportStatusBadge';
import type { ImportBadgeTone } from './ImportStatusBadge';
import type { ImportWorkspaceApi } from './importWorkspaceApi';
import { IMPORT_COPY } from './importWorkspaceCopy';
import { formatCopy, formatCount } from './importWorkspaceFormat';
import type { ImportUpdateDetail, ImportUpdateReason } from './importWorkspaceTypes';

export interface ImportUpdatesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jobId: string | null;
  source: 'file' | 'ecus';
  /** Số "Cập nhật" đang hiển thị (dùng cho mô tả trước khi tải xong). */
  updatedCount: number;
  api: Pick<ImportWorkspaceApi, 'readImportJob'>;
}

type LoadState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; updates: ImportUpdateDetail[] | null; total: number; truncated: boolean };

const REASON_VIEW: Record<ImportUpdateReason, { tone: ImportBadgeTone; icon: LucideIcon }> = {
  source_changed: { tone: 'info', icon: RefreshCw },
  suffix_promoted: { tone: 'warning', icon: ArrowUpWideNarrow },
  filled_blank: { tone: 'success', icon: PenLine },
};

const FIELD_LABELS = IMPORT_COPY.fieldLabels as Record<string, string>;

/** Giá trị trước/sau → chuỗi hiển thị; rỗng → "(trống)". */
export function formatUpdateValue(value: unknown): string {
  const { updates } = IMPORT_COPY;
  if (value === null || value === undefined) return updates.blank;
  if (typeof value === 'boolean') return value ? updates.yes : updates.no;
  if (Array.isArray(value)) {
    const items = value.map((item) => formatUpdateValue(item)).filter((item) => item !== updates.blank);
    return items.length > 0 ? items.join(', ') : updates.blank;
  }
  if (typeof value === 'object') return JSON.stringify(value);
  const text = String(value).trim();
  return text ? text : updates.blank;
}

export function reasonLabel(reason: ImportUpdateReason, source: 'file' | 'ecus'): string {
  const { updates } = IMPORT_COPY;
  if (reason === 'source_changed' && source === 'file') return updates.reasonFileSourceChanged;
  return updates.reason[reason] ?? updates.reason.source_changed;
}

/** Dialog "Chi tiết cập nhật": tải `GET /imports/jobs/:jobId` khi mở. */
export function ImportUpdatesDialog({ open, onOpenChange, jobId, source, updatedCount, api }: ImportUpdatesDialogProps) {
  const { updates: copy } = IMPORT_COPY;
  const [state, setState] = useState<LoadState>({ kind: 'loading' });

  useEffect(() => {
    if (!open || !jobId) return undefined;
    const ctrl = new AbortController();
    setState({ kind: 'loading' });
    api.readImportJob(jobId, ctrl.signal).then(
      (job) => {
        if (ctrl.signal.aborted) return;
        const result = job?.result ?? null;
        const list = Array.isArray(result?.updates) ? result.updates : null;
        setState({
          kind: 'ready',
          updates: list,
          total: result?.updatesCount ?? list?.length ?? 0,
          truncated: result?.updatesTruncated === true,
        });
      },
      (error: unknown) => {
        if (ctrl.signal.aborted) return;
        setState({ kind: 'error', message: error instanceof Error ? error.message : '' });
      },
    );
    return () => ctrl.abort();
  }, [open, jobId, api]);

  const total = state.kind === 'ready' ? state.total || updatedCount : updatedCount;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{copy.title}</DialogTitle>
          <DialogDescription>{formatCopy(copy.description, { count: formatCount(total) })}</DialogDescription>
        </DialogHeader>

        {state.kind === 'loading' ? (
          <p role="status" className="text-sm text-ds-text-secondary">{copy.loading}</p>
        ) : null}
        {state.kind === 'error' ? (
          <p role="alert" className="rounded-md border border-ds-destructive/30 bg-ds-destructive-soft px-3 py-2 text-sm text-ds-destructive">
            {formatCopy(copy.loadError, { message: state.message })}
          </p>
        ) : null}
        {state.kind === 'ready' && state.updates === null ? (
          <p className="text-sm text-ds-text-secondary">{copy.unavailable}</p>
        ) : null}
        {state.kind === 'ready' && state.updates ? (
          <div className="flex flex-col gap-4">
            {state.truncated ? (
              <p className="text-sm text-ds-text-secondary">
                {formatCopy(copy.truncated, { shown: formatCount(state.updates.length), total: formatCount(state.total) })}
              </p>
            ) : null}
            {state.updates.map((update, index) => (
              <UpdateItem key={`${update.key}#${index}`} update={update} source={source} />
            ))}
          </div>
        ) : null}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{copy.close}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function UpdateItem({ update, source }: { update: ImportUpdateDetail; source: 'file' | 'ecus' }) {
  const { updates: copy } = IMPORT_COPY;
  const headingId = useId();
  const view = REASON_VIEW[update.reason] ?? REASON_VIEW.source_changed;
  const soTk = update.soTk || update.key;
  // null → '' / [] là chuẩn hóa ô trống: không đổi giá trị hiển thị nên gom thành một ghi chú.
  const isBlankPair = (c: ImportUpdateDetail['fields'][number]) =>
    formatUpdateValue(c.before) === copy.blank && formatUpdateValue(c.after) === copy.blank;
  const visible = update.fields.filter((c) => !isBlankPair(c));
  const normalized = update.fields.length - visible.length;
  return (
    <section aria-labelledby={headingId} className="rounded-lg border border-ds-border-subtle bg-ds-surface p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h3 id={headingId} className="text-sm font-semibold text-ds-text-primary">
          {formatCopy(copy.declaration, { soTk, nhanh: update.nhanh || '—' })}
        </h3>
        <ImportStatusBadge tone={view.tone} icon={view.icon} label={reasonLabel(update.reason, source)} />
        {update.inBatch ? <ImportStatusBadge tone="neutral" icon={Layers} label={copy.inBatch} /> : null}
      </div>
      {visible.length === 0 ? (
        normalized === 0 ? <p className="text-sm text-ds-text-secondary">{copy.noFields}</p> : null
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm text-ds-text-primary">
            <caption className="sr-only">{formatCopy(copy.tableCaption, { soTk })}</caption>
            <thead className="border-b border-ds-border-subtle bg-ds-surface-muted">
              <tr>
                <th scope="col" className="px-3 py-1.5 text-left text-xs font-semibold text-ds-text-secondary">{copy.columns.field}</th>
                <th scope="col" className="px-3 py-1.5 text-left text-xs font-semibold text-ds-text-secondary">{copy.columns.before}</th>
                <th scope="col" className="px-3 py-1.5 text-left text-xs font-semibold text-ds-text-secondary">{copy.columns.after}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((change) => (
                <tr key={change.field} className="border-b border-ds-border-subtle last:border-b-0">
                  <th scope="row" className="px-3 py-1.5 text-left font-medium">{FIELD_LABELS[change.field] ?? change.field}</th>
                  <td className="px-3 py-1.5 break-all text-ds-text-secondary">{formatUpdateValue(change.before)}</td>
                  <td className="px-3 py-1.5 break-all">{formatUpdateValue(change.after)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {normalized > 0 ? (
        <p className="mt-2 text-xs text-ds-text-secondary">{formatCopy(copy.normalizedBlank, { count: normalized })}</p>
      ) : null}
    </section>
  );
}

export default ImportUpdatesDialog;
