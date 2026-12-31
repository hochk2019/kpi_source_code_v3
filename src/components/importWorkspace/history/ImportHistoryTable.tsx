import { CheckCircle2, Clock, Loader2, XCircle } from 'lucide-react';
import { Fragment } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ImportStatusBadge } from '../ImportStatusBadge';
import type { ImportBadgeTone } from '../ImportStatusBadge';
import { IMPORT_COPY } from '../importWorkspaceCopy';
import { formatCopy, formatCount, formatDateTime, formatDuration } from '../importWorkspaceFormat';
import type { ImportJob, ImportJobStatus } from '../importWorkspaceTypes';

export interface ImportHistoryTableProps {
  jobs: ImportJob[];
  /** Có → số "Cập nhật" > 0 thành nút mở Dialog "Chi tiết cập nhật". */
  onShowUpdates?: (job: ImportJob) => void;
}

const STATUS_VIEW: Record<ImportJobStatus, { tone: ImportBadgeTone; icon: LucideIcon }> = {
  queued: { tone: 'neutral', icon: Clock },
  running: { tone: 'info', icon: Loader2 },
  completed: { tone: 'success', icon: CheckCircle2 },
  failed: { tone: 'destructive', icon: XCircle },
};

const NUM = 'px-3 py-2 text-right tabular-nums';
const LG_ONLY = 'hidden lg:table-cell';

/** "2026-05-07" → "07/05/2026"; chuỗi khác giữ nguyên. */
function formatDay(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : value || '—';
}

function scopeText(job: ImportJob): string {
  if (job.source === 'file') return job.fileName || '—';
  return formatCopy(IMPORT_COPY.history.rangeValue, { from: formatDay(job.from), to: formatDay(job.to) });
}

function durationText(job: ImportJob): string {
  if (!job.startedAt || !job.finishedAt) return '—';
  const ms = Date.parse(job.finishedAt) - Date.parse(job.startedAt);
  return Number.isFinite(ms) ? formatDuration(ms) : '—';
}

function errorText(job: ImportJob): string | null {
  if (!job.error) return null;
  return job.error.code === 'job_stale' ? IMPORT_COPY.errors.jobStale : job.error.message;
}

function count(job: ImportJob, key: 'imported' | 'updated' | 'skipped' | 'reviewLocked'): string {
  if (job.result && key === 'skipped') return formatCount(Math.max(0, job.result.skipped - (job.result.pending ?? 0)));
  return job.result ? formatCount(job.result[key]) : '—';
}

function PendingCount({ job }: { job: ImportJob }) {
  if (!job.result?.pending) return null;
  return (
    <span className="block text-xs text-ds-warning-text">
      {formatCopy(IMPORT_COPY.pending.count, { count: job.result.pending })}
    </span>
  );
}

function UpdatedCount({ job, onShowUpdates }: { job: ImportJob; onShowUpdates?: (job: ImportJob) => void }) {
  const updated = job.result?.updated ?? 0;
  if (!onShowUpdates || !job.result || job.status !== 'completed' || !(updated > 0)) {
    return <>{count(job, 'updated')}</>;
  }
  return (
    <button
      type="button"
      onClick={() => onShowUpdates(job)}
      aria-label={formatCopy(IMPORT_COPY.updates.openCount, { count: formatCount(updated) })}
      className="rounded-sm font-semibold text-ds-text-primary underline decoration-ds-accent decoration-2 underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-accent"
    >
      {formatCount(updated)}
    </button>
  );
}

function StatusBadge({ status }: { status: ImportJobStatus }) {
  const view = STATUS_VIEW[status];
  return <ImportStatusBadge tone={view.tone} icon={view.icon} label={IMPORT_COPY.history.status[status]} />;
}

export function ImportHistoryTable({ jobs, onShowUpdates }: ImportHistoryTableProps) {
  const { history } = IMPORT_COPY;
  const c = history.columns;
  const headCell = 'px-3 py-2 text-left text-xs font-semibold text-ds-text-secondary';
  const numHead = 'px-3 py-2 text-right text-xs font-semibold text-ds-text-secondary';
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-sm text-ds-text-primary">
          <caption className="sr-only">{history.tableCaption}</caption>
          <thead className="border-b border-ds-border-subtle bg-ds-surface-muted">
            <tr>
              <th scope="col" className={headCell}>{c.startedAt}</th>
              <th scope="col" className={headCell}>{c.source}</th>
              <th scope="col" className={headCell}>{c.actor}</th>
              <th scope="col" className={headCell}>{c.scope}</th>
              <th scope="col" className={headCell}>{c.status}</th>
              <th scope="col" className={numHead}>{c.imported}</th>
              <th scope="col" className={numHead}>{c.updated}</th>
              <th scope="col" className={numHead}>{c.skipped}</th>
              <th scope="col" className={`${numHead} ${LG_ONLY}`}>{c.locked}</th>
              <th scope="col" className={`${numHead} ${LG_ONLY}`}>{c.duration}</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => {
              const err = errorText(job);
              return (
                <Fragment key={job.id}>
                  <tr className="border-b border-ds-border-subtle">
                    <td className="px-3 py-2 whitespace-nowrap">{formatDateTime(job.startedAt ?? job.createdAt)}</td>
                    <td className="px-3 py-2">{history.source[job.source]}</td>
                    <td className="px-3 py-2">{job.actor || '—'}</td>
                    <td className="px-3 py-2 break-all">{scopeText(job)}</td>
                    <td className="px-3 py-2"><StatusBadge status={job.status} /><PendingCount job={job} /></td>
                    <td className={NUM}>{count(job, 'imported')}</td>
                    <td className={NUM}><UpdatedCount job={job} onShowUpdates={onShowUpdates} /></td>
                    <td className={NUM}>{count(job, 'skipped')}</td>
                    <td className={`${NUM} ${LG_ONLY}`}>{count(job, 'reviewLocked')}</td>
                    <td className={`${NUM} ${LG_ONLY}`}>{durationText(job)}</td>
                  </tr>
                  {err ? (
                    <tr className="border-b border-ds-border-subtle">
                      <td colSpan={10} className="px-3 py-1 text-xs text-ds-destructive">
                        <span aria-hidden="true">↳ </span>{err}
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-col gap-3 md:hidden">
        {jobs.map((job) => {
          const err = errorText(job);
          return (
            <li key={job.id} className="rounded-lg border border-ds-border-subtle bg-ds-surface-card p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={job.status} />
                <PendingCount job={job} />
                <span className="font-medium">{history.source[job.source]}</span>
              </div>
              <p className="mt-1 text-ds-text-secondary">
                {formatDateTime(job.startedAt ?? job.createdAt)} · {job.actor || '—'}
              </p>
              <p className="break-all">{scopeText(job)}</p>
              <p className="tabular-nums">
                {c.imported} {count(job, 'imported')} · {c.updated} <UpdatedCount job={job} onShowUpdates={onShowUpdates} /> · {c.skipped} {count(job, 'skipped')}
              </p>
              <p className="tabular-nums text-ds-text-secondary">
                {c.locked} {count(job, 'reviewLocked')} · {c.duration} {durationText(job)}
              </p>
              {err ? <p className="mt-1 text-xs text-ds-destructive">{err}</p> : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}

export default ImportHistoryTable;
